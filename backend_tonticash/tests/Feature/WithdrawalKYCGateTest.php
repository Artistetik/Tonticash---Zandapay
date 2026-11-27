<?php

namespace Tests\Feature;

use App\Models\User;
use App\Models\Wallet;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/**
 * Vérifie que le gate KYC bloque correctement les retraits
 * selon le statut de vérification de l'utilisateur.
 */
class WithdrawalKYCGateTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        // SQLite en test ne supporte pas les FK sur certains inserts — on désactive
        if (DB::getDriverName() === 'sqlite') {
            DB::statement('PRAGMA foreign_keys = OFF');
        }
    }

    private function createUserWithKyc(?string $kycStatus): User
    {
        $user = User::create([
            'name'       => 'Test KYC User',
            'email'      => 'kyc-gate@zandapay.test',
            'phone'      => '+22900000099',
            'password'   => bcrypt('password'),
            'role'       => 'user',
            'is_active'  => true,
            'kyc_status' => $kycStatus,
        ]);

        Wallet::create([
            'user_id'           => $user->id,
            'available_balance' => 200000,
            'locked_balance'    => 0,
        ]);

        return $user;
    }

    private function withdrawPayload(): array
    {
        return [
            'amount'         => 5000,
            'payment_method' => 'mtn',
            'phone_number'   => '0700000099',
        ];
    }

    // ─────────────────────────────────────────
    // Statuts bloqués → HTTP 403 kyc_required
    // ─────────────────────────────────────────

    public function test_user_without_kyc_cannot_withdraw(): void
    {
        $user = $this->createUserWithKyc(null);

        $this->actingAs($user)
            ->postJson('/api/transactions/withdraw', $this->withdrawPayload())
            ->assertStatus(403)
            ->assertJsonFragment(['kyc_required' => true]);
    }

    public function test_user_with_pending_kyc_cannot_withdraw(): void
    {
        $user = $this->createUserWithKyc('pending');

        $this->actingAs($user)
            ->postJson('/api/transactions/withdraw', $this->withdrawPayload())
            ->assertStatus(403)
            ->assertJsonFragment(['kyc_required' => true]);
    }

    public function test_user_with_in_review_kyc_cannot_withdraw(): void
    {
        $user = $this->createUserWithKyc('in_review');

        $this->actingAs($user)
            ->postJson('/api/transactions/withdraw', $this->withdrawPayload())
            ->assertStatus(403)
            ->assertJsonFragment(['kyc_required' => true]);
    }

    public function test_user_with_rejected_kyc_cannot_withdraw(): void
    {
        $user = $this->createUserWithKyc('rejected');

        $this->actingAs($user)
            ->postJson('/api/transactions/withdraw', $this->withdrawPayload())
            ->assertStatus(403)
            ->assertJsonFragment(['kyc_required' => true]);
    }

    // ─────────────────────────────────────────
    // Statut approuvé → gate passé (pas de 403 kyc_required)
    // ─────────────────────────────────────────

    public function test_user_with_approved_kyc_passes_the_kyc_gate(): void
    {
        $user = $this->createUserWithKyc('approved');

        $response = $this->actingAs($user)
            ->postJson('/api/transactions/withdraw', $this->withdrawPayload());

        // Le gate KYC est passé — peu importe l'erreur suivante (FedaPay, plan, etc.)
        // l'essentiel est qu'on ne reçoit pas un 403 avec kyc_required
        $this->assertNotEquals(403, $response->status());
        $response->assertJsonMissing(['kyc_required' => true]);
    }
}
