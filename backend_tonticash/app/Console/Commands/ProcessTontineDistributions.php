<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;

class ProcessTontineDistributions extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'tontine:distribute';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Distribuer automatiquement les fonds aux bénéficiaires des tontines selon leur cycle';

    /**
     * Execute the console command.
     */
    public function handle()
    {
        $tontineService = app(\App\Services\TontineService::class);
        
        // Récupérer tous les plans de groupe actifs avec une date de paiement échue
        $plans = \App\Models\Plan::where('type', 'group')
            ->where('status', 'active')
            ->whereNotNull('next_payout_date')
            ->where('next_payout_date', '<=', now())
            ->get();

        $this->info("Found {$plans->count()} plan(s) ready for distribution.");

        $successCount = 0;
        $failureCount = 0;

        foreach ($plans as $plan) {
            $this->line("Processing plan: {$plan->name} (ID: {$plan->id})");
            
            if ($tontineService->distributePayout($plan)) {
                $this->info("✓ Distribution successful for plan {$plan->id}");
                $successCount++;
            } else {
                $this->error("✗ Distribution failed for plan {$plan->id}");
                $failureCount++;
            }
        }

        $this->newLine();
        $this->info("Distribution complete: {$successCount} succeeded, {$failureCount} failed.");
        
        return Command::SUCCESS;
    }
}
