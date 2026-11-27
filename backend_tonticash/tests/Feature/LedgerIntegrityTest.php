<?php

namespace Tests\Feature;

use App\Models\LedgerEntry;
use App\Models\User;
use App\Models\Wallet;
use App\Services\LedgerService;
use App\Services\WalletService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * LedgerIntegrityTest — Vérifie l'invariant comptable en partie double.
 *
 * Invariant : SUM(tous les débits) = SUM(tous les crédits) à tout instant.
 */
class LedgerIntegrityTest extends TestCase
{
    use RefreshDatabase;

    private WalletService $walletService;
    private LedgerService $ledgerService;
    private User          $user;

    protected function setUp(): void
    {
        parent::setUp();

        if (DB::getDriverName() === 'sqlite') {
            DB::statement('PRAGMA foreign_keys = OFF');
        }

        $this->walletService = app(WalletService::class);
        $this->ledgerService = app(LedgerService::class);

        $this->user = User::create([
            'name'      => 'Ledger User',
            'email'     => 'ledger@zandapay.test',
            'phone'     => '+22901000099',
            'password'  => bcrypt('password'),
            'role'      => 'user',
            'is_active' => true,
        ]);

        Wallet::create([
            'user_id'           => $this->user->id,
            'available_balance' => 0,
            'locked_balance'    => 0,
        ]);
    }

    /**
     * Un crédit (dépôt confirmé) génère exactement 2 entrées : 1 débit + 1 crédit.
     * Comptes : platform_transit (débit) → user_available (crédit).
     */
    public function test_credit_creates_two_balanced_ledger_entries(): void
    {
        $this->walletService->credit($this->user, 10_000, 'FEDA-TEST-001', 'Dépôt test');

        $entries = LedgerEntry::all();

        $this->assertCount(2, $entries);

        $debit  = $entries->firstWhere('entry_type', 'debit');
        $credit = $entries->firstWhere('entry_type', 'credit');

        $this->assertNotNull($debit);
        $this->assertNotNull($credit);
        $this->assertEquals(LedgerEntry::ACCOUNT_PLATFORM_TRANSIT, $debit->account_type);
        $this->assertEquals(LedgerEntry::ACCOUNT_USER_AVAILABLE,   $credit->account_type);
        $this->assertEquals(10_000, $debit->amount);
        $this->assertEquals(10_000, $credit->amount);

        // Invariant global
        $integrity = $this->ledgerService->verifyGlobalIntegrity();
        $this->assertTrue($integrity['balanced']);
        $this->assertEquals(0, $integrity['delta']);
    }

    /**
     * Un lock (alimentation plan) déplace les fonds user_available → user_locked.
     */
    public function test_lock_moves_from_available_to_locked_in_ledger(): void
    {
        // Pré-créditer le wallet
        $this->walletService->credit($this->user, 20_000, 'FEDA-TEST-002', 'Dépôt initial');

        $maxIdBefore = (int) LedgerEntry::max('id');

        // Alimentation plan (plan_id fictif = 999)
        $this->walletService->lock($this->user, 999, 5_000, 'Contribution plan test');

        $newEntries = LedgerEntry::where('id', '>', $maxIdBefore)->get();
        $this->assertCount(2, $newEntries);

        $debit  = $newEntries->firstWhere('entry_type', 'debit');
        $credit = $newEntries->firstWhere('entry_type', 'credit');

        $this->assertEquals(LedgerEntry::ACCOUNT_USER_AVAILABLE, $debit->account_type);
        $this->assertEquals(LedgerEntry::ACCOUNT_USER_LOCKED,    $credit->account_type);
        $this->assertEquals(5_000, $debit->amount);
        $this->assertEquals(5_000, $credit->amount);

        // L'invariant global doit toujours être respecté
        $integrity = $this->ledgerService->verifyGlobalIntegrity();
        $this->assertTrue($integrity['balanced']);
    }

    /**
     * Un retrait déplace les fonds user_available → platform_transit dans le ledger.
     */
    public function test_withdrawal_debits_user_available_in_ledger(): void
    {
        // Pré-créditer le wallet
        $this->walletService->credit($this->user, 50_000, 'FEDA-TEST-003', 'Dépôt pour retrait');

        $maxIdBefore = (int) LedgerEntry::max('id');

        // Retrait (mode test : appel FedaPay ignoré)
        $this->walletService->initiateWithdrawal($this->user, 15_000, 'mtn', '+22997000001');

        $newEntries = LedgerEntry::where('id', '>', $maxIdBefore)->get();
        $this->assertCount(2, $newEntries);

        $debit  = $newEntries->firstWhere('entry_type', 'debit');
        $credit = $newEntries->firstWhere('entry_type', 'credit');

        $this->assertEquals(LedgerEntry::ACCOUNT_USER_AVAILABLE,   $debit->account_type);
        $this->assertEquals(LedgerEntry::ACCOUNT_PLATFORM_TRANSIT, $credit->account_type);
        $this->assertEquals(15_000, $debit->amount);
        $this->assertEquals(15_000, $credit->amount);

        $integrity = $this->ledgerService->verifyGlobalIntegrity();
        $this->assertTrue($integrity['balanced']);
    }

    /**
     * Cycle complet : crédit → lock → release → retrait.
     * À chaque étape SUM(débits) = SUM(crédits).
     */
    public function test_global_integrity_sum_is_zero_after_full_cycle(): void
    {
        // 1. Dépôt
        $this->walletService->credit($this->user, 100_000, 'FEDA-FULL-001', 'Dépôt cycle');
        $this->assertTrue($this->ledgerService->verifyGlobalIntegrity()['balanced']);

        // 2. Lock
        $this->walletService->lock($this->user, 1, 30_000, 'Lock plan');
        $this->assertTrue($this->ledgerService->verifyGlobalIntegrity()['balanced']);

        // 3. Release
        $this->walletService->release($this->user, 1, 30_000, 'Release plan terminé');
        $this->assertTrue($this->ledgerService->verifyGlobalIntegrity()['balanced']);

        // 4. Retrait (mode test)
        $this->walletService->initiateWithdrawal($this->user, 50_000, 'mtn', '+22997000002');
        $this->assertTrue($this->ledgerService->verifyGlobalIntegrity()['balanced']);

        // Vérification finale : 4 opérations × 2 entrées = 8 lignes
        $this->assertEquals(8, LedgerEntry::count());

        $integrity = $this->ledgerService->verifyGlobalIntegrity();
        $this->assertEquals(0, $integrity['delta']);
    }
}
