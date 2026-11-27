<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('contribution_schedule', function (Blueprint $table) {
            $table->id();
            $table->foreignId('plan_id')->constrained('plans')->onDelete('cascade');
            $table->date('expected_date');
            $table->boolean('is_weekend')->default(false);
            $table->boolean('is_excluded')->default(false);
            $table->boolean('is_completed')->default(false);
            $table->foreignId('transaction_id')->nullable()->constrained('transactions')->onDelete('set null');
            $table->timestamps();
            
            $table->unique(['plan_id', 'expected_date']);
            $table->index(['plan_id', 'is_completed']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('contribution_schedule');
    }
};
