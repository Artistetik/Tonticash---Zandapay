<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Fix enum columns that are missing required values.
     *
     * BUG 2: transactions.type missing 'tontine_payout'
     * BUG 3: transactions.status missing 'expired'
     * BUG 4: plans.status missing 'pending'
     * BUG 5: plan_members.status missing 'active' and 'invited'
     */
    public function up(): void
    {
        // SQLite ne supporte pas MODIFY COLUMN — les contraintes enum sont ignorées en SQLite (tests)
        if (DB::getDriverName() === 'sqlite') {
            return;
        }

        // BUG 2 + 3: Fix transactions enums
        DB::statement("ALTER TABLE transactions MODIFY COLUMN `type` ENUM('deposit', 'withdrawal', 'tontine_payout') NOT NULL");
        DB::statement("ALTER TABLE transactions MODIFY COLUMN `status` ENUM('pending', 'completed', 'failed', 'expired') NOT NULL DEFAULT 'pending'");

        // BUG 4: Fix plans.status enum - add 'pending'
        DB::statement("ALTER TABLE plans MODIFY COLUMN `status` ENUM('pending', 'active', 'completed', 'closed') NOT NULL DEFAULT 'active'");

        // BUG 5: Fix plan_members.status enum - add 'active' and 'invited'
        DB::statement("ALTER TABLE plan_members MODIFY COLUMN `status` ENUM('pending', 'joined', 'active', 'invited', 'removed') NOT NULL DEFAULT 'pending'");
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        if (DB::getDriverName() === 'sqlite') {
            return;
        }

        DB::statement("ALTER TABLE transactions MODIFY COLUMN `type` ENUM('deposit', 'withdrawal') NOT NULL");
        DB::statement("ALTER TABLE transactions MODIFY COLUMN `status` ENUM('pending', 'completed', 'failed') NOT NULL DEFAULT 'pending'");
        DB::statement("ALTER TABLE plans MODIFY COLUMN `status` ENUM('active', 'completed', 'closed') NOT NULL DEFAULT 'active'");
        DB::statement("ALTER TABLE plan_members MODIFY COLUMN `status` ENUM('pending', 'joined') NOT NULL DEFAULT 'pending'");
    }
};
