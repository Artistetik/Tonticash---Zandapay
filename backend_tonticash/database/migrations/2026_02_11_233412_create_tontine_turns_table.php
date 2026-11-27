<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('tontine_turns', function (Blueprint $table) {
            $table->id();
            $table->foreignId('plan_id')->constrained('plans')->onDelete('cascade');
            $table->integer('turn_number');
            $table->foreignId('receiver_id')->constrained('users')->onDelete('cascade');
            $table->integer('receiver_hand_number')->default(1);
            $table->decimal('expected_amount', 12, 2); // DECIMAL 12,2 pour cohérence avec plans
            $table->decimal('collected_amount', 12, 2)->default(0);
            $table->decimal('distributed_amount', 12, 2)->default(0);
            $table->date('scheduled_date');
            $table->date('distribution_date')->nullable();
            $table->enum('status', ['pending', 'collecting', 'completed', 'failed'])->default('pending');
            $table->timestamps();
            
            $table->unique(['plan_id', 'turn_number']);
            $table->index(['status', 'scheduled_date']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('tontine_turns');
    }
};
