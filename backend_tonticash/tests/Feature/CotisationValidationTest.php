<?php

namespace Tests\Feature;

use App\Models\User;
use App\Models\Plan;
use App\Services\CotisationService;
use App\Services\WalletService;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;

/**
 * Tests d'intégration pour CotisationService::validateCreation().
 * Vérifie les règles métier : montants, durées, limite de plans actifs.
 */
class CotisationValidationTest extends TestCase
{
    use RefreshDatabase;

    private CotisationService $service;
    private User $user;

    protected function setUp(): void
    {
        parent::setUp();
        $this->service = app(CotisationService::class);
        $this->user = User::create([
            'name'      => 'Test Cotisation',
            'email'     => 'cotisation@zandapay.test',
            'phone'     => '+22901000010',
            'password'  => bcrypt('password'),
            'role'      => 'user',
            'is_active' => true,
        ]);
    }

    // ─────────────────────────────────────────
    // CAS VALIDES
    // ─────────────────────────────────────────

    public function test_valid_daily_plan_passes_validation(): void
    {
        $data = $this->dailyData();
        $result = $this->service->validateCreation($data, $this->user->id);
        $this->assertIsArray($result);
    }

    public function test_valid_weekly_plan_passes_validation(): void
    {
        $data = [
            'frequency'           => 'weekly',
            'contribution_amount' => 10000, // dans [5000, 500000]
            'start_date'          => Carbon::now()->toDateString(),
            'withdrawal_date'     => Carbon::now()->addWeeks(4)->toDateString(), // min 4 semaines
        ];
        $result = $this->service->validateCreation($data, $this->user->id);
        $this->assertIsArray($result);
    }

    public function test_valid_monthly_plan_passes_validation(): void
    {
        $data = [
            'frequency'           => 'monthly',
            'contribution_amount' => 50000, // dans [10000, 1000000]
            'start_date'          => Carbon::now()->toDateString(),
            'withdrawal_date'     => Carbon::now()->addMonths(3)->toDateString(), // min 3 mois
        ];
        $result = $this->service->validateCreation($data, $this->user->id);
        $this->assertIsArray($result);
    }

    // ─────────────────────────────────────────
    // MONTANT HORS LIMITES — QUOTIDIEN
    // ─────────────────────────────────────────

    public function test_daily_amount_below_500_throws(): void
    {
        $this->expectException(ValidationException::class);

        $this->service->validateCreation(
            $this->dailyData(['contribution_amount' => 499]),
            $this->user->id
        );
    }

    public function test_daily_amount_at_499_throws(): void
    {
        $this->expectException(ValidationException::class);

        $this->service->validateCreation(
            $this->dailyData(['contribution_amount' => 499]),
            $this->user->id
        );
    }

    public function test_daily_amount_at_500_passes(): void
    {
        $result = $this->service->validateCreation(
            $this->dailyData(['contribution_amount' => 500]),
            $this->user->id
        );
        $this->assertIsArray($result);
    }

    public function test_daily_amount_above_50000_throws(): void
    {
        $this->expectException(ValidationException::class);

        $this->service->validateCreation(
            $this->dailyData(['contribution_amount' => 50001]),
            $this->user->id
        );
    }

    public function test_daily_amount_at_50000_passes(): void
    {
        $result = $this->service->validateCreation(
            $this->dailyData(['contribution_amount' => 50000]),
            $this->user->id
        );
        $this->assertIsArray($result);
    }

    // ─────────────────────────────────────────
    // MONTANT HORS LIMITES — HEBDOMADAIRE
    // ─────────────────────────────────────────

    public function test_weekly_amount_below_5000_throws(): void
    {
        $this->expectException(ValidationException::class);

        $this->service->validateCreation([
            'frequency'           => 'weekly',
            'contribution_amount' => 4999,
            'start_date'          => Carbon::now()->toDateString(),
            'withdrawal_date'     => Carbon::now()->addWeeks(4)->toDateString(),
        ], $this->user->id);
    }

    public function test_weekly_amount_above_500000_throws(): void
    {
        $this->expectException(ValidationException::class);

        $this->service->validateCreation([
            'frequency'           => 'weekly',
            'contribution_amount' => 500001,
            'start_date'          => Carbon::now()->toDateString(),
            'withdrawal_date'     => Carbon::now()->addWeeks(4)->toDateString(),
        ], $this->user->id);
    }

    // ─────────────────────────────────────────
    // DURÉE HORS LIMITES — QUOTIDIEN
    // ─────────────────────────────────────────

    public function test_daily_duration_below_14_days_throws(): void
    {
        $this->expectException(ValidationException::class);

        $this->service->validateCreation(
            $this->dailyData(['withdrawal_date' => Carbon::now()->addDays(13)->toDateString()]),
            $this->user->id
        );
    }

    public function test_daily_duration_at_14_days_passes(): void
    {
        $result = $this->service->validateCreation(
            $this->dailyData(['withdrawal_date' => Carbon::now()->addDays(14)->toDateString()]),
            $this->user->id
        );
        $this->assertIsArray($result);
    }

    public function test_daily_duration_above_365_days_throws(): void
    {
        $this->expectException(ValidationException::class);

        $this->service->validateCreation(
            $this->dailyData(['withdrawal_date' => Carbon::now()->addDays(366)->toDateString()]),
            $this->user->id
        );
    }

    // ─────────────────────────────────────────
    // DURÉE HORS LIMITES — HEBDOMADAIRE
    // ─────────────────────────────────────────

    public function test_weekly_duration_below_4_weeks_throws(): void
    {
        $this->expectException(ValidationException::class);

        $this->service->validateCreation([
            'frequency'           => 'weekly',
            'contribution_amount' => 10000,
            'start_date'          => Carbon::now()->toDateString(),
            'withdrawal_date'     => Carbon::now()->addWeeks(3)->toDateString(), // 3 < min 4
        ], $this->user->id);
    }

    public function test_weekly_duration_above_52_weeks_throws(): void
    {
        $this->expectException(ValidationException::class);

        $this->service->validateCreation([
            'frequency'           => 'weekly',
            'contribution_amount' => 10000,
            'start_date'          => Carbon::now()->toDateString(),
            'withdrawal_date'     => Carbon::now()->addWeeks(53)->toDateString(), // 53 > max 52
        ], $this->user->id);
    }

    // ─────────────────────────────────────────
    // LIMITE DE PLANS ACTIFS
    // ─────────────────────────────────────────

    public function test_exceeding_max_active_plans_throws(): void
    {
        // Créer 3 plans actifs individuels (= la limite)
        $this->createIndividualPlans(CotisationService::MAX_ACTIVE_COTISATIONS, 'active');

        $this->expectException(ValidationException::class);

        $this->service->validateCreation($this->dailyData(), $this->user->id);
    }

    public function test_pending_plan_counts_toward_active_limit(): void
    {
        // 2 active + 1 pending = 3 = limite atteinte
        $this->createIndividualPlans(2, 'active');
        $this->createIndividualPlans(1, 'pending');

        $this->expectException(ValidationException::class);

        $this->service->validateCreation($this->dailyData(), $this->user->id);
    }

    public function test_frozen_plan_counts_toward_active_limit(): void
    {
        // 2 active + 1 frozen = 3 = limite atteinte
        $this->createIndividualPlans(2, 'active');
        $this->createIndividualPlans(1, 'frozen');

        $this->expectException(ValidationException::class);

        $this->service->validateCreation($this->dailyData(), $this->user->id);
    }

    public function test_completed_plan_does_not_count_toward_limit(): void
    {
        // 2 actifs + 1 complété = 2 actifs seulement → pas de blocage
        $this->createIndividualPlans(2, 'active');
        $this->createIndividualPlans(1, 'completed');

        $result = $this->service->validateCreation($this->dailyData(), $this->user->id);
        $this->assertIsArray($result);
    }

    public function test_group_plan_does_not_count_toward_individual_limit(): void
    {
        // 2 individuels actifs + 1 groupe actif = seulement 2 individuels → ok
        $this->createIndividualPlans(2, 'active');
        $this->createGroupPlan('active');

        $result = $this->service->validateCreation($this->dailyData(), $this->user->id);
        $this->assertIsArray($result);
    }

    public function test_below_max_active_plans_passes(): void
    {
        // 2 sur 3 → peut encore créer
        $this->createIndividualPlans(CotisationService::MAX_ACTIVE_COTISATIONS - 1, 'active');

        $result = $this->service->validateCreation($this->dailyData(), $this->user->id);
        $this->assertIsArray($result);
    }

    // ─────────────────────────────────────────
    // HELPERS
    // ─────────────────────────────────────────

    private function dailyData(array $overrides = []): array
    {
        return array_merge([
            'frequency'           => 'daily',
            'contribution_amount' => 5000,
            'start_date'          => Carbon::now()->toDateString(),
            'withdrawal_date'     => Carbon::now()->addDays(14)->toDateString(),
            'name'                => 'Plan test quotidien',
            'weekend_mode'        => '7j7',
        ], $overrides);
    }

    private function createIndividualPlans(int $count, string $status): void
    {
        for ($i = 0; $i < $count; $i++) {
            Plan::create([
                'user_id'             => $this->user->id,
                'name'                => "Plan test #{$i}",
                'type'                => 'individual',
                'status'              => $status,
                'frequency'           => 'daily',
                'contribution_amount' => 5000,
                'target_amount'       => 70000,
                'current_amount'      => 0,
                'withdrawal_date'     => Carbon::now()->addDays(14)->toDateString(),
            ]);
        }
    }

    private function createGroupPlan(string $status): void
    {
        Plan::create([
            'user_id'             => $this->user->id,
            'name'                => 'Tontine test',
            'type'                => 'group',
            'status'              => $status,
            'frequency'           => 'weekly',
            'contribution_amount' => 10000,
            'target_amount'       => 0,
            'current_amount'      => 0,
            'withdrawal_date'     => Carbon::now()->addWeeks(10)->toDateString(),
        ]);
    }
}
