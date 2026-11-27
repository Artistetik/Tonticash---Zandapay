<?php

namespace App\Http\Controllers;

use App\Models\Message;
use App\Models\PlanMember;
use Illuminate\Http\Request;

class MessageController extends Controller
{
    /**
     * GET /tontines/{id}/messages
     * Retourne les 60 derniers messages de la tontine.
     * Accessible uniquement aux membres actifs ou invités.
     */
    public function index(int $tontineId)
    {
        $this->checkMembership($tontineId);

        $messages = Message::with('user:id,name')
            ->where('plan_id', $tontineId)
            ->orderBy('created_at', 'asc')
            ->latest('id')
            ->limit(60)
            ->get()
            ->reverse()
            ->values();

        return response()->json($messages, 200, [], JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    }

    /**
     * POST /tontines/{id}/messages
     * Envoie un message. Réservé aux membres actifs.
     */
    public function store(Request $request, int $tontineId)
    {
        $this->checkMembership($tontineId, requireActive: true);

        $validated = $request->validate([
            'content' => 'required|string|max:1000',
        ]);

        $message = Message::create([
            'plan_id' => $tontineId,
            'user_id' => auth()->id(),
            'content' => $validated['content'],
        ]);

        return response()->json(
            $message->load('user:id,name'),
            201,
            [],
            JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE
        );
    }

    // ─── helpers ─────────────────────────────────────────────────────────────

    private function checkMembership(int $tontineId, bool $requireActive = false): void
    {
        $userId = auth()->id();

        $statuses = $requireActive
            ? ['active']
            : ['active', 'invited'];

        $isMember = PlanMember::where('plan_id', $tontineId)
            ->where('user_id', $userId)
            ->whereIn('status', $statuses)
            ->exists();

        if (!$isMember) {
            abort(403, 'Vous n\'êtes pas membre de cette tontine.');
        }
    }
}
