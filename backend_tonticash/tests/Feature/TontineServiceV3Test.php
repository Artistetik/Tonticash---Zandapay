<?php

namespace Tests\Feature;

use App\Models\Plan;
use App\Models\PlanMember;
use App\Models\TontineTurn;
use App\Models\User;
use App\Models\Wallet;
use App\Services\TontineService;
use App\Services\WalletService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

/**
 * Tests d'intégration pour TontineService (V3).
 *
 * Couvre : inviteMember, joinTontine, startTontine, demoteToLastPosition.
 */
class TontineServiceV3Test extends TestCase
{
    use RefreshDatabase;

    private TontineService $tontineService;
    private WalletService  $walletService;
    private User $organizer;
    private static int $seq = 0;

    protected function setUp(): void
    {
        parent::setUp();
        Mail::fake();
        if (DB::getDriverName() === 'sqlite') {
            DB::statement('PRAGMA foreign_keys = OFF');
        }
        $this->tontineService = app(TontineService::class);
        $this->walletService  = app(WalletService::class);
        self::$seq = 0;

        $this->organizer = $this->makeUser('organizer');
    }

    // ─── Helpers ──────────────────────────────────────────────────────────────

    private function makeUser(string $tag): User
    {
        self::$seq++;
        $n = self::$seq;
        return User::create([
            'name'      => "U_{$tag}",
            'email'     => "u{$n}_{$tag}@test.test",
            'phone'     => '+22910' . str_pad($n, 6, '0', STR_PAD_LEFT),
            'password'  => bcrypt('x'),
            'role'      => 'user',
            'is_active' => true,
        ]);
    }

    /**
     * Crée un plan en attente de type 'group' (tontine).
     */
    private function makePendingPlan(array $extra = []): Plan
    {
        return Plan::create(array_merge([
            'user_id'              => $this->organizer->id,
            'name'                 => 'Tontine Test',
            'type'                 => 'group',
            'status'               => 'pending',
            'contribution_amount'  => 10000,
            'frequency'            => 'weekly',
            'max_members'          => 5,
            'max_hands_per_member' => 2,
            'caution_amount'       => 10000,
            'grace_period_hours'   => 24,
            'rotation_order_draft' => [],
        ], $extra));
    }

    /**
     * Crée un wallet pour un user et le crédite.
     */
    private function creditWallet(User $user, int $amount): void
    {
        Wallet::firstOrCreate(
            ['user_id' => $user->id],
            ['available_balance' => 0, 'locked_balance' => 0]
        );
        $this->walletService->credit($user, $amount, 'TEST-' . uniqid());
    }

    // ─── inviteMember ─────────────────────────────────────────────────────────

    public function test_inviteMember_creates_member_with_invitation_token(): void
    {
        $plan  = $this->makePendingPlan();
        $phone = '+22960000001';

        $member = $this->tontineService->inviteMember($plan, $phone, $this->organizer, 1);

        $this->assertDatabaseHas('plan_members', [
            'plan_id' => $plan->id,
            'phone'   => $phone,
            'status'  => 'invited',
            'role'    => 'member',
        ]);
        $this->assertNotEmpty($member->invitation_token);
        $this->assertEquals(1, $member->number_of_hands);
    }

    public function test_inviteMember_links_existing_user_by_phone(): void
    {
        $existingUser = $this->makeUser('existing');
        $plan         = $this->makePendingPlan();

        $member = $this->tontineService->inviteMember($plan, $existingUser->phone, $this->organizer);

        $this->assertEquals($existingUser->id, $member->user_id);
    }

    public function test_inviteMember_throws_for_non_group_plan(): void
    {
        $plan = Plan::create([
            'user_id'             => $this->organizer->id,
            'name'                => 'Cotisation individuelle',
            'type'                => 'individual',
            'status'              => 'pending',
            'contribution_amount' => 5000,
            'frequency'           => 'monthly',
            'max_members'         => 1,
        ]);

        $this->expectException(\Exception::class);
        $this->expectExceptionMessageMatches('/tontine/i');

        $this->tontineService->inviteMember($plan, '+22960000002', $this->organizer);
    }

    public function test_inviteMember_throws_when_plan_already_started(): void
    {
        $plan = $this->makePendingPlan(['status' => 'active']);

        $this->expectException(\Exception::class);
        $this->expectExceptionMessageMatches('/inviter.*démarrage|démarrage/i');

        $this->tontineService->inviteMember($plan, '+22960000003', $this->organizer);
    }

    public function test_inviteMember_throws_for_duplicate_phone(): void
    {
        $plan  = $this->makePendingPlan();
        $phone = '+22960000004';

        $this->tontineService->inviteMember($plan, $phone, $this->organizer);

        $this->expectException(\Exception::class);
        $this->expectExceptionMessageMatches('/déjà invité|membre/i');

        $this->tontineService->inviteMember($plan, $phone, $this->organizer);
    }

    public function test_inviteMember_throws_when_max_members_reached(): void
    {
        $plan = $this->makePendingPlan(['max_members' => 1]);
        $this->tontineService->inviteMember($plan, '+22960000005', $this->organizer);

        $this->expectException(\Exception::class);
        $this->expectExceptionMessageMatches('/maximum/i');

        $this->tontineService->inviteMember($plan, '+22960000006', $this->organizer);
    }

    public function test_inviteMember_throws_when_hands_exceed_max(): void
    {
        $plan = $this->makePendingPlan(['max_hands_per_member' => 1]);

        $this->expectException(\Exception::class);
        $this->expectExceptionMessageMatches('/main/i');

        $this->tontineService->inviteMember($plan, '+22960000007', $this->organizer, 3);
    }

    // ─── joinTontine ──────────────────────────────────────────────────────────

    public function test_joinTontine_locks_caution_and_activates_member(): void
    {
        $joiner = $this->makeUser('joiner');
        $plan   = $this->makePendingPlan(['caution_amount' => 10000]);

        // Inviter le joiner
        $member = $this->tontineService->inviteMember($plan, $joiner->phone, $this->organizer);
        $token  = $member->invitation_token;

        // Créditer le wallet
        $this->creditWallet($joiner, 15000);

        $activeMember = $this->tontineService->joinTontine($token, $joiner, 1);

        $this->assertEquals('active', $activeMember->status);
        $this->assertEquals('paid',   $activeMember->caution_status);
        $this->assertNull($activeMember->invitation_token); // Token consommé

        // Vérifier le lock dans le wallet
        $wallet = Wallet::where('user_id', $joiner->id)->first();
        $this->assertEquals(10000, (int) $wallet->locked_balance);
        $this->assertEquals(5000,  (int) $wallet->available_balance);
    }

    public function test_joinTontine_throws_for_wrong_phone(): void
    {
        $joiner  = $this->makeUser('joiner2');
        $other   = $this->makeUser('other2');
        $plan    = $this->makePendingPlan();

        $member = $this->tontineService->inviteMember($plan, $joiner->phone, $this->organizer);
        $token  = $member->invitation_token;

        $this->creditWallet($other, 20000);

        $this->expectException(\Exception::class);
        $this->expectExceptionMessageMatches('/destiné|votre compte/i');

        $this->tontineService->joinTontine($token, $other, 1);
    }

    public function test_joinTontine_throws_when_wallet_balance_insufficient(): void
    {
        $joiner = $this->makeUser('joiner3');
        $plan   = $this->makePendingPlan(['caution_amount' => 10000]);

        $member = $this->tontineService->inviteMember($plan, $joiner->phone, $this->organizer);
        $token  = $member->invitation_token;

        // Créditer seulement 5000 (insuffisant pour une caution de 10000)
        $this->creditWallet($joiner, 5000);

        $this->expectException(\Exception::class);
        $this->expectExceptionMessageMatches('/insuffisant|caution/i');

        $this->tontineService->joinTontine($token, $joiner, 1);
    }

    public function test_joinTontine_throws_for_invalid_token(): void
    {
        $joiner = $this->makeUser('joiner4');
        $this->creditWallet($joiner, 20000);

        $this->expectException(\Exception::class);
        $this->expectExceptionMessageMatches('/invalide|utilisée/i');

        $this->tontineService->joinTontine('token-inexistant', $joiner, 1);
    }

    // ─── startTontine ─────────────────────────────────────────────────────────

    /**
     * Scénario complet : 3 membres actifs → startTontine crée 3 tours.
     */
    private function setupStartScenario(): array
    {
        $alice = $this->organizer;
        $bob   = $this->makeUser('startBob');
        $carol = $this->makeUser('startCarol');

        $plan = $this->makePendingPlan();

        // Créer les membres actifs directement (sans passer par joinTontine)
        $aliceMember = PlanMember::create([
            'plan_id' => $plan->id, 'user_id' => $alice->id, 'phone' => $alice->phone,
            'status' => 'active', 'role' => 'member', 'number_of_hands' => 1, 'caution_status' => 'paid',
        ]);
        $bobMember = PlanMember::create([
            'plan_id' => $plan->id, 'user_id' => $bob->id, 'phone' => $bob->phone,
            'status' => 'active', 'role' => 'member', 'number_of_hands' => 1, 'caution_status' => 'paid',
        ]);
        $carolMember = PlanMember::create([
            'plan_id' => $plan->id, 'user_id' => $carol->id, 'phone' => $carol->phone,
            'status' => 'active', 'role' => 'member', 'number_of_hands' => 1, 'caution_status' => 'paid',
        ]);

        $plan->update([
            'rotation_order_draft' => [
                ['user_id' => $alice->id, 'member_id' => $aliceMember->id, 'hand_number' => 1],
                ['user_id' => $bob->id,   'member_id' => $bobMember->id,   'hand_number' => 1],
                ['user_id' => $carol->id, 'member_id' => $carolMember->id, 'hand_number' => 1],
            ],
            'rotation_order_locked' => true, // requis par startTontine()
        ]);

        return [$plan, $alice, $bob, $carol];
    }

    public function test_startTontine_creates_one_turn_per_rotation_slot(): void
    {
        [$plan, $alice, $bob, $carol] = $this->setupStartScenario();

        $this->tontineService->startTontine($plan, $alice);

        $this->assertEquals(3, TontineTurn::where('plan_id', $plan->id)->count());
    }

    public function test_startTontine_sets_first_turn_to_collecting(): void
    {
        [$plan, $alice] = $this->setupStartScenario();

        $this->tontineService->startTontine($plan, $alice);

        $firstTurn = TontineTurn::where('plan_id', $plan->id)->where('turn_number', 1)->first();
        $this->assertEquals('collecting', $firstTurn->status);
    }

    public function test_startTontine_sets_remaining_turns_to_pending(): void
    {
        [$plan, $alice] = $this->setupStartScenario();

        $this->tontineService->startTontine($plan, $alice);

        $pendingCount = TontineTurn::where('plan_id', $plan->id)->where('status', 'pending')->count();
        $this->assertEquals(2, $pendingCount);
    }

    public function test_startTontine_sets_plan_status_to_active(): void
    {
        [$plan, $alice] = $this->setupStartScenario();

        $this->tontineService->startTontine($plan, $alice);

        $this->assertEquals('active', $plan->fresh()->status);
        $this->assertNotNull($plan->fresh()->start_date);
    }

    public function test_startTontine_rejects_non_organizer(): void
    {
        [$plan, $alice, $bob] = $this->setupStartScenario();

        $this->expectException(\Exception::class);
        $this->expectExceptionMessageMatches('/organisateur/i');

        $this->tontineService->startTontine($plan, $bob);
    }

    public function test_startTontine_throws_when_already_started(): void
    {
        [$plan, $alice] = $this->setupStartScenario();

        $this->tontineService->startTontine($plan, $alice);

        $this->expectException(\Exception::class);
        $this->expectExceptionMessageMatches('/Déjà|démarrée/i');

        $this->tontineService->startTontine($plan, $alice);
    }

    public function test_startTontine_pot_amount_excludes_receiver_hands(): void
    {
        [$plan, $alice, $bob, $carol] = $this->setupStartScenario();

        $this->tontineService->startTontine($plan, $alice);

        // Avec 3 membres ayant chacun 1 main et contribution_amount=10000 :
        // Le receveur contribue 0 → cagnotte = (3 - 1) * 10000 = 20000
        $turn1 = TontineTurn::where('plan_id', $plan->id)->where('turn_number', 1)->first();
        $this->assertEquals(20000, (int) $turn1->expected_amount);
    }

    // ─── demoteToLastPosition ─────────────────────────────────────────────────

    public function test_demoteToLastPosition_moves_member_turns_to_end(): void
    {
        [$plan, $alice, $bob, $carol] = $this->setupStartScenario();
        $this->tontineService->startTontine($plan, $alice);

        $plan->refresh();
        $bobMember = PlanMember::where('plan_id', $plan->id)->where('user_id', $bob->id)->first();

        // Bob a actuellement le tour 2 → doit passer en dernier
        $turnBefore = TontineTurn::where('plan_id', $plan->id)->where('receiver_id', $bob->id)->first();
        $this->assertEquals(2, $turnBefore->turn_number);

        app(\App\Services\PenaltyService::class)->demoteToLastPosition($plan, $bobMember);

        $turnAfter = TontineTurn::where('plan_id', $plan->id)->where('receiver_id', $bob->id)->first();
        // Bob est maintenant en dernière position
        $maxTurn = TontineTurn::where('plan_id', $plan->id)->max('turn_number');
        $this->assertEquals($maxTurn, $turnAfter->turn_number);
    }

    public function test_demoteToLastPosition_preserves_other_turns_relative_order(): void
    {
        [$plan, $alice, $bob, $carol] = $this->setupStartScenario();
        $this->tontineService->startTontine($plan, $alice);

        $plan->refresh();
        $bobMember = PlanMember::where('plan_id', $plan->id)->where('user_id', $bob->id)->first();

        app(\App\Services\PenaltyService::class)->demoteToLastPosition($plan, $bobMember);

        // Alice doit toujours avoir un tour avant Carol
        $aliceTurn = TontineTurn::where('plan_id', $plan->id)->where('receiver_id', $alice->id)->first();
        $carolTurn = TontineTurn::where('plan_id', $plan->id)->where('receiver_id', $carol->id)->first();
        $this->assertLessThan($carolTurn->turn_number, $aliceTurn->turn_number);
    }
}
