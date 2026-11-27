<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('audit_logs', function (Blueprint $table) {
            // Type de la cible (user, plan)
            $table->string('target_type', 50)->nullable()->after('action');
            // ID de la cible
            $table->unsignedBigInteger('target_id')->nullable()->after('target_type');
            // Snapshot JSON complet de l'enregistrement avant suppression
            $table->longText('target_data')->nullable()->after('target_id');
        });
    }

    public function down(): void
    {
        Schema::table('audit_logs', function (Blueprint $table) {
            $table->dropColumn(['target_type', 'target_id', 'target_data']);
        });
    }
};
