<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('plans', function (Blueprint $table) {
            $table->enum('duration_type', ['short', 'standard'])
                  ->default('standard')
                  ->after('type');
            
            $table->integer('minimum_contributions_required')
                  ->default(30)
                  ->after('expected_contributions');
            
            $table->date('unlock_date')
                  ->nullable()
                  ->after('withdrawal_date');
            
            $table->index('duration_type');
        });

        // Mettre à jour les plans existants (syntaxe compatible MySQL et SQLite)
        if (DB::getDriverName() === 'sqlite') {
            DB::statement("UPDATE plans SET unlock_date = DATE(withdrawal_date, '+1 day') WHERE unlock_date IS NULL");
        } else {
            DB::statement('UPDATE plans SET unlock_date = DATE_ADD(withdrawal_date, INTERVAL 1 DAY) WHERE unlock_date IS NULL');
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('plans', function (Blueprint $table) {
            $table->dropColumn(['duration_type', 'minimum_contributions_required', 'unlock_date']);
        });
    }
};
