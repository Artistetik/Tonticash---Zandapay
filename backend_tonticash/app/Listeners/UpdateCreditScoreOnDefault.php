<?php

// Ce fichier est un "Listener" = un écouteur automatique.
// Il attend que l'événement LoanDefaulted (prêt non remboursé) se produise.
// Quand ça arrive, il est appelé automatiquement par Laravel.
// Sa mission : réduire le score de crédit de l'utilisateur qui n'a pas remboursé.
// Comme dans la vraie vie : si tu ne rembourses pas ta dette, ta note de crédit baisse.

namespace App\Listeners;

// On importe l'événement qu'on écoute : LoanDefaulted
use App\Events\LoanDefaulted;
// On importe Log pour écrire un avertissement dans les logs du serveur
use Illuminate\Support\Facades\Log;

/**
 * UpdateCreditScoreOnDefault — Réduit le score de crédit en cas de défaut de paiement.
 * Pénalité : -100 points sur le score, avec un plancher minimum à 300.
 */
class UpdateCreditScoreOnDefault
{
    /**
     * Méthode principale appelée automatiquement quand l'événement LoanDefaulted se produit.
     * @param LoanDefaulted $event L'événement qui contient le prêt en défaut
     */
    public function handle(LoanDefaulted $event): void
    {
        // On récupère le prêt depuis l'événement (l'objet qui a déclenché l'alarme)
        $loan = $event->loan;

        // On récupère l'utilisateur associé à ce prêt via la relation Eloquent ($loan->user)
        $user = $loan->user;

        // Si l'utilisateur n'existe pas (cas rare, sécurité), on arrête tout
        if (!$user) {
            return; // On sort de la fonction sans faire quoi que ce soit
        }

        // La pénalité est de 100 points de score de crédit
        $penalty  = 100;

        // On capture l'ancien score AVANT la mise à jour (important pour le log)
        // Si on lisait $user->credit_score après update(), on aurait déjà le nouveau score
        $oldScore = $user->credit_score;

        // On calcule le nouveau score : ancien score - 100, mais jamais en dessous de 300
        // max(300, 250) = 300 → le score ne peut pas descendre sous 300
        // max(300, 400) = 400 → si le résultat est plus haut, on prend le résultat
        $newScore = max(300, $oldScore - $penalty);

        // On sauvegarde le nouveau score dans la base de données
        $user->update([
            'credit_score'            => $newScore, // Le score après pénalité
            'credit_score_updated_at' => now(),     // La date et heure exacte de la mise à jour
        ]);

        // On écrit un avertissement dans les logs pour garder une trace
        Log::warning('UpdateCreditScoreOnDefault', [
            'user_id'   => $user->id,  // L'identifiant de l'utilisateur pénalisé
            'loan_id'   => $loan->id,  // L'identifiant du prêt non remboursé
            'old_score' => $oldScore,  // Le score avant la pénalité
            'new_score' => $newScore,  // Le score après la pénalité
        ]);
    }
}
