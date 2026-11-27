<?php

namespace App\Services;

use App\Models\ContributionSchedule;
use App\Models\Plan;
use App\Models\PlanMember;
use App\Models\TontineContribution;
use App\Models\Transaction;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Support\Facades\App;

/**
 * AnalyticsService — Analyse comportementale des pratiques d'épargne.
 *
 * Calcule trois indicateurs clés :
 *  - punctuality_score  : % de cotisations payées à temps
 *  - reliability_rate   : cotisations réelles / cotisations attendues
 *  - tontine_score      : fiabilité dans les tontines collectives
 *
 * Un score global pondéré (40/40/20) synthétise le profil de l'épargnant.
 * Un credit_score 0-850 (style FICO) mesure la fiabilité long terme avec bonus fidélité.
 */
class AnalyticsService
{
    // Paliers du credit score
    const CREDIT_TIERS = [
        ['label' => 'Diamant', 'min' => 750, 'max' => 850, 'color' => '#60a5fa'],
        ['label' => 'Platine', 'min' => 650, 'max' => 749, 'color' => '#a78bfa'],
        ['label' => 'Or',      'min' => 500, 'max' => 649, 'color' => '#fbbf24'],
        ['label' => 'Argent',  'min' => 300, 'max' => 499, 'color' => '#94a3b8'],
        ['label' => 'Bronze',  'min' => 0,   'max' => 299, 'color' => '#b45309'],
    ];

    // ─────────────────────────────────────────────
    // PERSISTANCE DU CREDIT SCORE
    // ─────────────────────────────────────────────

    /**
     * Calcule le credit score de l'utilisateur, le persiste en base
     * et envoie la notification "micro-crédit débloqué" la première fois
     * que le score franchit 600.
     *
     * Appelé par la commande score:compute chaque nuit.
     */
    public function computeAndPersistCreditScore(User $user): void
    {
        // Recalcule les métriques (ne fait pas d'écriture en base)
        $metrics     = $this->getUserMetrics($user);
        $newScore    = (int) $metrics['credit_score'];
        $oldScore    = (int) $user->credit_score;
        $wasUnlocked = (bool) $user->credit_unlock_notified;

        // Persiste le nouveau score
        $user->update([
            'credit_score'            => $newScore,
            'credit_score_updated_at' => now(),
        ]);

        // Envoie la notification de déblocage micro-crédit (une seule fois, quand on passe ≥ 600)
        if (!$wasUnlocked && $newScore >= 600) {
            /** @var \App\Services\NotificationService $notif */
            $notif = App::make(\App\Services\NotificationService::class);
            $notif->success(
                $user,
                'Micro-crédit débloqué !',
                "Félicitations ! Votre credit score Zandapay a atteint {$newScore} points. " .
                "Vous pouvez maintenant faire une demande de micro-crédit dans l'application.",
                ['action' => 'micro_credit_unlocked', 'credit_score' => $newScore]
            );

            $user->update(['credit_unlock_notified' => true]);
        }
    }

    // ─────────────────────────────────────────────
    // MÉTRIQUES UTILISATEUR
    // ─────────────────────────────────────────────

    /**
     * Retourne l'ensemble des métriques comportementales d'un utilisateur.
     */
    public function getUserMetrics(User $user): array
    {
        // Plans individuels (cotisations)
        $plans = Plan::where('user_id', $user->id)
            ->where('type', 'individual')
            ->whereIn('status', ['active', 'completed', 'frozen'])
            ->get();

        // Schedules échus (non exclus) pour les plans actifs
        $dueSchedules = ContributionSchedule::whereHas('plan', fn($q) =>
            $q->where('user_id', $user->id)
              ->where('type', 'individual')
              ->whereIn('status', ['active', 'completed', 'frozen'])
        )
        ->where('is_excluded', false)
        ->where('expected_date', '<=', now())
        ->with('transaction')
        ->get();

        $onTimeCount  = 0;
        $lateCount    = 0;
        $missedCount  = 0;

        foreach ($dueSchedules as $schedule) {
            if (!$schedule->is_completed) {
                $missedCount++;
            } elseif ($schedule->transaction && $schedule->transaction->is_late) {
                $lateCount++;
            } else {
                $onTimeCount++;
            }
        }

        $totalDue          = $dueSchedules->count();
        $punctualityScore  = $totalDue > 0 ? (int) round(($onTimeCount / $totalDue) * 100) : 100;

        // Fiabilité : cotisations réalisées vs attendues
        $totalExpected    = (int) $plans->sum('expected_contributions');
        $totalActual      = (int) $plans->sum('actual_contributions');
        $reliabilityRate  = $totalExpected > 0 ? (int) round(($totalActual / $totalExpected) * 100) : 100;

        // Score tontine
        [$tontineScore, $hasTontineActivity] = $this->getTontineScore($user);

        // Score global pondéré
        $globalScore = $this->computeGlobalScore($punctualityScore, $reliabilityRate, $tontineScore);

        // Séquence en cours (streak)
        $streak = $this->getCurrentStreak($dueSchedules);

        $completedPlans = $plans->where('status', 'completed')->count();

        // ── Nouvelles métriques avancées ──

        // Credit score 0-850 — pondéré par l'activité réelle ($totalDue)
        $creditScore = $this->computeCreditScore($globalScore, $user, $streak, $completedPlans, $totalDue);
        $creditTier  = $this->getCreditTier($creditScore);

        // Tendance du score (vs mois dernier)
        $scoreTrend = $this->getScoreTrend($user);

        // Historique des scores sur 6 mois
        $scoreHistory = $this->getScoreHistory($user);

        // Épargne mensuelle (6 derniers mois)
        $monthlySavings = $this->getMonthlySavings($user);

        // Projection d'épargne sur 3 mois
        $savingsProjection = $this->getSavingsProjection($monthlySavings);

        // Répartition par type (cotisations vs retraits)
        $byType = $this->getContributionsByType($user);

        // Badges (calculés côté backend pour permettre les notifications push futures)
        $badges = $this->computeBadges(
            $totalDue,
            $streak,
            $completedPlans,
            $plans->where('status', 'active')->count(),
            $globalScore,
            $hasTontineActivity,
            $tontineScore,
            $creditTier['label'],
            $byType
        );

        return [
            // Scores de base
            'punctuality_score'     => $punctualityScore,
            'reliability_rate'      => min(100, $reliabilityRate),
            'tontine_score'         => $tontineScore,
            'global_score'          => $globalScore,
            'global_label'          => $this->getScoreLabel($globalScore),
            'global_color'          => $this->getScoreColor($globalScore),

            // Flags d'activité (utilisés pour conditionner les badges côté client)
            'has_cotisation_activity' => $totalDue > 0,
            'has_tontine_activity'    => $hasTontineActivity,

            // Credit score 0-850 (calculé à la volée + persisté en base)
            'credit_score'          => $creditScore,
            // Score persisté (dernière valeur sauvegardée par score:compute)
            'credit_score_saved'        => (int) ($user->credit_score ?? $creditScore),
            'credit_score_updated_at'   => $user->credit_score_updated_at?->toIso8601String(),
            'micro_credit_unlocked'     => $creditScore >= 600,
            'credit_tier'           => $creditTier['label'],
            'credit_tier_color'     => $creditTier['color'],
            'credit_tier_min'       => $creditTier['min'],
            'credit_tier_max'       => $creditTier['max'],
            'credit_next_tier'      => $this->getNextTier($creditTier['label']),

            // Tendance
            'score_trend'           => $scoreTrend,

            // Historique des scores
            'score_history'         => $scoreHistory,

            // Détail cotisations
            'total_due'             => $totalDue,
            'on_time_contributions' => $onTimeCount,
            'late_contributions'    => $lateCount,
            'missed_contributions'  => $missedCount,
            'current_streak'        => $streak,

            // Plans
            'active_plans_count'    => $plans->where('status', 'active')->count(),
            'completed_plans_count' => $completedPlans,
            'total_saved'           => (float) $plans->sum('current_amount'),

            // Graphiques
            'monthly_savings'       => $monthlySavings,
            'savings_projection'    => $savingsProjection,
            'by_type'               => $byType,

            // Badges gamification
            'badges'                => $badges,
        ];
    }

    // ─────────────────────────────────────────────
    // FIABILITÉ MEMBRES D'UNE TONTINE
    // ─────────────────────────────────────────────

    /**
     * Retourne le classement de fiabilité des membres d'une tontine.
     * Accessible uniquement à l'organisateur.
     *
     * @throws \Exception si l'utilisateur n'est pas l'organisateur
     */
    public function getTontineReliability(Plan $plan, User $requester): array
    {
        if ($plan->user_id !== $requester->id) {
            throw new \Exception('Seul l\'organisateur peut consulter les scores de fiabilité.');
        }

        $members = $plan->members()
            ->where('status', 'active')
            ->with('user:id,name,phone')
            ->get();

        return $members->map(function (PlanMember $member) use ($plan) {
            $contributions = TontineContribution::where('plan_id', $plan->id)
                ->where('member_id', $member->id)
                ->get();

            $total  = $contributions->count();
            $late   = $contributions->whereNotNull('penalty_applied_at')->count();
            $onTime = max(0, $total - $late);
            $score  = $total > 0 ? (int) round(($onTime / $total) * 100) : 100;

            return [
                'member_id'           => $member->id,
                'user_id'             => $member->user_id,
                'name'                => $member->user?->name ?? $member->phone,
                'number_of_hands'     => $member->number_of_hands,
                'total_contributions' => $total,
                'on_time'             => $onTime,
                'late'                => $late,
                'caution_used'        => $member->caution_status === 'used',
                'penalty_rate'        => (float) ($member->penalty_rate ?? 0),
                'payout_on_hold'      => (bool) ($member->payout_on_hold ?? false),
                'punctuality_score'   => $score,
                'score_label'         => $this->getScoreLabel($score),
                'score_color'         => $this->getScoreColor($score),
            ];
        })->sortByDesc('punctuality_score')->values()->toArray();
    }

    // ─────────────────────────────────────────────
    // CREDIT SCORE 0-850
    // ─────────────────────────────────────────────

    /**
     * Credit score 0-850 inspiré du système FICO.
     *
     * Base : global_score × 7.5 × activity_factor (max 750)
     *
     * activity_factor = min(1.0, totalDue / 10)
     * → Un utilisateur sans cotisations commence en Bronze (~200 max)
     * → Le score plein n'est atteint qu'après 10+ cotisations réelles
     *
     * Bonus fidélité (max +100) :
     *   - Ancienneté du compte : jusqu'à +40
     *   - Streak de paiements  : jusqu'à +40
     *   - Plans complétés      : jusqu'à +20
     */
    private function computeCreditScore(int $globalScore, User $user, int $streak, int $completedPlans, int $totalDue): int
    {
        // Facteur d'activité : 0 contribution → 0, 10+ → plein score
        $activityFactor = min(1.0, $totalDue / 10);
        $base   = (int) round($globalScore * 7.5 * $activityFactor); // 0-750
        $bonus  = 0;

        // Bonus ancienneté (récompense la loyauté long terme)
        $months = (int) $user->created_at->diffInMonths(now());
        if ($months >= 12) $bonus += 40;
        elseif ($months >= 6)  $bonus += 25;
        elseif ($months >= 3)  $bonus += 15;
        elseif ($months >= 1)  $bonus += 5;

        // Bonus streak (régularité prouvée)
        if ($streak >= 30) $bonus += 40;
        elseif ($streak >= 7)  $bonus += 20;
        elseif ($streak >= 3)  $bonus += 10;

        // Bonus plans complétés (objectifs tenus)
        $bonus += min(20, $completedPlans * 10);

        return min(850, $base + $bonus);
    }

    /**
     * Retourne le palier du credit score avec ses métadonnées.
     */
    private function getCreditTier(int $creditScore): array
    {
        foreach (self::CREDIT_TIERS as $tier) {
            if ($creditScore >= $tier['min']) {
                return $tier;
            }
        }
        return self::CREDIT_TIERS[array_key_last(self::CREDIT_TIERS)];
    }

    /**
     * Retourne le palier suivant (null si déjà Diamant).
     */
    private function getNextTier(string $currentTierLabel): ?array
    {
        $labels = array_column(self::CREDIT_TIERS, 'label');
        $index  = array_search($currentTierLabel, $labels);

        if ($index === false || $index === 0) return null;

        return self::CREDIT_TIERS[$index - 1];
    }

    // ─────────────────────────────────────────────
    // TENDANCE ET HISTORIQUE DU SCORE
    // ─────────────────────────────────────────────

    /**
     * Tendance du score ce mois-ci vs le mois dernier.
     * Retourne 0 si moins de 3 cotisations ce mois-ci (donnée insuffisante).
     */
    private function getScoreTrend(User $user): int
    {
        $thisMonthSchedules = ContributionSchedule::whereHas('plan', fn($q) =>
            $q->where('user_id', $user->id)->where('type', 'individual')
        )
        ->where('is_excluded', false)
        ->whereBetween('expected_date', [now()->startOfMonth(), now()])
        ->count();

        if ($thisMonthSchedules < 3) return 0;

        $thisScore = $this->computeMonthlyPunctuality(
            $user,
            now()->startOfMonth(),
            now()
        );
        $lastScore = $this->computeMonthlyPunctuality(
            $user,
            now()->subMonth()->startOfMonth(),
            now()->subMonth()->endOfMonth()
        );

        return $thisScore - $lastScore;
    }

    /**
     * Calcule la ponctualité sur une fenêtre temporelle donnée.
     */
    private function computeMonthlyPunctuality(User $user, Carbon $start, Carbon $end): int
    {
        $schedules = ContributionSchedule::whereHas('plan', fn($q) =>
            $q->where('user_id', $user->id)
              ->where('type', 'individual')
        )
        ->where('is_excluded', false)
        ->whereBetween('expected_date', [$start, $end])
        ->with('transaction')
        ->get();

        if ($schedules->isEmpty()) return 100;

        $onTime = $schedules->filter(fn($s) =>
            $s->is_completed && !($s->transaction && $s->transaction->is_late)
        )->count();

        return (int) round(($onTime / $schedules->count()) * 100);
    }

    /**
     * Historique de la ponctualité sur les 6 derniers mois.
     * Utilise une seule requête SQL puis groupe en PHP (évite N+1).
     * Chaque entrée = score du mois (null si aucune cotisation ce mois-là).
     */
    private function getScoreHistory(User $user): array
    {
        $windowStart = now()->subMonths(5)->startOfMonth();

        // Une seule requête pour les 6 mois
        $allSchedules = ContributionSchedule::whereHas('plan', fn($q) =>
            $q->where('user_id', $user->id)->where('type', 'individual')
        )
        ->where('is_excluded', false)
        ->where('expected_date', '>=', $windowStart)
        ->where('expected_date', '<=', now()->endOfMonth())
        ->with('transaction')
        ->get();

        // Grouper par "YYYY-MM"
        $byMonth = $allSchedules->groupBy(fn($s) =>
            Carbon::parse($s->expected_date)->format('Y-m')
        );

        $history = [];
        for ($i = 5; $i >= 0; $i--) {
            $date  = now()->subMonths($i);
            $key   = $date->format('Y-m');
            $group = $byMonth->get($key, collect());

            $total  = $group->count();
            $onTime = $group->filter(fn($s) =>
                $s->is_completed && !($s->transaction && $s->transaction->is_late)
            )->count();

            $history[] = [
                'month'       => $date->startOfMonth()->translatedFormat('M Y'),
                'month_short' => $date->startOfMonth()->translatedFormat('M'),
                'score'       => $total > 0 ? (int) round(($onTime / $total) * 100) : null,
            ];
        }

        return $history;
    }

    // ─────────────────────────────────────────────
    // HELPERS PRIVÉS
    // ─────────────────────────────────────────────

    /**
     * Score moyen dans les tontines (0-100) + flag d'activité.
     * Retourne [score, hasActivity].
     * Score = 100 par défaut si aucune participation (pas d'erreurs commises).
     */
    private function getTontineScore(User $user): array
    {
        $contributions = TontineContribution::where('user_id', $user->id)
            ->select(['id', 'penalty_applied_at'])
            ->get();

        if ($contributions->isEmpty()) return [100, false];

        $total  = $contributions->count();
        $late   = $contributions->whereNotNull('penalty_applied_at')->count();
        $onTime = max(0, $total - $late);

        return [(int) round(($onTime / $total) * 100), true];
    }

    /**
     * Séquence de paiements à temps consécutifs (streak).
     * Parcourt les schedules du plus récent au plus ancien.
     */
    private function getCurrentStreak(\Illuminate\Support\Collection $dueSchedules): int
    {
        $ordered = $dueSchedules->sortByDesc('expected_date');
        $streak  = 0;

        foreach ($ordered as $schedule) {
            if (!$schedule->is_completed) break;
            if ($schedule->transaction && $schedule->transaction->is_late) break;
            $streak++;
        }

        return $streak;
    }

    /**
     * Montants d'épargne mensuels sur les 6 derniers mois.
     * Compte les transactions de type 'lock' (cotisations validées).
     */
    private function getMonthlySavings(User $user): array
    {
        $months = [];
        for ($i = 5; $i >= 0; $i--) {
            $date  = now()->subMonths($i);
            $total = Transaction::where('user_id', $user->id)
                ->where('type', 'lock')
                ->where('status', 'completed')
                ->whereYear('created_at', $date->year)
                ->whereMonth('created_at', $date->month)
                ->sum('amount');

            $months[] = [
                'month'       => $date->translatedFormat('M Y'),
                'month_short' => $date->translatedFormat('M'),
                'year'        => $date->year,
                'month_num'   => $date->month,
                'total'       => (int) $total,
            ];
        }

        return $months;
    }

    /**
     * Projection de l'épargne sur les 3 prochains mois.
     * Basée sur la moyenne des 3 derniers mois non nuls.
     */
    private function getSavingsProjection(array $monthlySavings): int
    {
        $recent  = array_slice($monthlySavings, -3);
        $nonZero = array_filter($recent, fn($m) => $m['total'] > 0);

        if (empty($nonZero)) return 0;

        $avg = (int) round(array_sum(array_column($nonZero, 'total')) / count($nonZero));
        return $avg * 3;
    }

    /**
     * Calcule les badges gagnés par l'utilisateur.
     *
     * Chaque badge a : id, label, description, earned (bool), icon.
     * Les badges exigeant de l'activité réelle ne sont jamais accordés à 0 cotisation.
     */
    private function computeBadges(
        int $totalDue,
        int $streak,
        int $completedPlans,
        int $activePlans,
        int $globalScore,
        bool $hasTontineActivity,
        int $tontineScore,
        string $creditTier,
        array $byType
    ): array {
        $badges = [
            [
                'id'          => 'first_plan',
                'label'       => 'Premier plan',
                'description' => 'Création de votre 1er plan d\'épargne',
                'icon'        => '🎯',
                'earned'      => ($activePlans + $completedPlans) >= 1,
            ],
            [
                'id'          => 'plan_complete',
                'label'       => 'Plan accompli',
                'description' => 'Terminer un plan d\'épargne avec succès',
                'icon'        => '✅',
                'earned'      => $completedPlans >= 1,
            ],
            [
                'id'          => 'streak_7',
                'label'       => 'Cadence ×7',
                'description' => '7 cotisations consécutives à temps',
                'icon'        => '🔥',
                'earned'      => $streak >= 7,
            ],
            [
                'id'          => 'streak_30',
                'label'       => 'Cadence ×30',
                'description' => '30 cotisations consécutives à temps',
                'icon'        => '⚡',
                'earned'      => $streak >= 30,
            ],
            [
                'id'          => 'diversified',
                'label'       => 'Diversifié',
                'description' => 'Utiliser dépôts, cotisations et retraits',
                'icon'        => '📊',
                'earned'      => count($byType) >= 3,
            ],
            [
                'id'          => 'excellent_score',
                'label'       => 'Score Excellent',
                'description' => 'Score global ≥ 90 avec au moins 5 cotisations',
                'icon'        => '⭐',
                'earned'      => $globalScore >= 90 && $totalDue >= 5,
            ],
            [
                'id'          => 'tontine_reliable',
                'label'       => 'Tontine fiable',
                'description' => 'Score tontine ≥ 80 avec participation active',
                'icon'        => '🤝',
                'earned'      => $hasTontineActivity && $tontineScore >= 80,
            ],
            [
                'id'          => 'diamond',
                'label'       => 'Diamant',
                'description' => 'Atteindre le palier Diamant du credit score',
                'icon'        => '💎',
                'earned'      => $creditTier === 'Diamant',
            ],
        ];

        return $badges;
    }

    /**
     * Répartition des transactions par type (pour graphique camembert).
     */
    private function getContributionsByType(User $user): array
    {
        $types = Transaction::where('user_id', $user->id)
            ->where('status', 'completed')
            ->whereIn('type', ['lock', 'deposit', 'withdrawal'])
            ->selectRaw('type, COUNT(*) as count, SUM(amount) as total')
            ->groupBy('type')
            ->get();

        return $types->map(fn($t) => [
            'type'  => $t->type,
            'count' => (int) $t->count,
            'total' => (int) $t->total,
        ])->values()->toArray();
    }

    /**
     * Score global pondéré (ponctualité 40%, fiabilité 40%, tontine 20%).
     */
    private function computeGlobalScore(int $punctuality, int $reliability, int $tontine): int
    {
        return (int) round($punctuality * 0.40 + $reliability * 0.40 + $tontine * 0.20);
    }

    private function getScoreLabel(int $score): string
    {
        return match (true) {
            $score >= 90 => 'Excellent',
            $score >= 70 => 'Bon',
            $score >= 50 => 'Moyen',
            default      => 'À améliorer',
        };
    }

    private function getScoreColor(int $score): string
    {
        return match (true) {
            $score >= 90 => 'success',
            $score >= 70 => 'info',
            $score >= 50 => 'warning',
            default      => 'error',
        };
    }
}
