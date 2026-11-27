<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // 1. Update wallets table: convert decimal to integer (FCFA has no decimals)
        Schema::table('wallets', function (Blueprint $table) {
            $table->unsignedBigInteger('available_balance_new')->default(0)->after('locked_balance');
            $table->unsignedBigInteger('locked_balance_new')->default(0)->after('available_balance_new');
        });

        // Copy existing data (convert decimal to integer)
        DB::statement('UPDATE wallets SET available_balance_new = ROUND(available_balance), locked_balance_new = ROUND(locked_balance)');

        Schema::table('wallets', function (Blueprint $table) {
            $table->dropColumn(['available_balance', 'locked_balance']);
        });

        Schema::table('wallets', function (Blueprint $table) {
            $table->renameColumn('available_balance_new', 'available_balance');
            $table->renameColumn('locked_balance_new', 'locked_balance');
        });

        // 2. Add wallet_id, balance_before, balance_after, feda_reference to transactions
        Schema::table('transactions', function (Blueprint $table) {
            $table->foreignId('wallet_id')->nullable()->after('user_id')->constrained('wallets')->nullOnDelete();
            $table->unsignedBigInteger('balance_before')->nullable()->after('amount');
            $table->unsignedBigInteger('balance_after')->nullable()->after('balance_before');
            $table->string('feda_reference')->nullable()->after('reference_id');
            $table->string('description')->nullable()->after('feda_reference');
        });

        // 3. Expand transaction type enum to support lock/release
        // MySQL only: SQLite uses VARCHAR natively without enum constraints
        if (DB::getDriverName() !== 'sqlite') {
            DB::statement("ALTER TABLE transactions MODIFY COLUMN `type` VARCHAR(20) NOT NULL DEFAULT 'deposit'");
        }

        // 4. Create feda_transactions table
        Schema::create('feda_transactions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->onDelete('cascade');
            $table->foreignId('transaction_id')->nullable()->constrained('transactions')->nullOnDelete();
            $table->string('feda_id')->nullable()->index();
            $table->unsignedBigInteger('amount');
            $table->string('status')->default('pending');
            $table->json('raw_payload')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('feda_transactions');

        Schema::table('transactions', function (Blueprint $table) {
            $table->dropForeign(['wallet_id']);
            $table->dropColumn(['wallet_id', 'balance_before', 'balance_after', 'feda_reference', 'description']);
        });

        if (DB::getDriverName() !== 'sqlite') {
            DB::statement("ALTER TABLE transactions MODIFY COLUMN `type` ENUM('deposit','withdrawal') NOT NULL DEFAULT 'deposit'");
        }

        // Revert wallets back to decimal
        Schema::table('wallets', function (Blueprint $table) {
            $table->decimal('available_balance_old', 12, 2)->default(0)->after('locked_balance');
            $table->decimal('locked_balance_old', 12, 2)->default(0)->after('available_balance_old');
        });

        DB::statement('UPDATE wallets SET available_balance_old = available_balance, locked_balance_old = locked_balance');

        Schema::table('wallets', function (Blueprint $table) {
            $table->dropColumn(['available_balance', 'locked_balance']);
        });

        Schema::table('wallets', function (Blueprint $table) {
            $table->renameColumn('available_balance_old', 'available_balance');
            $table->renameColumn('locked_balance_old', 'locked_balance');
        });
    }
};
