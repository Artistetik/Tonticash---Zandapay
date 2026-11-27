<?php

namespace Tests\Feature;

use App\Models\User;
use App\Models\Wallet;
use App\Services\FraudDetectionService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * FraudDetectionTest — Vérifie les 4 règles anti-fraude.
 */
class FraudDetectionTest extends TestCase
{
    use RefreshDatabase;

    private FraudDetectionService $fraud;
    private User                  $user;

    protected function setUp(): void
    {
        parent::setUp();

        if (DB::getDriverName() === 'sqlite') {
            DB::statement('PRAGMA foreign_keys = OFF');
        }

        $this->fraud = app(FraudDetectionService::class);

        $this->user = User::create([
            'name'       => 'Fraud Test User',
            'email'      => 'fraud@zandapay.test',
            'phone'      => '+22901000088',
            'password'   => bcrypt('password'),
            'role'       => 'user',
            'is_active'  => true,
            'kyc_status' => 'pending',
        ]);

        Wallet::create([
            'user_id'           => $this->user->id,
            'available_balance' => 500_000,
            'locked_balance'    => 0,
        ]);
    }

    /**
     * Règle 1 — Velocity : plus de 3 dépôts échoués en 1 heure bloque le suivant.
     */
    public function test_blocks_deposit_after_3_failed_attempts_in_1_hour(): void
    {
        // 3 échecs enregistrés
        $this->fraud->recordFailedDeposit($this->user);
        $this->fraud->recordFailedDeposit($this->user);
        $this->fraud->recordFailedDeposit($this->user);

        $result = $this->fraud->checkDeposit($this->user, 10_000);

        $this->assertTrue($result['blocked']);
        $this->assertNotEmpty($result['reason']);
    }

    /**
     * Règle 2 — KYC : utilisateur non vérifié ne peut pas dépasser 100 000 FCFA.
     */
    public function test_enforces_kyc_deposit_limit_for_unverified_user(): void
    {
        // KYC non approuvé — plafond 100 000 FCFA
        $result = $this->fraud->checkDeposit($this->user, 150_000);

        $this->assertTrue($result['blocked']);
        $this->assertStringContainsString('KYC', $result['reason']);

        // En dessous du plafond : doit passer
        $allowed = $this->fraud->checkDeposit($this->user, 80_000);
        $this->assertFalse($allowed['blocked']);
    }

    /**
     * Règle 2 — KYC : utilisateur non vérifié ne peut pas retirer plus de 50 000 FCFA.
     */
    public function test_enforces_kyc_withdrawal_limit_for_unverified_user(): void
    {
        // KYC non approuvé — plafond retrait 50 000 FCFA
        $result = $this->fraud->checkWithdrawal($this->user, 60_000, 500_000);

        $this->assertTrue($result['blocked']);
        $this->assertStringContainsString('KYC', $result['reason']);

        // En dessous du plafond : doit passer
        $allowed = $this->fraud->checkWithdrawal($this->user, 40_000, 500_000);
        $this->assertFalse($allowed['blocked']);
    }

    /**
     * Règle 3 — Retrait suspect : nouveau compte + retrait > 90 % du solde → under_review.
     */
    public function test_flags_suspicious_withdrawal_on_new_account(): void
    {
        // KYC approuvé pour que la Règle 2 ne bloque pas avant la Règle 3
        $this->user->update(['kyc_status' => 'approved']);

        // Le user vient d'être créé (< 7 jours)
        // Retrait > 90 % du solde disponible (500 000 FCFA)
        $result = $this->fraud->checkWithdrawal($this->user->fresh(), 480_000, 500_000);

        $this->assertFalse($result['blocked']); // Pas bloqué, mais sous surveillance
        $this->assertEquals('under_review', $result['flag']);
    }

    /**
     * Règle 4 — Suspension retraits : 3 retraits échoués en 24 h suspendent les retraits.
     */
    public function test_suspends_withdrawal_after_repeated_failures(): void
    {
        // Simuler 3 retraits échoués
        $this->fraud->recordFailedWithdrawal($this->user);
        $this->fraud->recordFailedWithdrawal($this->user);
        $this->fraud->recordFailedWithdrawal($this->user);

        $result = $this->fraud->checkWithdrawal($this->user, 10_000, 500_000);

        $this->assertTrue($result['blocked']);
        $this->assertEquals('withdrawal_suspended', $result['flag']);
    }
}
