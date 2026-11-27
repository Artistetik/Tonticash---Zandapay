<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Ajoute les champs nécessaires au système de pénalités graduées :
 *
 * plan_members :
 *   - penalty_amount   : montant de l'amende (10%) enregistrée, déduite du pot à terme
 *   - penalized_at     : timestamp du palier 48h (caution utilisée)
 *   - demoted_at       : timestamp du palier 72h (rétrogradé en dernière position)
 *
 * tontine_contributions :
 *   - grace_deadline      : deadline du délai de grâce (déjà utilisé dans le service)
 *   - locked_at           : timestamp du lock (déjà utilisé dans le service)
 *   - penalty_applied_at  : timestamp du traitement 48h (caution couvre la cotisation)
 *   - ejection_applied_at : timestamp du traitement 72h (rétrogradation)
 */
return new class extends Migration
{
    public function up(): void
    {
        // ── plan_members ──────────────────────────────────────────────
        Schema::table('plan_members', function (Blueprint $table) {
            if (!Schema::hasColumn('plan_members', 'grace_deadline')) {
                $table->timestamp('grace_deadline')->nullable()->after('caution_used_at');
            }
            if (!Schema::hasColumn('plan_members', 'caution_transaction_id')) {
                $table->unsignedBigInteger('caution_transaction_id')->nullable()->after('grace_deadline');
            }
            $table->decimal('penalty_amount', 10, 2)->default(0)->after('caution_transaction_id');
            $table->timestamp('penalized_at')->nullable()->after('penalty_amount');
            $table->timestamp('demoted_at')->nullable()->after('penalized_at');
        });

        // ── tontine_contributions ─────────────────────────────────────
        Schema::table('tontine_contributions', function (Blueprint $table) {
            if (!Schema::hasColumn('tontine_contributions', 'grace_deadline')) {
                $table->timestamp('grace_deadline')->nullable()->after('status');
            }
            if (!Schema::hasColumn('tontine_contributions', 'locked_at')) {
                $table->timestamp('locked_at')->nullable()->after('grace_deadline');
            }
            $table->timestamp('penalty_applied_at')->nullable()->after('locked_at');
            $table->timestamp('ejection_applied_at')->nullable()->after('penalty_applied_at');
        });
    }

    public function down(): void
    {
        Schema::table('plan_members', function (Blueprint $table) {
            $table->dropColumn(['penalty_amount', 'penalized_at', 'demoted_at']);
        });

        Schema::table('tontine_contributions', function (Blueprint $table) {
            $table->dropColumn(['penalty_applied_at', 'ejection_applied_at']);
        });
    }
};
