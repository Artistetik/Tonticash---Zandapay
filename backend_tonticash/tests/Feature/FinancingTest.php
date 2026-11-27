<?php

namespace Tests\Feature;

use App\Models\MicroLoan;
use App\Models\User;
use App\Models\Wallet;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class FinancingTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Mail::fake();
        // SQLite : désactive les FK pour les tests
        $this->app['db']->statement('PRAGMA foreign_keys = OFF');
    }

    /** Crée un utilisateur avec un wallet et un credit_score donné. */
    private function makeUser(int $creditScore = 650, int $walletBalance = 50_000): User
    {
        $user = User::factory()->create([
            'credit_score'           => $creditScore,
            'credit_unlock_notified' => false,
            'is_active'              => true,
        ]);

        Wallet::create([
            'user_id'           => $user->id,
            'available_balance' => $walletBalance,
            'locked_balance'    => 0,
        ]);

        return $user;
    }

    // ── Test 1 : Éligibilité retournée pour un utilisateur avec bon score ─────

    public function test_eligibility_returned_for_eligible_user(): void
    {
        $user = $this->makeUser(creditScore: 650);

        // Simule 6 mois d'épargne pour que le plafond soit > 0
        \App\Models\Transaction::create([
            'user_id'        => $user->id,
            'type'           => 'lock',
            'amount'         => 60_000,
            'status'         => 'completed',
            'payment_method' => 'wallet',
            'reference_id'   => 'TEST-ELIG-001',
            'created_at'     => now()->subMonths(1),
        ]);

        $response = $this->actingAs($user)->getJson('/api/financing/eligibility');

        $response->assertOk()
                 ->assertJsonPath('data.eligible', true)
                 ->assertJsonPath('data.credit_tier', 'Platine')
                 ->assertJsonPath('data.monthly_rate', 2);
    }

    // ── Test 2 : Score insuffisant → non éligible ─────────────────────────────

    public function test_ineligible_if_score_below_600(): void
    {
        $user = $this->makeUser(creditScore: 450);

        $response = $this->actingAs($user)->getJson('/api/financing/eligibility');

        $response->assertOk()
                 ->assertJsonPath('data.eligible', false);
    }

    // ── Test 3 : Simulation retourne le bon tableau ───────────────────────────

    public function test_simulate_returns_correct_schedule(): void
    {
        $user = $this->makeUser(creditScore: 700);

        $response = $this->actingAs($user)->postJson('/api/financing/simulate', [
            'amount'          => 30_000,
            'duration_months' => 3,
            'monthly_rate'    => 2.0,
        ]);

        $response->assertOk()
                 ->assertJsonCount(3, 'data.schedule')
                 ->assertJsonPath('data.amount', 30_000);

        // Total remboursé > montant emprunté (il y a des intérêts)
        $this->assertGreaterThan(30_000, $response->json('data.total_to_repay'));
    }

    // ── Test 4 : Demande de prêt accordée + wallet crédité ───────────────────

    public function test_apply_credits_wallet_and_creates_loan(): void
    {
        $user = $this->makeUser(creditScore: 650, walletBalance: 10_000);

        // Ajoute des transactions lock pour simuler l'épargne des 6 mois
        \App\Models\Transaction::create([
            'user_id'        => $user->id,
            'type'           => 'lock',
            'amount'         => 100_000,
            'status'         => 'completed',
            'payment_method' => 'wallet',
            'reference_id'   => 'TEST-LOCK-001',
            'created_at'     => now()->subMonths(2),
        ]);

        $response = $this->actingAs($user)->postJson('/api/financing/apply', [
            'amount'          => 20_000,
            'duration_months' => 2,
        ]);

        $response->assertCreated()
                 ->assertJsonPath('success', true);

        // Wallet crédité
        $this->assertDatabaseHas('wallets', [
            'user_id'           => $user->id,
            'available_balance' => 30_000, // 10 000 + 20 000
        ]);

        // Prêt en base
        $this->assertDatabaseHas('micro_loans', [
            'user_id' => $user->id,
            'amount'  => 20_000,
            'status'  => 'active',
        ]);

        // Mensualités créées
        $this->assertDatabaseCount('loan_repayments', 2);
    }

    // ── Test 5 : Impossible de créer 2 prêts en même temps ───────────────────

    public function test_cannot_apply_with_active_loan(): void
    {
        $user = $this->makeUser(creditScore: 700);

        MicroLoan::create([
            'user_id'         => $user->id,
            'amount'          => 15_000,
            'duration_months' => 2,
            'monthly_rate'    => 2.0,
            'monthly_payment' => 7_650,
            'total_to_repay'  => 15_300,
            'status'          => 'active',
        ]);

        $response = $this->actingAs($user)->postJson('/api/financing/apply', [
            'amount'          => 10_000,
            'duration_months' => 1,
        ]);

        $response->assertStatus(422);
    }

    // ── Test 6 : Remboursement débitě du wallet ───────────────────────────────

    public function test_repay_debits_wallet_and_marks_paid(): void
    {
        $user = $this->makeUser(creditScore: 700, walletBalance: 50_000);

        $loan = MicroLoan::create([
            'user_id'         => $user->id,
            'amount'          => 20_000,
            'duration_months' => 2,
            'monthly_rate'    => 2.0,
            'monthly_payment' => 10_200,
            'total_to_repay'  => 20_400,
            'status'          => 'active',
        ]);

        $repayment = \App\Models\LoanRepayment::create([
            'loan_id'            => $loan->id,
            'user_id'            => $user->id,
            'installment_number' => 1,
            'amount_due'         => 10_200,
            'due_date'           => now()->addDays(15)->toDateString(),
            'status'             => 'pending',
        ]);

        $response = $this->actingAs($user)->postJson("/api/financing/repay/{$repayment->id}");

        $response->assertOk()->assertJsonPath('success', true);

        $this->assertDatabaseHas('loan_repayments', [
            'id'     => $repayment->id,
            'status' => 'paid',
        ]);

        $this->assertDatabaseHas('wallets', [
            'user_id'           => $user->id,
            'available_balance' => 39_800, // 50 000 - 10 200
        ]);
    }
}
