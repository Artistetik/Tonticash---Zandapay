<?php

// Ce fichier est un "Job" = une tâche qui s'exécute en arrière-plan.
// Quand FedaPay (le service de paiement) nous envoie une notification de paiement (webhook),
// au lieu de tout traiter immédiatement (lent), on crée ce Job et on le met en file d'attente.
// Un "worker" (travailleur en arrière-plan) va le traiter tranquillement après.
// Le bénéfice : FedaPay reçoit une réponse "OK" en moins d'une seconde, sans attendre.

namespace App\Jobs;

use App\Mail\NotificationMail;          // Pour envoyer des emails
use App\Models\ContributionSchedule;    // Le calendrier des cotisations d'un plan
use App\Models\FedaTransaction;         // La trace FedaPay de chaque transaction
use App\Models\Plan;                    // Les plans d'épargne
use App\Models\Transaction;             // Nos transactions internes
use App\Services\NotificationService;  // Pour envoyer des notifications in-app
use App\Services\WalletService;        // Pour créditer/débiter les portefeuilles
use Illuminate\Bus\Queueable;          // Permet de mettre ce Job en file d'attente
use Illuminate\Contracts\Queue\ShouldQueue; // Interface : "ce Job doit passer par la file"
use Illuminate\Foundation\Bus\Dispatchable; // Permet d'envoyer ce Job avec ::dispatch()
use Illuminate\Queue\InteractsWithQueue;    // Donne accès aux méthodes de la file (retry, fail...)
use Illuminate\Queue\SerializesModels;     // Stocke les modèles proprement dans la file
use Illuminate\Support\Facades\Cache;     // Pour stocker des verrous anti-doublon temporaires
use Illuminate\Support\Facades\DB;        // Pour les transactions de base de données
use Illuminate\Support\Facades\Log;       // Pour écrire dans les logs du serveur
use Illuminate\Support\Facades\Mail;      // Pour envoyer des emails

/**
 * ProcessFedaPayWebhook — Traite les paiements FedaPay en arrière-plan.
 *
 * Flux simplifié :
 *   1. FedaPay nous envoie un webhook (POST /webhook/fedapay)
 *   2. On vérifie la signature HMAC (sécurité) et on répond 200 OK IMMÉDIATEMENT
 *   3. Ce Job est mis dans la file d'attente pour être traité après
 *   4. Le worker traite ce Job : crédite le portefeuille + envoie les notifications
 *
 * Sécurité anti-doublon : si FedaPay envoie le même webhook 2 fois,
 * le 2ème est ignoré grâce au verrou Cache::add().
 * Retry : 5 tentatives automatiques en cas d'erreur.
 */
class ProcessFedaPayWebhook implements ShouldQueue // Ce Job passe par la file d'attente
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int   $tries  = 5;                    // Nombre maximum de tentatives si erreur
    public array $backoff = [10, 30, 60, 120, 300]; // Délais (secondes) entre chaque tentative

    /**
     * Le constructeur reçoit et stocke les données du webhook FedaPay.
     * @param string $eventName Le type d'événement (ex: 'transaction.approved')
     * @param array  $payload   Toutes les données envoyées par FedaPay
     */
    public function __construct(
        private string $eventName, // Le nom de l'événement FedaPay
        private array  $payload    // Les données complètes du webhook
    ) {}

    /**
     * Méthode principale appelée par le worker pour traiter ce Job.
     * Laravel injecte automatiquement les services WalletService et NotificationService.
     */
    public function handle(WalletService $walletService, NotificationService $notificationService): void
    {
        // On extrait les données de l'entité FedaPay (les infos sur la transaction côté FedaPay)
        $entity = $this->payload['entity'] ?? []; // Les détails de la transaction (montant, ID, métadonnées...)
        $fedaId = (string) ($entity['id'] ?? ''); // L'identifiant unique FedaPay de cette transaction

        // ── Verrou atomique anti-doublon ──────────────────────────────────
        // Cache::add() = "ajoute cette clé si elle n'existe pas" (opération atomique/instantanée)
        // Si la clé existe déjà → retourne false → ce webhook a déjà été traité → on sort
        // TTL 600 secondes = la clé expire au bout de 10 minutes
        $cacheKey = 'webhook:' . ($fedaId ?: md5(json_encode($this->payload)));
        // md5(json_encode(...)) = une empreinte unique si fedaId est vide (cas exceptionnel)

        if (!Cache::add($cacheKey, true, 600)) { // Si la clé existait déjà (doublon)
            Log::info('ProcessFedaPayWebhook — doublon ignoré (cache lock)', [
                'event'   => $this->eventName, // Le type d'événement
                'feda_id' => $fedaId,           // L'identifiant FedaPay
            ]);
            return; // On sort du Job sans rien faire (doublon ignoré)
        }

        // On dirige le traitement selon le type d'événement reçu de FedaPay
        if ($this->eventName === 'transaction.approved') {
            // Paiement confirmé → on crédite le portefeuille de l'utilisateur
            $this->handleApproved($entity, $fedaId, $walletService, $notificationService);

        } elseif (in_array($this->eventName, ['transaction.declined', 'transaction.canceled'])) {
            // Paiement refusé ou annulé → on marque la transaction comme échouée
            $this->handleFailed($entity, $walletService, $notificationService);
        }
        // Si l'événement est inconnu → on ne fait rien (le verrou cache a déjà été posé)
    }

    // ─────────────────────────────────────────────────────────────
    // PAIEMENT APPROUVÉ — FedaPay a confirmé le paiement
    // ─────────────────────────────────────────────────────────────

    private function handleApproved(
        array               $entity,              // Les données FedaPay
        string              $fedaId,              // L'identifiant unique FedaPay
        WalletService       $walletService,        // Service portefeuille
        NotificationService $notificationService   // Service notification
    ): void {
        // On récupère les métadonnées qu'on avait jointes lors de la création de la transaction
        $metadata   = $entity['custom_metadata'] ?? [];          // Nos données personnalisées
        $internalId = $metadata['transaction_id'] ?? null;       // L'ID de notre transaction interne
        $fedaAmount = (int) ($entity['amount'] ?? 0);            // Le montant confirmé par FedaPay

        // Si les données essentielles manquent → on ne peut pas continuer
        if (!$internalId || empty($fedaId)) {
            Log::error('ProcessFedaPayWebhook::handleApproved — données manquantes', ['entity' => $entity]);
            return; // On sort sans rien faire
        }

        // ── Double vérification anti-doublon côté base de données ─────────
        // Le cache est la 1ère barrière, la DB est la 2ème (sécurité supplémentaire)
        $alreadyProcessed = Transaction::where('feda_reference', $fedaId) // Cette référence FedaPay
            ->whereNotNull('feda_reference')         // La référence doit être remplie
            ->where('feda_reference', '!=', '')      // Et non vide
            ->where('status', 'completed')           // Et la transaction doit être complétée
            ->exists();                              // exists() = true si une telle ligne existe

        if ($alreadyProcessed) {
            Log::info('ProcessFedaPayWebhook — déjà traité (DB idempotence)', ['feda_id' => $fedaId]);
            return; // On sort, ce webhook a déjà été traité
        }

        // Variables pour stocker les résultats (initialisées à null)
        $walletTransaction = null; // La transaction portefeuille créée
        $user              = null; // L'utilisateur concerné
        $transaction       = null; // Notre transaction interne

        try {
            // On exécute tout dans une transaction DB : soit tout réussit, soit tout est annulé
            DB::transaction(function () use (
                $internalId, $fedaId, $fedaAmount, &$walletTransaction, &$user, &$transaction, $walletService
            ) {
                // On récupère notre transaction avec lockForUpdate = personne d'autre ne peut la modifier en même temps
                $transaction = Transaction::where('id', $internalId)->lockForUpdate()->first();

                // Vérifications de sécurité (on lance une exception si une condition échoue)
                if (!$transaction)                        throw new \Exception('__not_found__');       // Transaction introuvable
                if ($transaction->status === 'expired')   throw new \Exception('__expired__');         // Transaction expirée
                if ($transaction->status !== 'pending')   throw new \Exception('__already_done__');    // Déjà traitée
                if ($fedaAmount !== $transaction->amount) throw new \Exception('__amount_mismatch__'); // Montants différents

                $user = $transaction->user; // On récupère l'utilisateur lié à cette transaction

                // On crédite le portefeuille (et le grand livre comptable en même temps)
                $walletTransaction = $walletService->credit($user, $fedaAmount, $fedaId, 'Dépôt FedaPay confirmé');

                // On marque notre transaction interne comme complétée
                $transaction->update(['status' => 'completed', 'feda_reference' => $fedaId]);

                // On met à jour la trace FedaPay avec le statut "approuvé" et les données brutes du webhook
                FedaTransaction::where('transaction_id', $transaction->id)
                    ->update(['status' => 'approved', 'raw_payload' => $this->payload]);

            }); // Fin de la transaction DB : tout est sauvegardé si aucune erreur

        } catch (\Exception $e) {
            // Certaines erreurs sont "terminales" = on ne réessaie pas le Job
            $terminal = ['__not_found__', '__expired__', '__already_done__', '__amount_mismatch__'];

            if (in_array($e->getMessage(), $terminal)) {
                Log::info('ProcessFedaPayWebhook::handleApproved — ignoré', [
                    'reason'      => $e->getMessage(), // La raison du rejet
                    'internal_id' => $internalId,      // L'ID de la transaction
                ]);
                return; // Erreur attendue → on sort sans retry
            }

            // Erreur inattendue (réseau, DB...) → on loggue et on relance pour retry automatique
            Log::error('ProcessFedaPayWebhook::handleApproved — erreur critique (retry)', [
                'error' => $e->getMessage(),
            ]);
            throw $e; // On relance l'exception → le Job sera retenté automatiquement
        }

        // ── Auto-alimentation du plan lié ────────────────────────────────
        // Si ce dépôt était lié à un plan d'épargne, on alimente automatiquement ce plan
        $planActivated  = false; // Est-ce que le plan a été activé ?
        $arrearsResumed = false; // Est-ce que des arriérés (retards) ont été payés ?
        $linkedPlan     = null;  // Le plan lié à ce dépôt

        if ($transaction->plan_id) { // Si un plan était lié à ce dépôt
            try {
                DB::transaction(function () use (
                    $transaction, $user, $fedaAmount,
                    &$linkedPlan, &$planActivated, &$arrearsResumed,
                    $walletService
                ) {
                    // On récupère le plan avec un verrou (pour éviter les modifications simultanées)
                    $linkedPlan = Plan::where('id', $transaction->plan_id)->lockForUpdate()->first();

                    // Si le plan n'existe pas ou est dans un état incompatible → on arrête
                    if (!$linkedPlan || !in_array($linkedPlan->status, ['pending', 'active', 'frozen'])) {
                        return;
                    }

                    // On prépare la description selon l'état du plan
                    $lockDesc = $linkedPlan->status === 'frozen'
                        ? "Règlement arriérés — plan \"{$linkedPlan->name}\""  // Plan gelé = paiement d'arriérés
                        : "Première cotisation — plan \"{$linkedPlan->name}\""; // Plan en attente = 1ère cotisation

                    // On transfère le montant de "disponible" vers "bloqué" dans le portefeuille
                    $walletService->lock($user, $linkedPlan->id, $fedaAmount, $lockDesc);

                    // On ajoute le montant au total actuel du plan
                    $linkedPlan->increment('current_amount', $fedaAmount);

                    // On utilise le service de cotisation pour gérer l'activation du plan
                    $cotisationService = app(\App\Services\CotisationService::class);

                    if ($linkedPlan->status === 'pending') {
                        // Le plan était en attente de la 1ère cotisation → on l'active
                        $cotisationService->activatePlan($linkedPlan->fresh()); // fresh() = recharger depuis la DB
                        $planActivated = true; // On note que le plan vient d'être activé
                    } elseif ($linkedPlan->status === 'frozen') {
                        // Le plan était gelé (arriérés impayés) → on le reprend
                        $cotisationService->resumeAfterArrearsPayment($linkedPlan->fresh());
                        $arrearsResumed = true; // Les arriérés ont été payés
                        $planActivated  = true; // Le plan est maintenant actif
                    }

                    // Si le plan était déjà actif (cotisation régulière), on marque la prochaine échéance comme payée
                    if (!$planActivated) {
                        $schedule = ContributionSchedule::where('plan_id', $linkedPlan->id)
                            ->where('is_completed', false)     // La prochaine cotisation non payée
                            ->orderBy('expected_date', 'asc') // La plus proche en premier
                            ->first();                         // On prend uniquement la première

                        if ($schedule) {
                            $schedule->update(['is_completed' => true]); // On la marque comme payée
                            $linkedPlan->increment('actual_contributions'); // On compte une cotisation de plus
                        }
                    }
                });
            } catch (\Exception $e) {
                // Le crédit du portefeuille est déjà fait, seule l'alimentation du plan a échoué
                // On log l'erreur mais on ne fait pas planter le Job entier
                Log::error('ProcessFedaPayWebhook — auto-alimentation plan échouée', [
                    'plan_id' => $transaction->plan_id,
                    'error'   => $e->getMessage(),
                ]);
            }
        }

        // ── Notifications in-app ──────────────────────────────────────────
        $amountFormatted = number_format($fedaAmount, 0, ',', ' '); // Ex: 10000 → "10 000"

        if (!$arrearsResumed) { // Si ce n'était pas un paiement d'arriérés
            if ($planActivated && $linkedPlan) {
                // Le plan a été activé → on notifie l'utilisateur
                $notificationService->success($user, 'Plan activé !',
                    "Votre plan \"{$linkedPlan->name}\" est maintenant actif. Première cotisation de {$amountFormatted} F confirmée.",
                    ['actionUrl' => '/plans/' . $linkedPlan->id, 'plan_id' => $linkedPlan->id, 'amount' => $fedaAmount]
                );
            } else {
                // Simple dépôt → on notifie l'utilisateur
                $notificationService->success($user, 'Dépôt effectué',
                    "Votre dépôt de {$amountFormatted} F a été crédité dans votre portefeuille.",
                    ['actionUrl' => '/wallet', 'transaction_id' => $walletTransaction->id, 'amount' => $fedaAmount]
                );
            }
        }

        // ── Emails ───────────────────────────────────────────────────────
        try {
            if ($arrearsResumed && $linkedPlan) {
                // Email : arriérés payés → plan repris
                Mail::to($user->email)->queue(new NotificationMail(
                    'Plan repris',
                    "Votre plan \"{$linkedPlan->name}\" a été repris avec succès. Arriérés de {$amountFormatted} F réglés.",
                    'success', '/plans/' . $linkedPlan->id, 'Voir mon plan'
                ));
            } elseif ($planActivated && $linkedPlan) {
                // Email : plan activé
                Mail::to($user->email)->queue(new NotificationMail(
                    'Plan activé',
                    "Votre plan \"{$linkedPlan->name}\" est maintenant actif. Première cotisation de {$amountFormatted} F confirmée.",
                    'success', '/plans/' . $linkedPlan->id, 'Voir mon plan'
                ));
            } else {
                // Email : simple dépôt
                Mail::to($user->email)->queue(new NotificationMail(
                    'Dépôt effectué',
                    "Votre dépôt de {$amountFormatted} F a été crédité dans votre portefeuille Zandapay.",
                    'success', '/wallet', 'Voir mon portefeuille'
                ));
            }
        } catch (\Exception $e) {
            // Si l'email échoue, on log l'erreur mais on ne fait pas planter le Job
            Log::error('ProcessFedaPayWebhook — erreur email dépôt', ['error' => $e->getMessage()]);
        }

        // Tout s'est bien passé → on écrit dans les logs
        Log::info('ProcessFedaPayWebhook — dépôt crédité avec succès', [
            'user_id'        => $user->id,       // L'utilisateur crédité
            'amount'         => $fedaAmount,     // Le montant crédité
            'feda_id'        => $fedaId,         // La référence FedaPay
            'plan_activated' => $planActivated,  // Est-ce qu'un plan a été activé ?
        ]);
    }

    // ─────────────────────────────────────────────────────────────
    // PAIEMENT DÉCLINÉ / ANNULÉ — FedaPay a refusé le paiement
    // ─────────────────────────────────────────────────────────────

    private function handleFailed(
        array               $entity,              // Les données FedaPay
        WalletService       $walletService,        // Service portefeuille
        NotificationService $notificationService   // Service notification
    ): void {
        // On récupère l'ID de notre transaction interne depuis les métadonnées
        $metadata   = $entity['custom_metadata'] ?? []; // Nos données personnalisées
        $internalId = $metadata['transaction_id'] ?? null; // L'ID de notre transaction

        // Si l'ID manque, on ne peut rien faire → on sort
        if (!$internalId) {
            return;
        }

        $processedTx = null; // Variable pour stocker la transaction traitée

        try {
            DB::transaction(function () use ($internalId, &$processedTx, $walletService) {
                // On récupère la transaction "pending" avec un verrou
                $fresh = Transaction::where('id', $internalId)
                    ->where('status', 'pending') // On ne traite que les transactions en attente
                    ->lockForUpdate()            // Verrou anti-concurrence
                    ->first();

                if (!$fresh) {
                    return; // Déjà traitée par une autre requête simultanée → on ignore
                }

                $fresh->update(['status' => 'failed']); // On marque la transaction comme échouée

                // On met à jour la trace FedaPay
                FedaTransaction::where('transaction_id', $fresh->id)
                    ->update(['status' => 'declined', 'raw_payload' => $this->payload]);

                // Si c'était un retrait qui a échoué côté FedaPay, on rembourse l'utilisateur
                if ($fresh->type === 'withdrawal') {
                    $walletService->refundFailedWithdrawal($fresh); // L'argent revient dans le portefeuille
                }

                $processedTx = $fresh; // On stocke la transaction pour l'utiliser après
            });
        } catch (\Exception $e) {
            Log::error('ProcessFedaPayWebhook::handleFailed — erreur', ['error' => $e->getMessage()]);
            throw $e; // On relance → le Job sera retenté automatiquement
        }

        if (!$processedTx) {
            return; // Aucune transaction traitée (doublon) → on sort
        }

        $amountFormatted = number_format($processedTx->amount, 0, ',', ' '); // Ex: "10 000"
        $user = $processedTx->user; // L'utilisateur concerné

        // On envoie la notification d'erreur appropriée
        if ($processedTx->type === 'withdrawal') {
            // C'était un retrait → l'argent a été remboursé
            $notificationService->error($user, 'Retrait refusé ou échoué',
                "Le retrait de {$amountFormatted} F a échoué. Le montant a été recrédité sur votre portefeuille.",
                ['actionUrl' => '/wallet', 'amount' => $processedTx->amount]
            );
        } else {
            // C'était un dépôt → aucun argent n'a été prélevé
            $notificationService->error($user, 'Paiement non abouti',
                "Le paiement de {$amountFormatted} F n'a pas abouti. Aucun montant n'a été prélevé — vous pouvez réessayer en toute sécurité.",
                ['actionUrl' => '/wallet', 'amount' => $processedTx->amount]
            );
        }

        try {
            if ($user?->email) { // ?-> = accès sécurisé (pas d'erreur si $user est null)
                Mail::to($user->email)->queue(new NotificationMail(
                    'Paiement échoué',
                    "Le paiement de {$amountFormatted} F n'a pas pu être effectué. Veuillez réessayer.",
                    'error', '/wallet', 'Réessayer'
                ));
            }
        } catch (\Exception $e) {
            Log::error('ProcessFedaPayWebhook — email paiement échoué', ['error' => $e->getMessage()]);
        }
    }
}
