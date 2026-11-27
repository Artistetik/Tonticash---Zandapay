<?php

namespace Tests\Feature;

use App\Models\Plan;
use App\Models\PlanMember;
use App\Models\TontineContribution;
use App\Models\TontineTurn;
use App\Models\User;
use App\Services\PenaltyService;
use App\Services\TontineService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

/**
 * Tests critiques pour la logique de pénalités Tontine V3 (Option C).
 *
 * Palier 2 (grace + 48h) : la caution couvre la cotisation + pénalité 10%
 * Palier 3 (palier2 + 24h) : pénalité 20% + payout_on_hold = true
 * Palier 4 (toutes les 24h) : escalade +5% jusqu'à plafond 50%
 */
class TontineV3PenaltyTest extends TestCase
{
    use RefreshDatabase;

    private PenaltyService $penaltyService;
    private TontineService $tontineService;
    private User $organizer;
    private static int $userCounter = 0;

    protected function setUp(): void
    {
        parent::setUp();
        Mail::fake(); // Bloque l'envoi réel d'emails
        if (DB::getDriverName() === 'sqlite') {
            DB::statement('PRAGMA foreign_keys = OFF');
        }
        $this->penaltyService = app(PenaltyService::class);
        $this->tontineService = app(TontineService::class);
        self::$userCounter = 0;

        $this->organizer = $this->makeUser('organizer');
    }

    // ─── Helpers ──────────────────────────────────────────────────────────────

    private function makeUser(string $tag): User
    {
        self::$userCounter++;
        $n = self::$userCounter;
        return User::create([
            'name'      => "User_{$tag}",
            'email'     => "u{$n}_{$tag}@zandapay.test",
            'phone'     => '+22900' . str_pad($n, 6, '0', STR_PAD_LEFT),
            'password'  => bcrypt('x'),
            'role'      => 'user',
            'is_active' => true,
        ]);
    }

    private function makePlan(array $extra = []): Plan
    {
        return Plan::create(array_merge([
            'user_id'              => $this->organizer->id,
            'name'                 => 'Tontine Test',
            'type'                 => 'group',
            'status'               => 'active',
            'contribution_amount'  => 10000,
            'frequency'            => 'weekly',
            'max_members'          => 10,
            'grace_period_hours'   => 24,
            'rotation_order_draft' => [],
        ], $extra));
    }

    private function makeMember(Plan $plan, User $user, array $extra = []): PlanMember
    {
        return PlanMember::create(array_merge([
            'plan_id'        => $plan->id,
            'user_id'        => $user->id,
            'phone'          => $user->phone,
            'status'         => 'active',
            'role'           => 'member',
            'number_of_hands'=> 1,
            'caution_status' => 'paid',
        ], $extra));
    }

    private function makeTurn(Plan $plan, User $receiver, array $extra = []): TontineTurn
    {
        return TontineTurn::create(array_merge([
            'plan_id'              => $plan->id,
            'turn_number'          => 1,
            'receiver_id'          => $receiver->id,
            'receiver_hand_number' => 1,
            'expected_amount'      => 20000,
            'collected_amount'     => 0,
            'scheduled_date'       => now()->subDays(3)->toDateString(),
            'status'               => 'collecting',
        ], $extra));
    }

    private function makeContribution(Plan $plan, TontineTurn $turn, PlanMember $member, array $extra = []): TontineContribution
    {
        return TontineContribution::create(array_merge([
            'plan_id'         => $plan->id,
            'turn_id'         => $turn->id,
            'member_id'       => $member->id,
            'user_id'         => $member->user_id,
            'expected_amount' => $plan->contribution_amount,
            'status'          => 'pending',
            'payment_method'  => 'wallet',
            'grace_deadline'  => now()->subHours(50), // En retard de 50h par défaut
        ], $extra));
    }

    // ─── Constantes ───────────────────────────────────────────────────────────

    public function test_constants_have_expected_values(): void
    {
        $this->assertSame(24,   PenaltyService::GRACE_HOURS);
        $this->assertSame(48,   PenaltyService::LATE_PENALTY_HOURS);
        $this->assertSame(24,   PenaltyService::EJECTION_GAP_HOURS);
        $this->assertSame(24,   PenaltyService::ESCALATION_GAP_HOURS);
        $this->assertEqualsWithDelta(0.10, PenaltyService::PENALTY_RATE,    0.001);
        $this->assertEqualsWithDelta(0.05, PenaltyService::ESCALATION_RATE, 0.001);
        $this->assertEqualsWithDelta(0.50, PenaltyService::MAX_PENALTY_RATE, 0.001);
    }

    public function test_tontineservice_constants_alias_penaltyservice(): void
    {
        $this->assertEquals(PenaltyService::GRACE_HOURS,        TontineService::GRACE_HOURS);
        $this->assertEquals(PenaltyService::LATE_PENALTY_HOURS, TontineService::LATE_PENALTY_HOURS);
        $this->assertEquals(PenaltyService::PENALTY_RATE,       TontineService::PENALTY_RATE);
        $this->assertEquals(PenaltyService::MAX_PENALTY_RATE,   TontineService::MAX_PENALTY_RATE);
    }

    // ─── Palier 2 — caution disponible ────────────────────────────────────────

    public function test_tier2_marks_contribution_completed_when_caution_available(): void
    {
        $bob     = $this->makeUser('bob');
        $charlie = $this->makeUser('charlie');

        $plan          = $this->makePlan();
        $aliceMember   = $this->makeMember($plan, $this->organizer);
        $bobMember     = $this->makeMember($plan, $bob,     ['caution_status' => 'paid']);
        $charlieMember = $this->makeMember($plan, $charlie, ['caution_status' => 'paid']);

        $turn = $this->makeTurn($plan, $this->organizer);

        // Bob est en retard depuis 50h → palier 2
        $bobContrib = $this->makeContribution($plan, $turn, $bobMember);
        // Charlie a encore 2h → pas en retard
        $this->makeContribution($plan, $turn, $charlieMember, ['grace_deadline' => now()->addHours(2)]);

        $this->penaltyService->handleLatePayer($plan, $turn, $bobContrib, $this->tontineService);

        $this->assertEquals('completed', $bobContrib->fresh()->status);
        $this->assertEquals('caution',   $bobContrib->fresh()->payment_method);
        $this->assertEquals('used',      $bobMember->fresh()->caution_status);
        $this->assertEqualsWithDelta(0.10, (float) $bobMember->fresh()->penalty_rate, 0.001);
        $this->assertNotNull($bobMember->fresh()->penalized_at);
        $this->assertNotNull($bobContrib->fresh()->penalty_applied_at);
    }

    public function test_tier2_increments_turn_collected_amount(): void
    {
        $bob     = $this->makeUser('bob2');
        $charlie = $this->makeUser('charlie2');

        $plan          = $this->makePlan();
        $aliceMember   = $this->makeMember($plan, $this->organizer);
        $bobMember     = $this->makeMember($plan, $bob, ['caution_status' => 'paid']);
        $charlieMember = $this->makeMember($plan, $charlie, ['caution_status' => 'paid']);

        $turn        = $this->makeTurn($plan, $this->organizer, ['collected_amount' => 0]);
        $bobContrib  = $this->makeContribution($plan, $turn, $bobMember);
        $this->makeContribution($plan, $turn, $charlieMember, ['grace_deadline' => now()->addHours(5)]);

        $this->penaltyService->handleLatePayer($plan, $turn, $bobContrib, $this->tontineService);

        $this->assertEquals(10000, (int) $turn->fresh()->collected_amount);
    }

    public function test_tier2_does_not_trigger_when_grace_deadline_not_exceeded(): void
    {
        $bob  = $this->makeUser('bob3');
        $plan = $this->makePlan();
        $this->makeMember($plan, $this->organizer);
        $bobMember = $this->makeMember($plan, $bob, ['caution_status' => 'paid']);
        $turn      = $this->makeTurn($plan, $this->organizer);

        // Grace deadline dans le futur
        $bobContrib = $this->makeContribution($plan, $turn, $bobMember, [
            'grace_deadline' => now()->addHours(5),
        ]);

        $result = $this->penaltyService->checkGracePeriods($this->tontineService);

        $this->assertEquals('pending', $bobContrib->fresh()->status);
        $this->assertEquals(0, $result['penalized']);
    }

    // ─── Palier 2 — sans caution → exclusion ──────────────────────────────────

    public function test_tier2_defaults_member_when_no_caution_available(): void
    {
        $bob     = $this->makeUser('bob4');
        $charlie = $this->makeUser('charlie4');

        $plan = $this->makePlan([
            'rotation_order_draft' => [
                ['user_id' => $this->organizer->id, 'member_id' => 0, 'hand_number' => 1],
                ['user_id' => $bob->id,             'member_id' => 0, 'hand_number' => 1],
                ['user_id' => $charlie->id,         'member_id' => 0, 'hand_number' => 1],
            ],
        ]);

        $aliceMember   = $this->makeMember($plan, $this->organizer);
        $bobMember     = $this->makeMember($plan, $bob,     ['caution_status' => 'none']);
        $charlieMember = $this->makeMember($plan, $charlie, ['caution_status' => 'paid']);

        // Mise à jour de rotation_order_draft avec les vrais IDs de members
        $plan->update(['rotation_order_draft' => [
            ['user_id' => $this->organizer->id, 'member_id' => $aliceMember->id, 'hand_number' => 1],
            ['user_id' => $bob->id,             'member_id' => $bobMember->id,   'hand_number' => 1],
            ['user_id' => $charlie->id,         'member_id' => $charlieMember->id,'hand_number' => 1],
        ]]);

        $turn       = $this->makeTurn($plan, $this->organizer);
        $bobContrib = $this->makeContribution($plan, $turn, $bobMember);
        $this->makeContribution($plan, $turn, $charlieMember, ['grace_deadline' => now()->addHours(5)]);

        $this->penaltyService->handleLatePayer($plan, $turn, $bobContrib, $this->tontineService);

        $this->assertEquals('defaulted', $bobMember->fresh()->status);
        $this->assertEquals('failed',    $bobContrib->fresh()->status);
    }

    // ─── Palier 3 ─────────────────────────────────────────────────────────────

    public function test_tier3_sets_payout_on_hold_and_20_percent_penalty(): void
    {
        $bob  = $this->makeUser('bob5');
        $plan = $this->makePlan();
        $this->makeMember($plan, $this->organizer);
        $bobMember = $this->makeMember($plan, $bob, [
            'caution_status' => 'used',
            'penalty_rate'   => 0.10,
        ]);
        $turn = $this->makeTurn($plan, $this->organizer);

        // Bob est au palier 2 depuis 25h → déclenchement du palier 3
        $bobContrib = TontineContribution::create([
            'plan_id'           => $plan->id,
            'turn_id'           => $turn->id,
            'member_id'         => $bobMember->id,
            'user_id'           => $bob->id,
            'expected_amount'   => 10000,
            'status'            => 'completed',
            'payment_method'    => 'caution',
            'grace_deadline'    => now()->subHours(74),
            'penalty_applied_at'=> now()->subHours(25),
        ]);

        $this->penaltyService->handleEjection($plan, $turn, $bobContrib);

        $this->assertTrue((bool) $bobMember->fresh()->payout_on_hold);
        $this->assertEqualsWithDelta(0.20, (float) $bobMember->fresh()->penalty_rate, 0.001);
        $this->assertNotNull($bobMember->fresh()->payout_hold_since);
        $this->assertNotNull($bobMember->fresh()->last_escalation_at);
        $this->assertNotNull($bobContrib->fresh()->ejection_applied_at);
    }

    public function test_tier3_does_not_apply_to_already_defaulted_member(): void
    {
        $bob  = $this->makeUser('bob6');
        $plan = $this->makePlan();
        $this->makeMember($plan, $this->organizer);
        $bobMember = $this->makeMember($plan, $bob, [
            'status'         => 'defaulted',
            'caution_status' => 'used',
        ]);
        $turn = $this->makeTurn($plan, $this->organizer);

        $bobContrib = TontineContribution::create([
            'plan_id'           => $plan->id,
            'turn_id'           => $turn->id,
            'member_id'         => $bobMember->id,
            'user_id'           => $bob->id,
            'expected_amount'   => 10000,
            'status'            => 'completed',
            'payment_method'    => 'caution',
            'penalty_applied_at'=> now()->subHours(25),
        ]);

        $this->penaltyService->handleEjection($plan, $turn, $bobContrib);

        // Aucun changement car le membre est déjà exclu
        $this->assertNull($bobContrib->fresh()->ejection_applied_at);
        $this->assertFalse((bool) $bobMember->fresh()->payout_on_hold);
    }

    public function test_tier3_does_not_trigger_before_24h_after_tier2(): void
    {
        $bob  = $this->makeUser('bob7');
        $plan = $this->makePlan();
        $this->makeMember($plan, $this->organizer);
        $bobMember = $this->makeMember($plan, $bob, ['caution_status' => 'used', 'penalty_rate' => 0.10]);
        $turn = $this->makeTurn($plan, $this->organizer);

        // penalty_applied_at il y a seulement 10h → trop tôt pour le palier 3
        TontineContribution::create([
            'plan_id'           => $plan->id,
            'turn_id'           => $turn->id,
            'member_id'         => $bobMember->id,
            'user_id'           => $bob->id,
            'expected_amount'   => 10000,
            'status'            => 'completed',
            'payment_method'    => 'caution',
            'penalty_applied_at'=> now()->subHours(10), // Pas encore 24h
        ]);

        $result = $this->penaltyService->checkGracePeriods($this->tontineService);

        $this->assertEquals(0, $result['ejected']);
        $this->assertFalse((bool) $bobMember->fresh()->payout_on_hold);
    }

    // ─── Palier 4 ─────────────────────────────────────────────────────────────

    public function test_tier4_escalates_penalty_by_5_percent(): void
    {
        $bob  = $this->makeUser('bob8');
        $plan = $this->makePlan();

        $bobMember = PlanMember::create([
            'plan_id'           => $plan->id,
            'user_id'           => $bob->id,
            'phone'             => $bob->phone,
            'status'            => 'active',
            'role'              => 'member',
            'number_of_hands'   => 1,
            'caution_status'    => 'used',
            'payout_on_hold'    => true,
            'payout_hold_since' => now()->subHours(26),
            'last_escalation_at'=> now()->subHours(25),
            'penalty_rate'      => 0.20,
        ]);

        $this->penaltyService->checkGracePeriods($this->tontineService);

        $this->assertEqualsWithDelta(0.25, (float) $bobMember->fresh()->penalty_rate, 0.001);
    }

    public function test_tier4_caps_penalty_rate_at_50_percent(): void
    {
        $bob  = $this->makeUser('bob9');
        $plan = $this->makePlan();

        $bobMember = PlanMember::create([
            'plan_id'           => $plan->id,
            'user_id'           => $bob->id,
            'phone'             => $bob->phone,
            'status'            => 'active',
            'role'              => 'member',
            'number_of_hands'   => 1,
            'caution_status'    => 'used',
            'payout_on_hold'    => true,
            'payout_hold_since' => now()->subHours(120),
            'last_escalation_at'=> now()->subHours(25),
            'penalty_rate'      => 0.48, // 0.48 + 0.05 = 0.53 → plafonné à 0.50
        ]);

        $this->penaltyService->checkGracePeriods($this->tontineService);

        $this->assertEqualsWithDelta(0.50, (float) $bobMember->fresh()->penalty_rate, 0.001);
    }

    public function test_tier4_does_not_apply_when_already_at_max(): void
    {
        $bob  = $this->makeUser('bob10');
        $plan = $this->makePlan();

        PlanMember::create([
            'plan_id'           => $plan->id,
            'user_id'           => $bob->id,
            'phone'             => $bob->phone,
            'status'            => 'active',
            'role'              => 'member',
            'number_of_hands'   => 1,
            'caution_status'    => 'used',
            'payout_on_hold'    => true,
            'payout_hold_since' => now()->subHours(200),
            'last_escalation_at'=> now()->subHours(25),
            'penalty_rate'      => 0.50, // Déjà au plafond → non sélectionné
        ]);

        $result = $this->penaltyService->checkGracePeriods($this->tontineService);

        // Le membre est exclu de la requête (penalty_rate < MAX_PENALTY_RATE)
        $this->assertEquals(0, $result['escalated']);
    }

    public function test_tier4_updates_last_escalation_at(): void
    {
        $bob  = $this->makeUser('bob11');
        $plan = $this->makePlan();

        $before = now()->subHours(25);
        $bobMember = PlanMember::create([
            'plan_id'           => $plan->id,
            'user_id'           => $bob->id,
            'phone'             => $bob->phone,
            'status'            => 'active',
            'role'              => 'member',
            'number_of_hands'   => 1,
            'caution_status'    => 'used',
            'payout_on_hold'    => true,
            'payout_hold_since' => now()->subHours(50),
            'last_escalation_at'=> $before,
            'penalty_rate'      => 0.20,
        ]);

        $this->penaltyService->checkGracePeriods($this->tontineService);

        $this->assertTrue($bobMember->fresh()->last_escalation_at->isAfter($before));
    }

    // ─── Orchestrateur — compteurs ────────────────────────────────────────────

    public function test_checkGracePeriods_returns_zeros_when_nothing_is_late(): void
    {
        $result = $this->penaltyService->checkGracePeriods($this->tontineService);

        $this->assertEquals(['penalized' => 0, 'ejected' => 0, 'escalated' => 0], $result);
    }

    public function test_checkGracePeriods_returns_correct_counts(): void
    {
        $bob    = $this->makeUser('bobC');
        $charlie= $this->makeUser('charlieC');
        $diana  = $this->makeUser('dianaC');
        $extra  = $this->makeUser('extraC');

        $plan        = $this->makePlan();
        $aliceMember = $this->makeMember($plan, $this->organizer);
        $turn        = $this->makeTurn($plan, $this->organizer);

        // Palier 2 : Bob (grace_deadline dépassée de 50h, caution=paid)
        $bobMember = $this->makeMember($plan, $bob, ['caution_status' => 'paid']);
        $this->makeContribution($plan, $turn, $bobMember);

        // Palier 3 : Charlie (penalty_applied_at il y a 25h)
        $charlieMember = $this->makeMember($plan, $charlie, ['caution_status' => 'used', 'penalty_rate' => 0.10]);
        TontineContribution::create([
            'plan_id'            => $plan->id,
            'turn_id'            => $turn->id,
            'member_id'          => $charlieMember->id,
            'user_id'            => $charlie->id,
            'expected_amount'    => 10000,
            'status'             => 'completed',
            'payment_method'     => 'caution',
            'grace_deadline'     => now()->subHours(74),
            'penalty_applied_at' => now()->subHours(25),
        ]);

        // Palier 4 : Diana (payout_on_hold, last_escalation_at il y a 25h)
        PlanMember::create([
            'plan_id'            => $plan->id,
            'user_id'            => $diana->id,
            'phone'              => $diana->phone,
            'status'             => 'active',
            'role'               => 'member',
            'number_of_hands'    => 1,
            'caution_status'     => 'used',
            'payout_on_hold'     => true,
            'payout_hold_since'  => now()->subHours(50),
            'last_escalation_at' => now()->subHours(25),
            'penalty_rate'       => 0.20,
        ]);

        // Extra : contribution pending pour empêcher checkAllLocked de déclencher la distribution
        $extraMember = $this->makeMember($plan, $extra, ['caution_status' => 'paid']);
        $this->makeContribution($plan, $turn, $extraMember, ['grace_deadline' => now()->addHours(5)]);

        $result = $this->penaltyService->checkGracePeriods($this->tontineService);

        $this->assertEquals(1, $result['penalized']);
        $this->assertEquals(1, $result['ejected']);
        $this->assertEquals(1, $result['escalated']);
    }

    public function test_checkGracePeriods_ignores_inactive_plans(): void
    {
        $bob  = $this->makeUser('bobI');
        // Plan complété (non actif)
        $plan = $this->makePlan(['status' => 'completed']);
        $this->makeMember($plan, $this->organizer);
        $bobMember = $this->makeMember($plan, $bob, ['caution_status' => 'paid']);
        $turn      = $this->makeTurn($plan, $this->organizer);
        $this->makeContribution($plan, $turn, $bobMember);

        $result = $this->penaltyService->checkGracePeriods($this->tontineService);

        $this->assertEquals(0, $result['penalized']);
    }
}
