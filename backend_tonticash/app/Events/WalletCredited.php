<?php

// Ce fichier représente un "événement" : quelque chose de positif qui s'est passé.
// Cet événement est déclenché quand de l'argent est crédité sur le portefeuille d'un utilisateur.
// Par exemple : après un dépôt confirmé par FedaPay, ou après un remboursement de plan.
// Les Listeners qui écoutent ce signal peuvent réagir (logs, statistiques, etc.)

namespace App\Events;

// On importe le modèle User (l'utilisateur dont le portefeuille vient d'être crédité)
use App\Models\User;
// Dispatchable = permet d'envoyer cet événement avec event(new WalletCredited(...))
use Illuminate\Foundation\Events\Dispatchable;
// SerializesModels = permet de stocker proprement le modèle dans la file d'attente
use Illuminate\Queue\SerializesModels;

/**
 * WalletCredited — Événement : le portefeuille d'un utilisateur vient d'être crédité.
 *
 * Déclenché par WalletService::credit() après chaque dépôt confirmé.
 * Peut être utilisé pour des statistiques, des logs ou des notifications futures.
 */
class WalletCredited
{
    // On intègre les traits (blocs de comportements réutilisables)
    use Dispatchable, SerializesModels;

    /**
     * Le constructeur reçoit et stocke l'utilisateur et le montant crédité.
     * "public readonly" = les données sont visibles depuis les Listeners mais non modifiables.
     *
     * @param User $user   L'utilisateur dont le portefeuille a été crédité
     * @param int  $amount Le montant ajouté en FCFA
     */
    public function __construct(
        public readonly User $user,  // L'utilisateur qui a reçu l'argent
        public readonly int  $amount // Le montant crédité en FCFA
    ) {}
}
