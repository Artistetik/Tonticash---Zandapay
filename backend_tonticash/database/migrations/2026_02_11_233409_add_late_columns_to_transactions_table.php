<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('transactions', function (Blueprint $table) {
            // Ajout de la colonne date si manquante pour la gestion métier
            if (!Schema::hasColumn('transactions', 'date')) {
                $table->date('date')->nullable()->after('amount');
            }

            // Gestion des retards
            // On se base sur 'date' s'il existe, sinon on se place après 'amount'
            $afterColumn = Schema::hasColumn('transactions', 'date') ? 'date' : 'amount';
            
            $table->date('expected_date')->nullable()->after($afterColumn);
            $table->boolean('is_late')->default(false)->after('expected_date');
            $table->integer('days_late')->default(0)->after('is_late');
            
            // Index
            if (Schema::hasColumn('transactions', 'date')) {
                $table->index(['plan_id', 'date']);
            }
            $table->index('status');
        });
    }

    public function down(): void
    {
        Schema::table('transactions', function (Blueprint $table) {
             if (Schema::hasColumn('transactions', 'date')) {
                $table->dropIndex(['plan_id', 'date']);
            }
            $table->dropIndex(['status']);
            $table->dropColumn(['expected_date', 'is_late', 'days_late']);
            // On ne retire pas 'date' au cas où il était déjà là ou utilisé par d'autres
        });
    }
};
