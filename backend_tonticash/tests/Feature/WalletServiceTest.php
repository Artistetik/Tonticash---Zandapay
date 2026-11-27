<?php

namespace Tests\Feature;

use App\Models\User;
use App\Models\Wallet;
use App\Models\Transaction;
use App\Services\WalletService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Tests d'intégration pour WalletService.
 * Vérifie la cohérence des soldes et la traçabilité des transactions.
 */
class WalletServiceTest extends TestCase
{
    use RefreshDatabase;

    private WalletService $service;
    private User $user;

    protected function setUp(): void
    {
        parent::setUp();
        // Désactiver les FK en SQLite (les tests utilisent des plan_id fictifs)
        if (DB::getDriverName() === 'sqlite') {
            DB::statement('PRAGMA foreign_keys = OFF');
        }
        $this->service = app(WalletService::class);
        $this->user = User::create([
            'name'      => 'Test User',
            'email'     => 'test@zandapay.test',
            'phone'     => '+22901000001',
            'password'  => bcrypt('password'),
            'role'      => 'user',
            'is_active' => true,
        ]);
        // Créer le wallet explicitement (évite dépendance au trigger/observer)
        Wallet::create([
            'user_id'           => $this->user->id,
            'available_balance' => 0,
            'locked_balance'    => 0,
        ]);
    }

    // ─────────────────────────────────────────
    // CREDIT
    // ─────────────────────────────────────────

    public function test_credit_increments_available_balance(): void
    {
        $this->service->credit($this->user, 10000, 'FEDA-TEST-001');

        $wallet = Wallet::where('user_id', $this->user->id)->first();
        $this->assertEquals(10000, $wallet->available_balance);
        $this->assertEquals(0, $wallet->locked_balance);
    }

    public function test_credit_creates_completed_deposit_transaction(): void
    {
        $tx = $this->service->credit($this->user, 5000, 'FEDA-TEST-002', 'Dépôt test');

        $this->assertEquals('deposit', $tx->type);
        $this->assertEquals('completed', $tx->status);
        $this->assertEquals(5000, $tx->amount);
        $this->assertEquals(0, $tx->balance_before);
        $this->assertEquals(5000, $tx->balance_after);
    }

    public function test_credit_cumulates_multiple_deposits(): void
    {
        $this->service->credit($this->user, 5000, 'FEDA-001');
        $this->service->credit($this->user, 3000, 'FEDA-002');
        $this->service->credit($this->user, 2000, 'FEDA-003');

        $wallet = Wallet::where('user_id', $this->user->id)->first();
        $this->assertEquals(10000, $wallet->available_balance);
    }

    public function test_credit_tracks_balance_before_correctly(): void
    {
        $this->service->credit($this->user, 5000, 'FEDA-001');
        $tx2 = $this->service->credit($this->user, 3000, 'FEDA-002');

        $this->assertEquals(5000, $tx2->balance_before);
        $this->assertEquals(8000, $tx2->balance_after);
    }

    // ─────────────────────────────────────────
    // LOCK
    // ─────────────────────────────────────────

    public function test_lock_moves_available_to_locked(): void
    {
        $this->service->credit($this->user, 20000, 'FEDA-001');
        $this->service->lock($this->user, 1, 7000);

        $wallet = Wallet::where('user_id', $this->user->id)->first();
        $this->assertEquals(13000, $wallet->available_balance);
        $this->assertEquals(7000, $wallet->locked_balance);
    }

    public function test_lock_creates_lock_transaction(): void
    {
        $this->service->credit($this->user, 20000, 'FEDA-001');
        $tx = $this->service->lock($this->user, 42, 5000, 'Contribution plan');

        $this->assertEquals('lock', $tx->type);
        $this->assertEquals('completed', $tx->status);
        $this->assertEquals(5000, $tx->amount);
        $this->assertEquals(42, $tx->plan_id);
    }

    public function test_lock_throws_exception_when_balance_insufficient(): void
    {
        $this->service->credit($this->user, 1000, 'FEDA-001');

        $this->expectException(\Exception::class);
        $this->expectExceptionMessageMatches('/insuffisant/i');

        $this->service->lock($this->user, 1, 5000);
    }

    public function test_lock_rejects_exactly_insufficient_amount(): void
    {
        $this->service->credit($this->user, 4999, 'FEDA-001');

        $this->expectException(\Exception::class);

        $this->service->lock($this->user, 1, 5000); // 4999 < 5000
    }

    public function test_lock_accepts_exact_balance(): void
    {
        $this->service->credit($this->user, 5000, 'FEDA-001');

        $tx = $this->service->lock($this->user, 1, 5000);

        $wallet = Wallet::where('user_id', $this->user->id)->first();
        $this->assertEquals(0, $wallet->available_balance);
        $this->assertEquals(5000, $wallet->locked_balance);
        $this->assertNotNull($tx);
    }

    // ─────────────────────────────────────────
    // RELEASE
    // ─────────────────────────────────────────

    public function test_release_moves_locked_to_available(): void
    {
        $this->service->credit($this->user, 10000, 'FEDA-001');
        $this->service->lock($this->user, 1, 7000);
        $this->service->release($this->user, 1, 7000, 'Plan terminé');

        $wallet = Wallet::where('user_id', $this->user->id)->first();
        $this->assertEquals(10000, $wallet->available_balance);
        $this->assertEquals(0, $wallet->locked_balance);
    }

    public function test_release_creates_release_transaction(): void
    {
        $this->service->credit($this->user, 10000, 'FEDA-001');
        $this->service->lock($this->user, 7, 4000);
        $tx = $this->service->release($this->user, 7, 4000, 'Fin plan');

        $this->assertEquals('release', $tx->type);
        $this->assertEquals('completed', $tx->status);
        $this->assertEquals(4000, $tx->amount);
    }

    public function test_release_throws_when_locked_balance_insufficient(): void
    {
        $this->service->credit($this->user, 10000, 'FEDA-001');
        $this->service->lock($this->user, 1, 2000);

        $this->expectException(\Exception::class);
        $this->expectExceptionMessageMatches('/insuffisant/i');

        $this->service->release($this->user, 1, 5000); // Verrouillé = 2000, demande 5000
    }

    // ─────────────────────────────────────────
    // RETRAIT
    // ─────────────────────────────────────────

    public function test_initiate_withdrawal_debits_available_balance(): void
    {
        $this->service->credit($this->user, 15000, 'FEDA-001');
        $this->service->initiateWithdrawal($this->user, 10000, 'mobile_money', '+22901000000');

        $wallet = Wallet::where('user_id', $this->user->id)->first();
        $this->assertEquals(5000, $wallet->available_balance);
    }

    public function test_initiate_withdrawal_creates_pending_transaction(): void
    {
        $this->service->credit($this->user, 15000, 'FEDA-001');
        $tx = $this->service->initiateWithdrawal($this->user, 8000, 'mobile_money', '+229');

        $this->assertEquals('withdrawal', $tx->type);
        $this->assertEquals('pending', $tx->status); // En attente confirmation FedaPay
        $this->assertEquals(8000, $tx->amount);
    }

    public function test_initiate_withdrawal_throws_when_insufficient_balance(): void
    {
        $this->service->credit($this->user, 1000, 'FEDA-001');

        $this->expectException(\Exception::class);

        $this->service->initiateWithdrawal($this->user, 5000, 'mobile_money', '+229');
    }

    // ─────────────────────────────────────────
    // REMBOURSEMENT RETRAIT ÉCHOUÉ
    // ─────────────────────────────────────────

    public function test_refund_failed_withdrawal_restores_available_balance(): void
    {
        $this->service->credit($this->user, 10000, 'FEDA-001');
        $withdrawal = $this->service->initiateWithdrawal($this->user, 6000, 'mobile_money', '+229');

        $wallet = Wallet::where('user_id', $this->user->id)->first();
        $this->assertEquals(4000, $wallet->available_balance); // Avant remboursement

        $this->service->refundFailedWithdrawal($withdrawal);

        $wallet->refresh();
        $this->assertEquals(10000, $wallet->available_balance); // Remboursé
    }

    public function test_refund_marks_withdrawal_as_failed(): void
    {
        $this->service->credit($this->user, 10000, 'FEDA-001');
        $withdrawal = $this->service->initiateWithdrawal($this->user, 6000, 'mobile_money', '+229');

        $this->service->refundFailedWithdrawal($withdrawal);

        $this->assertEquals('failed', $withdrawal->fresh()->status);
    }

    // ─────────────────────────────────────────
    // RÉSUMÉ
    // ─────────────────────────────────────────

    public function test_get_summary_returns_correct_balances(): void
    {
        $this->service->credit($this->user, 20000, 'FEDA-001');
        $this->service->lock($this->user, 1, 8000);

        $summary = $this->service->getSummary($this->user);

        $this->assertEquals(12000, $summary['available_balance']);
        $this->assertEquals(8000, $summary['locked_balance']);
        $this->assertEquals(20000, $summary['total_balance']);
    }

    public function test_get_summary_creates_wallet_if_missing(): void
    {
        // Créer un utilisateur sans wallet
        $newUser = User::create([
            'name'      => 'No Wallet User',
            'email'     => 'nowallet@test.com',
            'phone'     => '+22901000002',
            'password'  => bcrypt('password'),
            'role'      => 'user',
            'is_active' => true,
        ]);

        $summary = $this->service->getSummary($newUser);

        $this->assertEquals(0, $summary['available_balance']);
        $this->assertEquals(0, $summary['locked_balance']);
        $this->assertEquals(0, $summary['total_balance']);
    }
}
