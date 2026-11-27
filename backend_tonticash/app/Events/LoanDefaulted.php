<?php

// Ce fichier représente un "événement" grave qui s'est passé dans l'application.
// Cet événement est déclenché quand un utilisateur n'a pas remboursé son prêt à temps.
// C'est comme une alarme : "Attention ! Un prêt est en défaut de paiement !"
// Les Listeners qui écoutent ce signal vont réagir (ex: pénaliser le score de crédit).

namespace App\Events;

// On importe le modèle MicroLoan (le prêt qui n'a pas été remboursé)
use App\Models\MicroLoan;
// Dispatchable = permet d'envoyer cet événement avec event(new LoanDefaulted(...))
use Illuminate\Foundation\Events\Dispatchable;
// SerializesModels = permet de stocker proprement le modèle dans la file d'attente
use Illuminate\Queue\SerializesModels;

/**
 * LoanDefaulted — Événement : un prêt est en défaut de paiement.
 *
 * Déclenché par la commande artisan "loans:check-repayments"
 * quand un remboursement est en retard de plus de 7 jours.
 *
 * Listener écoutant cet événement :
 *   → UpdateCreditScoreOnDefault : réduit le score de crédit de -100 points (minimum 300)
 */
class LoanDefaulted
{
    // On intègre les traits (blocs de comportements réutilisables)
    use Dispatchable, SerializesModels;

    /**
     * Le constructeur reçoit et stocke le prêt en défaut.
     * "public readonly" = la donnée est visible depuis les Listeners mais non modifiable.
     *
     * @param MicroLoan $loan Le prêt qui n'a pas été remboursé à temps
     *                        (on peut accéder à l'utilisateur via $loan->user)
     */
    public function __construct(
        public readonly MicroLoan $loan // Le prêt en défaut de paiement
    ) {}
}
