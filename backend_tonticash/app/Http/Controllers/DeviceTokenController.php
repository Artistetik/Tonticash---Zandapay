<?php

namespace App\Http\Controllers;

use App\Models\DeviceToken;
use Illuminate\Http\Request;

/**
 * @group Notifications Push
 *
 * Gestion des tokens FCM pour les notifications push.
 */
class DeviceTokenController extends Controller
{
    /**
     * Enregistre ou met à jour un token FCM pour l'utilisateur authentifié.
     * POST /api/device-tokens
     */
    public function store(Request $request)
    {
        $request->validate([
            'fcm_token' => 'required|string|max:512',
            'platform'  => 'sometimes|string|in:web,android,ios',
        ]);

        DeviceToken::updateOrCreate(
            [
                'user_id'   => auth()->id(),
                'fcm_token' => $request->fcm_token,
            ],
            [
                'platform' => $request->input('platform', 'web'),
            ]
        );

        return response()->json(['success' => true, 'message' => 'Token enregistré'], 201);
    }

    /**
     * Supprime le token FCM de l'utilisateur (déconnexion ou révocation).
     * DELETE /api/device-tokens
     */
    public function destroy(Request $request)
    {
        $request->validate([
            'fcm_token' => 'required|string',
        ]);

        DeviceToken::where('user_id', auth()->id())
            ->where('fcm_token', $request->fcm_token)
            ->delete();

        return response()->json(['success' => true, 'message' => 'Token supprimé'], 200);
    }
}
