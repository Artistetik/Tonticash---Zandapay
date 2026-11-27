<?php

namespace App\Console\Commands;

use App\Services\FinancingService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;

/**
 * Vérifie chaque jour les remboursements en retard et les prêts en défaut.
 *
 * Usage : php artisan loans:check-repayments
 */
class CheckLoanRepayments extends Command
{
    protected $signature   = 'loans:check-repayments';
    protected $description = 'Marque les remboursements en retard et les prêts en défaut de paiement';

    public function handle(FinancingService $financing): int
    {
        $this->info('=== Vérification des remboursements de prêts ===');

        try {
            $result = $financing->checkOverdueRepayments();
            $this->info("Remboursements marqués en retard : {$result['late']}");
            $this->info("Prêts en défaut : {$result['defaulted']}");
        } catch (\Throwable $e) {
            Log::error('loans:check-repayments — erreur', ['error' => $e->getMessage()]);
            $this->error("Erreur : {$e->getMessage()}");
            return Command::FAILURE;
        }

        return Command::SUCCESS;
    }
}
