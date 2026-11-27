<?php

namespace App\Console\Commands;

use App\Models\Notification;
use Carbon\Carbon;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;

class CleanOldNotifications extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'notifications:clean-old {--days=30 : Nombre de jours après lequel les notifications lues sont supprimées}';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Supprimer les notifications lues de plus de X jours (par défaut 30)';

    /**
     * Execute the console command.
     */
    public function handle()
    {
        $days = (int) $this->option('days');

        $this->info("🧹 Nettoyage des notifications lues de plus de {$days} jours...");

        $cutoffDate = Carbon::now()->subDays($days);

        // Supprimer les notifications lues de plus de X jours
        $deletedCount = Notification::where('is_read', true)
            ->where('created_at', '<', $cutoffDate)
            ->delete();

        if ($deletedCount > 0) {
            Log::info("Notifications nettoyées automatiquement", [
                'count' => $deletedCount,
                'days' => $days,
            ]);

            $this->info("✅ {$deletedCount} notification(s) supprimée(s)");
        } else {
            $this->info("ℹ️ Aucune notification à supprimer");
        }

        return 0;
    }
}
