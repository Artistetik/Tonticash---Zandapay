<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('plan_members', function (Blueprint $table) {
            $table->integer('number_of_hands')->default(1)->after('user_id');
            $table->json('receiving_turns')->nullable()->after('number_of_hands');
            $table->string('invitation_token')->unique()->nullable()->after('role');
            $table->timestamp('invitation_sent_at')->nullable()->after('invitation_token');
            $table->timestamp('joined_at')->nullable()->after('invitation_sent_at');
            $table->decimal('total_to_contribute', 12, 2)->default(0)->after('joined_at');
            $table->decimal('guarantee_paid', 12, 2)->default(0)->after('total_to_contribute');
        });
    }

    public function down(): void
    {
        Schema::table('plan_members', function (Blueprint $table) {
            $table->dropColumn([
                'number_of_hands',
                'receiving_turns',
                'invitation_token',
                'invitation_sent_at',
                'joined_at',
                'total_to_contribute',
                'guarantee_paid'
            ]);
        });
    }
};
