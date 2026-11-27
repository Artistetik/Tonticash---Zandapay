<?php

namespace App\Http\Controllers;

use App\Models\Plan;
use App\Models\PlanMember;
use App\Models\Notification;
use App\Services\TontineService;
use App\Services\WalletService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

/**
 * @group Tontines
 *
 * Création, gestion et participation aux tontines de groupe.
 */
class TontineController extends Controller
{
    public function __construct(
        private TontineService $tontineService,
        private WalletService $walletService,
    ) {}

    // ─────────────────────────────────────────────
    // CRÉATION
    // ─────────────────────────────────────────────

    /**
     * Créer une nouvelle tontine.
     * POST /api/tontines
     */
    public function store(Request $request)
    {
        $validated = $request->validate([
            'name'                   => 'required|string|max:100',
            'description'            => 'nullable|string|max:500',
            'contribution_amount'    => 'required|integer|min:500',
            'frequency'              => 'required|in:daily,weekly',
            'max_members'            => 'required|integer|min:2|max:50',
            'max_hands_per_member'   => 'nullable|integer|min:1|max:2',
            'contribution_day_of_week' => 'nullable|integer|min:0|max:6',
            'payment_deadline_time'  => 'nullable|date_format:H:i',
            'grace_period_hours'     => 'nullable|integer|min:1|max:72',
            'guarantee_percentage'   => 'nullable|integer|in:0,25,50,100',
        ], [
            'name.required'             => 'Le nom de la tontine est obligatoire',
            'contribution_amount.min'   => 'Le montant minimum de cotisation est 500 FCFA',
            'max_members.min'           => 'Une tontine doit comporter au moins 2 participants',
            'max_members.max'           => 'Une tontine ne peut pas dépasser 50 participants',
            'frequency.in'              => 'La fréquence doit être : chaque jour (daily) ou chaque semaine (weekly)',
            'max_hands_per_member.max'  => 'Maximum 2 mains par participant',
        ]);

        $user = $request->user();

        // Max 3 tontines actives par utilisateur
        $activeTontines = Plan::where('user_id', $user->id)
            ->where('type', 'group')
            ->whereIn('status', ['pending', 'active'])
            ->count();

        if ($activeTontines >= 3) {
            return response()->json([
                'success' => false,
                'message' => 'Vous ne pouvez pas gérer plus de 3 tontines actives simultanément',
            ], 422);
        }

        $guaranteePercent = $validated['guarantee_percentage'] ?? 100;
        $cautionAmount    = (int) round($validated['contribution_amount'] * $guaranteePercent / 100);

        $plan = Plan::create([
            'user_id'                => $user->id,
            'name'                   => $validated['name'],
            'objective'              => $validated['description'] ?? null,
            'type'                   => 'group',
            'status'                 => 'pending',
            'contribution_amount'    => $validated['contribution_amount'],
            'frequency'              => $validated['frequency'],
            'max_members'            => $validated['max_members'],
            'max_hands_per_member'   => $validated['max_hands_per_member'] ?? 2,
            'contribution_day_of_week' => $validated['contribution_day_of_week'] ?? null,
            'grace_period_hours'     => $validated['grace_period_hours'] ?? 24,
            'payment_deadline_time'  => $validated['payment_deadline_time'] ?? '20:00',
            'guarantee_percentage'   => $guaranteePercent,
            'caution_amount'         => $cautionAmount,
            'rotation_order_locked'  => false,
            'current_amount'         => 0,
        ]);

        // Le créateur rejoint automatiquement (role admin, pas de caution pour lui)
        $plan->members()->create([
            'user_id'          => $user->id,
            'phone'            => $user->phone,
            'status'           => 'active',
            'role'             => 'admin',
            'number_of_hands'  => 1,
            'joined_at'        => now(),
            'caution_status'   => 'none',
        ]);

        Log::info('TontineController::store', ['plan_id' => $plan->id, 'user_id' => $user->id]);

        return response()->json([
            'success' => true,
            'message' => 'Tontine créée avec succès. Invitez maintenant vos participants !',
            'tontine' => [
                'id'                  => $plan->id,
                'name'                => $plan->name,
                'contribution_amount' => $plan->contribution_amount,
                'frequency'           => $plan->frequency,
                'max_members'         => $plan->max_members,
                'status'              => $plan->status,
                'guarantee_percentage' => $plan->guarantee_percentage,
                'caution_per_hand'    => $plan->caution_amount,
            ],
        ], 201);
    }

    // ─────────────────────────────────────────────
    // INVITATION
    // ─────────────────────────────────────────────

    /**
     * Inviter un membre par numéro de téléphone.
     * POST /api/tontines/{id}/invite
     */
    public function invite(Request $request, $id)
    {
        $request->validate([
            'phone'          => 'required|string|min:8',
            'number_of_hands'=> 'sometimes|integer|min:1|max:2',
        ], [
            'phone.required'          => 'Le numéro de téléphone est obligatoire',
            'number_of_hands.integer' => 'Le nombre de mains doit être 1 ou 2',
            'number_of_hands.max'     => 'Maximum 2 mains par participant',
        ]);

        try {
            $plan = Plan::where('id', $id)->where('type', 'group')->first();

            if (!$plan) {
                return response()->json(['success' => false, 'message' => 'Tontine introuvable'], 404);
            }

            if ($plan->user_id !== $request->user()->id) {
                return response()->json(['success' => false, 'message' => 'Seul l\'organisateur peut inviter des membres. Reconnectez-vous avec le bon compte.'], 403);
            }

            $numberOfHands = (int) ($request->number_of_hands ?? 1);
            $member = $this->tontineService->inviteMember($plan, $request->phone, $request->user(), $numberOfHands);

            $invitationUrl = config('app.frontend_url', 'http://localhost:5173')
                . '/tontine/join/' . $member->invitation_token;

            return response()->json([
                'success'        => true,
                'message'        => 'Invitation générée avec succès',
                'member'         => $member->only(['id', 'phone', 'status', 'invitation_token']),
                'invitation_url' => $invitationUrl,
            ], 201);
        } catch (\Exception $e) {
            Log::error('TontineController::invite', ['plan_id' => $id, 'error' => $e->getMessage()]);
            return response()->json(['success' => false, 'message' => $e->getMessage()], 400);
        }
    }

    // ─────────────────────────────────────────────
    // APERÇU PUBLIC (avant d'accepter l'invitation)
    // ─────────────────────────────────────────────

    /**
     * Aperçu de la tontine via token (route publique).
     * GET /api/tontines/preview/{token}
     */
    public function preview($token)
    {
        $member = PlanMember::where('invitation_token', $token)
            ->where('status', 'invited')
            ->with('plan.user')
            ->first();

        if (!$member) {
            return response()->json(['success' => false, 'message' => 'Invitation invalide ou expirée'], 404);
        }

        if ($member->invitation_sent_at && $member->invitation_sent_at->addDays(7)->isPast()) {
            return response()->json(['success' => false, 'message' => "L'invitation a expiré (7 jours)"], 410);
        }

        $plan = $member->plan;
        $activeMembers = $plan->members()->whereIn('status', ['active', 'invited'])->count();

        return response()->json([
            'success'      => true,
            'tontine'      => [
                'id'                  => $plan->id,
                'name'                => $plan->name,
                'description'         => $plan->objective,
                'contribution_amount' => $plan->contribution_amount,
                'frequency'           => $plan->frequency,
                'max_members'         => $plan->max_members,
                'current_members'     => $activeMembers,
                'max_hands_allowed'   => $member->number_of_hands ?? 1,
                'start_date'          => $plan->start_date,
                'payment_deadline'    => $plan->payment_deadline_time,
                'creator'             => $plan->user->only(['name']),
            ],
            'caution_info' => [
                'amount_per_hand'      => $plan->caution_amount ?? $plan->contribution_amount,
                'guarantee_percentage' => $plan->guarantee_percentage ?? 100,
                'description'          => 'La caution est bloquée dans votre portefeuille et restituée à la fin de la tontine.',
                'required_balance'     => $plan->caution_amount ?? $plan->contribution_amount,
            ],
        ]);
    }

    // ─────────────────────────────────────────────
    // REJOINDRE (avec lock de la caution)
    // ─────────────────────────────────────────────

    /**
     * Rejoindre une tontine via token d'invitation.
     * POST /api/tontines/join/{token}
     */
    public function join(Request $request, $token)
    {
        $user = $request->user();

        // Récupérer l'invitation et le max assigné par l'admin
        $memberPreview = PlanMember::where('invitation_token', $token)->where('status', 'invited')->first();
        $maxHandsByAdmin = $memberPreview ? (int) $memberPreview->number_of_hands : 1;

        // Utiliser le choix de l'invité, dans la limite du max assigné par l'admin
        $requestedHands = $request->has('number_of_hands') ? (int) $request->number_of_hands : $maxHandsByAdmin;
        $numberOfHands  = max(1, min($requestedHands, $maxHandsByAdmin));

        // Mettre à jour le nombre de mains dans l'enregistrement si l'invité en choisit moins
        if ($memberPreview && $numberOfHands !== $maxHandsByAdmin) {
            $memberPreview->number_of_hands = $numberOfHands;
            $memberPreview->save();
        }

        // Pré-vérification du solde
        if ($memberPreview) {
            $plan = Plan::find($memberPreview->plan_id);
            if ($plan) {
                $cautionRequired = ($plan->caution_amount ?? $plan->contribution_amount) * $numberOfHands;
                $wallet          = $this->walletService->getOrCreate($user);
                if ($wallet->available_balance < $cautionRequired) {
                    $formatted = number_format($cautionRequired, 0, ',', ' ');
                    return response()->json([
                        'success'          => false,
                        'message'          => "Solde insuffisant. Caution requise : {$formatted} FCFA. Rechargez votre portefeuille.",
                        'caution_required' => $cautionRequired,
                        'wallet_balance'   => $wallet->available_balance,
                    ], 422);
                }
            }
        }

        try {
            $member = $this->tontineService->joinTontine($token, $user, $numberOfHands);
            $plan   = $member->plan;
            $caution = ($plan->caution_amount ?? $plan->contribution_amount) * $numberOfHands;

            return response()->json([
                'success' => true,
                'message' => "Bienvenue dans la tontine \"{$plan->name}\" !",
                'member'  => $member->only(['id', 'status', 'number_of_hands', 'caution_status']),
                'summary' => [
                    'number_of_hands'       => $numberOfHands,
                    'caution_locked'        => $caution,
                    'contribution_per_turn' => $plan->contribution_amount * $numberOfHands,
                    'message'               => "Vous recevrez le pot {$numberOfHands} fois. Caution de "
                        . number_format($caution, 0, ',', ' ') . ' FCFA bloquée.',
                ],
            ]);
        } catch (\Exception $e) {
            Log::error('TontineController::join', ['token' => $token, 'error' => $e->getMessage()]);
            return response()->json(['success' => false, 'message' => $e->getMessage()], 400);
        }
    }

    // ─────────────────────────────────────────────
    // ORDRE DE ROTATION
    // ─────────────────────────────────────────────

    /**
     * L'admin définit l'ordre de rotation (drag-and-drop frontend).
     * POST /api/tontines/{id}/set-order
     * Body: { "order": [{"member_id": 3, "hand_number": 1}, ...] }
     */
    public function setOrder(Request $request, $id)
    {
        $request->validate([
            'order'               => 'required|array|min:1',
            'order.*.member_id'   => 'required|integer',
            'order.*.hand_number' => 'required|integer|min:1',
        ], [
            'order.required'             => "L'ordre de rotation est obligatoire",
            'order.*.member_id.required' => 'Chaque position doit avoir un member_id',
        ]);

        try {
            $plan = Plan::where('id', $id)->where('type', 'group')->first();
            if (!$plan) return response()->json(['success' => false, 'message' => 'Tontine introuvable'], 404);
            if ($plan->user_id !== $request->user()->id) return response()->json(['success' => false, 'message' => "Seul l'organisateur peut modifier l'ordre. Reconnectez-vous avec le bon compte."], 403);

            // Résoudre member_id → user_id pour le service
            $order = [];
            foreach ($request->order as $pos) {
                $planMember = PlanMember::where('id', $pos['member_id'])
                    ->where('plan_id', $plan->id)
                    ->whereIn('status', ['active', 'invited']) // l'admin peut définir l'ordre avant que tout le monde rejoigne
                    ->first();

                if (!$planMember) {
                    return response()->json([
                        'success' => false,
                        'message' => "Membre #{$pos['member_id']} invalide ou inactif",
                    ], 422);
                }

                $order[] = [
                    'member_id'   => $planMember->id,
                    'user_id'     => $planMember->user_id,
                    'hand_number' => (int) $pos['hand_number'],
                ];
            }

            $this->tontineService->setRotationOrder($plan, $order, $request->user());

            return response()->json([
                'success' => true,
                'message' => "Ordre de rotation enregistré. Vous pouvez encore le modifier avant de le verrouiller.",
                'order'   => $order,
            ]);
        } catch (\Exception $e) {
            Log::error('TontineController::setOrder', ['plan_id' => $id, 'error' => $e->getMessage()]);
            return response()->json(['success' => false, 'message' => $e->getMessage()], 400);
        }
    }

    /**
     * Verrouiller l'ordre de rotation (immuable après cette action).
     * POST /api/tontines/{id}/lock-order
     */
    public function lockOrder(Request $request, $id)
    {
        try {
            $plan = Plan::where('id', $id)->where('type', 'group')->first();
            if (!$plan) return response()->json(['success' => false, 'message' => 'Tontine introuvable'], 404);
            if ($plan->user_id !== $request->user()->id) return response()->json(['success' => false, 'message' => "Seul l'organisateur peut verrouiller l'ordre. Reconnectez-vous avec le bon compte."], 403);

            $this->tontineService->lockRotationOrder($plan, $request->user());

            // Notifier les membres
            $plan->members()->where('status', 'active')->get()->each(function ($member) use ($plan, $request) {
                if ($member->user_id && $member->user_id !== $request->user()->id) {
                    Notification::create([
                        'user_id'  => $member->user_id,
                        'type'     => 'info',
                        'title'    => 'Ordre de rotation verrouillé',
                        'message'  => "L'ordre de passage pour la tontine \"{$plan->name}\" a été définitivement validé.",
                        'is_read'  => false,
                        'data'     => ['actionUrl' => '/groups/' . $plan->id, 'plan_id' => $plan->id],
                    ]);
                }
            });

            return response()->json([
                'success' => true,
                'message' => "Ordre verrouillé. Il ne peut plus être modifié. Vous pouvez maintenant démarrer la tontine.",
            ]);
        } catch (\Exception $e) {
            Log::error('TontineController::lockOrder', ['plan_id' => $id, 'error' => $e->getMessage()]);
            return response()->json(['success' => false, 'message' => $e->getMessage()], 400);
        }
    }

    // ─────────────────────────────────────────────
    // DÉMARRAGE
    // ─────────────────────────────────────────────

    /**
     * Démarrer la tontine (ordre doit être verrouillé).
     * POST /api/tontines/{id}/start
     */
    public function start(Request $request, $id)
    {
        try {
            $plan = Plan::where('id', $id)->where('type', 'group')->first();
            if (!$plan) return response()->json(['success' => false, 'message' => 'Tontine introuvable'], 404);
            if ($plan->user_id !== $request->user()->id) return response()->json(['success' => false, 'message' => "Seul l'organisateur peut démarrer la tontine. Reconnectez-vous avec le bon compte."], 403);

            $this->tontineService->startTontine($plan, $request->user());
            $plan->refresh();
            $totalHands = $this->tontineService->getTotalHands($plan);

            // Notifier tous les membres
            $plan->members()->where('status', 'active')->get()->each(function ($member) use ($plan, $totalHands) {
                if ($member->user_id) {
                    Notification::create([
                        'user_id'  => $member->user_id,
                        'type'     => 'success',
                        'title'    => 'Tontine démarrée !',
                        'message'  => "La tontine \"{$plan->name}\" a officiellement démarré. Les cotisations commencent.",
                        'is_read'  => false,
                        'data'     => ['actionUrl' => '/groups/' . $plan->id, 'plan_id' => $plan->id, 'total_turns' => $totalHands],
                    ]);
                }
            });

            return response()->json([
                'success' => true,
                'message' => 'Tontine démarrée ! Les cotisations du premier tour ont été initiées.',
                'summary' => [
                    'total_hands' => $totalHands,
                    'total_turns' => $totalHands,
                    'status'      => 'active',
                ],
            ]);
        } catch (\Exception $e) {
            Log::error('TontineController::start', ['plan_id' => $id, 'error' => $e->getMessage()]);
            return response()->json(['success' => false, 'message' => $e->getMessage()], 400);
        }
    }

    // ─────────────────────────────────────────────
    // SUPPRESSION
    // ─────────────────────────────────────────────

    /**
     * Supprimer une tontine en préparation (aucun invité, créateur seulement).
     * DELETE /api/tontines/{id}
     */
    public function destroy(Request $request, $id)
    {
        $plan = Plan::where('id', $id)->where('type', 'group')->first();

        if (!$plan) {
            return response()->json(['success' => false, 'message' => 'Tontine introuvable'], 404);
        }
        if ($plan->user_id !== $request->user()->id) {
            return response()->json(['success' => false, 'message' => 'Non autorisé'], 403);
        }
        if ($plan->status !== 'pending') {
            return response()->json(['success' => false, 'message' => 'Seule une tontine en préparation peut être supprimée'], 422);
        }

        // Refuser si des invitations ont déjà été envoyées (membre != admin seul)
        $memberCount = $plan->members()->count();
        if ($memberCount > 1) {
            return response()->json([
                'success' => false,
                'message' => 'Impossible : des invitations ont déjà été envoyées à des membres.',
            ], 422);
        }

        $plan->members()->delete();
        $plan->delete();

        Log::info('TontineController::destroy — tontine en setup supprimée', [
            'plan_id' => $plan->id, 'user_id' => $request->user()->id,
        ]);

        return response()->json(['success' => true, 'message' => 'Tontine supprimée avec succès']);
    }

    // ─────────────────────────────────────────────
    // EXCLUSION D'UN MEMBRE (ADMIN)
    // ─────────────────────────────────────────────

    /**
     * Exclure un membre d'une tontine.
     * POST /api/tontines/{id}/members/{memberId}/exclude
     */
    public function exclude(Request $request, $id, $memberId)
    {
        $user = $request->user();
        $plan = Plan::where('id', $id)->where('type', 'group')->first();

        if (!$plan) {
            return response()->json(['message' => 'Tontine introuvable.'], 404);
        }

        // Seul l'admin (créateur) peut exclure
        $isAdmin = $plan->members()
            ->where('user_id', $user->id)
            ->where('role', 'admin')
            ->exists();
        if (!$isAdmin) {
            return response()->json(['message' => 'Accès refusé. Seul l\'organisateur peut exclure un membre.'], 403);
        }

        if ($plan->status === 'completed') {
            return response()->json(['message' => 'La tontine est terminée.'], 422);
        }

        $member = PlanMember::where('id', $memberId)
            ->where('plan_id', $plan->id)
            ->whereIn('status', ['active', 'joined', 'invited'])
            ->first();

        if (!$member) {
            return response()->json(['message' => 'Membre introuvable ou déjà exclu.'], 404);
        }

        try {
            $this->tontineService->excludeMember($plan, $member, $user);
            return response()->json(['success' => true, 'message' => 'Membre exclu avec succès.']);
        } catch (\RuntimeException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }

    // ─────────────────────────────────────────────
    // LECTURE
    // ─────────────────────────────────────────────

    /**
     * Liste des tontines de l'utilisateur (créées + rejointes).
     * GET /api/tontines
     */
    public function index(Request $request)
    {
        $user = $request->user();

        $created = Plan::where('user_id', $user->id)
            ->where('type', 'group')
            ->withCount(['members as member_count' => fn($q) => $q->whereIn('status', ['active', 'invited'])])
            ->orderByDesc('created_at')
            ->get();

        $joined = Plan::where('type', 'group')
            ->where('user_id', '!=', $user->id)
            ->whereHas('members', fn($q) => $q->where('user_id', $user->id)->whereIn('status', ['active', 'defaulted']))
            ->withCount(['members as member_count' => fn($q) => $q->whereIn('status', ['active', 'invited'])])
            ->with(['user:id,name'])
            ->orderByDesc('created_at')
            ->get();

        $format = fn(Plan $p, bool $isCreator) => [
            'id'                  => $p->id,
            'name'                => $p->name,
            'status'              => $p->status,
            'contribution_amount' => $p->contribution_amount,
            'frequency'           => $p->frequency,
            'member_count'        => $p->member_count,
            'max_members'         => $p->max_members,
            'is_creator'          => $isCreator,
            'rotation_locked'     => (bool) $p->rotation_order_locked,
            'created_at'          => $p->created_at,
        ];

        return response()->json([
            'success' => true,
            'created' => $created->map(fn($p) => $format($p, true)),
            'joined'  => $joined->map(fn($p) => $format($p, false)),
        ]);
    }

    /**
     * Détails complets d'une tontine.
     * GET /api/tontines/{id}
     */
    public function show(Request $request, $id)
    {
        $plan = Plan::where('id', $id)
            ->where('type', 'group')
            ->with(['user:id,name,phone', 'members.user:id,name,phone'])
            ->first();

        if (!$plan) {
            return response()->json(['success' => false, 'message' => 'Tontine non trouvée'], 404);
        }

        $user      = $request->user();
        $isCreator = $plan->user_id === $user->id;
        $isMember  = $plan->members->where('user_id', $user->id)
            ->whereIn('status', ['active', 'invited', 'defaulted'])
            ->isNotEmpty();

        if (!$isCreator && !$isMember) {
            return response()->json(['success' => false, 'message' => 'Accès non autorisé'], 403);
        }

        $currentTurn = $this->tontineService->getCurrentTurn($plan);
        $totalHands  = $this->tontineService->getTotalHands($plan);
        $myMember    = $plan->members->where('user_id', $user->id)->first();

        return response()->json([
            'success' => true,
            'tontine' => [
                'id'                    => $plan->id,
                'name'                  => $plan->name,
                'description'           => $plan->objective,
                'status'                => $plan->status,
                'contribution_amount'   => $plan->contribution_amount,
                'frequency'             => $plan->frequency,
                'max_members'           => $plan->max_members,
                'max_hands_per_member'  => $plan->max_hands_per_member ?? 2,
                'grace_period_hours'    => $plan->grace_period_hours ?? 24,
                'payment_deadline_time' => $plan->payment_deadline_time ?? '20:00',
                'rotation_order_locked' => (bool) $plan->rotation_order_locked,
                'rotation_order_draft'  => $isCreator ? $plan->rotation_order_draft : null,
                'total_hands'           => $totalHands,
                'current_turn'          => $currentTurn,
                'start_date'            => $plan->start_date,
                'created_at'            => $plan->created_at,
                'creator'               => $plan->user->only(['id', 'name', 'phone']),
                'is_creator'            => $isCreator,
                'my_member'             => $myMember ? [
                    'id'              => $myMember->id,
                    'status'          => $myMember->status,
                    'number_of_hands' => $myMember->number_of_hands,
                    'caution_status'  => $myMember->caution_status,
                    'role'            => $myMember->role,
                ] : null,
            ],
        ]);
    }

    /**
     * Liste des tours d'une tontine.
     * GET /api/tontines/{id}/turns
     */
    public function turns(Request $request, $id)
    {
        $plan = Plan::where('id', $id)->where('type', 'group')->first();
        if (!$plan) {
            return response()->json(['success' => false, 'message' => 'Tontine non trouvée'], 404);
        }

        $user = $request->user();
        $hasAccess = $plan->user_id === $user->id
            || $plan->members()->where('user_id', $user->id)->whereIn('status', ['active', 'defaulted'])->exists();

        if (!$hasAccess) {
            return response()->json(['success' => false, 'message' => 'Accès non autorisé'], 403);
        }

        return response()->json(['success' => true, 'turns' => $this->tontineService->getTurns($plan)]);
    }

    /**
     * Liste des membres avec statut de caution.
     * GET /api/tontines/{id}/members
     */
    public function members(Request $request, $id)
    {
        $plan = Plan::where('id', $id)->where('type', 'group')->first();
        if (!$plan) {
            return response()->json(['success' => false, 'message' => 'Tontine non trouvée'], 404);
        }

        $user = $request->user();
        $hasAccess = $plan->user_id === $user->id
            || $plan->members()->where('user_id', $user->id)->whereIn('status', ['active', 'defaulted'])->exists();

        if (!$hasAccess) {
            return response()->json(['success' => false, 'message' => 'Accès non autorisé'], 403);
        }

        return response()->json(['success' => true, 'members' => $this->tontineService->getMembers($plan)]);
    }
}
