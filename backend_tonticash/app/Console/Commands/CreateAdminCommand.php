<?php

namespace App\Console\Commands;

use App\Models\User;
use App\Models\Wallet;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Hash;

class CreateAdminCommand extends Command
{
    /**
     * The name and signature of the console command.
     *
     * @var string
     */
    protected $signature = 'make:admin';

    /**
     * The console command description.
     *
     * @var string
     */
    protected $description = 'Crée un nouvel administrateur Zandapay';

    /**
     * Execute the console command.
     */
    public function handle()
    {
        $name = $this->ask('Nom du gestionnaire');
        $phone = $this->ask('Numéro de téléphone (Identifiant)');
        $email = $this->ask('Adresse Email');
        $password = $this->secret('Mot de passe (invisible lors de la saisie)');

        if (!$name || !$phone || !$email || !$password) {
            $this->error('Tous les champs sont obligatoires !');
            return;
        }

        if (User::where('email', $email)->exists()) {
            $this->error('Cet email est déjà utilisé !');
            return;
        }

        try {
            $user = User::create([
                'name' => $name,
                'phone' => $phone,
                'email' => $email,
                'password' => $password, // Automatiquement haché par le cast Laravel
                'role' => 'admin',
                'is_active' => true,
            ]);

            // Création automatique du portefeuille admin (balance 0)
            Wallet::create([
                'user_id' => $user->id,
                'balance' => 0,
                'available_balance' => 0,
                'locked_balance' => 0,
            ]);

            $this->info("---------------------------------------");
            $this->info("Succès ! L'administrateur a été créé.");
            $this->info("Email : {$email}");
            $this->info("Rôle  : Admin");
            $this->info("---------------------------------------");
            $this->info("Vous pouvez maintenant vous connecter sur /admin/login");

        } catch (\Exception $e) {
            $this->error("Erreur lors de la création : " . $e->getMessage());
        }
    }
}
