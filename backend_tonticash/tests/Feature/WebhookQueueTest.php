<?php

namespace Tests\Feature;

use App\Jobs\ProcessFedaPayWebhook;
use App\Models\FedaTransaction;
use App\Models\Transaction;
use App\Models\User;
use App\Models\Wallet;
use App\Services\WalletService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Tests\TestCase;

/**
 * WebhookQueueTest — Vérifie l'architecture événementielle du webhook FedaPay.
 *
 * 1. Le webhook dispatche un Job et répond 200 immédiatement.
 * 2. Un webhook dupliqué est ignoré via Cache::add() (idempotence atomique).
 * 3. Le Job traite correctement un dépôt approuvé.
 */
class WebhookQueueTest extends TestCase
{
    use RefreshDatabase;

    private User   $user;
    private Wallet $wallet;

    protected function setUp(): void
    {
        parent::setUp();

        if (DB::getDriverName() === 'sqlite') {
            DB::statement('PRAGMA foreign_keys = OFF');
        }

        $this->user = User::create([
            'name'      => 'Webhook User',
            'email'     => 'webhook@zandapay.test',
            'phone'     => '+22901000077',
            'password'  => bcrypt('password'),
            'role'      => 'user',
            'is_active' => true,
        ]);

        $this->wallet = Wallet::create([
            'user_id'           => $this->user->id,
            'available_balance' => 0,
            'locked_balance'    => 0,
        ]);
    }

    /**
     * Le webhook dispatche un Job et retourne 200 immédiatement
     * sans attendre le traitement métier.
     */
    public function test_webhook_dispatches_job_and_returns_200_immediately(): void
    {
        Queue::fake();

        // Aucune vérification de signature en dev (FEDAPAY_WEBHOOK_SECRET vide)
        $response = $this->postJson('/api/webhook/fedapay', [
            'name'   => 'transaction.approved',
            'entity' => [
                'id'     => 'FEDA-9999',
                'amount' => 5000,
                'custom_metadata' => ['transaction_id' => 999],
            ],
        ]);

        $response->assertStatus(200)
                 ->assertJson(['received' => true]);

        Queue::assertPushed(ProcessFedaPayWebhook::class, function ($job) {
            return true; // Le job a bien été dispatché
        });
    }

    /**
     * Un webhook dupliqué (même feda_id) est ignoré par Cache::add().
     * Le solde du wallet ne doit pas être crédité deux fois.
     */
    public function test_duplicate_webhook_ignored_via_cache_lock(): void
    {
        // Pré-poser le verrou comme si le premier webhook avait déjà été traité
        $fedaId = 'FEDA-DUPE-001';
        Cache::put("webhook:{$fedaId}", true, 600);

        $pending = Transaction::create([
            'user_id'        => $this->user->id,
            'wallet_id'      => $this->wallet->id,
            'type'           => 'deposit',
            'amount'         => 10_000,
            'status'         => 'pending',
            'payment_method' => 'fedapay',
            'reference_id'   => 'DEP-DUPE001',
        ]);

        $job = new ProcessFedaPayWebhook('transaction.approved', [
            'entity' => [
                'id'              => $fedaId,
                'amount'          => 10_000,
                'custom_metadata' => ['transaction_id' => $pending->id],
            ],
        ]);

        $walletService      = app(WalletService::class);
        $notificationService = app(\App\Services\NotificationService::class);
        $job->handle($walletService, $notificationService);

        // Le wallet ne doit pas être crédité (cache lock = doublon ignoré)
        $this->wallet->refresh();
        $this->assertEquals(0, $this->wallet->available_balance);

        // La transaction reste en pending
        $this->assertEquals('pending', $pending->fresh()->status);
    }

    /**
     * Le Job traite correctement un dépôt approuvé :
     * - Crédite le wallet
     * - Passe la transaction en completed
     * - Enregistre le feda_reference
     */
    public function test_job_processes_deposit_correctly(): void
    {
        $fedaId = 'FEDA-REAL-001';

        $pending = Transaction::create([
            'user_id'        => $this->user->id,
            'wallet_id'      => $this->wallet->id,
            'type'           => 'deposit',
            'amount'         => 25_000,
            'status'         => 'pending',
            'payment_method' => 'fedapay',
            'reference_id'   => 'DEP-REAL001',
        ]);

        FedaTransaction::create([
            'user_id'        => $this->user->id,
            'transaction_id' => $pending->id,
            'feda_id'        => $fedaId,
            'amount'         => 25_000,
            'status'         => 'pending',
            'raw_payload'    => [],
        ]);

        $job = new ProcessFedaPayWebhook('transaction.approved', [
            'entity' => [
                'id'              => $fedaId,
                'amount'          => 25_000,
                'custom_metadata' => ['transaction_id' => $pending->id],
            ],
        ]);

        $walletService       = app(WalletService::class);
        $notificationService = app(\App\Services\NotificationService::class);
        $job->handle($walletService, $notificationService);

        // Wallet crédité
        $this->wallet->refresh();
        $this->assertEquals(25_000, $this->wallet->available_balance);

        // Transaction complétée avec le feda_reference
        $processed = $pending->fresh();
        $this->assertEquals('completed',  $processed->status);
        $this->assertEquals($fedaId, $processed->feda_reference);
    }
}
