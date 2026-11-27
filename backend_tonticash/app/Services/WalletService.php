<?php

// Ce fichier est le service central qui gère le portefeuille (wallet) de chaque utilisateur.
// Un "service" en Laravel = une classe qui contient la logique métier importante.
// RÈGLE D'OR : toute modification du solde d'un utilisateur DOIT passer par ce service.
// Cela garantit qu'on a toujours une trace de chaque opération (avant / après).

namespace App\Services; // On déclare dans quel "dossier logique" ce fichier se trouve

// On importe les classes dont on a besoin (comme des "import" en Python/JavaScript)
use App\Models\User;         // Le modèle utilisateur (une ligne dans la table "users")
use App\Models\Wallet;       // Le modèle portefeuille (solde disponible + solde bloqué)
use App\Models\Transaction;  // Le modèle transaction (chaque mouvement d'argent tracé)
use App\Models\AuditLog;     // Le modèle journal d'audit (trace des actions admin)
use App\Models\LedgerEntry;  // Le modèle entrée comptable (pour la comptabilité en partie double)
use App\Events\WalletCredited; // L'événement déclenché quand un portefeuille est crédité
use Illuminate\Support\Facades\DB;  // Pour faire des transactions de base de données atomiques
use Illuminate\Support\Facades\Log; // Pour écrire des messages dans les logs du serveur
use Illuminate\Support\Str;         // Pour générer des chaînes aléatoires (codes de référence)
use FedaPay\FedaPay; // Le SDK FedaPay (pour configurer la connexion au service de paiement)
use FedaPay\Payout;  // La classe FedaPay qui gère les virements sortants (vers mobile money)

/**
 * WalletService — Point central de gestion du portefeuille
 *
 * RÈGLE : Aucun solde ne peut être modifié hors de ce service.
 * Toute opération crée une transaction traçable avec balance_before/balance_after.
 * lockForUpdate() protège contre les race conditions.
 * LedgerService enregistre chaque mouvement en partie double (débit + crédit).
 */
class WalletService
{
    // __construct = la fonction appelée automatiquement quand on crée un WalletService
    // "private LedgerService $ledger" = on injecte (reçoit) automatiquement le LedgerService
    // C'est comme dire "je veux que quelqu'un me donne un LedgerService quand je suis créé"
    public function __construct(private LedgerService $ledger)
    {
        // On configure la clé API FedaPay depuis le fichier de configuration (config/services.php)
        FedaPay::setApiKey(config('services.fedapay.secret_key'));
        // On configure l'environnement : "sandbox" pour les tests, "live" pour la production
        FedaPay::setEnvironment(config('services.fedapay.environment', 'sandbox'));
    }

    /**
     * Récupère ou crée le wallet d'un utilisateur.
     */
    // Cette méthode cherche le portefeuille de l'utilisateur, et en crée un s'il n'existe pas
    public function getOrCreate(User $user): Wallet
    {
        // firstOrCreate = cherche d'abord, crée si pas trouvé
        // Le 1er tableau = la condition de recherche (chercher par user_id)
        // Le 2e tableau = les valeurs par défaut si on doit créer
        return Wallet::firstOrCreate(
            ['user_id' => $user->id],              // Cherche un portefeuille appartenant à cet utilisateur
            ['available_balance' => 0, 'locked_balance' => 0] // Si pas trouvé, crée avec 0 partout
        );
    }

    /**
     * Crédite le wallet (available_balance) après confirmation FedaPay.
     * Appelé uniquement depuis le webhook — jamais depuis le frontend.
     *
     * @param User   $user
     * @param int    $amount          Montant en FCFA (integer)
     * @param string $fedaReference   ID transaction FedaPay
     * @param string $description
     * @return Transaction
     */
    // Cette méthode ajoute de l'argent au solde disponible de l'utilisateur
    // Elle n'est appelée QUE par le webhook FedaPay (jamais directement par l'utilisateur)
    public function credit(User $user, int $amount, string $fedaReference, string $description = 'Dépôt via FedaPay'): Transaction
    {
        // DB::transaction() = tout ce qui est dans cette fonction doit réussir ensemble
        // Si une étape échoue, TOUT est annulé (comme une règle "tout ou rien")
        return DB::transaction(function () use ($user, $amount, $fedaReference, $description) {
            // lockForUpdate() = on "verrouille" la ligne en base de données pendant qu'on travaille
            // Cela empêche deux opérations d'arriver en même temps sur le même portefeuille
            $wallet = Wallet::where('user_id', $user->id)->lockForUpdate()->firstOrCreate(
                ['user_id' => $user->id],                                   // Condition de recherche
                ['available_balance' => 0, 'locked_balance' => 0]          // Valeurs par défaut
            );

            // On capture le solde AVANT la modification (pour la traçabilité)
            $balanceBefore = $wallet->available_balance;
            // On calcule le nouveau solde (ancien + montant ajouté)
            $balanceAfter  = $balanceBefore + $amount;

            // On met à jour la valeur en mémoire
            $wallet->available_balance = $balanceAfter;
            // save() = on sauvegarde le changement en base de données
            $wallet->save();

            // On crée une transaction pour garder une trace de cette opération
            $transaction = Transaction::create([
                'user_id'        => $user->id,           // Qui a reçu l'argent
                'wallet_id'      => $wallet->id,          // Quel portefeuille a été crédité
                'type'           => 'deposit',            // Type : dépôt
                'amount'         => $amount,              // Combien d'argent
                'balance_before' => $balanceBefore,       // Solde avant
                'balance_after'  => $balanceAfter,        // Solde après
                'status'         => 'completed',          // Terminé avec succès
                'payment_method' => 'fedapay',            // Méthode : FedaPay
                // Str::upper() = en majuscules, Str::random(10) = 10 caractères aléatoires
                'reference_id'   => 'DEP-' . Str::upper(Str::random(10)), // Code unique ex: DEP-ABCDE12345
                'feda_reference' => $fedaReference,       // Référence FedaPay fournie par le webhook
                'description'    => $description,         // Description lisible
            ]);

            // Comptabilité en partie double : le dépôt vient du transit FedaPay vers disponible utilisateur
            // platform_transit = argent qui était "en route" chez FedaPay
            // user_available = argent disponible dans le portefeuille de l'utilisateur
            $this->ledger->record(
                LedgerEntry::ACCOUNT_PLATFORM_TRANSIT,  // Débit : l'argent quitte le transit FedaPay
                LedgerEntry::ACCOUNT_USER_AVAILABLE,    // Crédit : l'argent arrive dans le portefeuille
                $amount,                                // Combien
                $user->id,                              // Pour qui
                $transaction->reference_id,             // Code de référence
                $description                            // Description
            );

            // On déclenche l'événement WalletCredited pour notifier les autres parties du système
            // event() = c'est comme appuyer sur une sonnette pour dire "quelque chose vient de se passer"
            event(new WalletCredited($user, $amount));

            // On écrit un message d'info dans les logs pour garder une trace
            Log::info('WalletService::credit', [
                'user_id'        => $user->id,         // Identifiant de l'utilisateur
                'amount'         => $amount,            // Montant crédité
                'balance_before' => $balanceBefore,     // Solde avant
                'balance_after'  => $balanceAfter,      // Solde après
                'feda_reference' => $fedaReference,     // Référence FedaPay
            ]);

            return $transaction; // On retourne la transaction créée
        });
    }

    /**
     * Bloque des fonds (available → locked) lors de l'alimentation d'un plan.
     * Appelé quand l'utilisateur choisit de financer un plan depuis son wallet.
     *
     * @param User   $user
     * @param int    $planId
     * @param int    $amount
     * @param string $description
     * @return Transaction
     * @throws \Exception si solde insuffisant
     */
    // Cette méthode déplace de l'argent du solde "disponible" vers le solde "bloqué"
    // C'est ce qui se passe quand l'utilisateur alimente un plan d'épargne
    public function lock(User $user, int $planId, int $amount, string $description = 'Contribution plan'): Transaction
    {
        // DB::transaction() = tout ou rien (si erreur, tout est annulé)
        return DB::transaction(function () use ($user, $planId, $amount, $description) {
            // On verrouille le portefeuille pendant qu'on travaille (anti-doublon)
            // firstOrFail() = si pas trouvé, on lance une erreur (on ne peut pas créer ici)
            $wallet = Wallet::where('user_id', $user->id)->lockForUpdate()->firstOrFail();

            // Vérification : est-ce que l'utilisateur a assez d'argent disponible ?
            if ($wallet->available_balance < $amount) {
                // Si non, on lance une erreur avec un message explicatif
                throw new \Exception('Solde disponible insuffisant. Disponible : ' . $wallet->available_balance . ' FCFA, requis : ' . $amount . ' FCFA.');
            }

            // On capture les soldes AVANT la modification (pour la traçabilité)
            $availableBefore = $wallet->available_balance;
            $lockedBefore    = $wallet->locked_balance;

            // On déduit du disponible et on ajoute au bloqué (le total reste le même)
            $wallet->available_balance = $availableBefore - $amount; // On enlève du disponible
            $wallet->locked_balance    = $lockedBefore + $amount;    // On ajoute au bloqué
            $wallet->save(); // On sauvegarde les deux changements en même temps

            // On crée une transaction traçable de type "lock" (blocage)
            $transaction = Transaction::create([
                'user_id'        => $user->id,        // Qui
                'wallet_id'      => $wallet->id,       // Quel portefeuille
                'plan_id'        => $planId,           // Quel plan d'épargne est alimenté
                'type'           => 'lock',            // Type : blocage
                'amount'         => $amount,           // Combien est bloqué
                'balance_before' => $availableBefore,  // Solde disponible avant
                'balance_after'  => $wallet->available_balance, // Solde disponible après
                'status'         => 'completed',       // Terminé
                'payment_method' => 'wallet',          // Vient du portefeuille interne (pas FedaPay)
                'reference_id'   => 'LCK-' . Str::upper(Str::random(10)), // Code unique ex: LCK-XXXXXXX
                'description'    => $description,      // Description lisible
            ]);

            // Comptabilité en partie double : financement plan (disponible → bloqué)
            // user_available = argent disponible, user_locked = argent immobilisé dans les plans
            $this->ledger->record(
                LedgerEntry::ACCOUNT_USER_AVAILABLE, // Débit : l'argent quitte le disponible
                LedgerEntry::ACCOUNT_USER_LOCKED,    // Crédit : l'argent arrive dans le bloqué
                $amount,                             // Combien
                $user->id,                           // Pour qui
                $transaction->reference_id,          // Code de référence
                $description                         // Description
            );

            // Log pour garder une trace de l'opération
            Log::info('WalletService::lock', [
                'user_id'          => $user->id,                  // Identifiant utilisateur
                'plan_id'          => $planId,                    // Identifiant du plan
                'amount'           => $amount,                    // Montant bloqué
                'available_before' => $availableBefore,           // Disponible avant
                'available_after'  => $wallet->available_balance, // Disponible après
                'locked_after'     => $wallet->locked_balance,    // Bloqué après
            ]);

            return $transaction; // On retourne la transaction créée
        });
    }

    /**
     * Débloque des fonds (locked → available) à la fin d'un plan.
     * Appelé par le scheduler ou lors d'un retrait autorisé.
     *
     * @param User   $user
     * @param int    $planId
     * @param int    $amount
     * @param string $description
     * @return Transaction
     * @throws \Exception si locked_balance insuffisant
     */
    // Cette méthode fait l'inverse de lock() : elle déplace l'argent du bloqué vers le disponible
    // Cela arrive quand un plan se termine avec succès et que l'argent est libéré
    public function release(User $user, int $planId, int $amount, string $description = 'Déblocage plan terminé'): Transaction
    {
        return DB::transaction(function () use ($user, $planId, $amount, $description) {
            // On verrouille le portefeuille pendant qu'on travaille
            $wallet = Wallet::where('user_id', $user->id)->lockForUpdate()->firstOrFail();

            // Vérification : y a-t-il assez d'argent bloqué à débloquer ?
            if ($wallet->locked_balance < $amount) {
                throw new \Exception('Solde bloqué insuffisant pour débloquer : ' . $amount . ' FCFA.');
            }

            // On capture les soldes AVANT la modification
            $lockedBefore    = $wallet->locked_balance;     // Bloqué avant
            $availableBefore = $wallet->available_balance;  // Disponible avant

            // On retire du bloqué et on ajoute au disponible
            $wallet->locked_balance    = $lockedBefore - $amount;    // Moins dans le bloqué
            $wallet->available_balance = $availableBefore + $amount; // Plus dans le disponible
            $wallet->save(); // On sauvegarde les deux changements

            // On crée une transaction traçable de type "release" (déblocage)
            $transaction = Transaction::create([
                'user_id'        => $user->id,               // Qui
                'wallet_id'      => $wallet->id,              // Quel portefeuille
                'plan_id'        => $planId,                  // Quel plan est terminé
                'type'           => 'release',                // Type : déblocage
                'amount'         => $amount,                  // Combien est débloqué
                'balance_before' => $lockedBefore,            // Bloqué avant
                'balance_after'  => $wallet->locked_balance,  // Bloqué après
                'status'         => 'completed',              // Terminé
                'payment_method' => 'wallet',                 // Interne
                'reference_id'   => 'REL-' . Str::upper(Str::random(10)), // Code unique ex: REL-XXXXXXX
                'description'    => $description,             // Description lisible
            ]);

            // Comptabilité en partie double : fin de plan (bloqué → disponible)
            $this->ledger->record(
                LedgerEntry::ACCOUNT_USER_LOCKED,    // Débit : l'argent quitte le bloqué
                LedgerEntry::ACCOUNT_USER_AVAILABLE, // Crédit : l'argent arrive dans le disponible
                $amount,
                $user->id,
                $transaction->reference_id,
                $description
            );

            // Log pour garder une trace
            Log::info('WalletService::release', [
                'user_id'          => $user->id,                  // Identifiant utilisateur
                'plan_id'          => $planId,                    // Identifiant du plan
                'amount'           => $amount,                    // Montant débloqué
                'locked_before'    => $lockedBefore,              // Bloqué avant
                'locked_after'     => $wallet->locked_balance,    // Bloqué après
                'available_after'  => $wallet->available_balance, // Disponible après
            ]);

            return $transaction; // On retourne la transaction créée
        });
    }

    /**
     * Initie un retrait depuis le wallet (available_balance → pending withdrawal).
     * Le statut passe à "completed" uniquement après confirmation du payout FedaPay.
     *
     * @param User   $user
     * @param int    $amount
     * @param string $paymentMethod
     * @param string $phoneNumber
     * @return Transaction
     * @throws \Exception si solde insuffisant
     */
    // Cette méthode permet à un utilisateur de retirer de l'argent vers son téléphone mobile
    // Elle débite immédiatement le solde et crée un virement FedaPay
    public function initiateWithdrawal(User $user, int $amount, string $paymentMethod, string $phoneNumber): Transaction
    {
        return DB::transaction(function () use ($user, $amount, $paymentMethod, $phoneNumber) {
            // On verrouille le portefeuille pendant qu'on travaille (anti-doublon)
            $wallet = Wallet::where('user_id', $user->id)->lockForUpdate()->firstOrFail();

            // Vérification : l'utilisateur a-t-il assez d'argent disponible ?
            if ($wallet->available_balance < $amount) {
                throw new \Exception('Solde disponible insuffisant pour effectuer ce retrait.');
            }

            // On capture le solde AVANT la modification
            $balanceBefore = $wallet->available_balance;

            // On débite immédiatement — si le payout FedaPay échoue, on remboursera
            $wallet->available_balance = $balanceBefore - $amount; // On enlève l'argent
            $wallet->save(); // On sauvegarde

            // On crée une transaction traçable en statut "pending" (en attente)
            // Le statut passera à "completed" seulement quand FedaPay confirme l'envoi
            $transaction = Transaction::create([
                'user_id'        => $user->id,            // Qui retire
                'wallet_id'      => $wallet->id,           // Quel portefeuille
                'type'           => 'withdrawal',          // Type : retrait
                'amount'         => $amount,               // Combien
                'balance_before' => $balanceBefore,        // Solde avant
                'balance_after'  => $wallet->available_balance, // Solde après
                'status'         => 'pending',             // En attente de confirmation FedaPay
                'payment_method' => $paymentMethod,        // moov, mtn, celtiis...
                'reference_id'   => 'WTH-' . Str::upper(Str::random(10)), // Code unique ex: WTH-XXXXXXX
                // On compose une description lisible avec le numéro et la méthode
                'description'    => 'Retrait vers ' . $phoneNumber . ' via ' . $paymentMethod,
            ]);

            // Comptabilité en partie double : retrait initié (disponible → transit FedaPay)
            // L'argent quitte le portefeuille et entre "en transit" chez FedaPay
            $this->ledger->record(
                LedgerEntry::ACCOUNT_USER_AVAILABLE,    // Débit : l'argent quitte le disponible
                LedgerEntry::ACCOUNT_PLATFORM_TRANSIT,  // Crédit : l'argent entre en transit
                $amount,
                $user->id,
                $transaction->reference_id,
                'Retrait vers ' . $phoneNumber . ' via ' . $paymentMethod // Description
            );

            // === INTÉGRATION API PAYOUT FEDAPAY ===

            // En environnement de test, on ne contacte pas FedaPay (pas de vraie clé API).
            // On retourne la transaction en "pending" — c'est le comportement normal pour les tests.
            if (app()->environment('testing')) {
                Log::info('WalletService::initiateWithdrawal - Mode test : appel FedaPay ignoré');
                return $transaction; // On sort de la fonction ici pour les tests
            }

            // On traduit notre code de méthode de paiement en code FedaPay
            // "mtn" chez nous = "mtn_open" chez FedaPay
            $fedaMode = match($paymentMethod) {
                'mtn'     => 'mtn_open',  // MTN Mobile Money
                'moov'    => 'moov',      // Moov Money
                'celtiis' => 'celtiis',   // Celtiis (à vérifier selon disponibilité FedaPay)
                default   => $paymentMethod // Si on ne connaît pas, on envoie tel quel
            };

            // Seuil de validation manuelle : si le montant est >= 100 000 FCFA,
            // un administrateur doit approuver avant d'envoyer
            $requiresManualApproval = $amount >= 100000;

            // On crée le virement (payout) chez FedaPay
            try {
                $payout = Payout::create([
                    'amount'   => $amount,                     // Combien envoyer
                    'currency' => ['iso' => 'XOF'],            // En Franc CFA
                    'mode'     => $fedaMode,                   // Via quel opérateur
                    'customer' => [                            // À qui envoyer
                        'firstname'    => $user->name,         // Prénom du destinataire
                        'email'        => $user->email,        // Email
                        'phone_number' => [
                            // str_replace(' ', '', ...) = on enlève les espaces du numéro
                            'number'  => str_replace(' ', '', $phoneNumber),
                            'country' => 'bj', // On force le Bénin (pays de Zandapay)
                        ]
                    ],
                    'custom_metadata' => [                     // Données supplémentaires pour nous retrouver
                        'transaction_id' => $transaction->id,  // Notre identifiant interne
                        'reference'      => $transaction->reference_id, // Notre code de référence
                    ],
                ]);

                // On sauvegarde l'identifiant FedaPay dans notre transaction (pour approbation future)
                $transaction->update(['feda_reference' => $payout->id]);

                if (!$requiresManualApproval) {
                    // Montant < 100 000 FCFA : on envoie automatiquement tout de suite
                    $payout->sendNow(); // Lance le virement immédiatement
                    $transaction->update(['status' => 'completed']); // On marque comme terminé
                }
                // Si >= 100 000 FCFA : on ne fait rien, l'admin devra approuver depuis le back-office

            } catch (\Exception $e) {
                // Si FedaPay répond une erreur, on annule tout et on prévient l'utilisateur
                Log::error('WalletService::initiateWithdrawal - Payout FedaPay échoué : ' . $e->getMessage());
                // On lance une exception (erreur) pour que DB::transaction() annule tout
                throw new \Exception('Impossible de contacter le service de transfert. Veuillez réessayer plus tard.');
            }

            // Log final pour garder une trace complète de l'opération
            Log::info('WalletService::initiateWithdrawal', [
                'user_id'        => $user->id,                // Identifiant utilisateur
                'amount'         => $amount,                  // Montant retiré
                'balance_before' => $balanceBefore,           // Solde avant
                'balance_after'  => $wallet->available_balance, // Solde après
                'payment_method' => $paymentMethod,           // Méthode de paiement
                'feda_payout_id' => $payout->id ?? null,      // Identifiant FedaPay (null si pas créé)
            ]);

            return $transaction; // On retourne la transaction créée
        });
    }

    /**
     * Rembourse un retrait échoué — recrédite available_balance.
     *
     * @param Transaction $withdrawal
     * @return void
     */
    // Cette méthode rembourse l'argent à l'utilisateur si un retrait a échoué
    // Par exemple : si FedaPay n'a pas pu envoyer l'argent sur le téléphone
    public function refundFailedWithdrawal(Transaction $withdrawal): void
    {
        // DB::transaction() = tout ou rien
        DB::transaction(function () use ($withdrawal) {
            // On verrouille le portefeuille pendant qu'on travaille
            $wallet = Wallet::where('user_id', $withdrawal->user_id)->lockForUpdate()->firstOrFail();

            // On capture le solde avant le remboursement
            $balanceBefore = $wallet->available_balance;
            // On recrédite le montant du retrait échoué
            $wallet->available_balance = $balanceBefore + $withdrawal->amount;
            $wallet->save(); // On sauvegarde

            // On marque le retrait original comme "failed" (échoué)
            $withdrawal->update(['status' => 'failed']);

            // On génère un code de référence pour la transaction de remboursement
            $refundRef = 'RFD-' . Str::upper(Str::random(10)); // Ex: RFD-XXXXXXX
            // On compose une description qui fait référence au retrait original
            $refundDesc = 'Remboursement retrait échoué (ref: ' . $withdrawal->reference_id . ')';

            // On crée une nouvelle transaction de type "refund" (remboursement)
            Transaction::create([
                'user_id'        => $withdrawal->user_id,         // Même utilisateur
                'wallet_id'      => $wallet->id,                   // Même portefeuille
                'type'           => 'refund',                      // Type : remboursement
                'amount'         => $withdrawal->amount,           // Même montant que le retrait échoué
                'balance_before' => $balanceBefore,                // Solde avant remboursement
                'balance_after'  => $wallet->available_balance,    // Solde après remboursement
                'status'         => 'completed',                   // Terminé avec succès
                'payment_method' => 'wallet',                      // Interne (pas de FedaPay)
                'reference_id'   => $refundRef,                    // Code unique du remboursement
                'description'    => $refundDesc,                   // Description lisible
            ]);

            // Comptabilité en partie double : remboursement retrait échoué (transit → disponible)
            // L'argent qui était "en transit" chez FedaPay revient dans le portefeuille
            $this->ledger->record(
                LedgerEntry::ACCOUNT_PLATFORM_TRANSIT,  // Débit : l'argent quitte le transit FedaPay
                LedgerEntry::ACCOUNT_USER_AVAILABLE,    // Crédit : l'argent revient dans le disponible
                $withdrawal->amount,                    // Combien
                $withdrawal->user_id,                   // Pour qui
                $refundRef,                             // Code de référence
                $refundDesc                             // Description
            );

            // Log d'avertissement (warning) pour signaler qu'un remboursement a eu lieu
            Log::warning('WalletService::refundFailedWithdrawal', [
                'withdrawal_id' => $withdrawal->id,     // Identifiant du retrait échoué
                'amount'        => $withdrawal->amount,  // Montant remboursé
                'user_id'       => $withdrawal->user_id, // Identifiant de l'utilisateur remboursé
            ]);
        });
    }

    /**
     * Retourne le résumé du wallet pour un utilisateur.
     */
    // Cette méthode retourne un tableau résumant les soldes d'un utilisateur
    // Utilisée par les endpoints API pour afficher les soldes dans l'application
    public function getSummary(User $user): array
    {
        // On récupère (ou crée si nécessaire) le portefeuille de l'utilisateur
        $wallet = $this->getOrCreate($user);

        // On retourne un tableau avec les trois soldes importants
        return [
            'available_balance' => $wallet->available_balance, // Argent qu'on peut utiliser
            'locked_balance'    => $wallet->locked_balance,    // Argent bloqué dans les plans
            // total = disponible + bloqué (l'argent total de l'utilisateur)
            'total_balance'     => $wallet->available_balance + $wallet->locked_balance,
        ];
    }
}
