<?php

namespace App\Http\Controllers;

use App\Http\Requests\AdminResetPasswordRequest;
use App\Http\Requests\AdminSendNotificationRequest;
use App\Models\User;
use App\Models\Transaction;
use App\Models\Plan;
use App\Models\Wallet;
use App\Models\Notification;
use App\Services\AnalyticsService;
use App\Services\LedgerService;
use App\Services\WalletService;
use FedaPay\FedaPay;
use FedaPay\Payout;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * @group Administration
 *
 * Endpoints réservés aux administrateurs pour la gestion de la plateforme.
 */
class AdminController extends Controller
{
    public function getStats(Request $request)
    {
        // Agrégats lourds mis en cache 5 minutes (COUNT + SUM sur toute la table).
        // 6 requêtes séparées → 1 seule requête SQL avec sous-sélections.
        $agg = Cache::remember('admin:stats', 300, function () {
            return DB::selectOne("
                SELECT
                    (SELECT COUNT(*)                FROM users        WHERE deleted_at IS NULL)                                              AS users_count,
                    (SELECT COALESCE(SUM(amount),0) FROM transactions WHERE type = 'deposit'    AND status = 'completed')                   AS total_deposits,
                    (SELECT COALESCE(SUM(amount),0) FROM transactions WHERE type = 'withdrawal' AND status = 'completed')                   AS total_withdrawals,
                    (SELECT COUNT(*)                FROM transactions WHERE type = 'withdrawal' AND status = 'pending')                      AS pending_withdrawals,
                    (SELECT COUNT(*)                FROM transactions WHERE type = 'deposit'    AND status = 'failed')                       AS failed_deposits,
                    (SELECT COUNT(*)                FROM plans         WHERE type = 'group'     AND status = 'active' AND deleted_at IS NULL) AS active_tontines,
                    (SELECT COUNT(*)
                     FROM transactions t
                     JOIN wallets w ON w.id = t.wallet_id
                     JOIN users u   ON u.id = t.user_id
                     WHERE t.type = 'withdrawal'
                       AND t.status = 'pending'
                       AND u.created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)
                       AND w.available_balance > 0
                       AND t.amount >= (w.available_balance * 0.90))                                                                        AS suspicious_withdrawals
            ");
        });

        // Transactions récentes : toujours fraîches (pas de cache — données temps réel).
        // with('user:id,name') = 2 requêtes (eager loading, pas de N+1).
        $recentTransactions = Transaction::with('user:id,name')->latest()->limit(5)->get();

        return response()->json([
            'users_count'                    => (int) ($agg->users_count            ?? 0),
            'total_deposits'                 => (int) ($agg->total_deposits          ?? 0),
            'total_withdrawals'              => (int) ($agg->total_withdrawals       ?? 0),
            'pending_withdrawals_count'      => (int) ($agg->pending_withdrawals     ?? 0),
            'failed_deposits_count'          => (int) ($agg->failed_deposits         ?? 0),
            'active_tontines'                => (int) ($agg->active_tontines         ?? 0),
            'suspicious_withdrawals_count'   => (int) ($agg->suspicious_withdrawals  ?? 0),
            'recent_transactions'            => $recentTransactions,
        ]);
    }

    /**
     * Invalide le cache des stats admin.
     * À appeler après toute action qui modifie les agrégats (dépôt, retrait, création user…).
     */
    public static function invalidateStatsCache(): void
    {
        Cache::forget('admin:stats');
    }

    public function getUsers(Request $request)
    {
        $q       = $request->input('search', '');
        $role    = $request->input('role', 'all');
        $status  = $request->input('status', 'all');
        $perPage = min((int) $request->input('per_page', 15), 100);

        $query = User::withCount('plans')->latest();

        if ($q) {
            // Note: le champ 'phone' est chiffré en base → la recherche LIKE ne fonctionne pas.
            // La recherche par téléphone se fait via 'phone_hash' (SHA-256 du numéro normalisé).
            $phoneHash = hash('sha256', \App\Models\User::normalizePhone($q));
            $query->where(function ($sub) use ($q, $phoneHash) {
                $sub->where('name',       'like', "%{$q}%")
                    ->orWhere('email',     'like', "%{$q}%")
                    ->orWhere('phone_hash', $phoneHash);
            });
        }

        if ($role !== 'all') {
            $query->where('role', $role);
        }

        if ($status === 'active') {
            $query->where('is_active', true);
        } elseif ($status === 'blocked') {
            $query->where('is_active', false);
        }

        return response()->json($query->paginate($perPage));
    }

    public function getTransactions(Request $request)
    {
        $q       = $request->input('search', '');
        $perPage = min((int) $request->input('per_page', 15), 100);

        $query = Transaction::with(['user:id,name,email', 'plan:id,name', 'wallet:id,balance'])
            ->latest();

        if ($q) {
            $query->where(function ($sub) use ($q) {
                $sub->whereHas('user', fn($u) => $u->where('name', 'like', "%{$q}%"))
                    ->orWhere('reference_id', 'like', "%{$q}%")
                    ->orWhere('feda_reference', 'like', "%{$q}%");
            });
        }

        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }

        if ($request->filled('type')) {
            $query->where('type', $request->type);
        }

        return response()->json($query->paginate($perPage));
    }

    public function toggleUserStatus(Request $request, $id)
    {
        $user = User::findOrFail($id);

        if ($user->id === $request->user()->id) {
            return response()->json(['message' => 'Vous ne pouvez pas modifier votre propre statut.'], 403);
        }

        if ($user->role === 'admin') {
            return response()->json(['message' => 'Impossible de modifier le statut d\'un administrateur.'], 403);
        }

        if (!$user->is_active) {
            if (User::where('email', $user->email)
                    ->where('is_active', true)
                    ->where('id', '!=', $user->id)
                    ->exists()) {
                return response()->json([
                    'message' => 'Impossible d\'activer : une adresse email identique appartient déjà à un compte actif.',
                ], 422);
            }

            if ($user->phone_hash && User::where('phone_hash', $user->phone_hash)
                    ->where('is_active', true)
                    ->where('id', '!=', $user->id)
                    ->exists()) {
                return response()->json([
                    'message' => 'Impossible d\'activer : ce numéro de téléphone est déjà associé à un compte actif.',
                ], 422);
            }
        }

        $user->update(['is_active' => !$user->is_active]);

        return response()->json([
            'success'   => true,
            'is_active' => $user->is_active,
            'message'   => $user->is_active ? 'Utilisateur activé' : 'Utilisateur bloqué',
        ]);
    }

    // -------------------------------------------------------------------------
    // SUPPRESSION SÉCURISÉE (soft delete + audit log)
    // -------------------------------------------------------------------------

    public function deleteUser(Request $request, $id)
    {
        $user = User::findOrFail($id);

        if ($user->id === $request->user()->id) {
            return response()->json(['message' => 'Vous ne pouvez pas archiver votre propre compte.'], 403);
        }

        if ($user->role === 'admin') {
            return response()->json(['message' => 'Impossible d\'archiver un administrateur.'], 403);
        }

        DB::transaction(function () use ($user, $request) {
            // 1. Snapshot complet de l'utilisateur pour l'audit
            $userSnapshot = array_merge($user->toArray(), ['_phone_hash' => $user->getRawOriginal('phone_hash')]);

            // 2. Soft-delete en masse de tous les plans appartenant à l'utilisateur (1 requête)
            Plan::where('user_id', $user->id)->get()->each(function ($plan) use ($request) {
                $this->logAudit($request, 'delete_plan', 'plan', $plan->id, $plan->toArray(), "Plan archivé suite à l'archivage de l'utilisateur #{$plan->user_id}");
                $plan->delete();
            });

            // 3. Invalider les tokens actifs (sécurité)
            DB::table('personal_access_tokens')
                ->where('tokenable_id', $user->id)
                ->where('tokenable_type', User::class)
                ->delete();

            // 4. Libérer le phone_hash pour éviter les conflits d'unicité
            DB::table('users')->where('id', $user->id)->update(['phone_hash' => null]);

            // 5. Audit de l'utilisateur
            $this->logAudit($request, 'delete_user', 'user', $user->id, $userSnapshot, "Archivage du compte {$user->email}");

            // 6. Soft-delete l'utilisateur
            $user->delete();
        });

        return response()->json([
            'success' => true,
            'message' => "Compte archivé. Les données sont conservées et restaurables depuis la Corbeille.",
        ]);
    }

    public function deletePlan(Request $request, $id)
    {
        $plan = Plan::findOrFail($id);

        if ($plan->hasReceivedMoney()) {
            return response()->json([
                'success' => false,
                'message' => 'Ce plan ne peut pas être supprimé car il a déjà reçu des fonds.',
            ], 422);
        }

        DB::transaction(function () use ($plan, $request) {
            $this->logAudit($request, 'delete_plan', 'plan', $plan->id, $plan->toArray(), "Suppression définitive du plan '{$plan->name}' (user #{$plan->user_id})");
            $plan->contributionSchedule()->delete();
            $plan->tontineTurns()->delete();
            $plan->tontineContributions()->delete();
            $plan->members()->delete();
            $plan->transactions()->delete();
            $plan->forceDelete();
        });

        return response()->json([
            'success' => true,
            'message' => "Plan supprimé définitivement.",
        ]);
    }

    // -------------------------------------------------------------------------
    // CORBEILLE & RESTAURATION
    // -------------------------------------------------------------------------

    public function getTrash(Request $request)
    {
        $deletedUsers = User::onlyTrashed()
            ->latest('deleted_at')
            ->get(['id', 'name', 'email', 'deleted_at']);

        $deletedPlans = Plan::onlyTrashed()
            ->with(['user' => fn($q) => $q->withTrashed()->select('id', 'name', 'email')])
            ->latest('deleted_at')
            ->get(['id', 'name', 'type', 'current_amount', 'target_amount', 'user_id', 'deleted_at']);

        return response()->json([
            'deleted_users' => $deletedUsers,
            'deleted_plans' => $deletedPlans,
        ]);
    }

    public function restoreUser(Request $request, $id)
    {
        $user = User::withTrashed()->findOrFail($id);

        if (!$user->deleted_at) {
            return response()->json(['message' => 'Ce compte n\'est pas archivé.'], 422);
        }

        if (User::where('email', $user->email)->exists()) {
            return response()->json([
                'message' => 'Impossible de restaurer : une adresse email identique appartient déjà à un compte actif.',
            ], 422);
        }

        DB::transaction(function () use ($user, $request) {
            $user->restore();

            if ($user->getRawOriginal('phone')) {
                $decryptedPhone = $user->phone;
                $normalized = User::normalizePhone($decryptedPhone);
                $newHash = hash('sha256', $normalized);

                $hashConflict = User::where('phone_hash', $newHash)->where('id', '!=', $user->id)->exists();
                if (!$hashConflict) {
                    DB::table('users')->where('id', $user->id)->update(['phone_hash' => $newHash]);
                }
            }

            Plan::withTrashed()->where('user_id', $user->id)->restore();

            $this->logAudit($request, 'restore_user', 'user', $user->id, null, "Restauration du compte {$user->email}");
        });

        return response()->json([
            'success' => true,
            'message' => "Compte de {$user->name} restauré avec succès.",
        ]);
    }

    public function restorePlan(Request $request, $id)
    {
        $plan = Plan::withTrashed()->findOrFail($id);

        if (!$plan->deleted_at) {
            return response()->json(['message' => 'Ce plan n\'est pas archivé.'], 422);
        }

        $plan->restore();

        $this->logAudit($request, 'restore_plan', 'plan', $plan->id, null, "Restauration du plan '{$plan->name}'");

        return response()->json([
            'success' => true,
            'message' => "Plan '{$plan->name}' restauré avec succès.",
        ]);
    }

    public function getAuditLogs(Request $request)
    {
        $perPage = min((int) $request->input('per_page', 50), 200);

        $logs = DB::table('audit_logs')
            ->leftJoin('users as admin', 'audit_logs.user_id', '=', 'admin.id')
            ->select(
                'audit_logs.id',
                'audit_logs.action',
                'audit_logs.description',
                'audit_logs.target_type',
                'audit_logs.target_id',
                'audit_logs.ip_address',
                'audit_logs.created_at',
                'admin.name as admin_name',
                'admin.email as admin_email'
            )
            ->orderByDesc('audit_logs.created_at')
            ->paginate($perPage);

        return response()->json($logs);
    }

    // -------------------------------------------------------------------------
    // Méthode privée : écriture dans le journal d'audit
    // -------------------------------------------------------------------------

    private function logAudit(Request $request, string $action, string $targetType, int $targetId, ?array $snapshot, string $description): void
    {
        DB::table('audit_logs')->insert([
            'user_id'     => $request->user()->id,
            'action'      => $action,
            'description' => $description,
            'target_type' => $targetType,
            'target_id'   => $targetId,
            'target_data' => $snapshot ? json_encode($snapshot, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE) : null,
            'ip_address'  => $request->ip(),
            'created_at'  => now(),
            'updated_at'  => now(),
        ]);
    }

    public function resetUserPassword(AdminResetPasswordRequest $request, $id)
    {
        if ((int)$id === $request->user()->id) {
            return response()->json(['message' => 'Utilisez la page Paramètres pour changer votre propre mot de passe.'], 403);
        }

        $user = User::findOrFail($id);
        $user->update(['password' => \Illuminate\Support\Facades\Hash::make($request->validated()['password'])]);

        return response()->json([
            'success' => true,
            'message' => "Mot de passe de {$user->name} réinitialisé.",
        ]);
    }

    public function getPlans(Request $request)
    {
        $q       = $request->input('search', '');
        $status  = $request->input('status', 'all');
        $perPage = min((int) $request->input('per_page', 15), 100);

        $query = Plan::with('user:id,name,email')
            ->where('type', 'individual')
            ->latest();

        if ($q) {
            $query->where(function ($sub) use ($q) {
                $sub->where('name', 'like', "%{$q}%")
                    ->orWhereHas('user', fn($u) => $u->where('name', 'like', "%{$q}%")->orWhere('email', 'like', "%{$q}%"));
            });
        }

        if ($status !== 'all') {
            $query->where('status', $status);
        }

        return response()->json($query->paginate($perPage));
    }

    public function getTontines(Request $request)
    {
        $q       = $request->input('search', '');
        $status  = $request->input('status', 'all');
        $perPage = min((int) $request->input('per_page', 15), 100);

        $query = Plan::with(['user:id,name,email', 'members.user:id,name'])
            ->where('type', 'group')
            ->latest();

        if ($q) {
            $query->where(function ($sub) use ($q) {
                $sub->where('name', 'like', "%{$q}%")
                    ->orWhereHas('user', fn($u) => $u->where('name', 'like', "%{$q}%"));
            });
        }

        if ($status !== 'all') {
            $query->where('status', $status);
        }

        return response()->json($query->paginate($perPage));
    }

    public function getWallets(Request $request)
    {
        $wallets = Wallet::with('user:id,name,email')->latest()->paginate(50);
        return response()->json($wallets);
    }

    public function getAnomalies(Request $request)
    {
        $failedTransactions = Transaction::with(['user:id,name,email', 'plan:id,name'])
            ->where('status', 'failed')
            ->latest()
            ->limit(50)
            ->get();

        $pendingWithdrawals = Transaction::with(['user:id,name,email', 'wallet:id,available_balance'])
            ->where('type', 'withdrawal')
            ->where('status', 'pending')
            ->latest()
            ->limit(100)
            ->get(['id', 'user_id', 'wallet_id', 'amount', 'payment_method', 'feda_reference', 'reference_id', 'description', 'created_at', 'status']);

        // Retraits suspects : compte < 7 jours ET retrait > 90 % du solde wallet disponible
        // Indicateur de la Règle 3 du FraudDetectionService (sans stocker en DB).
        $suspiciousWithdrawals = Transaction::with(['user:id,name,email,created_at', 'wallet:id,available_balance'])
            ->where('type', 'withdrawal')
            ->where('status', 'pending')
            ->whereHas('user', function ($q) {
                $q->where('created_at', '>=', now()->subDays(7));
            })
            ->latest()
            ->limit(20)
            ->get(['id', 'user_id', 'wallet_id', 'amount', 'payment_method', 'reference_id', 'description', 'created_at', 'status'])
            ->filter(function ($tx) {
                $balance = (int) ($tx->wallet->available_balance ?? 0);
                return $balance > 0 && ($tx->amount / $balance) >= 0.90;
            })
            ->values();

        return response()->json([
            'failed_transactions'  => $failedTransactions,
            'pending_withdrawals'  => $pendingWithdrawals,
            'suspicious_withdrawals' => $suspiciousWithdrawals,
        ]);
    }

    /**
     * Approuve manuellement un retrait en attente (≥ 100 000 FCFA).
     * Déclenche le payout FedaPay via sendNow() puis marque la transaction comme completed.
     */
    public function approveWithdrawal(Request $request, $id)
    {
        try {
            $result = DB::transaction(function () use ($id) {
                // lockForUpdate : empêche deux admins d'approuver simultanément le même retrait
                $transaction = Transaction::where('type', 'withdrawal')
                    ->where('status', 'pending')
                    ->lockForUpdate()
                    ->findOrFail($id);

                if ($transaction->feda_reference) {
                    FedaPay::setApiKey(config('services.fedapay.secret_key'));
                    FedaPay::setEnvironment(config('services.fedapay.environment', 'sandbox'));
                    $payout = Payout::retrieve((int) $transaction->feda_reference);
                    $payout->sendNow();
                } else {
                    Log::warning('AdminController::approveWithdrawal - validation manuelle (sans référence FedaPay)', [
                        'transaction_id' => $transaction->id,
                        'user_id'        => $transaction->user_id,
                        'amount'         => $transaction->amount,
                    ]);
                }

                $transaction->update(['status' => 'completed']);

                Notification::create([
                    'user_id' => $transaction->user_id,
                    'type'    => 'withdrawal_approved',
                    'title'   => 'Retrait effectué',
                    'message' => 'Votre retrait de ' . number_format($transaction->amount, 0, ',', ' ') . ' FCFA a été validé et envoyé.',
                ]);

                Log::info('AdminController::approveWithdrawal', [
                    'transaction_id' => $transaction->id,
                    'user_id'        => $transaction->user_id,
                    'amount'         => $transaction->amount,
                    'feda_reference' => $transaction->feda_reference,
                ]);

                return $transaction->feda_reference
                    ? 'Retrait approuvé et envoyé via FedaPay'
                    : 'Retrait approuvé manuellement (sans FedaPay)';
            });

            return response()->json(['success' => true, 'message' => $result]);

        } catch (\Illuminate\Database\Eloquent\ModelNotFoundException $e) {
            return response()->json(['success' => false, 'message' => 'Ce retrait a déjà été traité ou est introuvable.'], 409);
        } catch (\Exception $e) {
            Log::error('AdminController::approveWithdrawal - Erreur', [
                'transaction_id' => $id,
                'error'          => $e->getMessage(),
            ]);
            return response()->json(['success' => false, 'message' => 'Échec : ' . $e->getMessage()], 500);
        }
    }

    /**
     * Rejette un retrait en attente et rembourse les fonds via WalletService.
     */
    public function rejectWithdrawal(Request $request, $id)
    {
        try {
            DB::transaction(function () use ($id) {
                // lockForUpdate : empêche un double rejet ou un rejet+approbation simultanés
                $transaction = Transaction::where('type', 'withdrawal')
                    ->where('status', 'pending')
                    ->lockForUpdate()
                    ->findOrFail($id);

                // Rembourse available_balance + crée transaction de remboursement + marque failed
                app(WalletService::class)->refundFailedWithdrawal($transaction);

                Notification::create([
                    'user_id' => $transaction->user_id,
                    'type'    => 'withdrawal_rejected',
                    'title'   => 'Retrait refusé',
                    'message' => 'Votre retrait de ' . number_format($transaction->amount, 0, ',', ' ') . ' FCFA a été refusé. Les fonds ont été remis sur votre solde disponible.',
                ]);
            });

            return response()->json(['success' => true, 'message' => 'Retrait rejeté et fonds remboursés']);

        } catch (\Illuminate\Database\Eloquent\ModelNotFoundException $e) {
            return response()->json(['success' => false, 'message' => 'Ce retrait a déjà été traité ou est introuvable.'], 409);
        } catch (\Exception $e) {
            Log::error('AdminController::rejectWithdrawal failed', [
                'transaction_id' => $id,
                'error'          => $e->getMessage(),
            ]);
            return response()->json(['success' => false, 'message' => 'Erreur lors du remboursement : ' . $e->getMessage()], 500);
        }
    }

    public function getPendingKYC(Request $request)
    {
        $users = User::whereIn('kyc_status', ['pending', 'in_review'])
            ->latest()
            ->get(['id', 'name', 'email', 'kyc_status', 'kyc_session_id', 'created_at']);

        return response()->json(['data' => $users]);
    }

    // -------------------------------------------------------------------------
    // VUE DÉTAILLÉE D'UN UTILISATEUR (plans + wallet + transactions récentes)
    // -------------------------------------------------------------------------

    public function getUserDetails(Request $request, $id)
    {
        $user = User::withCount('plans')->findOrFail($id);

        $plans = Plan::where('user_id', $id)
            ->latest()
            ->get(['id', 'name', 'type', 'status', 'current_amount', 'target_amount',
                   'frequency', 'start_date', 'withdrawal_date',
                   'expected_contributions', 'actual_contributions']);

        $wallet = Wallet::where('user_id', $id)->first();

        $transactions = \App\Models\Transaction::where('user_id', $id)
            ->latest()
            ->limit(20)
            ->get(['id', 'type', 'amount', 'status', 'payment_method',
                   'reference_id', 'created_at']);

        return response()->json([
            'user'         => $user,
            'plans'        => $plans,
            'wallet'       => $wallet,
            'transactions' => $transactions,
        ]);
    }

    public function getUserAnalytics(Request $request, int $id, AnalyticsService $analyticsService)
    {
        $user = User::findOrFail($id);
        $metrics = $analyticsService->getUserMetrics($user);
        return response()->json(['user' => $user->only(['id', 'name', 'email', 'created_at']), 'metrics' => $metrics]);
    }

    // -------------------------------------------------------------------------
    // KYC — Approbation / Rejet d'un document d'identité
    // -------------------------------------------------------------------------

    public function approveKYC(Request $request, $id)
    {
        $user = User::findOrFail((int) $id);

        if ($user->kyc_status === 'approved') {
            return response()->json(['message' => 'Ce KYC est déjà approuvé.'], 422);
        }

        $oldStatus = $user->kyc_status ?? 'not_started';
        $user->update(['kyc_status' => 'approved']);

        Notification::create([
            'user_id' => $user->id,
            'type'    => 'success',
            'title'   => 'Identité vérifiée',
            'message' => 'Votre vérification d\'identité (KYC) a été approuvée. Vous avez accès à toutes les fonctionnalités.',
            'is_read' => false,
            'data'    => ['actionUrl' => '/profile'],
        ]);

        $this->logAudit(
            $request,
            'kyc_approved',
            'user',
            $user->id,
            ['old_status' => $oldStatus, 'new_status' => 'approved'],
            "KYC de {$user->email} approuvé par l'administrateur"
        );

        return response()->json([
            'success' => true,
            'message' => 'KYC approuvé. L\'utilisateur a été notifié.',
        ]);
    }

    public function rejectKYC(Request $request, $id)
    {
        $user = User::findOrFail((int) $id);

        // Bloquer si déjà approuvé ou déjà rejeté (évite les doubles notifications)
        if ($user->kyc_status === 'approved') {
            return response()->json(['message' => 'Impossible de rejeter un KYC déjà approuvé.'], 422);
        }

        if ($user->kyc_status === 'rejected') {
            return response()->json(['message' => 'Ce KYC est déjà rejeté.'], 422);
        }

        $oldStatus = $user->kyc_status ?? 'not_started';

        // On efface aussi le kyc_session_id pour éviter qu'un /kyc/refresh ultérieur
        // récupère l'ancienne session Didit et réapprouve l'utilisateur automatiquement
        $user->update([
            'kyc_status'     => 'rejected',
            'kyc_session_id' => null,
        ]);

        Notification::create([
            'user_id' => $user->id,
            'type'    => 'error',
            'title'   => 'Vérification d\'identité refusée',
            'message' => 'Votre vérification d\'identité (KYC) a été refusée par un administrateur. Veuillez recommencer la procédure depuis votre profil.',
            'is_read' => false,
            'data'    => ['actionUrl' => '/profile'],
        ]);

        $this->logAudit(
            $request,
            'kyc_rejected',
            'user',
            $user->id,
            ['old_status' => $oldStatus, 'new_status' => 'rejected'],
            "KYC de {$user->email} rejeté par l'administrateur"
        );

        return response()->json([
            'success' => true,
            'message' => 'KYC rejeté. L\'utilisateur a été notifié.',
        ]);
    }

    // -------------------------------------------------------------------------
    // NOTIFICATIONS DIRECTES — Envoyer un message à un utilisateur
    // -------------------------------------------------------------------------

    public function sendNotification(AdminSendNotificationRequest $request, $id)
    {
        $validated = $request->validated();

        $user = User::findOrFail($id);

        \App\Models\Notification::create([
            'user_id' => $user->id,
            'type'    => $validated['type'] ?? 'info',
            'title'   => $validated['title'],
            'message' => $validated['message'],
            'is_read' => false,
            'data'    => json_encode([
                'sent_by_admin' => true,
                'admin_id'      => $request->user()->id,
                'admin_name'    => $request->user()->name,
            ]),
        ]);

        $this->logAudit(
            $request,
            'notification_sent',
            'user',
            $user->id,
            null,
            "Notification envoyée à {$user->email} : \"{$validated['title']}\""
        );

        return response()->json([
            'success' => true,
            'message' => "Notification envoyée à {$user->name} avec succès.",
        ]);
    }

    /**
     * Intégrité comptable en partie double.
     * Retourne le résultat de verifyGlobalIntegrity() + résumé par compte.
     * Utile pour détecter tout déséquilibre SUM(débits) ≠ SUM(crédits).
     */
    public function getLedgerIntegrity(): \Illuminate\Http\JsonResponse
    {
        $ledger    = app(LedgerService::class);
        $integrity = $ledger->verifyGlobalIntegrity();
        $accounts  = $ledger->getAccountSummary();

        return response()->json([
            'integrity' => $integrity,
            'accounts'  => $accounts,
        ]);
    }
}
