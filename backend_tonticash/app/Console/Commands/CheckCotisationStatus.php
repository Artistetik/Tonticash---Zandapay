<?php

namespace App\Console\Commands;

use App\Services\CotisationService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;

class CheckCotisationStatus extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'cotisations:check-status';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Verifie les cotisations en retard (gel), debloque les fonds apres penalite, et envoie les notifications de jalons';

    /**
     * Execute the console command.
     */
    public function handle(CotisationService $service): int
    {
        $this->info('=== Verification du statut des cotisations ===');

        // 1. Freeze overdue plans
        $this->info('Verification des plans en retard...');
        try {
            $frozenCount = $service->checkAndFreezeOverduePlans();
            $this->info("Plans geles : {$frozenCount}");
        } catch (\Exception $e) {
            $this->error("Erreur lors du gel : {$e->getMessage()}");
            Log::error('CheckCotisationStatus - Freeze error', ['error' => $e->getMessage()]);
        }

        // 2. Auto-release funds for plans that reached their withdrawal_date
        $this->info('Deblocage automatique des plans echus...');
        try {
            $maturedCount = $service->releaseMaturedPlans();
            $this->info("Plans echus verses : {$maturedCount}");
        } catch (\Exception $e) {
            $this->error("Erreur lors du versement automatique : {$e->getMessage()}");
            Log::error('CheckCotisationStatus - Matured release error', ['error' => $e->getMessage()]);
        }

        // 3. Release funds for expired penalties
        $this->info('Verification des fonds a debloquer (penalites)...');
        try {
            $releasedCount = $service->releasePenaltyFunds();
            $this->info("Fonds debloques : {$releasedCount}");
        } catch (\Exception $e) {
            $this->error("Erreur lors du deblocage : {$e->getMessage()}");
            Log::error('CheckCotisationStatus - Release error', ['error' => $e->getMessage()]);
        }

        // 4. Milestone notifications
        $this->info('Verification des notifications de jalons...');
        try {
            $service->checkMilestoneNotifications();
            $this->info('Notifications de jalons verifiees');
        } catch (\Exception $e) {
            $this->error("Erreur notifications : {$e->getMessage()}");
            Log::error('CheckCotisationStatus - Milestone error', ['error' => $e->getMessage()]);
        }

        // 5. Cleanup stale pending plans (> 48h without payment)
        $this->info('Nettoyage des plans pending expires...');
        try {
            $cleanedCount = $service->cleanupStalePendingPlans();
            $this->info("Plans pending supprimes : {$cleanedCount}");
        } catch (\Exception $e) {
            $this->error("Erreur nettoyage : {$e->getMessage()}");
            Log::error('CheckCotisationStatus - Cleanup error', ['error' => $e->getMessage()]);
        }

        $this->info('=== Verification terminee ===');

        return Command::SUCCESS;
    }
}
