<?php

namespace App\Http\Controllers;

use App\Http\Requests\DepositRequest;
use App\Http\Requests\FundPlanRequest;
use App\Http\Requests\WithdrawRequest;
use App\Jobs\ProcessFedaPayWebhook;
use App\Models\Plan;
use App\Models\Transaction;
use App\Models\FedaTransaction;
use App\Models\Notification;
use App\Models\Wallet;
use App\Services\WalletService;
use App\Services\NotificationService;
use App\Mail\NotificationMail;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use FedaPay\FedaPay;
use FedaPay\Transaction as FedaApiTransaction;

/**
 * @group Transactions
 *
 * Dépôts via FedaPay, alimentation de plans, retraits Mobile Money.
 */
class TransactionController extends Controller
{
    public function __construct(
        private WalletService $walletService,
        private NotificationService $notificationService
    ) {
        FedaPay::setApiKey(config('services.fedapay.secret_key'));
        FedaPay::setEnvironment(config('services.fedapay.environment', 'sandbox'));
    }

    // ─────────────────────────────────────────────────────────────
    // DÉPÔT : Frontend → FedaPay → Webhook → Wallet
    // L'argent arrive TOUJOURS dans le wallet, jamais dans un plan.
    // ─────────────────────────────────────────────────────────────

    public function deposit(DepositRequest $request)
    {
        $validated = $request->validated();

        $user   = $request->user();
        $amount = (int) $validated['amount'];
        $planId = $validated['plan_id'] ?? null;

        // Si plan_id fourni, vérifier que ce plan appartient à l'utilisateur
        if ($planId) {
            $plan = Plan::where('id', $planId)
                ->where('user_id', $user->id)
                ->whereIn('status', ['pending', 'active'])
                ->first();

            if (!$plan) {
                return response()->json(['message' => 'Plan introuvable ou non eligible'], 404);
            }
        }

        // Anti-doublon : si un pending récent (<5 min) existe pour le même user/montant/plan,
        // on retourne le lien FedaPay existant plutôt que d'en créer un nouveau.
        $recentPending = Transaction::where('user_id', $user->id)
            ->where('type', 'deposit')
            ->where('amount', $amount)
            ->where('status', 'pending')
            ->where(function ($q) use ($planId) {
                if ($planId) {
                    $q->where('plan_id', $planId);
                } else {
                    $q->whereNull('plan_id');
                }
            })
            ->where('created_at', '>=', now()->subMinutes(5))
            ->orderBy('created_at', 'desc')
            ->first();

        if ($recentPending) {
            // Reconstruire le lien FedaPay depuis l'ID stocké en feda_transactions
            $fedaRecord = FedaTransaction::where('transaction_id', $recentPending->id)->first();
            if ($fedaRecord) {
                try {
                    $existingFeda = FedaApiTransaction::retrieve($fedaRecord->feda_id);
                    $token = $existingFeda->generateToken();
                    Log::info('deposit() - Anti-doublon : lien FedaPay existant retourné', [
                        'user_id'        => $user->id,
                        'transaction_id' => $recentPending->id,
                    ]);
                    return response()->json([
                        'message'     => 'Un paiement est déjà en cours pour ce montant.',
                        'payment_url' => $token->url,
                        'transaction' => $recentPending,
                    ]);
                } catch (\Exception $e) {
                    // Si FedaPay n'arrive pas à retrouver la transaction, on crée une nouvelle
                    Log::warning('deposit() - Anti-doublon : impossible de récupérer le lien FedaPay existant', [
                        'error' => $e->getMessage(),
                    ]);
                }
            }
        }

        // Créer une transaction FedaPay interne en pending (pour tracking)
        $description = $planId
            ? 'Première cotisation — en attente de confirmation FedaPay'
            : 'Dépôt en attente de confirmation FedaPay';

        $transaction = Transaction::create([
            'user_id'        => $user->id,
            'plan_id'        => $planId,
            'type'           => 'deposit',
            'amount'         => $amount,
            'status'         => 'pending',
            'payment_method' => 'fedapay',
            'reference_id'   => 'DEP-' . Str::upper(Str::random(10)),
            'expires_at'     => now()->addMinutes(15),
            'description'    => $description,
            'note'           => $validated['note'] ?? null,
        ]);

        try {
            $fedaTransaction = FedaApiTransaction::create([
                'description'     => 'Dépôt Zandapay - ' . $user->name,
                'amount'          => $amount,
                'currency'        => ['iso' => 'XOF'],
                'callback_url'    => url('/api/transactions/callback?transaction_id=' . $transaction->id),
                'customer'        => [
                    'firstname' => $user->name,
                    'email'     => $user->email,
                    'phone_number' => [
                        'number'  => str_replace(' ', '', $user->phone ?? ''),
                        'country' => 'bj',
                    ],
                ],
                'custom_metadata' => [
                    'transaction_id' => $transaction->id,
                    'reference'      => $transaction->reference_id,
                ],
            ]);

            $token = $fedaTransaction->generateToken();

            // Stocker l'ID FedaPay pour tracking
            FedaTransaction::create([
                'user_id'        => $user->id,
                'transaction_id' => $transaction->id,
                'feda_id'        => (string) $fedaTransaction->id,
                'amount'         => $amount,
                'status'         => 'pending',
                'raw_payload'    => [],
            ]);

            return response()->json([
                'message'     => 'Lien de paiement généré',
                'payment_url' => $token->url,
                'transaction' => $transaction,
            ]);

        } catch (\Exception $e) {
            $transaction->update(['status' => 'failed']);
            Log::error('FedaPay Deposit Error: ' . $e->getMessage());
            return response()->json(['message' => 'Erreur lors de l\'initialisation du paiement'], 500);
        }
    }

    // ─────────────────────────────────────────────────────────────
    // WEBHOOK FEDAPAY
    // ─────────────────────────────────────────────────────────────

    public function handleWebhook(Request $request)
    {
        $signature = $request->header('X-FedaPay-Signature');
        $payload   = $request->getContent();

        if (!$this->verifyFedaPaySignature($signature, $payload)) {
            Log::warning('FedaPay Webhook - Signature invalide', ['ip' => $request->ip()]);
            return response()->json(['error' => 'Invalid signature'], 403);
        }

        // Architecture événementielle : on dispatche immédiatement, on répond 200.
        // Le traitement (crédit wallet, notifications) s'exécute en arrière-plan.
        // ProcessFedaPayWebhook gère l'idempotence via Cache::add() et les retries.
        $eventName = $request->input('name') ?? $request->input('event') ?? '';
        Log::info('FedaPay Webhook received — dispatching job', ['event' => $eventName]);
        ProcessFedaPayWebhook::dispatch($eventName, $request->all());

        return response()->json(['received' => true]);
    }

    private function verifyFedaPaySignature(?string $signature, string $payload): bool
    {
        $secret = config('services.fedapay.webhook_secret');

        // Si FEDAPAY_WEBHOOK_SECRET n'est pas configuré (dev/staging) :
        // on accepte tous les webhooks avec avertissement — comportement identique au webhook Didit.
        // En PRODUCTION : configurez FEDAPAY_WEBHOOK_SECRET (dashboard FedaPay > Webhooks > Signing Secret).
        if (empty($secret)) {
            Log::warning('FedaPay Webhook — FEDAPAY_WEBHOOK_SECRET non configuré, vérification de signature désactivée.');
            return true;
        }

        if (empty($signature)) {
            return false;
        }

        return hash_equals(hash_hmac('sha256', $payload, $secret), $signature);
    }

    private function handleApprovedTransaction(array $data)
    {
        $fedaEntity = $data['entity'] ?? [];
        $metadata   = $fedaEntity['custom_metadata'] ?? [];
        $internalId = $metadata['transaction_id'] ?? null;
        $fedaId     = (string) ($fedaEntity['id'] ?? '');
        $fedaAmount = (int) ($fedaEntity['amount'] ?? 0);

        if (!$internalId) {
            Log::error('FedaPay Webhook - transaction_id manquant', ['data' => $data]);
            return response()->json(['error' => 'Missing transaction_id'], 400);
        }

        // Refuser les webhooks sans ID FedaPay valide (protection anti-faux webhooks)
        if (empty($fedaId)) {
            Log::error('FedaPay Webhook - feda_id vide ou manquant', ['data' => $data]);
            return response()->json(['error' => 'Invalid FedaPay transaction ID'], 400);
        }

        // Idempotence : vérifier si cette transaction FedaPay a déjà été traitée
        $alreadyProcessed = Transaction::where('feda_reference', $fedaId)
            ->whereNotNull('feda_reference')
            ->where('feda_reference', '!=', '')
            ->where('status', 'completed')
            ->exists();

        if ($alreadyProcessed) {
            Log::info('FedaPay Webhook - Déjà traité (idempotence)', ['feda_id' => $fedaId]);
            return response()->json(['status' => 'already_processed']);
        }

        // Traitement atomique : lockForUpdate empêche le double crédit
        // si webhook et callback FedaPay arrivent en même temps
        $walletTransaction = null;
        $user              = null;

        try {
            DB::transaction(function () use (
                $internalId, $fedaId, $fedaAmount, $data, &$walletTransaction, &$user, &$transaction
            ) {
                $transaction = Transaction::where('id', $internalId)
                    ->lockForUpdate()
                    ->first();

                if (!$transaction) {
                    throw new \Exception('__not_found__');
                }

                if ($transaction->status === 'expired') {
                    throw new \Exception('__expired__');
                }

                if ($transaction->status !== 'pending') {
                    throw new \Exception('__already_done__');
                }

                if ($fedaAmount !== $transaction->amount) {
                    Log::error('FedaPay Webhook - Montant incohérent', [
                        'expected' => $transaction->amount,
                        'received' => $fedaAmount,
                    ]);
                    throw new \Exception('__amount_mismatch__');
                }

                $user = $transaction->user;

                // Créditer le wallet (WalletService utilise sa propre DB::transaction interne)
                $walletTransaction = $this->walletService->credit(
                    $user,
                    $fedaAmount,
                    $fedaId,
                    'Dépôt FedaPay confirmé'
                );

                $transaction->update([
                    'status'         => 'completed',
                    'feda_reference' => $fedaId,
                ]);

                FedaTransaction::where('transaction_id', $transaction->id)
                    ->update(['status' => 'approved', 'raw_payload' => $data]);
            });
        } catch (\Exception $e) {
            return match ($e->getMessage()) {
                '__not_found__'     => (function () use ($internalId) {
                    Log::error('FedaPay Webhook - Transaction interne introuvable', ['id' => $internalId]);
                    return response()->json(['error' => 'Transaction not found'], 404);
                })(),
                '__expired__'       => response()->json(['error' => 'Transaction expired'], 410),
                '__already_done__'  => response()->json(['status' => 'already_processed']),
                '__amount_mismatch__' => response()->json(['error' => 'Amount mismatch'], 400),
                default             => (function () use ($e, $internalId) {
                    Log::error('FedaPay Webhook - Erreur crédit wallet', [
                        'error'          => $e->getMessage(),
                        'transaction_id' => $internalId,
                    ]);
                    return response()->json(['error' => 'Processing failed'], 500);
                })(),
            };
        }

        // À ce stade : transaction créditée avec succès, on envoie les notifications

        $amountFormatted = number_format($fedaAmount, 0, ',', ' ');

        // Auto-alimentation du plan si un plan_id était lié à ce dépôt
        $planActivated  = false;
        $arrearsResumed = false;
        $linkedPlan     = null;

        if ($transaction->plan_id) {
            try {
                DB::transaction(function () use (
                    $transaction, $user, $fedaAmount, &$linkedPlan, &$planActivated, &$arrearsResumed
                ) {
                    $linkedPlan = Plan::where('id', $transaction->plan_id)
                        ->lockForUpdate()
                        ->first();

                    // Accepte pending, active ET frozen (paiement d'arriérés)
                    if (!$linkedPlan || !in_array($linkedPlan->status, ['pending', 'active', 'frozen'])) {
                        return;
                    }

                    $lockDesc = $linkedPlan->status === 'frozen'
                        ? "Règlement arriérés — plan \"{$linkedPlan->name}\""
                        : "Première cotisation — plan \"{$linkedPlan->name}\"";

                    $this->walletService->lock($user, $linkedPlan->id, $fedaAmount, $lockDesc);
                    $linkedPlan->increment('current_amount', $fedaAmount);

                    $cotisationService = app(\App\Services\CotisationService::class);

                    if ($linkedPlan->status === 'pending') {
                        $cotisationService->activatePlan($linkedPlan->fresh());
                        $planActivated = true;
                    } elseif ($linkedPlan->status === 'frozen') {
                        // Paiement d'arriérés confirmé par FedaPay → reprendre le plan
                        $cotisationService->resumeAfterArrearsPayment($linkedPlan->fresh());
                        $arrearsResumed = true;
                        $planActivated  = true; // Empêche le marquage générique d'une échéance
                    }

                    if (!$planActivated) {
                        $schedule = \App\Models\ContributionSchedule::where('plan_id', $linkedPlan->id)
                            ->where('is_completed', false)
                            ->orderBy('expected_date', 'asc')
                            ->first();

                        if ($schedule) {
                            $schedule->update(['is_completed' => true]);
                            $linkedPlan->increment('actual_contributions');
                        }
                    }
                });
            } catch (\Exception $e) {
                Log::error('FedaPay Webhook - Erreur auto-alimentation plan', [
                    'plan_id' => $transaction->plan_id,
                    'error'   => $e->getMessage(),
                ]);
            }
        }

        // Notification — résumé d'arriérés déjà envoyée par resumeAfterArrearsPayment
        if (!$arrearsResumed) {
            if ($planActivated && $linkedPlan) {
                $this->notificationService->success(
                    $user,
                    'Plan activé !',
                    "Votre plan \"{$linkedPlan->name}\" est maintenant actif. Première cotisation de {$amountFormatted} F confirmée.",
                    ['actionUrl' => '/plans/' . $linkedPlan->id, 'plan_id' => $linkedPlan->id, 'amount' => $fedaAmount]
                );
            } else {
                $this->notificationService->success(
                    $user,
                    'Dépôt effectué',
                    "Votre dépôt de {$amountFormatted} F a été crédité dans votre portefeuille.",
                    ['actionUrl' => '/wallet', 'transaction_id' => $walletTransaction->id, 'amount' => $fedaAmount]
                );
            }
        }

        // Email
        try {
            if ($arrearsResumed && $linkedPlan) {
                Mail::to($user->email)->queue(new NotificationMail(
                    'Plan repris',
                    "Votre plan \"{$linkedPlan->name}\" a été repris avec succès. Arriérés de {$amountFormatted} F réglés.",
                    'success',
                    '/plans/' . $linkedPlan->id,
                    'Voir mon plan'
                ));
            } elseif ($planActivated && $linkedPlan) {
                Mail::to($user->email)->queue(new NotificationMail(
                    'Plan activé',
                    "Votre plan \"{$linkedPlan->name}\" est maintenant actif. Première cotisation de {$amountFormatted} F confirmée.",
                    'success',
                    '/plans/' . $linkedPlan->id,
                    'Voir mon plan'
                ));
            } else {
                Mail::to($user->email)->queue(new NotificationMail(
                    'Dépôt effectué',
                    "Votre dépôt de {$amountFormatted} F a été crédité dans votre portefeuille Zandapay.",
                    'success',
                    '/wallet',
                    'Voir mon portefeuille'
                ));
            }
        } catch (\Exception $e) {
            Log::error('Erreur email dépôt confirmé', ['error' => $e->getMessage()]);
        }

        Log::info('FedaPay Webhook - Dépôt crédité dans le wallet', [
            'user_id'        => $user->id,
            'amount'         => $fedaAmount,
            'feda_id'        => $fedaId,
            'plan_id'        => $transaction->plan_id,
            'plan_activated' => $planActivated,
        ]);

        return response()->json(['status' => 'success', 'transaction_id' => $walletTransaction->id]);
    }

    private function handleFailedTransaction(array $data)
    {
        $fedaEntity = $data['entity'] ?? [];
        $metadata   = $fedaEntity['custom_metadata'] ?? [];
        $internalId = $metadata['transaction_id'] ?? null;

        if (!$internalId) return response()->json(['status' => 'ok']);

        $transaction = Transaction::find($internalId);
        if (!$transaction) {
            return response()->json(['status' => 'ok']);
        }

        // lockForUpdate : empêche deux webhooks "declined" simultanés de rembourser deux fois
        $processedTx = null;
        try {
            DB::transaction(function () use ($transaction, $data, &$processedTx) {
                $fresh = Transaction::where('id', $transaction->id)
                    ->where('status', 'pending')
                    ->lockForUpdate()
                    ->first();

                if (!$fresh) {
                    return; // Déjà traité par une requête concurrente
                }

                $fresh->update(['status' => 'failed']);

                FedaTransaction::where('transaction_id', $fresh->id)
                    ->update(['status' => 'declined', 'raw_payload' => $data]);

                if ($fresh->type === 'withdrawal') {
                    $this->walletService->refundFailedWithdrawal($fresh);
                }

                $processedTx = $fresh;
            });
        } catch (\Exception $e) {
            Log::error('handleFailedTransaction - erreur', [
                'error'          => $e->getMessage(),
                'transaction_id' => $internalId,
            ]);
        }

        // Notifications et email hors transaction (opérations non critiques)
        if ($processedTx) {
            $amountFormatted = number_format($processedTx->amount, 0, ',', ' ');

            if ($processedTx->type === 'withdrawal') {
                $this->notificationService->error(
                    $processedTx->user,
                    'Retrait refusé ou échoué',
                    "Le retrait de {$amountFormatted} F a échoué. Le montant a été recrédité sur votre portefeuille.",
                    ['actionUrl' => '/wallet', 'amount' => $processedTx->amount]
                );
            } else {
                $this->notificationService->error(
                    $processedTx->user,
                    'Paiement non abouti',
                    "Le paiement de {$amountFormatted} F n'a pas abouti. Aucun montant n'a été prélevé — vous pouvez réessayer en toute sécurité.",
                    ['actionUrl' => '/wallet', 'amount' => $processedTx->amount]
                );
            }

            try {
                $user = $processedTx->user;
                if ($user?->email) {
                    Mail::to($user->email)->queue(new NotificationMail(
                        'Paiement échoué',
                        "Le paiement de {$amountFormatted} F n'a pas pu être effectué. Veuillez réessayer.",
                        'error',
                        '/wallet',
                        'Réessayer'
                    ));
                }
            } catch (\Exception $e) {
                Log::error('Erreur email paiement échoué', ['error' => $e->getMessage()]);
            }
        }

        return response()->json(['status' => 'ok']);
    }

    // ─────────────────────────────────────────────────────────────
    // CALLBACK FEDAPAY (redirect après paiement)
    // ─────────────────────────────────────────────────────────────

    public function handleCallback(Request $request)
    {
        $internalId    = $request->get('transaction_id');
        $fedaId        = $request->get('id');
        $frontendUrl   = config('app.frontend_url', 'http://localhost:8080');

        if (!$internalId) {
            return redirect($frontendUrl . '/wallet?payment=error');
        }

        $transaction = Transaction::find($internalId);

        if (!$transaction) {
            return redirect($frontendUrl . '/wallet?payment=error');
        }

        // Destination après paiement : plan page si plan_id lié, sinon wallet
        $redirectBase = $transaction->plan_id
            ? $frontendUrl . '/plans/' . $transaction->plan_id
            : $frontendUrl . '/wallet';

        // Si déjà traité par le webhook
        if ($transaction->status !== 'pending') {
            $status = $transaction->status === 'completed' ? 'success' : 'failed';
            return redirect($redirectBase . '?payment=' . $status);
        }

        // Vérifier en temps réel sur FedaPay
        try {
            if ($fedaId) {
                $fedaTransaction = FedaApiTransaction::retrieve($fedaId);

                if ($fedaTransaction->status === 'approved') {
                    $this->handleApprovedTransaction([
                        'entity' => [
                            'id'              => $fedaId,
                            'amount'          => $fedaTransaction->amount,
                            'custom_metadata' => $fedaTransaction->custom_metadata ?? [],
                        ],
                    ]);
                    return redirect($redirectBase . '?payment=success');
                } else {
                    $transaction->update(['status' => 'failed']);
                    return redirect($redirectBase . '?payment=failed');
                }
            }
        } catch (\Exception $e) {
            Log::error('Erreur callback FedaPay', ['error' => $e->getMessage()]);
        }

        return redirect($redirectBase . '?payment=pending');
    }

    // ─────────────────────────────────────────────────────────────
    // ALIMENTATION D'UN PLAN DEPUIS LE WALLET
    // ─────────────────────────────────────────────────────────────

    public function fundPlan(FundPlanRequest $request)
    {
        $validated = $request->validated();

        $user   = $request->user();
        $plan   = Plan::where('id', $validated['plan_id'])
                      ->where('user_id', $user->id)
                      ->firstOrFail();

        if ($plan->type === 'group') {
            return response()->json(['message' => 'Utilisez l\'endpoint dédié pour les tontines'], 422);
        }

        if (!in_array($plan->status, ['pending', 'active'])) {
            return response()->json(['message' => 'Ce plan n\'accepte plus de contributions'], 422);
        }

        if (now()->gte($plan->withdrawal_date)) {
            return response()->json(['message' => 'Ce plan est arrivé à échéance. Effectuez votre retrait.'], 422);
        }

        // Anti-doublon : vérifier si une contribution a déjà été faite aujourd'hui pour ce plan
        $alreadyContributedToday = Transaction::where('plan_id', $plan->id)
            ->where('user_id', $user->id)
            ->whereIn('type', ['lock', 'deposit'])
            ->where('status', 'completed')
            ->whereDate('created_at', today())
            ->exists();

        if ($alreadyContributedToday) {
            return response()->json([
                'message' => 'Vous avez déjà effectué une contribution pour ce plan aujourd\'hui.',
            ], 422);
        }

        $amount = (int) $validated['amount'];

        try {
            $transaction = $this->walletService->lock(
                $user,
                $plan->id,
                $amount,
                "Alimentation plan \"{$plan->name}\""
            );

            // Mettre à jour le plan
            $plan->increment('current_amount', $amount);

            // Activer si c'était la première contribution
            if ($plan->status === 'pending') {
                $cotisationService = app(\App\Services\CotisationService::class);
                $cotisationService->activatePlan($plan->fresh());
            }

            // Marquer la contribution dans le calendrier
            $schedule = \App\Models\ContributionSchedule::where('plan_id', $plan->id)
                ->where('is_completed', false)
                ->where('is_excluded', false)
                ->whereDate('expected_date', '<=', now())
                ->orderBy('expected_date', 'asc')
                ->first();

            if ($schedule) {
                $schedule->update([
                    'is_completed'   => true,
                    'transaction_id' => $transaction->id,
                ]);
                $plan->increment('actual_contributions');
            }

            // Notification
            $amountFormatted = number_format($amount, 0, ',', ' ');
            $this->notificationService->success(
                $user,
                'Plan alimenté',
                "{$amountFormatted} F ajoutés à votre plan \"{$plan->name}\".",
                ['actionUrl' => '/plans/' . $plan->id, 'plan_id' => $plan->id]
            );

            return response()->json([
                'success'      => true,
                'message'      => 'Plan alimenté avec succès',
                'transaction'  => $transaction,
                'plan_balance' => $plan->fresh()->current_amount,
                'wallet'       => $this->walletService->getSummary($user),
            ]);

        } catch (\Illuminate\Validation\ValidationException $e) {
            return response()->json(['message' => $e->errors()['amount'][0] ?? 'Erreur'], 422);
        } catch (\Exception $e) {
            Log::error('fundPlan error', ['error' => $e->getMessage()]);
            return response()->json(['message' => 'Une erreur est survenue lors de l\'alimentation du plan.'], 422);
        }
    }

    // ─────────────────────────────────────────────────────────────
    // RETRAIT DEPUIS LE WALLET (wallet → Mobile Money)
    // ─────────────────────────────────────────────────────────────

    public function withdraw(WithdrawRequest $request)
    {
        $validated = $request->validated();

        $user   = $request->user();

        // KYC obligatoire pour tout retrait (anti-blanchiment)
        if ($user->kyc_status !== 'approved') {
            return response()->json([
                'message'      => 'Vérification d\'identité requise pour effectuer un retrait.',
                'kyc_required' => true,
            ], 403);
        }

        $amount = (int) $validated['amount'];
        $planId = $validated['plan_id'] ?? null;

        // Si un plan_id est fourni, libérer les fonds bloqués vers available_balance
        if ($planId) {
            $plan = Plan::where('id', $planId)
                ->where('user_id', $user->id)
                ->whereIn('status', ['active', 'completed'])
                ->first();

            if (!$plan) {
                return response()->json(['message' => 'Plan introuvable ou non autorisé.'], 404);
            }

            if (now()->lt($plan->withdrawal_date)) {
                return response()->json(['message' => 'Ce plan n\'est pas encore arrivé à échéance.'], 422);
            }

            if ((int) $plan->current_amount < $amount) {
                return response()->json([
                    'message' => 'Montant supérieur au solde du plan (' . (int) $plan->current_amount . ' FCFA).',
                ], 422);
            }

            $planWasDeleted = false;
            try {
                $this->walletService->release(
                    $user,
                    $plan->id,
                    $amount,
                    "Déblocage plan \"{$plan->name}\" pour retrait"
                );
                $plan->decrement('current_amount', $amount);

                // Plan entièrement retiré → suppression pour libérer le slot utilisateur
                // IMPORTANT: $planId est conservé pour permettre le rollback si la suite échoue
                if ((int) $plan->fresh()->current_amount <= 0) {
                    $plan->delete();
                    $planWasDeleted = true;
                }
            } catch (\Exception $e) {
                Log::error('withdraw() - Erreur déblocage fonds', ['plan_id' => $planId, 'error' => $e->getMessage()]);
                return response()->json(['message' => 'Une erreur est survenue lors du déblocage des fonds.'], 422);
            }
        }

        try {
            // RÈGLE MÉTIER : Payout Automatique ou Manuel selon le montant
            $autoPayoutLimit = 100000; // 100 000 FCFA max pour l'automatique
            
            if ($amount > $autoPayoutLimit) {
                // Créer une transaction en attente SANS appeler FedaPay (validation par Admin)
                $transaction = DB::transaction(function () use ($user, $amount, $validated) {
                    $wallet = Wallet::where('user_id', $user->id)->lockForUpdate()->firstOrFail();
                    if ($wallet->available_balance < $amount) {
                        throw new \Exception('Solde disponible insuffisant pour effectuer ce retrait.');
                    }
                    
                    $balanceBefore = $wallet->available_balance;
                    $wallet->available_balance = $balanceBefore - $amount;
                    $wallet->save();
                    
                    return Transaction::create([
                        'user_id'        => $user->id,
                        'wallet_id'      => $wallet->id,
                        'type'           => 'withdrawal',
                        'amount'         => $amount,
                        'balance_before' => $balanceBefore,
                        'balance_after'  => $wallet->available_balance,
                        'status'         => 'pending', 
                        'payment_method' => $validated['payment_method'],
                        'reference_id'   => 'WTH-MAN-' . Str::upper(Str::random(8)),
                        'description'    => "Retrait vers {$validated['phone_number']} (En attente de validation manuelle Admin)",
                    ]);
                });
            } else {
                // Montant autorisé : Appel automatique au service Payout
                $transaction = $this->walletService->initiateWithdrawal(
                    $user,
                    $amount,
                    $validated['payment_method'],
                    $validated['phone_number']
                );
            }

            // Stocker la note utilisateur si fournie
            if (!empty($validated['note'])) {
                $transaction->update(['note' => $validated['note']]);
            }

            // Taguer la transaction si le middleware RiskCheck l'a mise sous surveillance (Règle 3)
            if ($request->input('_fraud_flag') === 'under_review') {
                $transaction->update(['note' => trim(($transaction->note ?? '') . ' [FRAUD:under_review — nouveau compte, retrait > 90 % du solde]')]);
                Log::warning('TransactionController::withdraw — transaction sous surveillance anti-fraude (Règle 3)', [
                    'transaction_id' => $transaction->id,
                    'user_id'        => $user->id,
                    'amount'         => $amount,
                ]);
            }

            $amountFormatted = number_format($amount, 0, ',', ' ');
            $this->notificationService->info(
                $user,
                'Retrait en cours',
                "Votre retrait de {$amountFormatted} F est en cours de traitement.",
                ['actionUrl' => '/wallet', 'amount' => $amount]
            );

            try {
                Mail::to($user->email)->queue(new NotificationMail(
                    'Retrait en cours',
                    "Votre retrait de {$amountFormatted} F est en cours de traitement via {$validated['payment_method']}.",
                    'info',
                    '/wallet',
                    'Voir mon portefeuille'
                ));
            } catch (\Exception $e) {
                Log::error('Erreur email retrait', ['error' => $e->getMessage()]);
            }

            return response()->json([
                'message'     => 'Retrait initié. En attente de confirmation.',
                'transaction' => $transaction,
                'wallet'      => $this->walletService->getSummary($user),
            ]);

        } catch (\Exception $e) {
            // Si le déblocage a réussi mais le retrait a échoué, re-verrouiller les fonds
            if ($planId && isset($plan)) {
                try {
                    // Si le plan a été supprimé (soft-delete), le restaurer d'abord
                    if (!empty($planWasDeleted)) {
                        $plan->restore();
                    }
                    $this->walletService->lock($user, $plan->id, $amount, "Re-verrouillage après retrait échoué");
                    $plan->increment('current_amount', $amount);
                } catch (\Exception $rollbackE) {
                    Log::critical('withdraw() - Rollback re-verrouillage échoué — intervention manuelle requise', [
                        'user_id'      => $user->id,
                        'plan_id'      => $planId,
                        'amount'       => $amount,
                        'plan_deleted' => !empty($planWasDeleted),
                        'error'        => $rollbackE->getMessage(),
                    ]);
                }
            }
            Log::error('withdraw() - Erreur retrait', ['error' => $e->getMessage()]);
            return response()->json(['message' => 'Une erreur est survenue lors du retrait.'], 422);
        }
    }

    // ─────────────────────────────────────────────────────────────
    // HISTORIQUE DES TRANSACTIONS
    // ─────────────────────────────────────────────────────────────

    public function history(Request $request)
    {
        $limit = min((int) $request->input('limit', 200), 500);

        $transactions = Transaction::where('user_id', $request->user()->id)
            ->with('plan:id,name')
            ->latest()
            ->limit($limit)
            ->get();

        return response()->json($transactions);
    }

    // ─────────────────────────────────────────────────────────────
    // MÉTHODES CONSERVÉES POUR COMPATIBILITÉ (cotisations manuelles)
    // ─────────────────────────────────────────────────────────────

    public function store(Request $request)
    {
        // Redirige vers fundPlan — même logique
        return $this->fundPlan($request);
    }

    public function transferToPlan(Request $request)
    {
        // Alias de fundPlan pour rétrocompatibilité frontend
        return $this->fundPlan($request);
    }
}
