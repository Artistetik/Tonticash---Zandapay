<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            // Score persisté (recalculé chaque nuit) — 0 à 850, défaut 500 (palier Or)
            $table->unsignedSmallInteger('credit_score')->default(500)->after('kyc_status');
            $table->timestamp('credit_score_updated_at')->nullable()->after('credit_score');
            // Indique si la notif "micro-crédit débloqué" a déjà été envoyée (évite les doublons)
            $table->boolean('credit_unlock_notified')->default(false)->after('credit_score_updated_at');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['credit_score', 'credit_score_updated_at', 'credit_unlock_notified']);
        });
    }
};
