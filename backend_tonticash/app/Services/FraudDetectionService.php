<?php

// Ce fichier est le "détective" de l'application.
// Avant chaque dépôt ou retrait, il vérifie si l'opération semble suspecte.
// Si oui, il peut bloquer l'opération ou la mettre sous surveillance.
// Il applique 4 règles simples, comme un garde de sécurité à l'entrée d'une banque.

namespace App\Services;

// On importe le modèle Transaction pour analyser les historiques de paiements
use App\Models\Transaction;
// On importe le modèle User pour accéder aux informations de l'utilisateur
use App\Models\User;
// On importe Cache pour stocker des compteurs temporaires en mémoire
use Illuminate\Support\Facades\Cache;
// On importe Log pour écrire des alertes dans les logs du serveur
use Illuminate\Support\Facades\Log;

/**
 * FraudDetectionService — Le détective anti-fraude
 *
 * 4 règles appliquées avant chaque dépôt ou retrait :
 *
 * Règle 1 — Velocity dépôts :
 *   Si un utilisateur échoue plus de 3 dépôts en 1 heure → on bloque le suivant.
 *   (Quelqu'un qui essaie plein de fois en peu de temps, c'est suspect)
 *
 * Règle 2 — Plafonds KYC :
 *   Si l'identité n'est pas vérifiée : dépôt max 100 000 F, retrait max 50 000 F.
 *   Si l'identité est vérifiée (KYC approuvé) : dépôt max 500 000 F.
 *   (KYC = "Know Your Customer" = vérification d'identité)
 *
 * Règle 3 — Retrait suspect (nouveau compte) :
 *   Si le compte a moins de 7 jours ET le retrait dépasse 90% du solde → surveillance.
 *   (Un nouveau compte qui vide son portefeuille d'un coup, c'est louche)
 *
 * Règle 4 — Suspension retraits répétés :
 *   Si 3 retraits échouent en 24 heures → on bloque les retraits pendant 24h.
 *   (Pour éviter qu'un robot essaie en boucle)
 */
class FraudDetectionService
{
    // ── Constantes de règle ────────────────────────────────────────────────
    // Ces constantes définissent les seuils de chaque règle.
    // Les mettre ici permet de les changer facilement sans chercher partout dans le code.

    const FAILED_DEPOSIT_WINDOW_SECONDS  = 3600;    // Fenêtre de temps règle 1 : 3600 secondes = 1 heure
    const FAILED_DEPOSIT_MAX             = 3;        // Nombre max de dépôts échoués avant blocage (règle 1)
    const KYC_UNVERIFIED_DEPOSIT_LIMIT   = 100_000;  // Plafond dépôt sans vérification d'identité : 100 000 FCFA
    const KYC_UNVERIFIED_WITHDRAW_LIMIT  = 50_000;   // Plafond retrait sans vérification d'identité : 50 000 FCFA
    const KYC_VERIFIED_DEPOSIT_LIMIT     = 500_000;  // Plafond dépôt avec vérification d'identité : 500 000 FCFA
    const SUSPICIOUS_WITHDRAW_RATIO      = 0.90;     // Seuil règle 3 : si le retrait dépasse 90% du solde
    const SUSPICIOUS_ACCOUNT_DAYS        = 7;        // Seuil règle 3 : compte de moins de 7 jours
    const FAILED_WITHDRAW_WINDOW_SECONDS = 86400;    // Fenêtre de temps règle 4 : 86400 secondes = 24 heures
    const FAILED_WITHDRAW_MAX            = 3;        // Nombre max de retraits échoués avant suspension (règle 4)

    /**
     * Vérifie si un dépôt est autorisé.
     * Applique les règles 1 et 2 (velocity + plafond KYC).
     *
     * @param User $user    L'utilisateur qui veut faire un dépôt
     * @param int  $amount  Le montant qu'il veut déposer (en FCFA)
     * @return array        Retourne ['blocked' => true/false, 'reason' => 'message']
     */
    public function checkDeposit(User $user, int $amount): array
    {
        // ── Règle 1 : Velocity dépôts ─────────────────────────────────────
        // On vérifie si l'utilisateur a déjà trop échoué récemment
        if ($this->hasExceededFailedDeposits($user)) {
            // On écrit un avertissement dans les logs pour que l'admin puisse voir
            Log::warning('FraudDetectionService — Règle 1 (velocity dépôts)', [
                'user_id' => $user->id,  // L'identifiant de l'utilisateur
                'amount'  => $amount,    // Le montant qu'il essayait de déposer
            ]);
            // On retourne "bloqué" avec un message d'explication pour l'utilisateur
            return [
                'blocked' => true, // true = l'opération est refusée
                'reason'  => 'Trop de tentatives de dépôt échouées. Veuillez réessayer dans 1 heure.',
            ];
        }

        // ── Règle 2 : Plafond KYC dépôt ──────────────────────────────────
        // On choisit le bon plafond selon que l'identité est vérifiée ou non
        $limit = $user->kyc_status === 'approved'
            ? self::KYC_VERIFIED_DEPOSIT_LIMIT    // Identité vérifiée : plafond 500 000 F
            : self::KYC_UNVERIFIED_DEPOSIT_LIMIT; // Identité non vérifiée : plafond 100 000 F

        // Si le montant dépasse le plafond, on bloque
        if ($amount > $limit) {
            Log::warning('FraudDetectionService — Règle 2 (plafond KYC dépôt)', [
                'user_id'    => $user->id,         // L'identifiant de l'utilisateur
                'amount'     => $amount,            // Le montant demandé
                'kyc_status' => $user->kyc_status, // Son statut KYC (pending/approved/rejected)
                'limit'      => $limit,             // Le plafond qui s'applique
            ]);
            return [
                'blocked' => true, // L'opération est refusée
                // Message différent selon que l'identité est vérifiée ou non
                'reason'  => $user->kyc_status === 'approved'
                    ? "Dépôt limité à " . number_format($limit, 0, ',', ' ') . " FCFA par opération."
                    : "Vérifiez votre identité (KYC) pour dépasser " . number_format($limit, 0, ',', ' ') . " FCFA.",
            ];
        }

        // Si aucune règle n'est déclenchée, l'opération est autorisée
        return ['blocked' => false, 'reason' => ''];
    }

    /**
     * Vérifie si un retrait est autorisé.
     * Applique les règles 2, 3 et 4 (plafond KYC + retrait suspect + suspension).
     *
     * @param User  $user             L'utilisateur qui veut retirer
     * @param int   $amount           Le montant qu'il veut retirer (en FCFA)
     * @param int   $availableBalance Son solde disponible actuel (en FCFA)
     * @return array                  Retourne ['blocked', 'reason', 'flag']
     */
    public function checkWithdrawal(User $user, int $amount, int $availableBalance): array
    {
        // ── Règle 4 : Suspension retraits ─────────────────────────────────
        // On vérifie en premier si les retraits sont suspendus pour cet utilisateur
        if ($this->isWithdrawalSuspended($user)) {
            Log::warning('FraudDetectionService — Règle 4 (suspension retrait)', [
                'user_id' => $user->id, // L'identifiant de l'utilisateur
                'amount'  => $amount,   // Le montant demandé
            ]);
            return [
                'blocked' => true, // L'opération est refusée
                'reason'  => 'Retraits temporairement suspendus (trop d\'échecs récents). Réessayez dans 24 h.',
                'flag'    => 'withdrawal_suspended', // Code machine pour identifier la raison du blocage
            ];
        }

        // ── Règle 2 : Plafond KYC retrait ────────────────────────────────
        // Si l'identité n'est pas vérifiée ET que le montant dépasse 50 000 F → blocage
        if ($user->kyc_status !== 'approved' && $amount > self::KYC_UNVERIFIED_WITHDRAW_LIMIT) {
            Log::warning('FraudDetectionService — Règle 2 (plafond KYC retrait)', [
                'user_id' => $user->id, // L'identifiant de l'utilisateur
                'amount'  => $amount,   // Le montant demandé
            ]);
            return [
                'blocked' => true, // L'opération est refusée
                'reason'  => "Vérifiez votre identité (KYC) pour retirer plus de "
                    . number_format(self::KYC_UNVERIFIED_WITHDRAW_LIMIT, 0, ',', ' ') . " FCFA.",
                'flag'    => 'kyc_limit', // Code machine : bloqué à cause du KYC
            ];
        }

        // ── Règle 3 : Retrait suspect ─────────────────────────────────────
        // On commence avec le flag "rien de suspect"
        $flag = 'none';

        // On vérifie si le retrait est suspect (nouveau compte + vide presque tout)
        if ($this->isSuspiciousWithdrawal($user, $amount, $availableBalance)) {
            Log::warning('FraudDetectionService — Règle 3 (retrait suspect)', [
                'user_id'           => $user->id,                            // L'identifiant
                'amount'            => $amount,                              // Le montant
                'available_balance' => $availableBalance,                   // Le solde disponible
                'account_age_days'  => $user->created_at->diffInDays(now()), // Age du compte en jours
            ]);
            // On ne bloque PAS mais on met un flag "under_review" (sous surveillance)
            $flag = 'under_review';
        }

        // L'opération est autorisée (même si sous surveillance)
        return ['blocked' => false, 'reason' => '', 'flag' => $flag];
    }

    /**
     * Enregistre un dépôt échoué pour cet utilisateur.
     * Appelé par le webhook FedaPay quand un paiement est refusé.
     * Incrémente un compteur dans le cache qui expire après 1 heure.
     */
    public function recordFailedDeposit(User $user): void
    {
        $key   = "fraud:failed_deposits:{$user->id}"; // Clé unique dans le cache pour cet utilisateur
        $count = (int) Cache::get($key, 0) + 1;       // On récupère le compteur actuel (0 si inexistant) et on ajoute 1
        Cache::put($key, $count, self::FAILED_DEPOSIT_WINDOW_SECONDS); // On sauvegarde avec une expiration de 1h
    }

    /**
     * Enregistre un retrait échoué pour cet utilisateur.
     * Appelé quand FedaPay refuse un payout (virement sortant).
     * Incrémente un compteur dans le cache qui expire après 24 heures.
     */
    public function recordFailedWithdrawal(User $user): void
    {
        $key   = "fraud:failed_withdrawals:{$user->id}"; // Clé unique dans le cache pour cet utilisateur
        $count = (int) Cache::get($key, 0) + 1;          // On récupère le compteur et on ajoute 1
        Cache::put($key, $count, self::FAILED_WITHDRAW_WINDOW_SECONDS); // On sauvegarde avec une expiration de 24h
    }

    // ── Méthodes privées (helpers internes) ───────────────────────────────
    // Ces méthodes ne sont utilisées qu'à l'intérieur de cette classe.
    // "private" = personne d'autre ne peut les appeler.

    /**
     * Vérifie si l'utilisateur a dépassé le nombre max de dépôts échoués (Règle 1).
     * Retourne true si le nombre d'échecs >= 3 dans la dernière heure.
     */
    private function hasExceededFailedDeposits(User $user): bool
    {
        $count = (int) Cache::get("fraud:failed_deposits:{$user->id}", 0); // On lit le compteur (0 par défaut)
        return $count >= self::FAILED_DEPOSIT_MAX; // true si le compteur est >= 3
    }

    /**
     * Vérifie si les retraits de cet utilisateur sont suspendus (Règle 4).
     * Retourne true si le nombre d'échecs de retrait >= 3 dans les dernières 24h.
     */
    private function isWithdrawalSuspended(User $user): bool
    {
        $count = (int) Cache::get("fraud:failed_withdrawals:{$user->id}", 0); // On lit le compteur (0 par défaut)
        return $count >= self::FAILED_WITHDRAW_MAX; // true si le compteur est >= 3
    }

    /**
     * Vérifie si un retrait est suspect selon la Règle 3.
     * Retourne true si : le compte a moins de 7 jours ET le retrait dépasse 90% du solde.
     */
    private function isSuspiciousWithdrawal(User $user, int $amount, int $availableBalance): bool
    {
        // Si le solde est à zéro ou négatif, on ne peut pas calculer le ratio → pas suspect
        if ($availableBalance <= 0) {
            return false;
        }

        // On calcule l'âge du compte en jours (depuis la date de création jusqu'à maintenant)
        $accountAgeDays = $user->created_at->diffInDays(now());

        // On calcule le ratio : quel pourcentage du solde est retiré ?
        // Ex: retrait 9000, solde 10000 → ratio = 0.90 (90%)
        $ratio = $amount / $availableBalance;

        // Le retrait est suspect si :
        // - le ratio est >= 90% (presque tout le solde est retiré)  ET
        // - le compte a moins de 7 jours (c'est un tout nouveau compte)
        return $ratio >= self::SUSPICIOUS_WITHDRAW_RATIO
            && $accountAgeDays < self::SUSPICIOUS_ACCOUNT_DAYS;
    }
}
