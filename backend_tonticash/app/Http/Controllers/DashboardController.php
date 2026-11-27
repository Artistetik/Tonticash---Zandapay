<?php

namespace App\Http\Controllers;

use App\Models\Plan;
use App\Models\Transaction;
use App\Models\Notification;
use App\Models\ContributionSchedule;
use App\Services\WalletService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Carbon\Carbon;

/**
 * @group Dashboard
 *
 * Données agrégées pour le tableau de bord utilisateur (stats, alertes, plans actifs).
 */
class DashboardController extends Controller
{
    public function __construct(private readonly WalletService $walletService) {}

    /**
     * Récupérer toutes les données du dashboard
     * GET /api/dashboard
     */
    public function index(Request $request)
    {
        $userId = auth()->id();

        try {
            // 1. PATRIMOINE GLOBAL = solde réel du wallet (available + locked)
            $walletSummary = $this->walletService->getSummary($request->user());
            $totalSaved    = $walletSummary['total_balance'];

            $activePlans = Plan::where('user_id', $userId)
                ->where('status', 'active')
                ->count();

            // 2. PROCHAINE COTISATION ATTENDUE
            $nextContribution = $this->getNextContribution($userId);

            // 3. PROCHAINS RETRAITS POSSIBLES
            $upcomingWithdrawals = $this->getUpcomingWithdrawals($userId);

            // 4. COTISATIONS EN RETARD
            $lateContributions = $this->getLateContributions($userId);

            // 5. PLANS ACTIFS avec progression
            $plans = Plan::where('user_id', $userId)
                ->where('status', 'active')
                ->orderBy('created_at', 'desc')
                ->get()
                ->map(function($plan) {
                    $endDate = $plan->withdrawal_date;
                    $daysRemaining = $endDate ? Carbon::now()->diffInDays(Carbon::parse($endDate), false) : 0;

                    return [
                        'id' => $plan->id,
                        'name' => $plan->name,
                        'type' => $plan->type,
                        'current_amount' => (float) $plan->current_amount,
                        'target_amount' => (float) $plan->target_amount,
                        'contribution_amount' => (float) $plan->contribution_amount,
                        'progress_percentage' => $plan->target_amount > 0
                            ? round(($plan->current_amount / $plan->target_amount) * 100, 2)
                            : 0,
                        'frequency' => $plan->frequency,
                        'withdrawal_date' => $endDate,
                        'unlock_date' => $plan->unlock_date,
                        'days_remaining' => max(0, (int) $daysRemaining),
                    ];
                });

            // 6. GÉNÉRER DES NOTIFICATIONS pour les retards et rappels
            // Isolé dans son propre try-catch : une erreur de notif ne doit pas
            // faire planter la réponse dashboard (non-bloquant).
            try {
                $this->generateNotifications($userId, $nextContribution, $lateContributions, $upcomingWithdrawals);
            } catch (\Exception $notifError) {
                \Illuminate\Support\Facades\Log::warning('generateNotifications failed (non-blocking)', [
                    'user_id' => $userId,
                    'error'   => $notifError->getMessage(),
                ]);
            }

            return response()->json([
                'success' => true,
                'data' => [
                    'statistics' => [
                        'total_saved' => (float) $totalSaved,
                        'active_plans' => $activePlans,
                    ],
                    'next_contribution' => $nextContribution,
                    'upcoming_withdrawals' => $upcomingWithdrawals,
                    'late_contributions' => $lateContributions,
                    'active_plans' => $plans,
                ]
            ], 200);
        } catch (\Exception $e) {
            \Illuminate\Support\Facades\Log::error('Dashboard loading error', [
                'user_id' => $userId,
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString(),
            ]);

            return response()->json([
                'success' => true,
                'data' => [
                    'statistics' => ['total_saved' => 0, 'active_plans' => 0],
                    'next_contribution' => null,
                    'upcoming_withdrawals' => [],
                    'late_contributions' => [],
                    'active_plans' => [],
                ]
            ], 200);
        }
    }
    
    /**
     * Récupérer la prochaine cotisation attendue
     */
    private function getNextContribution($userId)
    {
        // ✅ Utiliser le modèle Eloquent avec eager loading
        $nextSchedule = ContributionSchedule::whereHas('plan', function($query) use ($userId) {
                $query->where('user_id', $userId)
                      ->where('status', 'active');
            })
            ->with('plan:id,name,contribution_amount')
            ->where('is_completed', false)
            ->where('is_excluded', false)
            ->whereDate('expected_date', '>=', Carbon::now()->startOfDay())
            ->orderBy('expected_date', 'asc')
            ->first();

        if (!$nextSchedule) {
            return null;
        }

        $expectedDate = Carbon::parse($nextSchedule->expected_date);
        $daysUntil = (int) Carbon::now()->startOfDay()->diffInDays($expectedDate, false);

        return [
            'plan_id' => $nextSchedule->plan->id,
            'plan_name' => $nextSchedule->plan->name,
            'amount' => (float) $nextSchedule->plan->contribution_amount,
            'expected_date' => $expectedDate->format('Y-m-d'),
            'expected_date_formatted' => $expectedDate->format('d/m/Y'),
            'days_until' => $daysUntil,
            'is_today' => $daysUntil === 0,
            'is_overdue' => $daysUntil < 0,
        ];
    }
    
    /**
     * Récupérer les prochains retraits possibles
     */
    private function getUpcomingWithdrawals($userId)
    {
        $plans = Plan::where('user_id', $userId)
            ->where('status', 'active')
            ->whereNotNull('unlock_date')
            ->get()
            ->map(function($plan) {
                $unlockDate = Carbon::parse($plan->unlock_date);
                $daysUntil = (int) Carbon::now()->startOfDay()->diffInDays($unlockDate, false);
                
                return [
                    'plan_id' => $plan->id,
                    'plan_name' => $plan->name,
                    'amount_available' => (float) $plan->current_amount,
                    'unlock_date' => $unlockDate->format('Y-m-d'),
                    'unlock_date_formatted' => $unlockDate->format('d/m/Y'),
                    'days_until' => $daysUntil,
                    'is_unlocked' => $daysUntil <= 0,
                ];
            })
            ->filter(function($item) {
                return $item['days_until'] <= 30;
            })
            ->sortBy('days_until')
            ->values();
        
        return $plans;
    }
    
    /**
     * Récupérer les cotisations en retard (selon heure + tolérance)
     */
    private function getLateContributions($userId)
    {
        // Récupérer les cotisations en retard :
        // expected_date < aujourd'hui (date passée, non complétée, non masquée)
        $lateSchedules = ContributionSchedule::whereHas('plan', function($query) use ($userId) {
                $query->where('user_id', $userId)
                      ->where('status', 'active');
            })
            ->with('plan:id,name,contribution_amount,alert_tolerance_minutes')
            ->where('is_completed', false)
            ->where('is_excluded', false)
            ->where('user_dismissed_alert', false)
            ->whereDate('expected_date', '<', Carbon::now()->startOfDay())
            ->orderBy('expected_date', 'asc')
            ->get()
            ->map(function($schedule) {
                // expected_date est casté en Carbon via le modèle
                $expectedDate = $schedule->expected_date instanceof Carbon
                    ? $schedule->expected_date->startOfDay()
                    : Carbon::parse($schedule->expected_date)->startOfDay();

                $expectedTime = $schedule->expected_time ?? '08:00';

                // Construire le datetime complet
                $timeParts = explode(':', $expectedTime);
                $expectedDatetime = $expectedDate->copy()
                    ->setHour((int) ($timeParts[0] ?? 8))
                    ->setMinute((int) ($timeParts[1] ?? 0));

                $now = Carbon::now();
                $minutesLate = (int) $expectedDatetime->diffInMinutes($now, false);
                $daysLate = (int) floor($minutesLate / 1440);

                return [
                    'schedule_id' => $schedule->id,
                    'plan_id' => $schedule->plan->id,
                    'plan_name' => $schedule->plan->name,
                    'amount' => (float) $schedule->plan->contribution_amount,
                    'expected_date' => $expectedDate->format('Y-m-d'),
                    'expected_time' => $expectedDatetime->format('H:i'),
                    'expected_date_formatted' => $expectedDatetime->format('d/m/Y à H:i'),
                    'days_late' => max(0, $daysLate),
                    'minutes_late' => max(0, $minutesLate),
                ];
            });

        return $lateSchedules;
    }
    
    /**
     * Générer des notifications automatiques pour l'icône de cloche
     * Crée des enregistrements dans la table notifications si nécessaire
     */
    private function generateNotifications($userId, $nextContribution, $lateContributions, $upcomingWithdrawals)
    {
        $today = Carbon::now()->format('Y-m-d');
        
        // Notification : cotisations en retard
        if ($lateContributions && count($lateContributions) > 0) {
            $count = count($lateContributions);
            // Vérifier si une notification de retard existe déjà pour aujourd'hui
            $existingLate = Notification::where('user_id', $userId)
                ->where('type', 'warning')
                ->whereDate('created_at', $today)
                ->where('title', 'like', '%retard%')
                ->first();
            
            if (!$existingLate) {
                Notification::create([
                    'user_id' => $userId,
                    'type' => 'warning',
                    'title' => "⚠️ {$count} cotisation(s) en retard",
                    'message' => "Vous avez {$count} cotisation(s) en retard. Rendez-vous sur Dépôts pour régulariser.",
                    'is_read' => false,
                    'data' => ['actionUrl' => '/deposits', 'count' => $count],
                ]);
            }
        }
        
        // Notification : cotisation aujourd'hui
        if ($nextContribution && $nextContribution['is_today']) {
            $existingToday = Notification::where('user_id', $userId)
                ->where('type', 'info')
                ->whereDate('created_at', $today)
                ->where('title', 'like', '%aujourd%')
                ->first();
            
            if (!$existingToday) {
                $amount = number_format($nextContribution['amount'], 0, ',', ' ');
                Notification::create([
                    'user_id' => $userId,
                    'type' => 'info',
                    'title' => "📅 Cotisation aujourd'hui",
                    'message' => "{$amount} F attendus pour \"{$nextContribution['plan_name']}\"",
                    'is_read' => false,
                    'data' => [
                        'actionUrl' => '/deposits',
                        'plan_id' => $nextContribution['plan_id'],
                    ],
                ]);
            }
        }
        
        // Notification : retrait disponible
        if ($upcomingWithdrawals) {
            $unlocked = collect($upcomingWithdrawals)->filter(fn($w) => $w['is_unlocked'] ?? false);
            
            if ($unlocked->count() > 0) {
                $existingWithdrawal = Notification::where('user_id', $userId)
                    ->where('type', 'success')
                    ->whereDate('created_at', $today)
                    ->where('title', 'like', '%retrait%')
                    ->first();
                
                if (!$existingWithdrawal) {
                    $count = $unlocked->count();
                    Notification::create([
                        'user_id' => $userId,
                        'type' => 'success',
                        'title' => "🎉 {$count} retrait(s) disponible(s)",
                        'message' => "Vous pouvez effectuer un retrait sur {$count} plan(s).",
                        'is_read' => false,
                        'data' => ['actionUrl' => '/withdrawal'],
                    ]);
                }
            }
        }
    }

    /**
     * Masquer l'alerte pour une cotisation en retard
     * POST /api/contribution-schedules/{id}/dismiss-alert
     */
    public function dismissAlert(Request $request, $id)
    {
        $schedule = ContributionSchedule::findOrFail($id);

        // Vérifier que le schedule appartient bien à l'utilisateur connecté
        if ($schedule->plan->user_id !== auth()->id()) {
            return response()->json([
                'success' => false,
                'message' => 'Accès non autorisé'
            ], 403);
        }

        // Marquer l'alerte comme masquée
        $schedule->update([
            'user_dismissed_alert' => true,
            'alert_triggered_at' => $schedule->alert_triggered_at ?? Carbon::now(),
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Alerte masquée avec succès'
        ], 200);
    }

    /**
     * Masquer toutes les alertes de cotisations en retard
     * POST /api/contribution-schedules/dismiss-all
     */
    public function dismissAllAlerts(Request $request)
    {
        $userId = auth()->id();

        $updated = ContributionSchedule::whereHas('plan', function($query) use ($userId) {
                $query->where('user_id', $userId)
                      ->where('status', 'active');
            })
            ->where('is_completed', false)
            ->where('is_excluded', false)
            ->where('user_dismissed_alert', false)
            ->whereDate('expected_date', '<', Carbon::now()->startOfDay())
            ->update([
                'user_dismissed_alert' => true,
                'alert_triggered_at' => Carbon::now(),
            ]);

        return response()->json([
            'success' => true,
            'message' => "{$updated} alerte(s) masquée(s)",
            'dismissed_count' => $updated,
        ], 200);
    }
}
