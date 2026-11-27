<?php

// Ce fichier représente une LIGNE dans le grand livre comptable.
// Chaque ligne enregistre un mouvement d'argent : soit un débit (argent qui part),
// soit un crédit (argent qui arrive). C'est comme une ligne dans un cahier de comptes.

namespace App\Models;

// On importe la classe de base de tous les modèles Laravel
use Illuminate\Database\Eloquent\Model;
// On importe le type de relation "appartient à" (une ligne appartient à un utilisateur)
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class LedgerEntry extends Model
{
    // On désactive la gestion automatique de updated_at car ce grand livre est immuable :
    // on ne modifie jamais une ligne comptable, on en crée une nouvelle à la place.
    public $timestamps = false;

    // Liste des colonnes qu'on a le droit de remplir depuis le code (sécurité Laravel)
    protected $fillable = [
        'user_id',      // L'identifiant de l'utilisateur concerné (peut être vide)
        'account_type', // Le nom du compte (ex: user_available, loan_pool...)
        'entry_type',   // Le type de ligne : 'debit' ou 'credit'
        'amount',       // Le montant en FCFA (toujours positif)
        'reference_id', // Un code pour retrouver l'opération (ex: DEP-XXXX)
        'description',  // Explication en texte de ce qui s'est passé
        'created_at',   // La date et heure de l'opération
    ];

    // Conversions automatiques de types : Laravel convertit ces colonnes dans le bon format
    protected $casts = [
        'amount'     => 'integer',  // Le montant est toujours un nombre entier (pas de décimales)
        'created_at' => 'datetime', // La date est convertie en objet date utilisable
    ];

    // ── Noms des comptes internes ─────────────────────────────────────────
    // Ces constantes sont les noms officiels des comptes du grand livre.
    // On utilise des constantes pour éviter les fautes de frappe dans le code.

    // Argent disponible des utilisateurs (dans leur portefeuille, qu'ils peuvent utiliser)
    const ACCOUNT_USER_AVAILABLE   = 'user_available';

    // Argent bloqué des utilisateurs (mis de côté pour un plan d'épargne, non disponible)
    const ACCOUNT_USER_LOCKED      = 'user_locked';

    // Argent en transit via FedaPay (entre le moment du paiement et la confirmation)
    const ACCOUNT_PLATFORM_TRANSIT = 'platform_transit';

    // Pool de prêts (argent prêté aux utilisateurs via le micro-financement)
    const ACCOUNT_LOAN_POOL        = 'loan_pool';

    // Pénalités absorbées (argent retenu comme pénalité sur les plans en retard)
    const ACCOUNT_PENALTY_ABSORBED = 'penalty_absorbed';

    /**
     * Relation : une ligne du grand livre appartient à un utilisateur.
     * Grâce à cette relation, on peut écrire $entry->user pour obtenir l'utilisateur.
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class); // Cette ligne appartient à la table "users"
    }
}
