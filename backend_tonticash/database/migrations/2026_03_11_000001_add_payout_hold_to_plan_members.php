<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Option C — système de pénalité progressive sans rétrogradation.
 *
 * plan_members :
 *   - penalty_rate       : taux de pénalité (0.10 = 10%, 0.20 = 20%, …, max 0.50)
 *   - payout_on_hold     : true quand la pénalité ≥ 20% (palier 3)
 *   - payout_hold_since  : date de mise en hold (palier 3) — référence pour l'escalade
 *   - last_escalation_at : date de la dernière escalade +5% (palier 4)
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('plan_members', function (Blueprint $table) {
            $table->decimal('penalty_rate', 5, 4)->default(0)->after('penalty_amount');
            $table->boolean('payout_on_hold')->default(false)->after('penalty_rate');
            $table->timestamp('payout_hold_since')->nullable()->after('payout_on_hold');
            $table->timestamp('last_escalation_at')->nullable()->after('payout_hold_since');
        });
    }

    public function down(): void
    {
        Schema::table('plan_members', function (Blueprint $table) {
            $table->dropColumn(['penalty_rate', 'payout_on_hold', 'payout_hold_since', 'last_escalation_at']);
        });
    }
};
