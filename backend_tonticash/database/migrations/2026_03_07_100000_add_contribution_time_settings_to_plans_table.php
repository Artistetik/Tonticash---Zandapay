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
        if (!Schema::hasTable('plans')) {
            return; // La table sera créée avec ces colonnes via une migration postérieure
        }
        Schema::table('plans', function (Blueprint $table) {
            if (!Schema::hasColumn('plans', 'contribution_time')) {
                $table->time('contribution_time')->default('08:00:00')->after('frequency');
            }
            if (!Schema::hasColumn('plans', 'contribution_day_of_week')) {
                $table->tinyInteger('contribution_day_of_week')->nullable()->after('contribution_time');
            }
            if (!Schema::hasColumn('plans', 'contribution_day_of_month')) {
                $table->tinyInteger('contribution_day_of_month')->nullable()->after('contribution_day_of_week');
            }
            if (!Schema::hasColumn('plans', 'alert_tolerance_minutes')) {
                $table->integer('alert_tolerance_minutes')->default(15)->after('contribution_day_of_month');
            }
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        if (!Schema::hasTable('plans')) {
            return;
        }
        Schema::table('plans', function (Blueprint $table) {
            $table->dropColumn([
                'contribution_time',
                'contribution_day_of_week',
                'contribution_day_of_month',
                'alert_tolerance_minutes'
            ]);
        });
    }
};
