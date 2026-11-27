<?php

// Ce fichier représente un "événement" : quelque chose qui s'est passé dans l'application.
// Cet événement est déclenché quand un micro-prêt est accordé à un utilisateur.
// C'est comme un signal d'alarme : "Hey ! Un prêt vient d'être accordé !"
// D'autres parties du code (les Listeners) écoutent ce signal et réagissent automatiquement.

namespace App\Events;

// On importe le modèle MicroLoan (un prêt) pour le transporter dans l'événement
use App\Models\MicroLoan;
// On importe le modèle User (l'utilisateur qui a reçu le prêt)
use App\Models\User;
// Dispatchable = permet d'envoyer cet événement avec event(new LoanDisbursed(...))
use Illuminate\Foundation\Events\Dispatchable;
// SerializesModels = permet de stocker proprement les modèles dans la file d'attente
use Illuminate\Queue\SerializesModels;

/**
 * LoanDisbursed — Événement : un micro-prêt vient d'être accordé.
 * Déclenché par FinancingService::apply() après avoir crédité l'utilisateur.
 * Listener écoutant cet événement → SendLoanNotification (envoie une notification push)
 */
class LoanDisbursed
{
    // On intègre les traits (blocs de comportements réutilisables)
    use Dispatchable, SerializesModels;

    /**
     * Le constructeur reçoit et stocke les données du prêt et de l'utilisateur.
     * "public readonly" = les données sont visibles depuis les Listeners mais non modifiables.
     *
     * @param MicroLoan $loan Le prêt accordé (avec son montant, durée, mensualité...)
     * @param User      $user L'utilisateur bénéficiaire du prêt
     */
    public function __construct(
        public readonly MicroLoan $loan, // Le prêt qui vient d'être accordé
        public readonly User      $user  // L'utilisateur qui a reçu le prêt
    ) {}
}
