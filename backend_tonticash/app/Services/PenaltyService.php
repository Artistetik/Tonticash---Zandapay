<?php

namespace App\Services;

use App\Models\Plan;
use App\Models\PlanMember;
use App\Models\TontineTurn;
use App\Models\TontineContribution;
use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Gère toute la logique des pénalités de tontine (paliers 2, 3, 4).
 *
 * Palier 2 (grace + 48h) : caution couvre + pénalité 10% (handleLatePayer)
 * Palier 3 (grace + 72h) : pénalité 20% + payout_on_hold (handleEjection)
 * Palier 4 (toutes les 24h) : escalade +5% jusqu'à 50% (handleEscalation)
 */
class PenaltyService
{
    // ─── Constantes de timing et taux ──────────────────────────────────────────

    const GRACE_HOURS          = 24;
    const LATE_PENALTY_HOURS   = 48;   // après grace_deadline → palier 2
    const EJECTION_GAP_HOURS   = 24;   // après palier 2 → palier 3
    const ESCALATION_GAP_HOURS = 24;   // intervalle entre escalades palier 4
    const PENALTY_RATE         = 0.10; // taux initial palier 2
    const ESCALATION_RATE      = 0.05; // hausse par palier 4
    const MAX_PENALTY_RATE     = 0.50; // plafond 50%

    public function __construct(
        private NotificationService $notificationService
    ) {}

    // ─────────────────────────────────────────────────────────────────────────
    // ORCHESTRATEUR — appelé par TontineService::checkGracePeriods()
    // ─────────────────────────────────────────────────────────────────────────

    /**
     * Parcourt toutes les contributions en retard et applique les paliers.
     *
     * @param  TontineService $tontineService  Injecté en paramètre pour éviter
     *                                          la dépendance circulaire dans le container.
     * @return array{penalized: int, ejected: int, escalated: int}
     */
    public function checkGracePeriods(TontineService $tontineService): array
    {
        $counts = ['penalized' => 0, 'ejected' => 0, 'escalated' => 0];

        // Palier 2 : grace + 48h → caution couvre + pénalité 10%
        $lateContribs = TontineContribution::where('status', 'pending')
            ->whereNotNull('grace_deadline')
            ->where('grace_deadline', '<=', now()->subHours(self::LATE_PENALTY_HOURS))
            ->whereNull('penalty_applied_at')
            ->whereHas('plan', fn($q) => $q->where('status', 'active'))
            ->get();

        foreach ($lateContribs as $c) {
            $this->handleLatePayer($c->plan, $c->turn, $c, $tontineService);
            $counts['penalized']++;
        }

        // Palier 3 : 24h après palier 2 → pénalité 20% + payout_on_hold
        $toEject = TontineContribution::whereNotNull('penalty_applied_at')
            ->whereNull('ejection_applied_at')
            ->where('penalty_applied_at', '<=', now()->subHours(self::EJECTION_GAP_HOURS))
            ->whereHas('plan', fn($q) => $q->where('status', 'active'))
            ->get();

        foreach ($toEject as $c) {
            $this->handleEjection($c->plan, $c->turn, $c);
            $counts['ejected']++;
        }

        // Palier 4 : escalade +5% / 24h (plafond 50%)
        $toEscalate = PlanMember::where('payout_on_hold', true)
            ->whereRaw('penalty_rate < ?', [self::MAX_PENALTY_RATE])
            ->where('last_escalation_at', '<=', now()->subHours(self::ESCALATION_GAP_HOURS))
            ->whereHas('plan', fn($q) => $q->where('status', 'active'))
            ->get();

        foreach ($toEscalate as $member) {
            $this->handleEscalation($member);
            $counts['escalated']++;
        }

        return $counts;
    }

    // ─────────────────────────────────────────────────────────────────────────
    // PALIER 2
    // ─────────────────────────────────────────────────────────────────────────

    /**
     * Palier 2 (grace + 48h) : la caution couvre la cotisation impayée.
     * Taux de pénalité = 10%, déduit à la réception de la cagnotte.
     * Si pas de caution disponible : exclusion immédiate.
     *
     * @param TontineService $tontineService  Passé en paramètre pour appeler
     *                                         checkAllLocked / recalculateRemainingTurns.
     */
    public function handleLatePayer(
        Plan $plan,
        TontineTurn $turn,
        TontineContribution $contribution,
        TontineService $tontineService
    ): void {
        $member = $contribution->member;
        if (!$member) return;

        DB::transaction(function () use ($plan, $turn, $contribution, $member, $tontineService) {
            $amount = $plan->contribution_amount * $member->number_of_hands;

            if ($member->caution_status === 'paid') {
                // Caution disponible → elle couvre la cotisation, pénalité 10%
                $member->update([
                    'caution_status'  => 'used',
                    'caution_used_at' => now(),
                    'penalty_rate'    => self::PENALTY_RATE,
                    'penalized_at'    => now(),
                ]);
                $contribution->update([
                    'status'             => 'completed',
                    'paid_amount'        => $amount,
                    'payment_method'     => 'caution',
                    'locked_at'          => now(),
                    'penalty_applied_at' => now(),
                ]);
                $turn->increment('collected_amount', $amount);

                $this->notificationService->warning(
                    $member->user,
                    'Paiement en retard',
                    "Ta caution a couvert ta cotisation du tour #{$turn->turn_number} de \"{$plan->name}\". " .
                    "Une pénalité de 10% sera déduite de ta cagnotte le jour où tu la recevras."
                );
            } else {
                // Pas de caution → exclusion immédiate
                // NE PAS poser penalty_applied_at (évite un faux déclenchement du palier 3)
                $contribution->update(['status' => 'failed']);
                $member->update(['status' => 'defaulted']);

                $this->notificationService->error(
                    $member->user,
                    'Exclusion',
                    "Exclu de \"{$plan->name}\" : aucune caution disponible et cotisation impayée."
                );
                $tontineService->recalculateRemainingTurns($plan);
            }

            // recalculateRemainingTurns supprime le tour courant (status != 'completed').
            // On utilise fresh() de manière sécurisée pour éviter un TypeError sur null.
            $freshTurn = $turn->fresh();
            if ($freshTurn !== null) {
                $tontineService->checkAllLocked($plan, $freshTurn);
            }
        });
    }

    // ─────────────────────────────────────────────────────────────────────────
    // PALIER 3
    // ─────────────────────────────────────────────────────────────────────────

    /**
     * Palier 3 (grace + 72h) — Option C :
     * Pénalité escaladée à 20% + payout_on_hold = true.
     * Aucune rétrogradation → les autres membres ne sont PAS affectés.
     */
    public function handleEjection(Plan $plan, TontineTurn $turn, TontineContribution $contribution): void
    {
        $member = $contribution->member;
        if (!$member || $member->status !== 'active') return;

        DB::transaction(function () use ($plan, $contribution, $member) {
            $contribution->update(['ejection_applied_at' => now()]);
            $member->update([
                'penalty_rate'       => 0.20,
                'payout_on_hold'     => true,
                'payout_hold_since'  => now(),
                'last_escalation_at' => now(),
                'demoted_at'         => now(), // audit trail uniquement
            ]);

            $this->notificationService->error(
                $member->user,
                'Pénalité escaladée — 20%',
                "Retard de paiement dans la tontine \"{$plan->name}\" dépassé. " .
                "Ta pénalité est à 20% de ta cagnotte et augmente de 5% par jour (max 50%). " .
                "Tu garderas ta position dans la rotation."
            );

            $admin = User::find($plan->user_id);
            if ($admin && $admin->id !== $member->user_id) {
                $this->notificationService->warning(
                    $admin,
                    'Membre — pénalité 20%',
                    ($member->user?->name ?? 'Un membre') .
                    " a 20% de pénalité dans la tontine \"{$plan->name}\" (retard > 72h). " .
                    "Sa position dans la rotation est conservée."
                );
            }
        });
    }

    // ─────────────────────────────────────────────────────────────────────────
    // PALIER 4
    // ─────────────────────────────────────────────────────────────────────────

    /**
     * Palier 4 : +5% toutes les 24h après payout_hold_since (plafond 50%).
     */
    private function handleEscalation(PlanMember $member): void
    {
        $newRate = min(
            self::MAX_PENALTY_RATE,
            round((float) $member->penalty_rate + self::ESCALATION_RATE, 4)
        );

        $member->update([
            'penalty_rate'       => $newRate,
            'last_escalation_at' => now(),
        ]);

        $this->notificationService->warning(
            $member->user,
            'Pénalité en hausse',
            "Ta pénalité de retard dans la tontine \"{$member->plan->name}\" est passée à " .
            round($newRate * 100) . "% de ta cagnotte."
        );
    }

    // ─────────────────────────────────────────────────────────────────────────
    // UTILITAIRE (hérité de l'ancien système V2 — conservé pour audit)
    // ─────────────────────────────────────────────────────────────────────────

    /**
     * Déplace les tours du membre à la fin de la rotation.
     * Non utilisé dans le flow V3 (Option C sans rétrogradation).
     * Conservé comme utilitaire si l'organisateur veut rétrograde manuellement.
     */
    public function demoteToLastPosition(Plan $plan, PlanMember $member): void
    {
        $pending = TontineTurn::where('plan_id', $plan->id)
            ->whereIn('status', ['collecting', 'pending'])
            ->orderBy('turn_number')
            ->get();

        if ($pending->isEmpty()) return;

        $memberTurns = $pending->filter(fn($t) => $t->receiver_id === $member->user_id)->values();
        $otherTurns  = $pending->reject(fn($t) => $t->receiver_id === $member->user_id)->values();

        if ($memberTurns->isEmpty()) return;

        $newOrder       = $otherTurns->merge($memberTurns);
        $completedCount = TontineTurn::where('plan_id', $plan->id)->where('status', 'completed')->count();
        $startTurnNumber = $completedCount + 1;

        // Offset temporaire pour contourner la contrainte unique (plan_id, turn_number)
        $tempOffset = 10000;
        foreach ($pending as $turn) {
            $turn->update(['turn_number' => $turn->turn_number + $tempOffset]);
        }

        $currentDate = $pending->first()->scheduled_date
            ? \Carbon\Carbon::parse($pending->first()->scheduled_date)
            : now()->startOfDay();

        foreach ($newOrder as $index => $turn) {
            $turn->update([
                'turn_number'    => $startTurnNumber + $index,
                'scheduled_date' => $currentDate->copy(),
            ]);
            match ($plan->frequency) {
                'daily'   => $currentDate->addDay(),
                'weekly'  => $currentDate->addWeek(),
                'monthly' => $currentDate->addMonthNoOverflow(),
                default   => null,
            };
        }
    }
}
