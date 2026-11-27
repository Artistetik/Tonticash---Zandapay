<?php

// Ce fichier est une commande Artisan (outil en ligne de commande).
// Pour la lancer manuellement : php artisan finance:verify-integrity
// Elle tourne aussi automatiquement chaque nuit à 3h00 (configuré dans routes/console.php).
// Sa mission : vérifier que les comptes sont équilibrés, comme un audit financier automatique.
// Si quelque chose ne va pas, elle écrit une alerte CRITIQUE dans les logs.

namespace App\Console\Commands;

use App\Models\Transaction;    // Le modèle des transactions (non utilisé directement ici, importé par précaution)
use App\Models\Wallet;         // Le modèle des portefeuilles (non utilisé directement ici)
use App\Services\LedgerService; // Notre service comptable (le grand livre)
use Illuminate\Console\Command; // La classe de base pour toutes les commandes Artisan
use Illuminate\Support\Facades\DB;  // Pour faire des requêtes SQL directes
use Illuminate\Support\Facades\Log; // Pour écrire des alertes dans les logs du serveur

/**
 * VerifyFinanceIntegrity — Commande d'audit financier automatique.
 *
 * Vérifie deux invariants financiers critiques :
 *
 * 1. Intégrité du grand livre (ledger_entries) :
 *    SUM(tous les débits) doit être égal à SUM(tous les crédits).
 *    Si ce n'est pas le cas → erreur ou fraude quelque part.
 *
 * 2. Cohérence wallet/ledger :
 *    La somme des soldes des portefeuilles (disponible + bloqué)
 *    doit correspondre aux comptes du grand livre.
 *
 * Usage :
 *   php artisan finance:verify-integrity
 *   php artisan finance:verify-integrity --alert-only   (n'affiche que les anomalies)
 */
class VerifyFinanceIntegrity extends Command
{
    // Le nom et les options de la commande (ce qu'on tape dans le terminal)
    protected $signature = 'finance:verify-integrity {--alert-only : N\'affiche que les anomalies}';

    // Description affichée quand on fait "php artisan list"
    protected $description = 'Vérifie l\'invariant comptable (SUM débits = SUM crédits) et la cohérence wallet/ledger';

    /**
     * Le constructeur reçoit automatiquement le service comptable.
     * @param LedgerService $ledger Notre grand livre comptable (injecté automatiquement par Laravel)
     */
    public function __construct(private LedgerService $ledger) {
        parent::__construct(); // On appelle le constructeur parent (obligatoire pour les commandes)
    }

    /**
     * Méthode principale appelée quand on lance la commande.
     * @return int Command::SUCCESS (0) si tout va bien, Command::FAILURE (1) si anomalie détectée
     */
    public function handle(): int
    {
        // On lit l'option --alert-only (true si passée en argument, false sinon)
        $alertOnly = $this->option('alert-only');

        // Variable pour savoir si on a trouvé des problèmes
        $hasIssue  = false;

        // ── 1. Vérification de l'invariant du grand livre ─────────────────
        // On demande au LedgerService de comparer la somme des débits et des crédits
        $integrity = $this->ledger->verifyGlobalIntegrity();

        // Si on n'est pas en mode "alert-only", on affiche les résultats dans le terminal
        if (!$alertOnly) {
            $this->info(''); // Ligne vide pour la lisibilité
            $this->line('┌─ Invariant partie double ───────────────────────────────┐');
            $this->line("  Débits  : " . number_format($integrity['debits'],  0, ',', ' ') . " FCFA"); // Total des débits
            $this->line("  Crédits : " . number_format($integrity['credits'], 0, ',', ' ') . " FCFA"); // Total des crédits
            $this->line("  Delta   : " . number_format($integrity['delta'],   0, ',', ' ') . " FCFA"); // La différence (doit être 0)
            $this->line('└─────────────────────────────────────────────────────────┘');
        }

        if ($integrity['balanced']) {
            // Les débits = les crédits → les comptes sont équilibrés
            if (!$alertOnly) {
                $this->info('  ✅  Ledger ÉQUILIBRÉ — invariant respecté');
            }
        } else {
            // Problème grave : les comptes ne s'équilibrent pas !
            $hasIssue = true; // On note qu'il y a un problème
            $this->error('  🚨  LEDGER DÉSÉQUILIBRÉ ! Delta = ' . $integrity['delta'] . ' FCFA');
            Log::critical('finance:verify-integrity — ledger déséquilibré', $integrity); // Alerte CRITIQUE dans les logs
        }

        // ── 2. Vérification de la cohérence wallet vs grand livre ─────────
        // On additionne tous les soldes de tous les portefeuilles en une seule requête SQL
        $walletTotals = DB::selectOne("
            SELECT
                COALESCE(SUM(available_balance), 0) AS total_available,
                COALESCE(SUM(locked_balance),    0) AS total_locked
            FROM wallets
        ");
        // COALESCE(valeur, 0) = si la valeur est NULL, utilise 0 (évite les erreurs si la table est vide)

        // On récupère le résumé des comptes du grand livre (débits, crédits, net pour chaque compte)
        $accounts = $this->ledger->getAccountSummary();

        // On extrait le solde net des comptes utilisateurs dans le grand livre
        $ledgerAvailable = ($accounts['user_available']['net']  ?? 0); // Solde net "disponible" dans le ledger
        $ledgerLocked    = ($accounts['user_locked']['net']     ?? 0); // Solde net "bloqué" dans le ledger

        // On récupère les totaux des wallets (convertis en entier pour la comparaison)
        $walletAvailable = (int) ($walletTotals->total_available ?? 0); // Total disponible dans tous les wallets
        $walletLocked    = (int) ($walletTotals->total_locked    ?? 0); // Total bloqué dans tous les wallets

        // On calcule la différence entre la source "wallets" et la source "ledger"
        // Si tout va bien, ces deux différences doivent être exactement 0
        $deltaAvailable = $walletAvailable - $ledgerAvailable; // Différence pour le solde disponible
        $deltaLocked    = $walletLocked    - $ledgerLocked;    // Différence pour le solde bloqué

        if (!$alertOnly) {
            $this->info('');
            $this->line('┌─ Cohérence wallet / ledger ─────────────────────────────┐');
            $this->line("  Wallet available    : " . number_format($walletAvailable, 0, ',', ' ')  . " FCFA"); // Wallets : solde dispo
            $this->line("  Ledger user_avail.  : " . number_format($ledgerAvailable, 0, ',', ' ')  . " FCFA"); // Ledger : solde dispo
            $this->line("  Delta available     : " . number_format($deltaAvailable,  0, ',', ' ')  . " FCFA"); // Différence (doit être 0)
            $this->line("  Wallet locked       : " . number_format($walletLocked,    0, ',', ' ')  . " FCFA"); // Wallets : solde bloqué
            $this->line("  Ledger user_locked  : " . number_format($ledgerLocked,    0, ',', ' ')  . " FCFA"); // Ledger : solde bloqué
            $this->line("  Delta locked        : " . number_format($deltaLocked,     0, ',', ' ')  . " FCFA"); // Différence (doit être 0)
            $this->line('└─────────────────────────────────────────────────────────┘');
        }

        if ($deltaAvailable === 0 && $deltaLocked === 0) {
            // Les deux sources sont parfaitement cohérentes → tout va bien
            if (!$alertOnly) {
                $this->info('  ✅  Wallet/Ledger COHÉRENTS');
            }
        } else {
            // Problème : les wallets et le ledger ne correspondent pas !
            $hasIssue = true; // On note qu'il y a un problème

            if ($deltaAvailable !== 0) {
                // La différence sur le solde disponible n'est pas 0 → incohérence
                $this->error("  🚨  Incohérence available : wallet=" . $walletAvailable . " vs ledger=" . $ledgerAvailable . " (delta=" . $deltaAvailable . ")");
                Log::critical('finance:verify-integrity — incohérence wallet available', [
                    'wallet'  => $walletAvailable, // Valeur dans la table wallets
                    'ledger'  => $ledgerAvailable, // Valeur dans la table ledger_entries
                    'delta'   => $deltaAvailable,  // La différence (devrait être 0)
                ]);
            }
            if ($deltaLocked !== 0) {
                // La différence sur le solde bloqué n'est pas 0 → incohérence
                $this->error("  🚨  Incohérence locked : wallet=" . $walletLocked . " vs ledger=" . $ledgerLocked . " (delta=" . $deltaLocked . ")");
                Log::critical('finance:verify-integrity — incohérence wallet locked', [
                    'wallet'  => $walletLocked, // Valeur dans la table wallets
                    'ledger'  => $ledgerLocked, // Valeur dans la table ledger_entries
                    'delta'   => $deltaLocked,  // La différence (devrait être 0)
                ]);
            }
        }

        // ── 3. Résumé final ────────────────────────────────────────────────
        if (!$alertOnly) {
            $this->info(''); // Ligne vide
        }

        if ($hasIssue) {
            // Au moins une anomalie a été trouvée
            $this->error('  ⚠️  VÉRIFICATION TERMINÉE AVEC ANOMALIES — intervention manuelle requise.');
            return Command::FAILURE; // Code de sortie 1 = problème (utile pour les scripts cron)
        }

        if (!$alertOnly) {
            $this->info('  ✅  Vérification terminée — aucune anomalie détectée.');
        }

        return Command::SUCCESS; // Code de sortie 0 = tout va bien
    }
}
