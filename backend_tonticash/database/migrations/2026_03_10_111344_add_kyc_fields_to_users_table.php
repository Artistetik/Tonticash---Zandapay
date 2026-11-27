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
        Schema::table('users', function (Blueprint $table) {
            $table->string('kyc_session_id')->nullable()->after('profile_photo_path');
            // not_started | pending | approved | rejected | in_review
            $table->string('kyc_status')->nullable()->after('kyc_session_id');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['kyc_session_id', 'kyc_status']);
        });
    }
};
