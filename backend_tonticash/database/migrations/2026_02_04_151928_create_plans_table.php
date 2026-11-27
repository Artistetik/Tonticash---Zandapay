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
        Schema::create('plans', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->onDelete('cascade');
            $table->string('name');
            $table->text('objective')->nullable();
            $table->decimal('contribution_amount', 12, 2);
            $table->decimal('target_amount', 12, 2)->default(0.00);
            $table->decimal('current_amount', 12, 2)->default(0.00);
            $table->enum('frequency', ['daily', 'weekly', 'monthly']);
            $table->enum('type', ['individual', 'group'])->default('individual');
            $table->enum('status', ['pending', 'active', 'completed', 'closed', 'frozen', 'cancelled'])->default('active');
            $table->timestamp('start_date')->useCurrent();
            $table->date('withdrawal_date');
            // Champs spécifiques Tontine
            $table->integer('cycle_duration')->nullable(); // Durée en jours d'un cycle
            $table->integer('max_members')->default(15); // Créateur + 14 membres
            $table->json('beneficiary_order')->nullable(); // Ordre de rotation
            $table->timestamps();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('plans');
    }
};
