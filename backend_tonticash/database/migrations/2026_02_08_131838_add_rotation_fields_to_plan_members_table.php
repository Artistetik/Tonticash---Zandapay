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
        Schema::table('plan_members', function (Blueprint $table) {
            $table->integer('rotation_order')->nullable()->after('role')->comment('Position de l\'utilisateur dans le cycle de rotation');
            $table->enum('payout_status', ['pending', 'paid'])->default('pending')->after('rotation_order');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('plan_members', function (Blueprint $table) {
            $table->dropColumn(['rotation_order', 'payout_status']);
        });
    }
};
