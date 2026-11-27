<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('plans', function (Blueprint $table) {
            // Gestion des week-ends
            $table->boolean('include_saturdays')->default(true)->after('frequency');
            $table->boolean('include_sundays')->default(true)->after('include_saturdays');
            $table->json('custom_days')->nullable()->after('include_sundays');
            
            // Compteurs de cotisations
            $table->integer('expected_contributions')->default(0)->after('target_amount');
            $table->integer('actual_contributions')->default(0)->after('expected_contributions');
            
            // Index pour performance
            $table->index(['user_id', 'status']);
            // Note: withdrawal_date est utilisé comme équivalent de end_date dans ce projet
            if (Schema::hasColumn('plans', 'withdrawal_date')) {
                $table->index('withdrawal_date');
            }
        });
    }

    public function down(): void
    {
        Schema::table('plans', function (Blueprint $table) {
            if (Schema::hasColumn('plans', 'withdrawal_date')) {
                $table->dropIndex(['withdrawal_date']);
            }
            $table->dropIndex(['user_id', 'status']);
            $table->dropColumn([
                'include_saturdays',
                'include_sundays', 
                'custom_days',
                'expected_contributions',
                'actual_contributions'
            ]);
        });
    }
};
