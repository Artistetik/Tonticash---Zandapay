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
            // Uniquement text pour supporter les données chiffrées (plus longues que string(255))
            $blueprint->text('phone')->change();
            $blueprint->text('country')->nullable()->change();
            
            // Ajout d'un hash pour la recherche/unicité sans déchiffrer
            $blueprint->string('phone_hash')->nullable()->index()->after('phone');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('users', function (Blueprint $blueprint) {
            $blueprint->string('phone', 255)->change();
            $blueprint->string('country', 255)->nullable()->change();
            $blueprint->dropColumn('phone_hash');
        });
    }
};
