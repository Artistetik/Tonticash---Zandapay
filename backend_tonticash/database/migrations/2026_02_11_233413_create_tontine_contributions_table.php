<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('tontine_contributions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('plan_id')->constrained('plans')->onDelete('cascade');
            $table->foreignId('turn_id')->constrained('tontine_turns')->onDelete('cascade');
            $table->foreignId('member_id')->constrained('plan_members')->onDelete('cascade');
            $table->foreignId('user_id')->constrained('users')->onDelete('cascade');
            $table->decimal('expected_amount', 12, 2);
            $table->decimal('paid_amount', 12, 2)->nullable();
            $table->enum('payment_method', ['moov', 'mtn', 'celtiis', 'manual', 'fedapay', 'wallet', 'caution', 'mobile_money'])->default('manual');
            $table->string('transaction_id')->nullable();
            $table->date('expected_date')->nullable();
            $table->timestamp('paid_date')->nullable();
            $table->boolean('is_late')->default(false);
            $table->integer('days_late')->default(0);
            $table->enum('status', ['pending', 'completed', 'failed'])->default('pending');
            $table->timestamps();
            
            $table->index(['turn_id', 'status']);
            $table->index(['member_id', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('tontine_contributions');
    }
};
