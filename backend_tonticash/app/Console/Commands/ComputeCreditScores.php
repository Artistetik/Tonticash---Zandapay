<?php

namespace App\Console\Commands;

use App\Models\User;
use App\Services\AnalyticsService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;

/**
 * Recalcule le credit_score de chaque utilisateur actif chaque nuit.
 *
 * Usage : php artisan score:compute
 */
class ComputeCreditScores extends Command
{
    protected $signature   = 'score:compute';
    protected $description = 'Recalcule et persiste le credit score de tous les utilisateurs actifs';

    public function handle(AnalyticsService $analytics): int
    {
        $this->info('=== Calcul des credit scores ===');

        $users = User::where('is_active', true)->get();
        $count = 0;

        foreach ($users as $user) {
            try {
                $analytics->computeAndPersistCreditScore($user);
                $count++;
            } catch (\Throwable $e) {
                Log::error('score:compute — erreur utilisateur ' . $user->id, ['error' => $e->getMessage()]);
                $this->warn("Erreur user #{$user->id} : {$e->getMessage()}");
            }
        }

        $this->info("Scores recalculés pour {$count} utilisateurs.");
        return Command::SUCCESS;
    }
}
