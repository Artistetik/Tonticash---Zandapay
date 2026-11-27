<?php

// Ce fichier gère le "grand livre comptable" de l'application.
// Imagine un cahier de caisse où chaque mouvement d'argent est écrit DEUX fois :
// une fois côté "argent qui part" (débit) et une fois côté "argent qui arrive" (crédit).
// Si les deux colonnes sont égales à la fin, les comptes sont bons.
// C'est exactement comme une vraie banque — ça s'appelle la "comptabilité en partie double".

namespace App\Services;

// On importe le modèle LedgerEntry (une ligne dans le grand livre)
use App\Models\LedgerEntry;
// On importe DB pour faire des requêtes dans la base de données
use Illuminate\Support\Facades\DB;
// On importe Log pour écrire des messages d'erreur dans les logs du serveur
use Illuminate\Support\Facades\Log;

/**
 * LedgerService — Le comptable de l'application.
 *
 * Chaque fois qu'il y a un mouvement d'argent (dépôt, retrait, prêt...),
 * ce service écrit automatiquement DEUX lignes dans la table "ledger_entries" :
 *   - Une ligne DÉBIT  = "de quel compte l'argent est parti"
 *   - Une ligne CRÉDIT = "sur quel compte l'argent est arrivé"
 *
 * Exemple : quand un utilisateur fait un dépôt de 10 000 F :
 *   DÉBIT  → platform_transit (l'argent vient de FedaPay)
 *   CRÉDIT → user_available   (l'argent arrive dans le portefeuille de l'utilisateur)
 */
class LedgerService
{
    /**
     * Enregistre une paire débit/crédit dans le grand livre.
     * Cette méthode est appelée à chaque fois qu'il y a un mouvement d'argent.
     *
     * @param string   $debitAccount   Nom du compte qui est débité  (d'où vient l'argent)
     * @param string   $creditAccount  Nom du compte qui est crédité (où va l'argent)
     * @param int      $amount         Montant en FCFA (toujours un nombre positif)
     * @param int|null $userId         L'identifiant de l'utilisateur concerné (peut être vide pour les comptes internes)
     * @param string   $referenceId    Un code unique pour retrouver cette opération (ex: DEP-XXXX)
     * @param string   $description    Une phrase qui explique ce qui s'est passé (ex: "Dépôt FedaPay confirmé")
     */
    public function record(
        string $debitAccount,   // Compte débité : d'où part l'argent
        string $creditAccount,  // Compte crédité : où arrive l'argent
        int    $amount,         // Combien d'argent bouge (en FCFA)
        ?int   $userId,         // Quel utilisateur est concerné (? = peut être vide)
        string $referenceId,    // Code de référence pour retrouver l'opération
        string $description     // Explication en texte de l'opération
    ): void { // void = cette fonction ne retourne rien, elle fait juste l'action

        // DB::transaction() garantit que les DEUX lignes (débit ET crédit) sont écrites ensemble.
        // Si une erreur se produit au milieu, AUCUNE des deux n'est enregistrée.
        // C'est comme si on écrivait au crayon : soit on efface tout, soit on garde tout.
        DB::transaction(function () use ($debitAccount, $creditAccount, $amount, $userId, $referenceId, $description) {

            // On récupère l'heure actuelle une seule fois pour que les deux lignes aient exactement le même timestamp
            $now = now();

            // On crée la ligne DÉBIT dans la base de données
            // DÉBIT = "l'argent part de ce compte"
            LedgerEntry::create([
                'user_id'      => $userId,        // Quel utilisateur est concerné
                'account_type' => $debitAccount,  // Quel compte est débité (ex: user_available)
                'entry_type'   => 'debit',         // Le type : c'est un débit
                'amount'       => $amount,         // Le montant en FCFA
                'reference_id' => $referenceId,   // La référence pour retrouver cette opération
                'description'  => $description,   // Texte d'explication
                'created_at'   => $now,            // La date et heure exacte
            ]);

            // On crée la ligne CRÉDIT dans la base de données
            // CRÉDIT = "l'argent arrive sur ce compte"
            LedgerEntry::create([
                'user_id'      => $userId,         // Même utilisateur
                'account_type' => $creditAccount,  // Quel compte est crédité (ex: user_available)
                'entry_type'   => 'credit',         // Le type : c'est un crédit
                'amount'       => $amount,          // Le même montant (la somme ne change pas, elle se déplace)
                'reference_id' => $referenceId,    // La même référence
                'description'  => $description,    // Le même texte
                'created_at'   => $now,             // La même heure exacte
            ]);

        }); // Fin de la transaction : les deux lignes sont enregistrées ou aucune
    }

    /**
     * Vérifie que les comptes sont équilibrés.
     * La règle d'or : la somme de tous les débits DOIT être égale à la somme de tous les crédits.
     * Si ce n'est pas le cas, il y a une erreur grave quelque part.
     *
     * @return array Retourne un tableau avec : balanced (vrai/faux), debits, credits, delta
     */
    public function verifyGlobalIntegrity(): array
    {
        // On additionne tous les montants de type "debit" dans le grand livre
        $debits  = (int) LedgerEntry::where('entry_type', 'debit')->sum('amount');

        // On additionne tous les montants de type "credit" dans le grand livre
        $credits = (int) LedgerEntry::where('entry_type', 'credit')->sum('amount');

        // On calcule la différence : si tout va bien, delta = 0
        $delta   = $debits - $credits;

        // Si delta n'est pas zéro, il y a un problème grave — on l'écrit dans les logs
        if ($delta !== 0) {
            Log::critical('LedgerService::verifyGlobalIntegrity — DÉSÉQUILIBRE COMPTABLE DÉTECTÉ', [
                'debits'  => $debits,   // Total des débits
                'credits' => $credits,  // Total des crédits
                'delta'   => $delta,    // La différence (devrait être 0)
            ]);
        }

        // On retourne les résultats dans un tableau
        return [
            'balanced' => $delta === 0, // true si les comptes sont bons, false sinon
            'debits'   => $debits,      // Total de tous les débits
            'credits'  => $credits,     // Total de tous les crédits
            'delta'    => $delta,       // La différence (0 = parfait)
        ];
    }

    /**
     * Calcule le résumé de chaque compte interne.
     * Pour chaque compte, on calcule : total débits, total crédits, et le solde net (débits - crédits).
     * Utile pour afficher le tableau de bord de l'administrateur.
     *
     * @return array Un tableau indexé par nom de compte, avec les débits, crédits et solde net
     */
    public function getAccountSummary(): array
    {
        // On récupère depuis la base de données toutes les lignes groupées par compte et par type (débit/crédit)
        // Cela nous donne en une seule requête la somme des débits ET des crédits pour chaque compte
        $rows = LedgerEntry::select(
                'account_type',  // Le nom du compte (ex: user_available, loan_pool...)
                'entry_type',    // Le type de ligne : debit ou credit
                DB::raw('SUM(amount) as total') // On additionne les montants pour chaque groupe
            )
            ->groupBy('account_type', 'entry_type') // On groupe par compte ET par type
            ->get(); // On récupère les résultats

        // On prépare un tableau vide pour stocker les résultats
        $summary = [];

        // Pour chaque ligne récupérée, on remplit le tableau résumé
        foreach ($rows as $row) {
            $acc = $row->account_type; // Le nom du compte pour cette ligne

            // Si on n'a pas encore de données pour ce compte, on initialise à zéro
            if (!isset($summary[$acc])) {
                $summary[$acc] = ['debits' => 0, 'credits' => 0, 'net' => 0];
            }

            // Si c'est une ligne de débit, on ajoute au total des débits
            if ($row->entry_type === 'debit') {
                $summary[$acc]['debits'] += $row->total; // On ajoute le montant aux débits
            } else {
                // Sinon c'est un crédit, on ajoute au total des crédits
                $summary[$acc]['credits'] += $row->total; // On ajoute le montant aux crédits
            }

            // Le solde net = débits moins crédits (peut être positif ou négatif)
            $summary[$acc]['net'] = $summary[$acc]['debits'] - $summary[$acc]['credits'];
        }

        // On retourne le tableau résumé avec tous les comptes
        return $summary;
    }
}
