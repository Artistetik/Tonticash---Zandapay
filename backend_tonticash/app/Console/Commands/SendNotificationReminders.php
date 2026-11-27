<?php

namespace App\Console\Commands;

use App\Models\Plan;
use App\Models\Notification;
use App\Models\ContributionSchedule;
use App\Mail\NotificationMail;
use Carbon\Carbon;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;

class SendNotificationReminders extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'notifications:send-reminders';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Envoyer des rappels automatiques pour les cotisations à venir et les plans débloqués';

    /**
     * Execute the console command.
     */
    public function handle()
    {
        $this->info('📅 Envoi des rappels automatiques...');

        // 1. Rappels pour cotisations dans 3 jours
        $this->sendThreeDayReminders();

        // 2. Rappels pour cotisations demain
        $this->sendOneDayReminders();

        // 3. Notifier les plans débloqués (unlock_date atteinte)
        $this->sendUnlockedPlanNotifications();

        $this->info('✅ Rappels envoyés avec succès');

        return 0;
    }

    /**
     * Envoyer des rappels pour les cotisations dans 3 jours (hebdo/mensuel uniquement)
     */
    private function sendThreeDayReminders()
    {
        $threeDaysFromNow = Carbon::now()->addDays(3)->startOfDay();

        $schedules = ContributionSchedule::whereDate('expected_date', $threeDaysFromNow)
            ->where('is_completed', false)
            ->where('is_excluded', false)
            ->with('plan.user')
            ->get();

        foreach ($schedules as $schedule) {
            $plan = $schedule->plan;

            // Vérifier que le plan est actif
            if ($plan->status !== 'active') {
                continue;
            }

            // Ne PAS envoyer rappel J-3 pour plans quotidiens (trop fréquent)
            if ($plan->frequency === 'daily') {
                continue;
            }

            // Vérifier qu'il n'y a pas déjà une notification similaire aujourd'hui
            $existingNotification = Notification::where('user_id', $plan->user_id)
                ->where('type', 'info')
                ->whereDate('created_at', Carbon::today())
                ->where('title', 'like', '%3 jours%')
                ->where('data', 'like', '%"plan_id":' . $plan->id . '%')
                ->first();

            if ($existingNotification) {
                continue; // Skip si déjà notifié
            }

            $amountFormatted = number_format($plan->contribution_amount, 0, ',', ' ');

            Notification::create([
                'user_id' => $plan->user_id,
                'type' => 'info',
                'title' => '📅 Rappel : cotisation dans 3 jours',
                'message' => "N'oubliez pas votre cotisation de {$amountFormatted} F pour \"{$plan->name}\" prévue le " . $schedule->expected_date->format('d/m/Y'),
                'is_read' => false,
                'data' => [
                    'actionUrl' => '/deposits',
                    'plan_id' => $plan->id,
                    'expected_date' => $schedule->expected_date->format('Y-m-d'),
                ],
            ]);

            $this->line("📧 Rappel 3 jours envoyé à {$plan->user->name} pour le plan \"{$plan->name}\"");
        }
    }

    /**
     * Envoyer des rappels pour les cotisations demain (hebdo/mensuel uniquement)
     */
    private function sendOneDayReminders()
    {
        $tomorrow = Carbon::now()->addDay()->startOfDay();

        $schedules = ContributionSchedule::whereDate('expected_date', $tomorrow)
            ->where('is_completed', false)
            ->where('is_excluded', false)
            ->with('plan.user')
            ->get();

        foreach ($schedules as $schedule) {
            $plan = $schedule->plan;

            // Vérifier que le plan est actif
            if ($plan->status !== 'active') {
                continue;
            }

            // Ne PAS envoyer rappel J-1 pour plans quotidiens (ils ont l'alerte dashboard)
            if ($plan->frequency === 'daily') {
                continue;
            }

            // Vérifier qu'il n'y a pas déjà une notification similaire aujourd'hui
            $existingNotification = Notification::where('user_id', $plan->user_id)
                ->where('type', 'warning')
                ->whereDate('created_at', Carbon::today())
                ->where('title', 'like', '%demain%')
                ->where('data', 'like', '%"plan_id":' . $plan->id . '%')
                ->first();

            if ($existingNotification) {
                continue; // Skip si déjà notifié
            }

            $amountFormatted = number_format($plan->contribution_amount, 0, ',', ' ');

            Notification::create([
                'user_id' => $plan->user_id,
                'type' => 'warning',
                'title' => '⏰ Rappel : cotisation demain',
                'message' => "Votre cotisation de {$amountFormatted} F pour \"{$plan->name}\" est attendue demain !",
                'is_read' => false,
                'data' => [
                    'actionUrl' => '/deposits',
                    'plan_id' => $plan->id,
                    'expected_date' => $schedule->expected_date->format('Y-m-d'),
                ],
            ]);

            $this->line("⚠️ Rappel 1 jour envoyé à {$plan->user->name} pour le plan \"{$plan->name}\"");
        }
    }

    /**
     * Notifier les utilisateurs dont les plans sont maintenant débloqués
     */
    private function sendUnlockedPlanNotifications()
    {
        $today = Carbon::now()->startOfDay();

        // Trouver les plans dont la unlock_date est aujourd'hui
        $unlockedPlans = Plan::whereDate('unlock_date', $today)
            ->where('status', 'active')
            ->where('current_amount', '>', 0)
            ->with('user')
            ->get();

        foreach ($unlockedPlans as $plan) {
            // Vérifier qu'il n'y a pas déjà une notification similaire aujourd'hui
            $existingNotification = Notification::where('user_id', $plan->user_id)
                ->where('type', 'success')
                ->whereDate('created_at', $today)
                ->where('title', 'like', '%débloqué%')
                ->where('data', 'like', '%"plan_id":' . $plan->id . '%')
                ->first();

            if ($existingNotification) {
                continue; // Skip si déjà notifié
            }

            $amountFormatted = number_format($plan->current_amount, 0, ',', ' ');

            Notification::create([
                'user_id' => $plan->user_id,
                'type' => 'success',
                'title' => '🎉 Plan débloqué !',
                'message' => "Votre plan \"{$plan->name}\" est maintenant débloqué ! Vous pouvez retirer vos {$amountFormatted} F.",
                'is_read' => false,
                'data' => [
                    'actionUrl' => '/withdrawal',
                    'plan_id' => $plan->id,
                    'available_amount' => $plan->current_amount,
                ],
            ]);

            // Envoyer un email pour cet événement critique
            try {
                Mail::to($plan->user->email)->send(
                    new NotificationMail(
                        '🎉 Plan débloqué !',
                        "Bonne nouvelle ! Votre plan \"{$plan->name}\" est maintenant débloqué. Vous pouvez retirer vos {$amountFormatted} F quand vous le souhaitez.",
                        'success',
                        '/withdrawal',
                        'Retirer mes fonds'
                    )
                );
            } catch (\Exception $e) {
                Log::error('Erreur envoi email plan débloqué', [
                    'plan_id' => $plan->id,
                    'error' => $e->getMessage()
                ]);
            }

            $this->line("🎉 Notification débloquage envoyée à {$plan->user->name} pour le plan \"{$plan->name}\"");
        }

        Log::info('Rappels automatiques envoyés', [
            'unlocked_plans' => $unlockedPlans->count(),
        ]);
    }
}
