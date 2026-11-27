<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        // Supprimer les éventuels doublons phone_hash avant d'ajouter la contrainte unique
        // On garde le compte actif; sinon le plus récent
        $dupes = DB::table('users')
            ->select('phone_hash', DB::raw('MIN(id) as keep_id'))
            ->whereNotNull('phone_hash')
            ->groupBy('phone_hash')
            ->havingRaw('COUNT(*) > 1')
            ->get();

        foreach ($dupes as $dup) {
            // Mettre phone_hash à NULL pour tous sauf le compte à garder
            DB::table('users')
                ->where('phone_hash', $dup->phone_hash)
                ->where('id', '!=', $dup->keep_id)
                ->update(['phone_hash' => null]);
        }

        Schema::table('users', function (Blueprint $table) {
            $table->string('phone_hash')->nullable()->unique()->change();
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropUnique(['phone_hash']);
        });
    }
};
