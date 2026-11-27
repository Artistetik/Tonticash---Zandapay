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
            $table->integer('current_rotation_index')->default(0)->after('max_members')->comment('Index de l\'ordre de passage actuel');
            $table->timestamp('next_payout_date')->nullable()->after('current_rotation_index');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('plans', function (Blueprint $table) {
            $table->dropColumn(['current_rotation_index', 'next_payout_date']);
        });
    }
};
