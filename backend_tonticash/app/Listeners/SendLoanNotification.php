<?php

// Ce fichier est un "Listener" = un écouteur automatique.
// Il attend que l'événement LoanDisbursed (prêt accordé) se produise.
// Quand un prêt est accordé, ce Listener envoie automatiquement une notification
// à l'utilisateur pour lui annoncer la bonne nouvelle et lui rappeler les mensualités.

namespace App\Listeners;

// On importe l'événement qu'on écoute : LoanDisbursed (prêt accordé)
use App\Events\LoanDisbursed;
// On importe le service de notification pour envoyer des messages in-app
use App\Services\NotificationService;
// Number = classe utilitaire de Laravel (ici non utilisée directement, importée par précaution)
use Illuminate\Support\Number;

/**
 * SendLoanNotification — Envoie une notification push après l'octroi d'un prêt.
 * L'utilisateur reçoit un message avec le montant accordé et les conditions de remboursement.
 */
class SendLoanNotification
{
    /**
     * Le constructeur reçoit automatiquement le service de notification.
     * Laravel injecte cette dépendance tout seul (Dependency Injection).
     * $notificationService = l'outil pour envoyer des notifications in-app.
     */
    public function __construct(private NotificationService $notificationService) {}

    /**
     * Méthode principale appelée automatiquement quand l'événement LoanDisbursed se produit.
     * @param LoanDisbursed $event L'événement qui contient le prêt et l'utilisateur
     */
    public function handle(LoanDisbursed $event): void
    {
        // On récupère le prêt depuis l'événement (montant, mensualité, durée...)
        $loan = $event->loan;

        // On récupère l'utilisateur qui a reçu le prêt
        $user = $event->user;

        // On envoie une notification de succès (vert/positif) à l'utilisateur
        $this->notificationService->success(
            $user,          // À qui envoyer la notification
            'Prêt accordé !', // Le titre de la notification

            // Le message de la notification, avec les montants formatés lisiblement
            // number_format(10000, 0, ',', ' ') → "10 000"
            number_format($loan->amount, 0, ',', ' ') . " FCFA crédités. " .
            "Remboursez " . number_format($loan->monthly_payment, 0, ',', ' ') .
            " FCFA/mois pendant {$loan->duration_months} mois.",

            // Des données supplémentaires pour le frontend (identifiant du prêt, action...)
            ['action' => 'loan_granted', 'loan_id' => $loan->id]
        );
    }
}
