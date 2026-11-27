<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Add lifecycle fields for cotisation plans:
     * - Freeze/gel system (tolerance expired → frozen)
     * - Cancellation with penalty delay
     * - Weekend mode for daily plans
     * - Fund release time
     */
    public function up(): void
    {
        Schema::table('plans', function (Blueprint $table) {
            // Freeze fields
            $table->timestamp('frozen_at')->nullable()->after('status');
            $table->string('frozen_reason', 50)->nullable()->after('frozen_at');
            $table->unsignedInteger('missed_contributions_count')->default(0)->after('frozen_reason');

            // Cancellation / early termination fields
            $table->timestamp('cancellation_requested_at')->nullable()->after('missed_contributions_count');
            $table->timestamp('penalty_end_date')->nullable()->after('cancellation_requested_at');

            // Fund release time (HH:MM format)
            $table->string('release_time', 5)->default('08:00')->after('penalty_end_date');

            // Weekend config for daily plans: '7j7', 'lun_ven', 'lun_sam'
            $table->string('weekend_mode', 10)->nullable()->after('release_time');

            // Indexes for scheduled queries
            $table->index('frozen_at');
            $table->index('penalty_end_date');
        });

        // Extend plans.status enum to include 'frozen' and 'cancelled'
        if (DB::getDriverName() !== 'sqlite') {
            DB::statement("ALTER TABLE plans MODIFY COLUMN `status` ENUM('pending', 'active', 'completed', 'closed', 'frozen', 'cancelled') NOT NULL DEFAULT 'active'");
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        // Revert status enum
        if (DB::getDriverName() !== 'sqlite') {
            DB::statement("ALTER TABLE plans MODIFY COLUMN `status` ENUM('pending', 'active', 'completed', 'closed') NOT NULL DEFAULT 'active'");
        }

        Schema::table('plans', function (Blueprint $table) {
            $table->dropIndex(['frozen_at']);
            $table->dropIndex(['penalty_end_date']);
            $table->dropColumn([
                'frozen_at',
                'frozen_reason',
                'missed_contributions_count',
                'cancellation_requested_at',
                'penalty_end_date',
                'release_time',
                'weekend_mode',
            ]);
        });
    }
};
