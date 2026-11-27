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
        Schema::table('users', function (Blueprint $blueprint) {
            $blueprint->boolean('two_factor_enabled')->default(false)->after('password');
            $blueprint->string('two_factor_code')->nullable()->after('two_factor_enabled');
            $blueprint->timestamp('two_factor_expires_at')->nullable()->after('two_factor_code');
            $blueprint->string('fcm_token')->nullable()->after('two_factor_expires_at');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('users', function (Blueprint $blueprint) {
            $blueprint->dropColumn(['two_factor_enabled', 'two_factor_code', 'two_factor_expires_at', 'fcm_token']);
        });
    }
};
