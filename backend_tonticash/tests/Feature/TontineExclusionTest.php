<?php

namespace Tests\Feature;

use App\Models\Plan;
use App\Models\PlanMember;
use App\Models\TontineTurn;
use App\Models\User;
use App\Models\Wallet;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

/**
 * Vérifie la logique d'exclusion d'un membre par l'admin d'une tontine.
 *
 * Règles couvertes :
 * - L'admin peut exclure un membre qui n'a pas encore reçu (caution 90% remboursée)
 * - Interdit d'exclure un membre qui a déjà reçu son paiement
 * - Un non-admin ne peut pas exclure
 * - Interdit si < 2 membres actifs resteraient après exclusion
 * - Interdit d'exclure le récepteur du tour en cours
 */
class TontineExclusionTest extends TestCase
{
    use RefreshDatabase;

    private static int $userCounter = 0;

    protected function setUp(): void
    {
        parent::setUp();
        Mail::fake();
        if (DB::getDriverName() === 'sqlite') {
            DB::statement('PRAGMA foreign_keys = OFF');
        }
        self::$userCounter = 0;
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

    private function makeWallet(User $user, int $available = 0, int $locked = 10000): Wallet
    {
        return Wallet::create([
            'user_id'           => $user->id,
            'available_balance' => $available,
            'locked_balance'    => $locked,
        ]);
    }

    private function makePlan(User $organizer, array $extra = []): Plan
    {
        return Plan::create(array_merge([
            'user_id'              => $organizer->id,
            'name'                 => 'Tontine Test',
            'type'                 => 'group',
            'status'               => 'active',
            'contribution_amount'  => 5000,
            'caution_amount'       => 10000,
            'frequency'            => 'weekly',
            'max_members'          => 10,
            'grace_period_hours'   => 24,
            'rotation_order_draft' => [],
        ], $extra));
    }

    private function makeMember(Plan $plan, User $user, array $extra = []): PlanMember
    {
        return PlanMember::create(array_merge([
            'plan_id'         => $plan->id,
            'user_id'         => $user->id,
            'phone'           => $user->phone,
            'status'          => 'active',
            'role'            => 'member',
            'number_of_hands' => 1,
            'caution_status'  => 'paid',
        ], $extra));
    }

    private function makeAdminMember(Plan $plan, User $user): PlanMember
    {
        return $this->makeMember($plan, $user, ['role' => 'admin']);
    }

    private function excludeUrl(int $planId, int $memberId): string
    {
        return "/api/tontines/{$planId}/members/{$memberId}/exclude";
    }

    // ─── Tests ────────────────────────────────────────────────────────────────

    /**
     * L'admin peut exclure un membre actif qui n'a pas reçu son tour.
     * → 200, membre marqué "excluded", 90% de la caution restituée.
     */
    public function test_admin_can_exclude_member_who_has_not_received(): void
    {
        $admin  = $this->makeUser('admin');
        $member = $this->makeUser('member');
        $third  = $this->makeUser('third'); // Pour garder >= 2 membres actifs

        $plan = $this->makePlan($admin);
        $this->makeAdminMember($plan, $admin);
        $memberRow = $this->makeMember($plan, $member);
        $this->makeMember($plan, $third); // 3ème membre pour que l'exclusion soit autorisée

        // Wallet du membre avec la caution bloquée (10 000 FCFA)
        $this->makeWallet($member, 0, 10000);

        $response = $this->actingAs($admin)
            ->postJson($this->excludeUrl($plan->id, $memberRow->id));

        $response->assertStatus(200)
                 ->assertJsonFragment(['success' => true]);

        // Membre marqué "excluded"
        $this->assertDatabaseHas('plan_members', [
            'id'     => $memberRow->id,
            'status' => 'excluded',
        ]);

        // 90% de 10 000 = 9 000 FCFA restituée dans available_balance
        $this->assertDatabaseHas('wallets', [
            'user_id'           => $member->id,
            'available_balance' => 9000,
        ]);

        // Transaction de pénalité créée (10% = 1 000 FCFA)
        $this->assertDatabaseHas('transactions', [
            'user_id' => $member->id,
            'plan_id' => $plan->id,
            'type'    => 'penalty',
            'amount'  => 1000,
            'status'  => 'completed',
        ]);
    }

    /**
     * Interdit d'exclure un membre qui a déjà reçu son paiement.
     * → 422 avec message explicite.
     */
    public function test_cannot_exclude_member_who_already_received(): void
    {
        $admin  = $this->makeUser('admin');
        $member = $this->makeUser('member');
        $third  = $this->makeUser('third');

        $plan = $this->makePlan($admin);
        $this->makeAdminMember($plan, $admin);
        $memberRow = $this->makeMember($plan, $member);
        $this->makeMember($plan, $third);

        // Simuler un tour complété où ce membre a reçu
        TontineTurn::create([
            'plan_id'              => $plan->id,
            'turn_number'          => 1,
            'receiver_id'          => $member->id,   // user_id du membre
            'receiver_hand_number' => 1,
            'expected_amount'      => 10000,
            'collected_amount'     => 10000,
            'status'               => 'completed',
            'scheduled_date'       => now()->subWeek()->toDateString(),
        ]);

        $this->makeWallet($member, 0, 10000);

        $response = $this->actingAs($admin)
            ->postJson($this->excludeUrl($plan->id, $memberRow->id));

        $response->assertStatus(422)
                 ->assertJsonFragment(['message' => 'Ce membre a déjà reçu son paiement. Exclusion impossible.']);
    }

    /**
     * Un non-admin (membre ordinaire) ne peut pas exclure.
     * → 403.
     */
    public function test_non_admin_cannot_exclude(): void
    {
        $admin     = $this->makeUser('admin');
        $member    = $this->makeUser('member');
        $attacker  = $this->makeUser('attacker');

        $plan = $this->makePlan($admin);
        $this->makeAdminMember($plan, $admin);
        $memberRow = $this->makeMember($plan, $member);
        $this->makeMember($plan, $attacker); // attacker est juste un membre

        $this->makeWallet($member, 0, 10000);

        $response = $this->actingAs($attacker)
            ->postJson($this->excludeUrl($plan->id, $memberRow->id));

        $response->assertStatus(403);
    }

    /**
     * Interdit si l'exclusion laisserait moins de 2 membres actifs.
     * → 422.
     */
    public function test_cannot_exclude_if_would_leave_fewer_than_2_active_members(): void
    {
        $admin  = $this->makeUser('admin');
        $member = $this->makeUser('member');

        $plan = $this->makePlan($admin);
        $this->makeAdminMember($plan, $admin);
        $memberRow = $this->makeMember($plan, $member);
        // Seulement 2 membres actifs — après exclusion il en resterait 1

        $this->makeWallet($member, 0, 10000);

        $response = $this->actingAs($admin)
            ->postJson($this->excludeUrl($plan->id, $memberRow->id));

        $response->assertStatus(422)
                 ->assertJsonFragment(['message' => 'Impossible : il resterait moins de 2 membres actifs après cette exclusion.']);
    }

    /**
     * Interdit d'exclure le récepteur du tour actuellement en cours de collecte.
     * → 422.
     */
    public function test_cannot_exclude_current_turn_receiver(): void
    {
        $admin  = $this->makeUser('admin');
        $member = $this->makeUser('member');
        $third  = $this->makeUser('third');

        $plan = $this->makePlan($admin);
        $this->makeAdminMember($plan, $admin);
        $memberRow = $this->makeMember($plan, $member);
        $this->makeMember($plan, $third);

        // Tour en cours avec ce membre comme récepteur
        TontineTurn::create([
            'plan_id'              => $plan->id,
            'turn_number'          => 1,
            'receiver_id'          => $member->id,  // user_id
            'receiver_hand_number' => 1,
            'expected_amount'      => 10000,
            'collected_amount'     => 0,
            'status'               => 'collecting',
            'scheduled_date'       => now()->toDateString(),
        ]);

        $this->makeWallet($member, 0, 10000);

        $response = $this->actingAs($admin)
            ->postJson($this->excludeUrl($plan->id, $memberRow->id));

        $response->assertStatus(422)
                 ->assertJsonFragment(['message' => 'Ce membre est le récepteur du tour en cours. Attendez la fin du tour.']);
    }
}
