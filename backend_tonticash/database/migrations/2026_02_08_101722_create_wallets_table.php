<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     * Note: La table wallets est créée dans 2026_02_08_090000. Cette migration est un no-op.
     */
    public function up(): void
    {
        // Table already created in 2026_02_08_090000_create_wallets_table
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        // No-op
    }
};
