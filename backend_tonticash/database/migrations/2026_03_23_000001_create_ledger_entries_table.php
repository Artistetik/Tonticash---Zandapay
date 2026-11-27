<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Comptabilité en Partie Double (Double-Entry Bookkeeping)
 *
 * Chaque opération financière crée DEUX lignes (débit + crédit).
 * Invariant : SUM(tous les débits) = SUM(tous les crédits) à tout instant.
 *
 * Comptes internes :
 *   user_available   — solde disponible de l'utilisateur
 *   user_locked      — solde bloqué (plans + cautions)
 *   platform_transit — argent en transit FedaPay (dépôts entrants / retraits sortants)
 *   loan_pool        — fonds prêtés via FinancingService
 *   penalty_absorbed — pénalités absorbées par la plateforme
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('ledger_entries', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('user_id')->nullable()->index();
            $table->string('account_type', 30)->index(); // user_available | user_locked | platform_transit | loan_pool | penalty_absorbed
            $table->enum('entry_type', ['debit', 'credit']);
            $table->unsignedBigInteger('amount'); // FCFA, toujours positif
            $table->string('reference_id', 50)->index(); // Ref interne (DEP-XXXX, WTH-XXXX, etc.)
            $table->string('description', 255)->nullable();
            $table->timestamp('created_at')->useCurrent()->index();

            $table->foreign('user_id')->references('id')->on('users')->nullOnDelete();

            // Index composite pour les rapports d'audit
            $table->index(['account_type', 'entry_type']);
            $table->index(['user_id', 'account_type']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('ledger_entries');
    }
};
