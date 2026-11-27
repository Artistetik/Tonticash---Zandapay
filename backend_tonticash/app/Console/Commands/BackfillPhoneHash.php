<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Command;

class BackfillPhoneHash extends Command
{
    protected $signature   = 'users:backfill-phone-hash';
    protected $description = 'Génère le phone_hash pour les utilisateurs qui n\'en ont pas encore';

    public function handle(): void
    {
        $users = User::whereNull('phone_hash')->whereNotNull('phone')->get();

        if ($users->isEmpty()) {
            $this->info('Tous les utilisateurs ont déjà un phone_hash.');
            return;
        }

        $count = 0;
        foreach ($users as $user) {
            try {
                // getPhoneAttribute déchiffre automatiquement si chiffré
                $normalized = User::normalizePhone($user->phone);
                if ($normalized) {
                    $user->phone_hash = hash('sha256', $normalized);
                    $user->saveQuietly();
                    $count++;
                }
            } catch (\Exception $e) {
                $this->warn("Impossible de traiter l'utilisateur #{$user->id} : {$e->getMessage()}");
            }
        }

        $this->info("phone_hash généré pour {$count} utilisateur(s).");
    }
}
