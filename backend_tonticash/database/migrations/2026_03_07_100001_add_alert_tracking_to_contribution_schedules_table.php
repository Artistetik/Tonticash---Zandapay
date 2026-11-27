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
        if (!Schema::hasTable('contribution_schedule')) {
            return; // La table sera créée avec ces colonnes via une migration postérieure
        }
        Schema::table('contribution_schedule', function (Blueprint $table) {
            if (!Schema::hasColumn('contribution_schedule', 'expected_time')) {
                $table->time('expected_time')->default('08:00:00')->after('expected_date');
            }
            if (!Schema::hasColumn('contribution_schedule', 'alert_triggered_at')) {
                $table->timestamp('alert_triggered_at')->nullable()->after('expected_time');
            }
            if (!Schema::hasColumn('contribution_schedule', 'user_dismissed_alert')) {
                $table->boolean('user_dismissed_alert')->default(false)->after('alert_triggered_at');
            }
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        if (!Schema::hasTable('contribution_schedule')) {
            return;
        }
        Schema::table('contribution_schedule', function (Blueprint $table) {
            $table->dropColumn([
                'expected_time',
                'alert_triggered_at',
                'user_dismissed_alert'
            ]);
        });
    }
};
