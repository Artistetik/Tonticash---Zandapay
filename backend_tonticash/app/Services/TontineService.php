<?php

namespace App\Services;

use App\Models\AuditLog;
use App\Models\Plan;
use App\Models\PlanMember;
use App\Models\TontineTurn;
use App\Models\TontineContribution;
use App\Models\Transaction;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class TontineService
{
    public function __construct(
        private WalletService $walletService,
        private NotificationService $notificationService,
        private PenaltyService $penaltyService
    ) {}

    // ─────────────────────────────────────────────
    // CONSTANTES (alias vers PenaltyService)
    // ─────────────────────────────────────────────

    const MAX_HANDS = 2;
    const GRACE_HOURS          = PenaltyService::GRACE_HOURS;
    const LATE_PENALTY_HOURS   = PenaltyService::LATE_PENALTY_HOURS;
    const EJECTION_GAP_HOURS   = PenaltyService::EJECTION_GAP_HOURS;
    const ESCALATION_GAP_HOURS = PenaltyService::ESCALATION_GAP_HOURS;
    const PENALTY_RATE         = PenaltyService::PENALTY_RATE;
    const ESCALATION_RATE      = PenaltyService::ESCALATION_RATE;
    const MAX_PENALTY_RATE     = PenaltyService::MAX_PENALTY_RATE;

    // ─────────────────────────────────────────────
    // INVITATION
    // ─────────────────────────────────────────────

    /**
     * Inviter un membre par numéro de téléphone.
     * Le lien généré est lié à CE numéro et non transférable.
     */
    public function inviteMember(Plan $plan, string $phone, User $admin, int $numberOfHands = 1): PlanMember
    {
        if ($plan->type !== 'group') {
            throw new \Exception("Ce plan n'est pas une tontine");
        }

        if ($plan->status !== 'pending') {
            throw new \Exception("Impossible d'inviter après le démarrage de la tontine");
        }

        $maxHands = $plan->max_hands_per_member ?? 1;
        if ($numberOfHands < 1 || $numberOfHands > $maxHands) {
            throw new \Exception("Ce membre ne peut pas avoir plus de {$maxHands} main(s)");
        }

        $phone = preg_replace('/\s+/', '', $phone);

        if ($plan->members()->where('phone', $phone)->exists()) {
            throw new \Exception("Ce numéro est déjà invité ou membre de la tontine");
        }

        $currentCount = $plan->members()->whereIn('status', ['invited', 'active'])->count();
        if ($currentCount >= $plan->max_members) {
            throw new \Exception("Le nombre maximum de participants ({$plan->max_members}) est atteint");
        }

        // Lookup via phone_hash car le champ phone est chiffré en base
        $normalizedPhone = User::normalizePhone($phone);
        $user = User::where('phone_hash', hash('sha256', $normalizedPhone))->first();
        $token = Str::random(40);

        $member = $plan->members()->create([
            'user_id'            => $user?->id,
            'phone'              => $phone,
            'status'             => 'invited',
            'role'               => 'member',
            'number_of_hands'    => $numberOfHands,
            'invitation_token'   => $token,
            'invitation_sent_at' => now(),
            'caution_status'     => 'none',
        ]);

        return $member;
    }

    // ─────────────────────────────────────────────
    // REJOINDRE (avec lock de la caution)
    // ─────────────────────────────────────────────

    /**
     * Rejoindre une tontine via token d'invitation.
     */
    public function joinTontine(string $token, User $user, int $numberOfHands = 1): PlanMember
    {
        if ($numberOfHands < 1 || $numberOfHands > self::MAX_HANDS) {
            throw new \Exception("Le nombre de mains doit être entre 1 et " . self::MAX_HANDS);
        }

        $member = PlanMember::where('invitation_token', $token)
            ->where('status', 'invited')
            ->first();

        if (!$member) {
            throw new \Exception("Invitation invalide ou déjà utilisée");
        }

        // Normalisation E.164 avant comparaison pour éviter les faux rejets
        // (ex : "97123456" et "+22997123456" sont le même numéro)
        $userNormalized   = User::normalizePhone(preg_replace('/\s+/', '', $user->phone ?? ''));
        $memberNormalized = User::normalizePhone(preg_replace('/\s+/', '', $member->phone ?? ''));

        if ($userNormalized !== $memberNormalized) {
            throw new \Exception("Ce lien d'invitation n'est pas destiné à votre compte");
        }

        if ($member->invitation_sent_at && $member->invitation_sent_at->addDays(7)->isPast()) {
            throw new \Exception("L'invitation a expiré (valable 7 jours)");
        }

        $plan = $member->plan;

        if ($plan->status !== 'pending') {
            throw new \Exception("Cette tontine ne peut plus accepter de nouveaux membres");
        }

        $cautionPerHand = $plan->caution_amount ?? $plan->contribution_amount;
        $cautionAmount  = $cautionPerHand * $numberOfHands;

        $wallet = $this->walletService->getOrCreate($user);
        if ($wallet->available_balance < $cautionAmount) {
            $formatted = number_format($cautionAmount, 0, ',', ' ');
            throw new \Exception("Solde insuffisant pour la caution. Requis : {$formatted} FCFA.");
        }

        $joinedMember = DB::transaction(function () use ($member, $user, $plan, $numberOfHands, $cautionAmount) {
            $cautionTx = $this->walletService->lock($user, $plan->id, $cautionAmount, "Caution tontine \"{$plan->name}\"");

            $member->update([
                'user_id'                => $user->id,
                'status'                 => 'active',
                'number_of_hands'        => $numberOfHands,
                'joined_at'              => now(),
                'invitation_token'       => null,
                'caution_status'         => 'paid',
                'caution_transaction_id' => $cautionTx->id,
            ]);

            $this->notificationService->success($user, 'Tontine rejointe', "Caution de " . number_format($cautionAmount, 0, ',', ' ') . " FCFA bloquée.");
            $this->notificationService->info(User::find($plan->user_id), 'Nouveau membre', "{$user->name} a rejoint votre tontine \"{$plan->name}\".");

            return $member->fresh();
        });

        // ─── DÉMARRAGE AUTOMATIQUE ───────────────────────────────────────────
        // Si l'ordre est verrouillé ET tous les invités ont maintenant rejoint,
        // on démarre la tontine sans intervention supplémentaire de l'admin.
        $plan->refresh();
        $remainingInvited = $plan->members()->where('status', 'invited')->count();

        if ($plan->rotation_order_locked && $remainingInvited === 0) {
            try {
                $creator = User::find($plan->user_id);
                if ($creator) {
                    $this->startTontine($plan->fresh(), $creator);
                    Log::info('TontineService::joinTontine — tontine démarrée automatiquement', [
                        'plan_id' => $plan->id,
                        'last_member_id' => $user->id,
                    ]);
                }
            } catch (\Exception $e) {
                // Ne pas bloquer le retour si le démarrage échoue — l'admin peut démarrer manuellement
                Log::warning('TontineService::joinTontine — auto-start échoué', [
                    'plan_id' => $plan->id,
                    'error'   => $e->getMessage(),
                ]);
            }
        }

        return $joinedMember;
    }

    // ─────────────────────────────────────────────
    // ORDRE DE ROTATION
    // ─────────────────────────────────────────────

    public function setRotationOrder(Plan $plan, array $order, User $admin): void
    {
        if ($plan->user_id !== $admin->id) throw new \Exception("Seul l'organisateur peut définir l'ordre");
        if ($plan->status !== 'pending') throw new \Exception("L'ordre ne peut plus être modifié");

        // Accepte les membres invités ET actifs — l'admin peut définir l'ordre avant que tout le monde ait rejoint
        $members = $plan->members()->whereIn('status', ['active', 'invited'])->get()->keyBy('id');
        $enriched = [];
        foreach ($order as $pos) {
            $member = $members[$pos['member_id']] ?? null;
            if (!$member) throw new \Exception("Membre introuvable");
            $enriched[] = [
                'member_id'   => $pos['member_id'],
                'user_id'     => $member->user_id, // peut être null si pas encore inscrit
                'hand_number' => $pos['hand_number'],
            ];
        }

        $plan->update(['rotation_order_draft' => $enriched]);
    }

    public function lockRotationOrder(Plan $plan, User $admin): void
    {
        if ($plan->user_id !== $admin->id) throw new \Exception("Seul l'organisateur peut verrouiller");

        $draft = $plan->rotation_order_draft;
        if (empty($draft)) {
            throw new \Exception("Vous devez d'abord définir l'ordre de rotation avant de le verrouiller.");
        }

        // Vérifier que chaque membre apparaît exactement le bon nombre de fois (= son nombre de mains)
        $membersInTontine = $plan->members()
            ->whereIn('status', ['active', 'invited'])
            ->pluck('number_of_hands', 'id'); // [member_id => hands_count]

        $orderCounts = collect($draft)->countBy(fn($pos) => (int) $pos['member_id']);

        foreach ($membersInTontine as $memberId => $hands) {
            if ($orderCounts->get($memberId, 0) !== (int) $hands) {
                throw new \Exception("L'ordre est incomplet. Chaque participant doit apparaître exactement autant de fois que son nombre de mains attribué.");
            }
        }

        $plan->update(['rotation_order_locked' => true]);

        // Notifier les membres déjà inscrits (les autres seront notifiés quand ils rejoindront)
        foreach ($plan->members()->whereIn('status', ['active', 'invited'])->get() as $member) {
            if (!$member->user_id) continue;
            $this->notificationService->info(
                $member->user,
                'Ordre de rotation verrouillé',
                "L'ordre de passage pour la tontine \"{$plan->name}\" a été défini et verrouillé par l'organisateur."
            );
        }
    }

    // ─────────────────────────────────────────────
    // DÉMARRAGE
    // ─────────────────────────────────────────────

    public function startTontine(Plan $plan, User $admin): bool
    {
        if ($plan->user_id !== $admin->id) throw new \Exception("Seul l'organisateur peut démarrer");
        if ($plan->status !== 'pending') throw new \Exception("Déjà démarrée");
        if (!$plan->rotation_order_locked) throw new \Exception("L'ordre de rotation doit être verrouillé avant de démarrer la tontine.");
        if (empty($plan->rotation_order_draft)) throw new \Exception("Aucun ordre de rotation n'a été défini.");

        // Vérifier que tous les invités ont bien rejoint
        $pendingInvites = $plan->members()->where('status', 'invited')->count();
        if ($pendingInvites > 0) {
            throw new \Exception("{$pendingInvites} participant(s) n'ont pas encore rejoint la tontine. Attendez qu'ils acceptent leur invitation.");
        }

        return DB::transaction(function () use ($plan) {
            $activeMembers  = $plan->members()->where('status', 'active')->get();

            // Rafraîchir les user_ids dans l'ordre depuis les membres actuels
            // (au cas où un membre a rejoint après la définition de l'ordre)
            $memberUserIds  = $activeMembers->pluck('user_id', 'id'); // [member_id => user_id]
            $order          = collect($plan->rotation_order_draft)->map(function ($pos) use ($memberUserIds) {
                $pos['user_id'] = $memberUserIds->get((int) $pos['member_id']) ?? ($pos['user_id'] ?? null);
                return $pos;
            })->toArray();

            // Vérifier que tous les participants de l'ordre ont bien un compte
            foreach ($order as $pos) {
                if (empty($pos['user_id'])) {
                    throw new \Exception("Un participant de l'ordre n'a pas encore de compte. La tontine ne peut pas démarrer.");
                }
            }

            $totalHands     = $activeMembers->sum('number_of_hands');
            $memberHandsMap = $activeMembers->keyBy('user_id')->map(fn($m) => $m->number_of_hands);

            $currentDate = now()->startOfDay();

            foreach ($order as $index => $pos) {
                $receiverHands = $memberHandsMap[$pos['user_id']] ?? 1;
                $potAmount     = $plan->contribution_amount * ($totalHands - $receiverHands);

                TontineTurn::create([
                    'plan_id'              => $plan->id,
                    'turn_number'          => $index + 1,
                    'receiver_id'          => $pos['user_id'],
                    'receiver_hand_number' => $pos['hand_number'],
                    'expected_amount'      => $potAmount,
                    'scheduled_date'       => $currentDate->copy(),
                    'status'               => $index === 0 ? 'collecting' : 'pending',
                ]);

                match ($plan->frequency) {
                    'daily'   => $currentDate->addDay(),
                    'weekly'  => $currentDate->addWeek(),
                    'monthly' => $currentDate->addMonthNoOverflow(),
                    default   => null,
                };
            }

            $plan->update(['status' => 'active', 'start_date' => now()]);

            $firstTurn = TontineTurn::where('plan_id', $plan->id)->where('turn_number', 1)->first();
            if ($firstTurn) $this->initiateContributionLocks($plan, $firstTurn);

            return true;
        });
    }

    // ─────────────────────────────────────────────
    // LOCK DES CONTRIBUTIONS
    // ─────────────────────────────────────────────

    public function initiateContributionLocks(Plan $plan, TontineTurn $turn): void
    {
        $members       = $plan->members()->where('status', 'active')->where('user_id', '!=', $turn->receiver_id)->get();
        $graceDeadline = now()->addHours($plan->grace_period_hours ?? self::GRACE_HOURS);

        foreach ($members as $member) {
            $expectedAmount = $plan->contribution_amount * $member->number_of_hands;
            $wallet         = $this->walletService->getOrCreate($member->user);

            if ($wallet->available_balance >= $expectedAmount) {
                try {
                    $this->walletService->lock($member->user, $plan->id, $expectedAmount, "Tour #{$turn->turn_number}");
                    TontineContribution::create([
                        'plan_id'         => $plan->id,
                        'turn_id'         => $turn->id,
                        'member_id'       => $member->id,
                        'user_id'         => $member->user_id,
                        'expected_amount' => $expectedAmount,
                        'paid_amount'     => $expectedAmount,
                        'status'          => 'completed',
                        'locked_at'       => now(),
                        'payment_method'  => 'wallet',
                    ]);
                } catch (\Exception $e) {
                    $this->createPendingContribution($plan, $turn, $member, $expectedAmount, $graceDeadline);
                }
            } else {
                $this->createPendingContribution($plan, $turn, $member, $expectedAmount, $graceDeadline);
                $this->notificationService->warning($member->user, 'Solde insuffisant', "Tour #{$turn->turn_number} de \"{$plan->name}\" : payez avant " . $graceDeadline->format('H:i'));
            }
        }
        $this->checkAllLocked($plan, $turn);
    }

    private function createPendingContribution(Plan $plan, TontineTurn $turn, PlanMember $member, int $amount, Carbon $deadline): void
    {
        TontineContribution::create([
            'plan_id'         => $plan->id,
            'turn_id'         => $turn->id,
            'member_id'       => $member->id,
            'user_id'         => $member->user_id,
            'expected_amount' => $amount,
            'status'          => 'pending',
            'grace_deadline'  => $deadline,
            'payment_method'  => 'wallet',
        ]);
        $member->update(['grace_deadline' => $deadline]);
    }

    // ─────────────────────────────────────────────
    // EXCLUSION PAR L'ADMIN
    // ─────────────────────────────────────────────

    /**
     * Exclure un membre de la tontine (admin uniquement).
     * - Interdit si le membre a déjà reçu son paiement.
     * - Caution remboursée à 90%, 10% de pénalité retenu.
     * - Recalcule les tours restants si la tontine est active.
     */
    public function excludeMember(Plan $plan, PlanMember $member, User $adminUser): void
    {
        if ($member->user_id === $adminUser->id) {
            throw new \RuntimeException("L'admin ne peut pas s'exclure lui-même.");
        }

        $activeCount = $plan->members()->whereIn('status', ['active', 'joined'])->count();
        if ($activeCount <= 2) {
            throw new \RuntimeException("Impossible : il resterait moins de 2 membres actifs après cette exclusion.");
        }

        // receiver_id dans TontineTurn = user_id du membre
        $hasReceived = TontineTurn::where('plan_id', $plan->id)
            ->where('receiver_id', $member->user_id)
            ->where('status', 'completed')
            ->exists();
        if ($hasReceived) {
            throw new \RuntimeException("Ce membre a déjà reçu son paiement. Exclusion impossible.");
        }

        $currentTurn = TontineTurn::where('plan_id', $plan->id)
            ->where('status', 'collecting')
            ->first();
        if ($currentTurn && $currentTurn->receiver_id === $member->user_id) {
            throw new \RuntimeException("Ce membre est le récepteur du tour en cours. Attendez la fin du tour.");
        }

        DB::transaction(function () use ($plan, $member, $adminUser) {
            $cautionTotal = (float) ($plan->caution_amount * $member->number_of_hands);
            $refund       = (int) ($cautionTotal * 0.9);
            $penalty      = (int) ($cautionTotal * 0.1);

            // 1. Rembourser 90% locked → available
            if ($member->caution_status === 'paid' && $cautionTotal > 0) {
                $this->walletService->release(
                    $member->user,
                    $plan->id,
                    $refund,
                    "Restitution caution — exclusion tontine \"{$plan->name}\""
                );

                // 2. Absorber les 10% restants du locked_balance
                $wallet = $member->user->wallet()->lockForUpdate()->firstOrFail();
                $wallet->decrement('locked_balance', $penalty);

                Transaction::create([
                    'user_id'        => $member->user_id,
                    'plan_id'        => $plan->id,
                    'type'           => 'penalty',
                    'amount'         => $penalty,
                    'status'         => 'completed',
                    'payment_method' => 'wallet',
                    'reference_id'   => 'PEN-' . Str::upper(Str::random(8)),
                    'description'    => "Pénalité d'exclusion — tontine \"{$plan->name}\"",
                ]);

                $member->update(['caution_status' => 'used', 'caution_used_at' => now()]);
            }

            // 3. Marquer le membre comme exclu
            $member->update(['status' => 'excluded']);

            // 4. Recalculer les tours restants si tontine active
            if ($plan->status === 'active') {
                $this->recalculateRemainingTurns($plan);
            }

            // 5. Notifier le membre exclu
            if ($member->user) {
                $this->notificationService->warning(
                    $member->user,
                    "Exclu de la tontine « {$plan->name} »",
                    "Vous avez été exclu par l'organisateur. Votre caution a été remboursée à 90% (pénalité de 10% appliquée)."
                );
            }

            // 6. Notifier les autres membres actifs
            $plan->members()
                ->whereIn('status', ['active', 'joined'])
                ->where('id', '!=', $member->id)
                ->with('user')
                ->get()
                ->each(function ($m) use ($plan) {
                    if ($m->user) {
                        $this->notificationService->info(
                            $m->user,
                            "Membre retiré de « {$plan->name} »",
                            "Un membre a été exclu par l'organisateur. La rotation a été recalculée."
                        );
                    }
                });

            // 7. AuditLog
            AuditLog::create([
                'user_id'     => $adminUser->id,
                'action'      => 'tontine_member_excluded',
                'description' => "Membre \"{$member->user?->name}\" exclu de la tontine \"{$plan->name}\" "
                               . "(restitution: " . number_format($refund, 0, ',', ' ') . " FCFA, "
                               . "pénalité: " . number_format($penalty, 0, ',', ' ') . " FCFA).",
                'ip_address'  => request()->ip(),
            ]);
        });
    }

    // ─────────────────────────────────────────────
    // DÉLAIS DE GRÂCE — délégué à PenaltyService
    // ─────────────────────────────────────────────

    /**
     * Point d'entrée appelé par la commande artisan tontine:check-grace-periods.
     * Délègue entièrement à PenaltyService pour éviter la dépendance circulaire.
     *
     * @return array{penalized: int, ejected: int, escalated: int}
     */
    public function checkGracePeriods(): array
    {
        return $this->penaltyService->checkGracePeriods($this);
    }

    /**
     * @deprecated Remplacé par PenaltyService::handleLatePayer() dans le flow V3.
     *             Conservé pour compatibilité éventuelle.
     */
    public function handleDefault(Plan $plan, TontineTurn $turn, TontineContribution $contribution): void
    {
        $member = $contribution->member;
        DB::transaction(function () use ($plan, $turn, $contribution, $member) {
            if ($member->caution_status === 'paid') {
                $member->update(['caution_status' => 'used', 'caution_used_at' => now()]);
                $amount = ($plan->caution_amount ?? $plan->contribution_amount) * $member->number_of_hands;
                $contribution->update(['status' => 'completed', 'paid_amount' => $amount, 'payment_method' => 'caution', 'locked_at' => now()]);
                $turn->increment('collected_amount', $amount);
            }
            $member->update(['status' => 'defaulted']);
            $this->notificationService->error($member->user, 'Exclusion', "Exclu de \"{$plan->name}\".");

            $this->recalculateRemainingTurns($plan);
            $this->checkAllLocked($plan, $turn->fresh());
        });
    }

    // ─────────────────────────────────────────────
    // VÉRIFICATION ET DISTRIBUTION
    // ─────────────────────────────────────────────

    /**
     * Vérifie si toutes les contributions sont lockées et lance la distribution.
     * Public car appelé depuis PenaltyService::handleLatePayer().
     */
    public function checkAllLocked(Plan $plan, TontineTurn $turn): void
    {
        $eligible = $plan->members()->where('status', 'active')->where('user_id', '!=', $turn->receiver_id)->count();
        $locked   = TontineContribution::where('turn_id', $turn->id)->where('status', 'completed')->count();
        if ($eligible > 0 && $locked >= $eligible) {
            $this->distributePayout($plan, $turn);
        }
    }

    private function distributePayout(Plan $plan, TontineTurn $turn): void
    {
        DB::transaction(function () use ($plan, $turn) {
            $grossTotal = (int) $turn->collected_amount;
            if ($grossTotal <= 0) return;

            $receiver = $turn->receiver;

            $receiverMember = $plan->members()
                ->where('user_id', $turn->receiver_id)
                ->whereIn('status', ['active', 'defaulted'])
                ->first();

            $penaltyRate = $receiverMember ? (float) ($receiverMember->penalty_rate ?? 0) : 0;
            // Fallback : anciens enregistrements avec penalty_amount absolu (avant Option C)
            if ($penaltyRate <= 0 && $receiverMember && ((float) ($receiverMember->penalty_amount ?? 0)) > 0) {
                $penalty = (int) round((float) $receiverMember->penalty_amount);
            } else {
                $penalty = $penaltyRate > 0 ? (int) round($grossTotal * $penaltyRate) : 0;
            }
            $netTotal = max(0, $grossTotal - $penalty);

            $this->walletService->release($receiver, $plan->id, $netTotal, "Cagnotte tour #{$turn->turn_number}");

            if ($penalty > 0 && $receiverMember) {
                $receiverMember->update(['penalty_rate' => 0, 'penalty_amount' => 0, 'payout_on_hold' => false]);
                $this->notificationService->warning(
                    $receiver,
                    'Pénalité retard déduite',
                    number_format($penalty, 0, ',', ' ') . " FCFA ont été déduits de ta cagnotte (" .
                    round($penaltyRate * 100) . "%) en raison d'un retard de paiement."
                );
            } elseif ($receiverMember?->payout_on_hold) {
                $receiverMember->update(['payout_on_hold' => false]);
            }

            $turn->update(['status' => 'completed', 'distributed_amount' => $netTotal, 'distribution_date' => now()]);

            $next = TontineTurn::where('plan_id', $plan->id)->where('status', 'pending')->orderBy('turn_number', 'asc')->first();
            if ($next) {
                $next->update(['status' => 'collecting']);
                $this->initiateContributionLocks($plan, $next);
            } else {
                $this->endTontine($plan);
            }

            $this->notificationService->success($receiver, 'Cagnotte reçue !', "Vous avez reçu " . number_format($netTotal, 0, ',', ' ') . " FCFA.");
        });
    }

    /**
     * Recalcule les tours restants après exclusion d'un membre.
     * Public car appelé depuis PenaltyService::handleLatePayer().
     */
    public function recalculateRemainingTurns(Plan $plan): void
    {
        $currentTurn = TontineTurn::where('plan_id', $plan->id)->whereIn('status', ['collecting', 'pending'])->orderBy('turn_number', 'asc')->first();
        if (!$currentTurn) return;

        $activeMembers = $plan->members()->where('status', 'active')->get();
        if ($activeMembers->isEmpty()) { $this->endTontine($plan); return; }

        $oldOrder       = $plan->rotation_order_draft;
        $activeUserIds  = $activeMembers->pluck('user_id')->toArray();
        $newOrder       = array_values(array_filter($oldOrder, fn($pos) => in_array($pos['user_id'], $activeUserIds)));

        $receiversPast = TontineTurn::where('plan_id', $plan->id)->where('status', 'completed')
            ->select('receiver_id', 'receiver_hand_number')->get()
            ->map(fn($t) => $t->receiver_id . '-' . $t->receiver_hand_number)->toArray();

        $remainingOrder = array_filter($newOrder, fn($pos) => !in_array($pos['user_id'] . '-' . $pos['hand_number'], $receiversPast));

        TontineTurn::where('plan_id', $plan->id)->where('status', '!=', 'completed')->delete();

        $currentDate    = $currentTurn->scheduled_date ? Carbon::parse($currentTurn->scheduled_date) : now();
        $totalHands     = $activeMembers->sum('number_of_hands');
        $memberHandsMap = $activeMembers->keyBy('user_id')->map(fn($m) => $m->number_of_hands);

        $lastCompletedTurnCount = TontineTurn::where('plan_id', $plan->id)->where('status', 'completed')->count();
        $turnCount = $lastCompletedTurnCount + 1;

        foreach ($remainingOrder as $pos) {
            $receiverHands = $memberHandsMap[$pos['user_id']] ?? 1;
            $potAmount     = $plan->contribution_amount * ($totalHands - $receiverHands);

            TontineTurn::create([
                'plan_id'              => $plan->id,
                'turn_number'          => $turnCount,
                'receiver_id'          => $pos['user_id'],
                'receiver_hand_number' => $pos['hand_number'],
                'expected_amount'      => $potAmount,
                'scheduled_date'       => $currentDate->copy(),
                'status'               => $turnCount === ($lastCompletedTurnCount + 1) ? 'collecting' : 'pending',
            ]);

            match ($plan->frequency) {
                'daily'   => $currentDate->addDay(),
                'weekly'  => $currentDate->addWeek(),
                'monthly' => $currentDate->addMonthNoOverflow(),
                default   => null,
            };
            $turnCount++;
        }

        if ($turnCount === $lastCompletedTurnCount + 1) {
            $this->endTontine($plan);
        } else {
            $newCurrent = TontineTurn::where('plan_id', $plan->id)->where('status', 'collecting')->first();
            if ($newCurrent) $this->initiateContributionLocks($plan, $newCurrent);
        }
    }

    private function endTontine(Plan $plan): void
    {
        $plan->update(['status' => 'completed', 'completed_at' => now()]);

        foreach ($plan->members as $member) {
            if (!$member->user_id) continue;

            if ($member->caution_status === 'paid') {
                $amount = ($plan->caution_amount ?? $plan->contribution_amount) * $member->number_of_hands;
                try {
                    $this->walletService->release(
                        $member->user,
                        $plan->id,
                        $amount,
                        "Restitution caution tontine \"{$plan->name}\""
                    );
                    $member->update(['caution_status' => 'released', 'caution_released_at' => now()]);
                    $this->notificationService->success(
                        $member->user,
                        'Tontine terminée !',
                        "Votre caution de " . number_format($amount, 0, ',', ' ') .
                        " FCFA a été restituée. La tontine \"{$plan->name}\" est terminée."
                    );
                } catch (\Exception $e) {
                    Log::error("endTontine: impossible de restituer la caution du membre {$member->id} : " . $e->getMessage());
                    $this->notificationService->error(
                        $member->user,
                        'Erreur restitution caution',
                        "Impossible de restituer votre caution pour la tontine \"{$plan->name}\"."
                    );
                }
            } elseif ($member->caution_status === 'used') {
                $this->notificationService->info(
                    $member->user,
                    'Tontine terminée',
                    "La tontine \"{$plan->name}\" est terminée. Votre caution a été utilisée pour couvrir " .
                    "un retard de paiement et ne sera pas restituée."
                );
            } else {
                $this->notificationService->success(
                    $member->user,
                    'Tontine terminée !',
                    "La tontine \"{$plan->name}\" est terminée."
                );
            }
        }
    }

    // ─────────────────────────────────────────────
    // LECTURE
    // ─────────────────────────────────────────────

    /**
     * Retourne le tour en cours (status = 'collecting'), ou null.
     */
    public function getCurrentTurn(Plan $plan): ?array
    {
        $turn = TontineTurn::where('plan_id', $plan->id)
            ->where('status', 'collecting')
            ->first();

        if (!$turn) return null;

        return [
            'id'               => $turn->id,
            'turn_number'      => $turn->turn_number,
            'receiver_id'      => $turn->receiver_id,
            'expected_amount'  => $turn->expected_amount,
            'collected_amount' => $turn->collected_amount ?? 0,
            'status'           => $turn->status,
            'scheduled_date'   => $turn->scheduled_date,
            'distributed_at'   => $turn->distribution_date ?? null,
        ];
    }

    /**
     * Retourne la somme des mains des membres actifs.
     */
    public function getTotalHands(Plan $plan): int
    {
        return (int) $plan->members()
            ->where('status', 'active')
            ->sum('number_of_hands');
    }

    /**
     * Retourne tous les tours d'une tontine.
     */
    public function getTurns(Plan $plan): array
    {
        return TontineTurn::where('plan_id', $plan->id)
            ->orderBy('turn_number')
            ->get()
            ->map(fn($t) => [
                'id'               => $t->id,
                'turn_number'      => $t->turn_number,
                'receiver_id'      => $t->receiver_id,
                'expected_amount'  => $t->expected_amount,
                'collected_amount' => $t->collected_amount ?? 0,
                'status'           => $t->status,
                'scheduled_date'   => $t->scheduled_date,
                'distributed_at'   => $t->distribution_date ?? null,
            ])
            ->toArray();
    }

    /**
     * Retourne tous les membres d'une tontine avec leur profil utilisateur.
     */
    public function getMembers(Plan $plan): array
    {
        return $plan->members()
            ->with('user:id,name,phone')
            ->get()
            ->map(fn($m) => [
                'id'              => $m->id,
                'user_id'         => $m->user_id,
                'phone'           => $m->phone,
                'status'          => $m->status,
                'role'            => $m->role,
                'number_of_hands' => $m->number_of_hands,
                'caution_status'  => $m->caution_status,
                'joined_at'       => $m->joined_at,
                'user'            => $m->user ? [
                    'id'    => $m->user->id,
                    'name'  => $m->user->name,
                    'phone' => $m->user->phone,
                ] : null,
            ])
            ->toArray();
    }
}
