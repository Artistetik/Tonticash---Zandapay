<?php

namespace App\Http\Controllers;

use App\Models\Plan;
use App\Models\Transaction;
use App\Models\FedaTransaction;
use App\Services\CotisationService;
use App\Services\NotificationService;
use App\Services\WalletService;
use App\Http\Requests\CreateCotisationRequest;
use App\Http\Requests\FreezeCotisationRequest;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use FedaPay\FedaPay;
use FedaPay\Transaction as FedaApiTransaction;

/**
 * @group Plans d'épargne
 *
 * Création et gestion des plans d'épargne individuels (cotisations).
 */
class CotisationController extends Controller
{
    public function __construct()
    {
        FedaPay::setApiKey(config('services.fedapay.secret_key'));
        FedaPay::setEnvironment(config('services.fedapay.environment', 'sandbox'));
    }

    /**
     * Return cotisation configuration (amount rules, duration presets, etc.)
     * for the frontend form to use dynamically.
     */
    public function presets()
    {
        return response()->json(CotisationService::getPresets());
    }

    /**
     * Create a new cotisation (individual savings plan).
     */
    public function store(CreateCotisationRequest $request, CotisationService $service)
    {
        $validated = $request->validated();

        try {
            $user = $request->user();

            // Validate business rules (amount range, duration range, active plan count)
            $service->validateCreation($validated, $user->id);

            // Additional validation: weekly requires day_of_week
            if ($validated['frequency'] === 'weekly' && empty($validated['contribution_day_of_week'])) {
                return response()->json([
                    'success' => false,
                    'message' => 'Le jour de la semaine est requis pour une cotisation hebdomadaire',
                    'errors' => ['contribution_day_of_week' => ['Champ requis pour la frequence hebdomadaire']],
                ], 422);
            }

            // Additional validation: monthly requires day_of_month
            if ($validated['frequency'] === 'monthly' && empty($validated['contribution_day_of_month'])) {
                return response()->json([
                    'success' => false,
                    'message' => 'Le jour du mois est requis pour une cotisation mensuelle',
                    'errors' => ['contribution_day_of_month' => ['Champ requis pour la frequence mensuelle']],
                ], 422);
            }

            // Create the plan with schedule and first contribution
            $plan = $service->createPlan($validated, $user);

            return response()->json([
                'success' => true,
                'plan' => $plan,
                'summary' => [
                    'frequency' => $validated['frequency'],
                    'contribution_amount' => $plan->contribution_amount,
                    'expected_contributions' => $plan->expected_contributions,
                    'target_amount' => $plan->target_amount,
                    'first_contribution_paid' => false,
                    'status' => 'pending',
                    'start_date' => $plan->start_date->format('d/m/Y'),
                    'withdrawal_date' => $plan->withdrawal_date->format('d/m/Y'),
                    'unlock_date' => $plan->unlock_date->format('d/m/Y'),
                    'release_time' => $plan->release_time,
                ],
            ], 201);

        } catch (\Illuminate\Validation\ValidationException $e) {
            return response()->json([
                'success' => false,
                'message' => 'Erreur de validation',
                'errors' => $e->errors(),
            ], 422);
        } catch (\Exception $e) {
            Log::error('Cotisation creation error', [
                'user_id' => $request->user()->id,
                'error' => $e->getMessage(),
                'trace' => $e->getTraceAsString(),
            ]);
            return response()->json([
                'success' => false,
                'message' => 'Une erreur est survenue lors de la création de la cotisation.',
            ], 500);
        }
    }

    /**
     * Handle freeze response (continue or abandon a frozen plan).
     * - continue : crée une transaction FedaPay pour les arriérés → retourne l'URL de paiement.
     * - abandon  : applique le délai de pénalité et libère les fonds plus tard (scheduler).
     */
    public function freezeResponse(FreezeCotisationRequest $request, int $id, CotisationService $service)
    {
        $validated = $request->validated();

        $plan = Plan::where('id', $id)
            ->where('user_id', $request->user()->id)
            ->where('type', 'individual')
            ->firstOrFail();

        if ($validated['action'] === 'continue') {
            // Paiement des arriérés via FedaPay — on crée la transaction et on retourne l'URL
            try {
                $result = $this->initArrearsPayment($plan, $request->user());
                return response()->json(['success' => true, ...$result]);
            } catch (\Exception $e) {
                Log::error('CotisationController::freezeResponse - Erreur initArrearsPayment', [
                    'plan_id' => $id,
                    'error'   => $e->getMessage(),
                ]);
                return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
            }
        }

        // action === 'abandon'
        try {
            $result = $service->handleFreezeResponse($plan, 'abandon', null);
            return response()->json(['success' => true, ...$result]);
        } catch (\Exception $e) {
            return response()->json(['success' => false, 'message' => $e->getMessage()], 422);
        }
    }

    /**
     * Crée une transaction FedaPay pour le règlement des arriérés d'un plan gelé.
     * Retourne l'URL de paiement FedaPay.
     */
    private function initArrearsPayment(Plan $plan, \App\Models\User $user): array
    {
        if ($plan->status !== 'frozen') {
            throw new \Exception("Ce plan n'est pas gelé.");
        }

        $arrearsAmount = (int) $plan->arrearsAmount();

        if ($arrearsAmount <= 0) {
            throw new \Exception("Aucun arriéré à régler pour ce plan.");
        }

        // Anti-doublon : si une transaction d'arriérés récente existe (< 5 min), on réutilise le lien
        $recentPending = Transaction::where('user_id', $user->id)
            ->where('plan_id', $plan->id)
            ->where('type', 'deposit')
            ->where('amount', $arrearsAmount)
            ->where('status', 'pending')
            ->where('created_at', '>=', now()->subMinutes(5))
            ->orderBy('created_at', 'desc')
            ->first();

        if ($recentPending) {
            $fedaRecord = FedaTransaction::where('transaction_id', $recentPending->id)->first();
            if ($fedaRecord) {
                try {
                    $existingFeda = FedaApiTransaction::retrieve($fedaRecord->feda_id);
                    $token = $existingFeda->generateToken();
                    return [
                        'payment_url'    => $token->url,
                        'arrears_amount' => $arrearsAmount,
                        'transaction_id' => $recentPending->id,
                    ];
                } catch (\Exception $e) {
                    // FedaPay ne trouve plus la transaction → on en crée une nouvelle
                }
            }
        }

        // Créer la transaction interne
        $transaction = Transaction::create([
            'user_id'        => $user->id,
            'plan_id'        => $plan->id,
            'type'           => 'deposit',
            'amount'         => $arrearsAmount,
            'status'         => 'pending',
            'payment_method' => 'fedapay',
            'reference_id'   => 'ARR-' . Str::upper(Str::random(10)),
            'expires_at'     => now()->addMinutes(15),
            'description'    => "Règlement arriérés — plan \"{$plan->name}\"",
        ]);

        // Créer la transaction FedaPay
        try {
            $fedaTransaction = FedaApiTransaction::create([
                'description' => "Arriérés Zandapay — {$plan->name}",
                'amount'      => $arrearsAmount,
                'currency'    => ['iso' => 'XOF'],
                'callback_url' => url('/api/transactions/callback?transaction_id=' . $transaction->id),
                'customer'    => [
                    'firstname'    => $user->name,
                    'email'        => $user->email,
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

            FedaTransaction::create([
                'user_id'        => $user->id,
                'transaction_id' => $transaction->id,
                'feda_id'        => (string) $fedaTransaction->id,
                'amount'         => $arrearsAmount,
                'status'         => 'pending',
                'raw_payload'    => [],
            ]);

            return [
                'payment_url'    => $token->url,
                'arrears_amount' => $arrearsAmount,
                'transaction_id' => $transaction->id,
            ];
        } catch (\Exception $e) {
            $transaction->update(['status' => 'failed']);
            Log::error('CotisationController::initArrearsPayment - Erreur FedaPay', [
                'plan_id' => $plan->id,
                'error'   => $e->getMessage(),
            ]);
            throw new \Exception("Impossible de créer le lien de paiement. Réessayez plus tard.");
        }
    }

    /**
     * Cancel a cotisation plan (early termination).
     */
    /**
     * Libère les fonds d'un plan échu directement dans le portefeuille.
     * POST /api/cotisations/{id}/claim
     */
    public function releaseFunds(Request $request, int $id, WalletService $walletService, NotificationService $notificationService): JsonResponse
    {
        $plan = Plan::where('id', $id)
            ->where('user_id', $request->user()->id)
            ->where('type', 'individual')
            ->firstOrFail();

        if (now()->lt($plan->withdrawal_date)) {
            return response()->json([
                'success' => false,
                'message' => "Ce plan n'est pas encore arrivé à échéance.",
            ], 422);
        }

        $amount = (int) $plan->current_amount;

        if ($amount <= 0) {
            return response()->json([
                'success' => false,
                'message' => "Ce plan n'a plus de fonds à libérer.",
            ], 422);
        }

        try {
            $user = $request->user();

            // lockForUpdate : empêche le double-déblocage si deux requêtes arrivent en même temps
            DB::transaction(function () use ($plan, $user, $walletService, &$amount) {
                $freshPlan = Plan::where('id', $plan->id)
                    ->where('user_id', $user->id)
                    ->lockForUpdate()
                    ->firstOrFail();

                $amount = (int) $freshPlan->current_amount; // Re-lire sous lock

                if ($amount <= 0) {
                    throw new \Exception("Ce plan n'a plus de fonds à libérer.");
                }

                $walletService->release(
                    $user,
                    $freshPlan->id,
                    $amount,
                    "Récupération plan \"{$freshPlan->name}\""
                );

                $freshPlan->delete(); // soft-delete → libère le slot utilisateur
            });

            $amountFormatted = number_format($amount, 0, ',', ' ');
            $notificationService->success(
                $user,
                'Fonds récupérés',
                "{$amountFormatted} FCFA ajoutés à votre portefeuille depuis \"{$plan->name}\".",
                ['actionUrl' => '/wallet', 'amount' => $amount]
            );

            return response()->json([
                'success' => true,
                'message' => "{$amountFormatted} FCFA ajoutés à votre portefeuille.",
                'amount'  => $amount,
                'wallet'  => $walletService->getSummary($user),
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }
    }

    /**
     * Cancel a cotisation plan (early termination).
     */
    public function cancel(Request $request, int $id, CotisationService $service)
    {
        $plan = Plan::where('id', $id)
            ->where('user_id', $request->user()->id)
            ->where('type', 'individual')
            ->firstOrFail();

        if (now()->gte($plan->withdrawal_date)) {
            return response()->json([
                'success' => false,
                'message' => 'Ce plan est arrivé à échéance. Effectuez votre retrait directement.',
            ], 422);
        }

        try {
            $result = $service->cancelPlan($plan);

            return response()->json([
                'success' => true,
                ...$result,
            ]);
        } catch (\Exception $e) {
            return response()->json([
                'success' => false,
                'message' => $e->getMessage(),
            ], 422);
        }
    }
}
