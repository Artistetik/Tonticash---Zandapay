<?php

namespace App\Services;

use App\Models\Plan;
use App\Models\ContributionSchedule;
use App\Models\Transaction;
use App\Models\Wallet;
use App\Models\Notification;
use App\Models\AuditLog;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class CotisationService
{
    public function __construct(private WalletService $walletService) {}

    // ─────────────────────────────────────────────
    // BUSINESS RULES CONSTANTS
    // ─────────────────────────────────────────────

    /** Montants min/max par frequence (en FCFA) */
    const AMOUNT_RULES = [
        'daily'   => ['min' => 500,    'max' => 50000],
        'weekly'  => ['min' => 5000,   'max' => 500000],
        'monthly' => ['min' => 10000,  'max' => 1000000],
    ];

    /** Durees min/max par frequence */
    const DURATION_RULES = [
        'daily'   => ['min' => 14,  'max' => 365, 'unit' => 'days'],
        'weekly'  => ['min' => 4,   'max' => 52,  'unit' => 'weeks'],
        'monthly' => ['min' => 3,   'max' => 24,  'unit' => 'months'],
    ];

    /** Tolerance de retard avant gel (en jours) */
    const TOLERANCE_DAYS = [
        'daily'   => 1,
        'weekly'  => 3,
        'monthly' => 7,
    ];

    /** Delai de penalite apres resiliation/abandon (en jours) */
    const PENALTY_DELAYS = [
        'daily'   => 2,
        'weekly'  => 5,
        'monthly' => 10,
    ];

    /** Nombre maximum de cotisations actives simultanees */
    const MAX_ACTIVE_COTISATIONS = 3;

    /** Heure de deblocage par defaut */
    const DEFAULT_RELEASE_TIME = '08:00';

    // ─────────────────────────────────────────────
    // PLAN CREATION
    // ─────────────────────────────────────────────

    /**
     * Validate all business rules for cotisation creation.
     *
     * @throws ValidationException
     */
    public function validateCreation(array $data, int $userId): array
    {
        $frequency = $data['frequency'];

        // 1. Verify active plan count limit
        $activeCount = Plan::where('user_id', $userId)
            ->individual()
            ->whereIn('status', ['pending', 'active', 'frozen'])
            ->count();

        if ($activeCount >= self::MAX_ACTIVE_COTISATIONS) {
            throw ValidationException::withMessages([
                'plan' => ["Vous avez deja {$activeCount} cotisations actives. Maximum autorise : " . self::MAX_ACTIVE_COTISATIONS],
            ]);
        }

        // 2. Validate amount within frequency range
        $amountRules = self::AMOUNT_RULES[$frequency];
        $amount = $data['contribution_amount'];

        if ($amount < $amountRules['min'] || $amount > $amountRules['max']) {
            $freqLabel = $this->frequencyLabel($frequency);
            throw ValidationException::withMessages([
                'contribution_amount' => [
                    "Pour une cotisation {$freqLabel}, le montant doit etre entre "
                    . number_format($amountRules['min'], 0, ',', ' ') . " et "
                    . number_format($amountRules['max'], 0, ',', ' ') . " FCFA."
                ],
            ]);
        }

        // 3. Validate duration within frequency range
        $startDate = Carbon::parse($data['start_date'] ?? now())->startOfDay();
        $endDate = Carbon::parse($data['withdrawal_date'])->endOfDay();
        $durationRules = self::DURATION_RULES[$frequency];

        $this->validateDuration($startDate, $endDate, $frequency, $durationRules);

        return $data;
    }

    /**
     * Create a cotisation plan with schedule and first contribution.
     */
    public function createPlan(array $data, \App\Models\User $user): Plan
    {
        return DB::transaction(function () use ($data, $user) {
            $timezone = 'Africa/Porto-Novo';
            $today = Carbon::now($timezone)->startOfDay();

            // Use client-provided start_date, fallback to today
            $startDate = !empty($data['start_date'])
                ? Carbon::parse($data['start_date'], $timezone)->startOfDay()
                : $today->copy();

            $endDate = Carbon::parse($data['withdrawal_date'], $timezone)->startOfDay();

            // Validation: start_date must be today or in the future
            if ($startDate->lt($today)) {
                throw ValidationException::withMessages([
                    'start_date' => ['La date de debut ne peut pas etre dans le passe.'],
                ]);
            }

            // Validation: date_fin must be strictly after date_debut
            if ($endDate->lte($startDate)) {
                throw ValidationException::withMessages([
                    'withdrawal_date' => ['La date de fin doit etre strictement posterieure a la date de debut.'],
                ]);
            }

            $durationDays = $startDate->diffInDays($endDate) + 1; // inclusive
            $unlockDate = $endDate->copy()->addDay()->startOfDay();
            $frequency = $data['frequency'];
            $weekendMode = $data['weekend_mode'] ?? '7j7';

            // Calculate contribution schedule
            $schedule = $this->calculateSchedule(
                $startDate,
                $endDate,
                $frequency,
                $weekendMode,
                $data['contribution_day_of_week'] ?? null,
                $data['contribution_day_of_month'] ?? null
            );

            $expectedContributions = count($schedule);

            if ($expectedContributions < 2) {
                throw ValidationException::withMessages([
                    'withdrawal_date' => ['La duree choisie ne genere pas assez de cotisations (minimum 2).'],
                ]);
            }

            $targetAmount = $data['contribution_amount'] * $expectedContributions;
            $contributionTime = $data['contribution_time'] ?? self::DEFAULT_RELEASE_TIME;

            // Derive include_saturdays/include_sundays from weekend_mode for backward compat
            $includeSaturdays = in_array($weekendMode, ['7j7', 'lun_sam']);
            $includeSundays = $weekendMode === '7j7';

            // Create the plan
            $plan = $user->plans()->create([
                'name' => $data['name'],
                'objective' => $data['objective'] ?? null,
                'contribution_amount' => $data['contribution_amount'],
                'target_amount' => $targetAmount,
                'current_amount' => 0,
                'frequency' => $frequency,
                'contribution_time' => $contributionTime,
                'contribution_day_of_week' => $data['contribution_day_of_week'] ?? null,
                'contribution_day_of_month' => $data['contribution_day_of_month'] ?? null,
                'alert_tolerance_minutes' => 15,
                'type' => 'individual',
                'status' => 'pending',
                'start_date' => $startDate,
                'withdrawal_date' => $endDate,
                'unlock_date' => $unlockDate,
                'include_saturdays' => $includeSaturdays,
                'include_sundays' => $includeSundays,
                'weekend_mode' => $weekendMode,
                'duration_days' => $durationDays,
                'timezone_used' => $timezone,
                'expected_contributions' => $expectedContributions,
                'actual_contributions' => 0,
                'duration_type' => $this->deriveDurationType($startDate, $endDate),
                'minimum_contributions_required' => $expectedContributions,
                'release_time' => $data['release_time'] ?? self::DEFAULT_RELEASE_TIME,
            ]);

            // Create contribution schedule entries
            foreach ($schedule as $dateInfo) {
                ContributionSchedule::create([
                    'plan_id' => $plan->id,
                    'expected_date' => $dateInfo['date'],
                    'expected_time' => $contributionTime,
                    'is_weekend' => $dateInfo['is_weekend'],
                    'is_excluded' => false,
                    'is_completed' => false,
                ]);
            }

            // Add creator as member
            $plan->members()->create([
                'user_id' => $user->id,
                'phone' => $user->phone,
                'status' => 'joined',
                'role' => 'admin',
                'number_of_hands' => 1,
                'joined_at' => now(),
            ]);

            Log::info('Cotisation creee (pending - en attente du premier paiement)', [
                'plan_id' => $plan->id,
                'user_id' => $user->id,
                'frequency' => $frequency,
                'expected_contributions' => $expectedContributions,
                'target_amount' => $targetAmount,
            ]);

            return $plan->fresh(['members', 'contributionSchedule']);
        });
    }

    // ─────────────────────────────────────────────
    // SCHEDULE CALCULATION
    // ─────────────────────────────────────────────

    /**
     * Calculate contribution dates for a cotisation plan.
     */
    public function calculateSchedule(
        Carbon $startDate,
        Carbon $endDate,
        string $frequency,
        string $weekendMode = '7j7',
        ?int $dayOfWeek = null,
        ?int $dayOfMonth = null
    ): array {
        $dates = [];
        $current = $startDate->copy()->startOfDay();
        $end = $endDate->copy()->startOfDay();

        // For weekly plans, advance to the first occurrence of the chosen day
        if ($frequency === 'weekly' && $dayOfWeek !== null) {
            // dayOfWeek: 1=Monday...7=Sunday → Carbon: 1=Monday...7=Sunday
            $carbonDay = $dayOfWeek; // Already 1-7 ISO format
            while ($current->dayOfWeekIso !== $carbonDay && $current->lte($end)) {
                $current->addDay();
            }
        }

        // For monthly plans, set to the chosen day of the month
        if ($frequency === 'monthly' && $dayOfMonth !== null) {
            $current = $this->adjustMonthlyDate($current, $dayOfMonth);
            // If the adjusted date is before startDate, move to next month
            if ($current->lt($startDate)) {
                $current->addMonthNoOverflow(); // évite de sauter les mois courts (ex: jan 31 → fév 28)
                $current = $this->adjustMonthlyDate($current, $dayOfMonth);
            }
        }

        while ($current->lte($end)) {
            $shouldInclude = true;
            $dayOfWeekNum = $current->dayOfWeek; // 0=Sunday, 6=Saturday
            $isWeekend = ($dayOfWeekNum === 0 || $dayOfWeekNum === 6);

            // Weekend filtering (only for daily plans)
            if ($frequency === 'daily') {
                switch ($weekendMode) {
                    case 'lun_ven': // Monday-Friday only
                        if ($isWeekend) $shouldInclude = false;
                        break;
                    case 'lun_sam': // Monday-Saturday (skip Sunday only)
                        if ($dayOfWeekNum === 0) $shouldInclude = false;
                        break;
                    case '7j7': // All days
                    default:
                        break;
                }
            }

            if ($shouldInclude) {
                $dates[] = [
                    'date' => $current->format('Y-m-d'),
                    'is_weekend' => $isWeekend,
                ];
            }

            // Advance to next date based on frequency
            switch ($frequency) {
                case 'daily':
                    $current->addDay();
                    break;
                case 'weekly':
                    $current->addWeek();
                    break;
                case 'monthly':
                    $current->addMonthNoOverflow(); // évite de sauter les mois courts (ex: jan 31 → fév 28)
                    if ($dayOfMonth !== null) {
                        $current = $this->adjustMonthlyDate($current, $dayOfMonth);
                    }
                    break;
            }
        }

        return $dates;
    }

    // ─────────────────────────────────────────────
    // FREEZE / UNFREEZE SYSTEM
    // ─────────────────────────────────────────────

    /**
     * Check all active individual plans for overdue contributions and freeze if needed.
     * Called by scheduled artisan command.
     */
    public function checkAndFreezeOverduePlans(): int
    {
        $frozenCount = 0;
        $now = Carbon::now()->startOfDay();

        Plan::individual()
            ->where('status', 'active')
            ->with(['contributionSchedules' => fn($q) => $q
                ->where('is_completed', false)
                ->where('is_excluded', false)
                ->orderBy('expected_date', 'asc')
            ])
            ->chunk(100, function ($activePlans) use (&$frozenCount, $now) {
                foreach ($activePlans as $plan) {
                    $toleranceDays = self::TOLERANCE_DAYS[$plan->frequency] ?? 1;
                    $pendingSchedules = $plan->contributionSchedules;

                    // Find the oldest unpaid contribution that has exceeded tolerance (in-memory)
                    $overdueContribution = $pendingSchedules
                        ->where('expected_date', '<', $now->copy()->subDays($toleranceDays))
                        ->first();

                    if (!$overdueContribution) {
                        continue;
                    }

                    // Count all missed contributions (in-memory)
                    $missedCount = $pendingSchedules
                        ->where('expected_date', '<', $now->toDateTimeString())
                        ->count();

                    DB::transaction(function () use ($plan, $missedCount) {
                        $plan->update([
                            'status' => 'frozen',
                            'frozen_at' => now(),
                            'frozen_reason' => 'tolerance_expired',
                            'missed_contributions_count' => $missedCount,
                        ]);

                        // Notify the user
                        $arrearsAmount = number_format($missedCount * $plan->contribution_amount, 0, ',', ' ');
                        Notification::create([
                            'user_id' => $plan->user_id,
                            'type' => 'warning',
                            'title' => 'Plan gele - Cotisations en retard',
                            'message' => "Votre plan \"{$plan->name}\" a ete gele suite a {$missedCount} cotisation(s) non payee(s). "
                                . "Montant des arrieres : {$arrearsAmount} FCFA. "
                                . "Souhaitez-vous continuer ou abandonner ce plan ?",
                            'is_read' => false,
                            'data' => [
                                'actionUrl' => "/plans/{$plan->id}",
                                'plan_id' => $plan->id,
                                'action_required' => 'freeze_response',
                                'missed_count' => $missedCount,
                                'arrears_amount' => $missedCount * $plan->contribution_amount,
                            ],
                        ]);
                    });

                    $frozenCount++;
                    Log::info('Plan gele', [
                        'plan_id' => $plan->id,
                        'missed_contributions' => $missedCount,
                    ]);
                }
            });

        return $frozenCount;
    }

    /**
     * Reprend un plan gelé après confirmation du paiement des arriérés via FedaPay.
     * Appelé depuis le webhook FedaPay — le lock() et current_amount ont déjà été faits.
     */
    public function resumeAfterArrearsPayment(Plan $plan): void
    {
        if ($plan->status !== 'frozen') {
            return;
        }

        $missedCount = $plan->missed_contributions_count;

        // Marquer toutes les cotisations manquées comme réglées
        $missedSchedules = ContributionSchedule::where('plan_id', $plan->id)
            ->where('is_completed', false)
            ->where('is_excluded', false)
            ->where('expected_date', '<', now()->startOfDay())
            ->orderBy('expected_date', 'asc')
            ->limit($missedCount)
            ->get();

        foreach ($missedSchedules as $schedule) {
            $schedule->update(['is_completed' => true]);
        }

        $plan->increment('actual_contributions', $missedCount);
        $plan->update([
            'status'                     => 'active',
            'frozen_at'                  => null,
            'frozen_reason'              => null,
            'missed_contributions_count' => 0,
        ]);

        // Vérifier si le plan est maintenant terminé (fresh pour avoir current_amount à jour)
        $freshAmount = (int) $plan->fresh()->current_amount;
        if ($freshAmount >= (int) $plan->target_amount) {
            $plan->update(['status' => 'completed']);
        }

        $arrearsFormatted = number_format($missedCount * $plan->contribution_amount, 0, ',', ' ');
        Notification::create([
            'user_id' => $plan->user_id,
            'type'    => 'success',
            'title'   => 'Plan repris avec succès',
            'message' => "Votre plan \"{$plan->name}\" a été repris. Les arriérés de {$arrearsFormatted} FCFA ont été réglés via FedaPay.",
            'is_read' => false,
            'data'    => ['actionUrl' => "/plans/{$plan->id}", 'plan_id' => $plan->id],
        ]);

        AuditLog::create([
            'user_id'     => $plan->user_id,
            'action'      => 'cotisation_resumed_via_fedapay',
            'description' => "Plan \"{$plan->name}\" repris via FedaPay. {$missedCount} cotisation(s) en retard réglées.",
            'ip_address'  => request()->ip(),
        ]);

        Log::info('CotisationService::resumeAfterArrearsPayment - Plan repris', [
            'plan_id'     => $plan->id,
            'missed'      => $missedCount,
            'new_status'  => $plan->fresh()->status,
        ]);
    }

    /**
     * Handle user response to a frozen plan: continue or abandon.
     */
    public function handleFreezeResponse(Plan $plan, string $action, ?string $paymentMethod = null): array
    {
        if ($plan->status !== 'frozen') {
            throw new \Exception('Ce plan n\'est pas gele');
        }

        if ($action === 'continue') {
            return $this->handleContinuePlan($plan, $paymentMethod);
        }

        if ($action === 'abandon') {
            return $this->handleAbandonPlan($plan);
        }

        throw new \Exception('Action invalide. Utilisez "continue" ou "abandon".');
    }

    /**
     * Cancel a cotisation plan (early termination by user choice).
     */
    public function cancelPlan(Plan $plan): array
    {
        if (!in_array($plan->status, ['active', 'frozen'])) {
            throw new \Exception('Ce plan ne peut pas etre resilie (statut: ' . $plan->status . ')');
        }

        if ($plan->type !== 'individual') {
            throw new \Exception('Seules les cotisations individuelles peuvent etre resiliees');
        }

        $penaltyDays = self::PENALTY_DELAYS[$plan->frequency] ?? 2;
        $penaltyEndDate = now()->addDays($penaltyDays);

        return DB::transaction(function () use ($plan, $penaltyDays, $penaltyEndDate) {
            $plan->update([
                'status' => 'cancelled',
                'cancellation_requested_at' => now(),
                'penalty_end_date' => $penaltyEndDate,
            ]);

            // Notify user
            $penaltyEndFormatted = $penaltyEndDate->format('d/m/Y a H:i');
            $amountFormatted = number_format($plan->current_amount, 0, ',', ' ');

            Notification::create([
                'user_id' => $plan->user_id,
                'type' => 'info',
                'title' => 'Plan resilie',
                'message' => "Votre plan \"{$plan->name}\" a ete resilie. "
                    . "Vos fonds de {$amountFormatted} FCFA seront disponibles le {$penaltyEndFormatted}.",
                'is_read' => false,
                'data' => [
                    'actionUrl' => "/plans/{$plan->id}",
                    'plan_id' => $plan->id,
                    'penalty_end_date' => $penaltyEndDate->toIso8601String(),
                    'amount' => $plan->current_amount,
                ],
            ]);

            AuditLog::create([
                'user_id' => $plan->user_id,
                'action' => 'cotisation_cancelled',
                'description' => "Resiliation du plan \"{$plan->name}\". Fonds de {$plan->current_amount} FCFA disponibles le {$penaltyEndFormatted}.",
                'ip_address' => request()->ip(),
            ]);

            Log::info('Plan resilie', [
                'plan_id' => $plan->id,
                'penalty_end_date' => $penaltyEndDate,
            ]);

            return [
                'status' => 'cancelled',
                'penalty_end_date' => $penaltyEndFormatted,
                'penalty_delay_days' => $penaltyDays,
                'amount_to_release' => $plan->current_amount,
                'message' => "Plan resilie. Vos fonds seront disponibles le {$penaltyEndFormatted}.",
            ];
        });
    }

    /**
     * Release funds for cancelled plans whose penalty period has expired.
     * Called by scheduled artisan command.
     */
    public function releasePenaltyFunds(): int
    {
        $releasedCount = 0;

        Plan::individual()
            ->where('status', 'cancelled')
            ->whereNotNull('penalty_end_date')
            ->where('penalty_end_date', '<=', now())
            ->where('current_amount', '>', 0)
            ->with('user')
            ->chunk(100, function ($plans) use (&$releasedCount) {
                foreach ($plans as $plan) {
                    try {
                        $amount = (int) $plan->current_amount;
                        $user   = $plan->user;

                        $this->walletService->release(
                            $user,
                            $plan->id,
                            $amount,
                            "Déblocage après pénalité expirée — plan \"{$plan->name}\""
                        );

                        $plan->update(['current_amount' => 0]);

                        $amountFormatted = number_format($amount, 0, ',', ' ');
                        Notification::create([
                            'user_id'  => $plan->user_id,
                            'type'     => 'success',
                            'title'    => 'Fonds débloqués',
                            'message'  => "Les fonds de {$amountFormatted} FCFA de votre plan \"{$plan->name}\" sont maintenant disponibles dans votre portefeuille.",
                            'is_read'  => false,
                            'data'     => [
                                'actionUrl' => '/wallet',
                                'plan_id'   => $plan->id,
                                'amount'    => $amount,
                            ],
                        ]);

                        $releasedCount++;
                        Log::info('CotisationService::releasePenaltyFunds - Fonds débloqués', [
                            'plan_id' => $plan->id,
                            'amount'  => $amount,
                        ]);

                    } catch (\Exception $e) {
                        Log::error('CotisationService::releasePenaltyFunds - Erreur', [
                            'plan_id' => $plan->id,
                            'error'   => $e->getMessage(),
                        ]);
                    }
                }
            });

        return $releasedCount;
    }

    /**
     * Automatically release funds for active plans that have reached their withdrawal_date.
     * Called by scheduled artisan command.
     */
    public function releaseMaturedPlans(): int
    {
        $releasedCount = 0;

        Plan::individual()
            ->where('status', 'active')
            ->where('withdrawal_date', '<=', now())
            ->where('current_amount', '>', 0)
            ->with('user')
            ->chunk(100, function ($plans) use (&$releasedCount) {
                foreach ($plans as $plan) {
                    try {
                        $amount = (int) $plan->current_amount;
                        $user   = $plan->user;

                        $this->walletService->release(
                            $user,
                            $plan->id,
                            $amount,
                            "Déblocage automatique — plan \"{$plan->name}\" arrivé à échéance"
                        );

                        $plan->update([
                            'current_amount' => 0,
                            'status'         => 'completed',
                        ]);

                        $amountFormatted = number_format($amount, 0, ',', ' ');
                        Notification::create([
                            'user_id' => $plan->user_id,
                            'type'    => 'success',
                            'title'   => 'Plan arrivé à échéance',
                            'message' => "Votre plan \"{$plan->name}\" est arrivé à échéance. {$amountFormatted} FCFA ont été versés dans votre portefeuille.",
                            'is_read' => false,
                            'data'    => [
                                'actionUrl' => '/wallet',
                                'plan_id'   => $plan->id,
                                'amount'    => $amount,
                            ],
                        ]);

                        $releasedCount++;
                        Log::info('CotisationService::releaseMaturedPlans - Fonds versés', [
                            'plan_id' => $plan->id,
                            'amount'  => $amount,
                        ]);

                    } catch (\Exception $e) {
                        Log::error('CotisationService::releaseMaturedPlans - Erreur', [
                            'plan_id' => $plan->id,
                            'error'   => $e->getMessage(),
                        ]);
                    }
                }
            });

        return $releasedCount;
    }

    // ─────────────────────────────────────────────
    // PLAN ACTIVATION & CLEANUP
    // ─────────────────────────────────────────────

    /**
     * Activate a pending plan after first payment is confirmed via FedaPay.
     */
    public function activatePlan(Plan $plan): void
    {
        if ($plan->status !== 'pending') {
            return;
        }

        $plan->update(['status' => 'active']);

        // Mark the first schedule entry as completed
        $firstSchedule = ContributionSchedule::where('plan_id', $plan->id)
            ->orderBy('expected_date', 'asc')
            ->first();

        if ($firstSchedule && !$firstSchedule->is_completed) {
            $firstSchedule->update(['is_completed' => true]);
        }

        // Update plan counters
        $plan->increment('actual_contributions');

        Notification::create([
            'user_id' => $plan->user_id,
            'type' => 'success',
            'title' => 'Plan active',
            'message' => "Votre plan \"{$plan->name}\" est maintenant actif. Premiere cotisation confirmee !",
            'is_read' => false,
            'data' => [
                'actionUrl' => "/plans/{$plan->id}",
                'plan_id' => $plan->id,
            ],
        ]);

        Log::info('Plan active apres premier paiement', ['plan_id' => $plan->id]);
    }

    /**
     * Delete plans stuck in 'pending' status.
     *
     * - Cotisations individuelles : supprimées après 48h (ne devraient pas rester en pending)
     * - Tontines (group) : supprimées après 7 jours UNIQUEMENT si aucun invité
     *   n'a été ajouté (seul le créateur est membre). Une tontine en cours de
     *   configuration avec des invités ne doit jamais être supprimée automatiquement.
     */
    public function cleanupStalePendingPlans(): int
    {
        $count = 0;

        // 1. Cotisations individuelles en pending depuis plus de 48h
        $cutoff48h = Carbon::now()->subHours(48);
        Plan::where('status', 'pending')
            ->where('type', 'individual')
            ->where('created_at', '<', $cutoff48h)
            ->chunk(100, function ($stalePlans) use (&$count) {
                foreach ($stalePlans as $plan) {
                    ContributionSchedule::where('plan_id', $plan->id)->delete();
                    $plan->members()->delete();
                    $plan->delete();
                    $count++;
                    Log::info('Cotisation pending supprimee (48h)', ['plan_id' => $plan->id]);
                }
            });

        // 2. Tontines en pending depuis plus de 7 jours sans aucun invité
        //    (seul le créateur/admin est membre — aucune invitation envoyée)
        $cutoff7d = Carbon::now()->subDays(7);
        Plan::where('status', 'pending')
            ->where('type', 'group')
            ->where('created_at', '<', $cutoff7d)
            ->chunk(100, function ($stalePlans) use (&$count) {
                foreach ($stalePlans as $plan) {
                    // Ne supprimer que si aucun invité (un seul membre = le créateur)
                    $memberCount = $plan->members()->count();
                    if ($memberCount <= 1) {
                        $plan->members()->delete();
                        $plan->delete();
                        $count++;
                        Log::info('Tontine pending supprimee (7j sans invités)', ['plan_id' => $plan->id]);
                    }
                }
            });

        return $count;
    }

    // ─────────────────────────────────────────────
    // MILESTONE NOTIFICATIONS
    // ─────────────────────────────────────────────

    /**
     * Check for milestone notifications (25%, 50%, 75%, mid-plan, day before end).
     * Called by scheduled artisan command.
     */
    public function checkMilestoneNotifications(): void
    {
        $today = Carbon::now()->startOfDay();

        Plan::individual()
            ->where('status', 'active')
            ->chunk(100, function ($plans) use ($today) {
                foreach ($plans as $plan) {
                    // Mid-plan notification
                    if ($plan->start_date && $plan->withdrawal_date) {
                        $midDate = $plan->start_date->copy()->addDays(
                            (int) ($plan->start_date->diffInDays($plan->withdrawal_date) / 2)
                        );
                        if ($today->isSameDay($midDate)) {
                            $this->createMilestoneNotification(
                                $plan,
                                'Mi-parcours atteint !',
                                "Vous etes a mi-chemin de votre plan \"{$plan->name}\". Continuez comme ca !"
                            );
                        }
                    }

                    // Day before end notification
                    if ($plan->withdrawal_date && $today->isSameDay($plan->withdrawal_date->copy()->subDay())) {
                        $amountFormatted = number_format($plan->current_amount, 0, ',', ' ');
                        $releaseTime = $plan->release_time ?? self::DEFAULT_RELEASE_TIME;
                        $this->createMilestoneNotification(
                            $plan,
                            'Votre plan arrive a terme demain !',
                            "Votre plan \"{$plan->name}\" se termine demain. Vos fonds de {$amountFormatted} FCFA seront disponibles a {$releaseTime}."
                        );
                    }

                    // Progress milestones (25%, 50%, 75%, 100%)
                    if ($plan->expected_contributions > 0 && $plan->actual_contributions > 0) {
                        $percentage = ($plan->actual_contributions / $plan->expected_contributions) * 100;
                        $milestones = [25, 50, 75, 100];

                        foreach ($milestones as $milestone) {
                            $prevPercentage = (($plan->actual_contributions - 1) / $plan->expected_contributions) * 100;
                            if ($prevPercentage < $milestone && $percentage >= $milestone) {
                                $this->createMilestoneNotification(
                                    $plan,
                                    "Bravo ! {$milestone}% atteint",
                                    "Vous avez complete {$plan->actual_contributions}/{$plan->expected_contributions} cotisations de votre plan \"{$plan->name}\"."
                                );
                            }
                        }
                    }
                }
            });
    }

    // ─────────────────────────────────────────────
    // PRIVATE HELPERS
    // ─────────────────────────────────────────────

    /**
     * Handle "continue" response: user pays arrears, plan resumes.
     */
    private function handleContinuePlan(Plan $plan, ?string $paymentMethod): array
    {
        if (!$paymentMethod) {
            throw new \Exception('Le moyen de paiement est requis pour continuer');
        }

        $missedCount = $plan->missed_contributions_count;
        $arrearsAmount = $plan->arrearsAmount();
        $user = $plan->user;

        return DB::transaction(function () use ($plan, $user, $paymentMethod, $missedCount, $arrearsAmount) {
            // Prélever les arriérés depuis le solde disponible (available → locked)
            // walletService->lock() vérifie le solde et utilise lockForUpdate pour éviter les races conditions
            $lockTransaction = $this->walletService->lock(
                $user,
                $plan->id,
                $arrearsAmount,
                "Règlement arriérés plan \"{$plan->name}\""
            );

            // Marquer les cotisations manquées comme réglées (liées à la transaction de verrouillage)
            // On n'en crée pas de nouvelles pour ne pas gonfler les statistiques de dépôts
            $missedSchedules = ContributionSchedule::where('plan_id', $plan->id)
                ->where('is_completed', false)
                ->where('is_excluded', false)
                ->where('expected_date', '<', now()->startOfDay())
                ->orderBy('expected_date', 'asc')
                ->limit($missedCount)
                ->get();

            foreach ($missedSchedules as $schedule) {
                $schedule->update([
                    'is_completed'   => true,
                    'transaction_id' => $lockTransaction->id,
                ]);
            }

            // Update plan
            $plan->increment('actual_contributions', $missedCount);
            $plan->increment('current_amount', $arrearsAmount);
            $plan->update([
                'status' => 'active',
                'frozen_at' => null,
                'frozen_reason' => null,
                'missed_contributions_count' => 0,
            ]);

            // Relire le plan depuis la DB pour avoir current_amount à jour
            // (increment() ne met pas à jour le modèle en mémoire)
            $freshAmount = (int) $plan->fresh()->current_amount;

            // Check if plan should be completed
            if ($freshAmount >= (int) $plan->target_amount) {
                $plan->update(['status' => 'completed']);
            }

            Notification::create([
                'user_id' => $user->id,
                'type' => 'success',
                'title' => 'Plan repris avec succes',
                'message' => "Votre plan \"{$plan->name}\" a ete repris. Les arrieres de "
                    . number_format($arrearsAmount, 0, ',', ' ') . " FCFA ont ete regles.",
                'is_read' => false,
                'data' => [
                    'actionUrl' => "/plans/{$plan->id}",
                    'plan_id' => $plan->id,
                ],
            ]);

            AuditLog::create([
                'user_id' => $user->id,
                'action' => 'cotisation_resumed',
                'description' => "Plan \"{$plan->name}\" repris. Arrieres de {$arrearsAmount} FCFA regles ({$missedCount} cotisations).",
                'ip_address' => request()->ip(),
            ]);

            return [
                'status' => 'resumed',
                'paid_arrears' => $arrearsAmount,
                'missed_count' => $missedCount,
                'new_plan_status' => $plan->fresh()->status,
                'message' => "Plan repris. {$missedCount} cotisation(s) en retard reglees.",
            ];
        });
    }

    /**
     * Handle "abandon" response: apply penalty delay and release funds later.
     */
    private function handleAbandonPlan(Plan $plan): array
    {
        $penaltyDays = self::PENALTY_DELAYS[$plan->frequency] ?? 2;
        $penaltyEndDate = now()->addDays($penaltyDays);

        return DB::transaction(function () use ($plan, $penaltyDays, $penaltyEndDate) {
            $plan->update([
                'status' => 'cancelled',
                'cancellation_requested_at' => now(),
                'penalty_end_date' => $penaltyEndDate,
                'frozen_at' => null,
                'frozen_reason' => null,
            ]);

            $penaltyEndFormatted = $penaltyEndDate->format('d/m/Y a H:i');
            $amountFormatted = number_format($plan->current_amount, 0, ',', ' ');

            Notification::create([
                'user_id' => $plan->user_id,
                'type' => 'info',
                'title' => 'Plan abandonne',
                'message' => "Votre plan \"{$plan->name}\" a ete abandonne. "
                    . "Vos fonds de {$amountFormatted} FCFA seront disponibles le {$penaltyEndFormatted}.",
                'is_read' => false,
                'data' => [
                    'actionUrl' => "/plans/{$plan->id}",
                    'plan_id' => $plan->id,
                    'penalty_end_date' => $penaltyEndDate->toIso8601String(),
                ],
            ]);

            AuditLog::create([
                'user_id' => $plan->user_id,
                'action' => 'cotisation_abandoned',
                'description' => "Plan \"{$plan->name}\" abandonne. Fonds de {$plan->current_amount} FCFA disponibles le {$penaltyEndFormatted}.",
                'ip_address' => request()->ip(),
            ]);

            return [
                'status' => 'cancelled',
                'penalty_end_date' => $penaltyEndFormatted,
                'penalty_delay_days' => $penaltyDays,
                'amount_to_release' => $plan->current_amount,
                'message' => "Plan abandonne. Vos fonds seront disponibles le {$penaltyEndFormatted}.",
            ];
        });
    }

    /**
     * Validate duration is within min/max range for the frequency.
     */
    private function validateDuration(Carbon $startDate, Carbon $endDate, string $frequency, array $rules): void
    {
        $diffDays = $startDate->diffInDays($endDate);

        switch ($rules['unit']) {
            case 'days':
                $value = $diffDays;
                $unitLabel = 'jours';
                break;
            case 'weeks':
                $value = (int) ($diffDays / 7);
                $unitLabel = 'semaines';
                break;
            case 'months':
                $value = $startDate->diffInMonths($endDate);
                $unitLabel = 'mois';
                break;
            default:
                return;
        }

        if ($value < $rules['min']) {
            $freqLabel = $this->frequencyLabel($frequency);
            throw ValidationException::withMessages([
                'withdrawal_date' => [
                    "Pour une cotisation {$freqLabel}, la duree minimum est de {$rules['min']} {$unitLabel}."
                ],
            ]);
        }

        if ($value > $rules['max']) {
            $freqLabel = $this->frequencyLabel($frequency);
            throw ValidationException::withMessages([
                'withdrawal_date' => [
                    "Pour une cotisation {$freqLabel}, la duree maximum est de {$rules['max']} {$unitLabel}."
                ],
            ]);
        }
    }

    /**
     * Adjust a date to the specified day of month, handling overflow.
     * If dayOfMonth is 31 and month has 30 days, returns the 30th.
     */
    private function adjustMonthlyDate(Carbon $date, int $dayOfMonth): Carbon
    {
        $actualDay = min($dayOfMonth, $date->daysInMonth);
        return $date->copy()->setDay($actualDay);
    }

    /**
     * Derive duration_type from the actual duration.
     */
    private function deriveDurationType(Carbon $startDate, Carbon $endDate): string
    {
        $days = $startDate->diffInDays($endDate);
        return $days <= 20 ? 'short' : 'standard';
    }

    /**
     * Get French label for a frequency.
     */
    private function frequencyLabel(string $frequency): string
    {
        return match ($frequency) {
            'daily' => 'quotidienne',
            'weekly' => 'hebdomadaire',
            'monthly' => 'mensuelle',
            default => $frequency,
        };
    }

    /**
     * Create a milestone notification (avoid duplicates per day).
     */
    private function createMilestoneNotification(Plan $plan, string $title, string $message): void
    {
        // Avoid duplicate notifications for the same plan on the same day
        $exists = Notification::where('user_id', $plan->user_id)
            ->where('title', $title)
            ->whereDate('created_at', today())
            ->whereJsonContains('data->plan_id', $plan->id)
            ->exists();

        if ($exists) {
            return;
        }

        Notification::create([
            'user_id' => $plan->user_id,
            'type' => 'info',
            'title' => $title,
            'message' => $message,
            'is_read' => false,
            'data' => [
                'actionUrl' => "/plans/{$plan->id}",
                'plan_id' => $plan->id,
            ],
        ]);
    }

    /**
     * Return the full configuration for the frontend.
     */
    public static function getPresets(): array
    {
        return [
            'amount_rules' => self::AMOUNT_RULES,
            'duration_rules' => self::DURATION_RULES,
            'tolerance_days' => self::TOLERANCE_DAYS,
            'penalty_delays' => self::PENALTY_DELAYS,
            'max_active_cotisations' => self::MAX_ACTIVE_COTISATIONS,
            'default_release_time' => self::DEFAULT_RELEASE_TIME,
            'weekend_modes' => [
                '7j7' => 'Tous les jours (7j/7)',
                'lun_sam' => 'Lundi a Samedi',
                'lun_ven' => 'Lundi a Vendredi',
            ],
        ];
    }
}
