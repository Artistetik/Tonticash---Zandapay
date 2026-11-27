<?php

namespace App\Console\Commands;

use App\Services\TontineService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;

class CheckTontineGracePeriods extends Command
{
    protected $signature = 'tontine:check-grace-periods';

    protected $description = 'Vérifier les délais de grâce des tontines (3 paliers : +48h pénalité, +72h rétrogradation)';

    public function handle(TontineService $tontineService): int
    {
        $this->info('Vérification des délais de grâce des tontines...');

        try {
            $counts = $tontineService->checkGracePeriods();

            $penalized = $counts['penalized'] ?? 0;
            $ejected   = $counts['ejected']   ?? 0;
            $escalated = $counts['escalated'] ?? 0;

            if ($penalized > 0 || $ejected > 0 || $escalated > 0) {
                if ($penalized > 0) {
                    $this->info("⚠️  {$penalized} membre(s) — palier 2 : caution utilisée + pénalité 10%.");
                }
                if ($ejected > 0) {
                    $this->info("🔒 {$ejected} membre(s) — palier 3 : pénalité 20% + payout_on_hold (sans rétrogradation).");
                }
                if ($escalated > 0) {
                    $this->info("📈 {$escalated} membre(s) — palier 4 : pénalité escaladée (+5%).");
                }
                Log::info('tontine:check-grace-periods', $counts);
            } else {
                $this->info('✅ Aucun délai de grâce expiré.');
            }
        } catch (\Exception $e) {
            $this->error('Erreur : ' . $e->getMessage());
            Log::error('tontine:check-grace-periods', ['error' => $e->getMessage()]);
            return 1;
        }

        return 0;
    }
}
