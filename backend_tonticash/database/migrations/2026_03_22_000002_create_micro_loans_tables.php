<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Crée deux tables pour le système de micro-prêts :
 *
 *  micro_loans      → un prêt par demande (1 ligne = 1 prêt)
 *  loan_repayments  → un remboursement mensuel par ligne (N lignes par prêt)
 */
return new class extends Migration
{
    public function up(): void
    {
        // ── TABLE : micro_loans ────────────────────────────────────────────────
        Schema::create('micro_loans', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();

            // Montant emprunté (en FCFA, entier)
            $table->unsignedInteger('amount');
            // Durée choisie par l'utilisateur : 1, 2 ou 3 mois
            $table->unsignedTinyInteger('duration_months');
            // Taux mensuel appliqué (ex: 3 = 3%/mois) — conservé pour référence
            $table->decimal('monthly_rate', 5, 2)->default(0);
            // Mensualité calculée (montant à rembourser chaque mois)
            $table->unsignedInteger('monthly_payment');
            // Total à rembourser sur toute la durée
            $table->unsignedInteger('total_to_repay');

            // Statut du prêt
            $table->enum('status', ['pending', 'active', 'completed', 'rejected', 'defaulted'])
                  ->default('pending');

            // Palier au moment de la demande (pour garder une trace)
            $table->string('credit_tier')->nullable();

            $table->timestamp('approved_at')->nullable();
            $table->timestamp('starts_at')->nullable();
            $table->timestamp('ends_at')->nullable();

            // Note libre (ex: "Auto-approuvé — démo Zandapay")
            $table->string('notes')->nullable();

            $table->timestamps();
        });

        // ── TABLE : loan_repayments ────────────────────────────────────────────
        Schema::create('loan_repayments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('loan_id')->constrained('micro_loans')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();

            // Numéro du remboursement : 1er, 2ème, 3ème mois
            $table->unsignedTinyInteger('installment_number');
            // Montant dû ce mois
            $table->unsignedInteger('amount_due');
            // Date limite de paiement
            $table->date('due_date');

            // Rempli quand l'utilisateur paie
            $table->unsignedInteger('amount_paid')->default(0);
            $table->timestamp('paid_at')->nullable();

            // Lien vers la transaction de portefeuille (débit)
            $table->foreignId('transaction_id')->nullable()->constrained('transactions')->nullOnDelete();

            $table->enum('status', ['pending', 'paid', 'late', 'missed'])->default('pending');

            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('loan_repayments');
        Schema::dropIfExists('micro_loans');
    }
};
