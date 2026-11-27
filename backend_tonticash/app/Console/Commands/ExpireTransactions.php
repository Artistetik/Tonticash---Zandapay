<?php

namespace App\Console\Commands;

use App\Models\Transaction;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;

class ExpireTransactions extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'transactions:expire';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Marquer comme expirées les transactions pending qui ont dépassé leur date d\'expiration';

    /**
     * Execute the console command.
     */
    public function handle()
    {
        $expiredCount = Transaction::where('status', 'pending')
            ->where('expires_at', '<=', now())
            ->update(['status' => 'expired']);

        if ($expiredCount > 0) {
            Log::info("Transactions expirées automatiquement", ['count' => $expiredCount]);
            $this->info("✅ {$expiredCount} transaction(s) marquée(s) comme 'expired'");
        } else {
            $this->info("ℹ️ Aucune transaction à expirer");
        }

        return 0;
    }
}
