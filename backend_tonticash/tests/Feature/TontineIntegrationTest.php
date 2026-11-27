<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Foundation\Testing\WithFaker;
use Tests\TestCase;
use App\Models\User;
use App\Models\Plan;
use Illuminate\Support\Str;

class TontineIntegrationTest extends TestCase
{
    use RefreshDatabase;

    /**
     * Test complet de la création et invitation d'une Tontine
     */
    public function test_user_can_create_and_invite_to_tontine(): void
    {
        // 1. Arrange: Create users
        $organizer = User::factory()->create(['role' => 'user']);
        
        // 2. Act: Authenticated organizer creates a tontine
        $response = $this->actingAs($organizer, 'sanctum')->postJson('/api/tontines', [
            'name' => 'Tontine Solidarité',
            'target_amount' => 50000,
            'contribution_amount' => 10000,
            'frequency' => 'weekly',
            'emergency_fund_amount' => 500,
            'total_hands' => 5,
            'max_members' => 10
        ]);

        // 3. Assert
        $response->assertStatus(201)
                 ->assertJsonPath('success', true)
                 ->assertJsonPath('tontine.name', 'Tontine Solidarité');

        $tontineId = $response->json('tontine.id');

        // 4. Act: Organizer invites a member
        $inviteResponse = $this->actingAs($organizer, 'sanctum')->postJson("/api/tontines/{$tontineId}/invite", [
            'phone' => '+22960000001',
            'number_of_hands' => 1
        ]);

        // 5. Assert: Check the invitation token
        $inviteResponse->assertStatus(201)
                       ->assertJsonStructure(['success', 'message', 'member', 'invitation_url']);
    }
}
