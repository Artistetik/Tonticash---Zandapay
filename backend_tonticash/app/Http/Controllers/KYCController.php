<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use App\Models\Notification;
use App\Models\User;

class KYCController extends Controller
{
    /**
     * Crée une session de vérification Didit et retourne l'URL de vérification.
     * Route protégée (utilisateur connecté).
     */
    public function startVerification(Request $request)
    {
        $user = $request->user();

        // Bloquer si déjà approuvé ou vérification déjà en cours
        if ($user->kyc_status === 'approved') {
            return response()->json(['message' => 'Votre identité est déjà vérifiée.'], 400);
        }

        if (in_array($user->kyc_status, ['pending', 'in_review'])) {
            return response()->json([
                'message' => 'Une vérification est déjà en cours. Consultez votre profil pour suivre son avancement.',
            ], 409);
        }

        try {
            $response = Http::timeout(15)->withHeaders([
                'x-api-key'    => config('services.didit.api_key'),
                'Content-Type' => 'application/json',
            ])->post('https://verification.didit.me/v3/session/', [
                'workflow_id' => config('services.didit.workflow_id'),
                'callback'    => config('services.didit.callback_url'),
                'vendor_data' => (string) $user->id,
            ]);
        } catch (\Exception $e) {
            Log::error('Didit: impossible de joindre le serveur', [
                'user_id' => $user->id,
                'error'   => $e->getMessage(),
            ]);
            return response()->json([
                'message' => 'Impossible de joindre le service de vérification. Vérifiez votre connexion internet.',
            ], 502);
        }

        if (!$response->successful()) {
            Log::error('Didit session creation failed', [
                'user_id' => $user->id,
                'status'  => $response->status(),
                'body'    => $response->body(),
            ]);
            return response()->json(['message' => 'Impossible de démarrer la vérification. Réessayez plus tard.'], 502);
        }

        $data = $response->json();

        // Log de la réponse complète pour diagnostic (à désactiver en production)
        Log::info('Didit session creation response', ['user_id' => $user->id, 'keys' => array_keys($data ?? [])]);

        // Didit v3 peut renvoyer la clé "url" ou "verification_url" selon la version
        $verificationUrl = $data['url']
            ?? $data['verification_url']
            ?? $data['redirect_url']
            ?? $data['session_url']
            ?? null;

        $sessionId = $data['session_id'] ?? $data['id'] ?? null;

        if (!$verificationUrl || !$sessionId) {
            Log::error('Didit: champs attendus absents de la réponse', [
                'user_id' => $user->id,
                'data'    => $data,
            ]);
            return response()->json([
                'message' => 'Réponse inattendue du service de vérification. Contactez le support.',
            ], 502);
        }

        // On met à jour le statut seulement si on a bien une URL valide
        $user->update([
            'kyc_session_id' => $sessionId,
            'kyc_status'     => 'pending',
        ]);

        return response()->json([
            'verification_url' => $verificationUrl,
            'session_id'       => $sessionId,
        ]);
    }

    /**
     * Webhook Didit — met à jour le statut KYC de l'utilisateur.
     * Route publique (appelée par Didit).
     */
    public function webhook(Request $request)
    {
        $signature = $request->header('x-signature-v2');
        $timestamp = $request->header('x-timestamp');
        $body      = $request->getContent();

        // Vérification de la signature HMAC
        if (!$this->verifySignature($body, $signature, $timestamp)) {
            Log::warning('Didit webhook: signature invalide');
            return response()->json(['error' => 'Invalid signature'], 401);
        }

        $payload = $request->json()->all();

        Log::info('Didit webhook reçu', ['payload' => $payload]);

        $vendorData = $payload['vendor_data'] ?? null;
        $status     = strtolower($payload['status'] ?? '');

        if (!$vendorData) {
            return response()->json(['received' => true]);
        }

        $user = User::find((int) $vendorData);

        if (!$user) {
            return response()->json(['received' => true]);
        }

        $oldStatus = $user->kyc_status ?? 'not_started';
        $newStatus = $this->mapStatus($status, $oldStatus);
        $user->update(['kyc_status' => $newStatus]);

        Log::info('KYC status updated via webhook', [
            'user_id'    => $user->id,
            'old_status' => $oldStatus,
            'new_status' => $newStatus,
        ]);

        // Notifier l'utilisateur uniquement si le statut change réellement
        if ($newStatus !== $oldStatus) {
            $this->notifyUser($user, $newStatus);
        }

        return response()->json(['received' => true]);
    }

    /**
     * Interroge l'API Didit pour obtenir la décision réelle et met à jour la DB.
     * Utilisé quand le webhook n'est pas disponible (dev local) ou pour rafraîchir manuellement.
     */
    public function refreshStatus(Request $request)
    {
        $user = $request->user();

        if (!$user->kyc_session_id) {
            return response()->json(['kyc_status' => $user->kyc_status ?? 'not_started']);
        }

        if ($user->kyc_status === 'approved') {
            return response()->json(['kyc_status' => 'approved']);
        }

        try {
            $response = Http::timeout(10)->withHeaders([
                'x-api-key' => config('services.didit.api_key'),
            ])->get("https://verification.didit.me/v3/session/{$user->kyc_session_id}/decision/");
        } catch (\Exception $e) {
            // Problème de réseau — on renvoie le statut actuel sans crasher
            Log::warning('Didit refresh: connexion impossible', [
                'user_id' => $user->id,
                'error'   => $e->getMessage(),
            ]);
            return response()->json(['kyc_status' => $user->kyc_status ?? 'pending']);
        }

        if (!$response->successful()) {
            Log::warning('Didit status check failed', [
                'user_id'    => $user->id,
                'session_id' => $user->kyc_session_id,
                'status'     => $response->status(),
            ]);
            // On retourne 503 pour que le frontend sache que Didit n'a pas répondu
            // et que le statut affiché est peut-être périmé
            return response()->json([
                'kyc_status' => $user->kyc_status,
                'stale'      => true,
            ], 503);
        }

        $data      = $response->json() ?? [];
        $status    = strtolower($data['status'] ?? '');
        $newStatus = $this->mapStatus($status, $user->kyc_status ?? 'pending');

        $user->update(['kyc_status' => $newStatus]);

        return response()->json(['kyc_status' => $newStatus]);
    }

    /**
     * Crée une notification in-app selon le nouveau statut KYC.
     */
    private function notifyUser(User $user, string $newStatus): void
    {
        $notifications = [
            'approved' => [
                'type'    => 'success',
                'title'   => 'Identité vérifiée ✓',
                'message' => 'Votre vérification d\'identité a été approuvée. Vous pouvez maintenant effectuer des retraits.',
            ],
            'rejected' => [
                'type'    => 'error',
                'title'   => 'Vérification refusée',
                'message' => 'Votre vérification d\'identité n\'a pas pu être validée. Rendez-vous dans votre profil pour relancer la procédure.',
            ],
            'in_review' => [
                'type'    => 'info',
                'title'   => 'Vérification en cours',
                'message' => 'Vos documents sont en cours d\'examen. Vous serez notifié dès qu\'une décision sera prise.',
            ],
        ];

        if (!isset($notifications[$newStatus])) {
            return;
        }

        $n = $notifications[$newStatus];

        try {
            Notification::create([
                'user_id' => $user->id,
                'type'    => $n['type'],
                'title'   => $n['title'],
                'message' => $n['message'],
            ]);
        } catch (\Exception $e) {
            Log::error('KYC: impossible de créer la notification', [
                'user_id' => $user->id,
                'status'  => $newStatus,
                'error'   => $e->getMessage(),
            ]);
        }
    }

    /**
     * Mappe un statut Didit vers un statut interne.
     */
    private function mapStatus(string $diditStatus, string $fallback): string
    {
        $map = [
            'approved'  => 'approved',
            'declined'  => 'rejected',
            'rejected'  => 'rejected',
            'in review' => 'in_review',
            'in_review' => 'in_review',
            // Session expirée ou abandonnée → rejeté (pas not_started)
            // pour que l'utilisateur voie clairement que quelque chose s'est passé
            // et doive relancer consciemment, pas silencieusement
            'expired'   => 'rejected',
            'abandoned' => 'rejected',
        ];

        return $map[$diditStatus] ?? $fallback;
    }

    private function verifySignature(string $body, ?string $signature, ?string $timestamp): bool
    {
        $secret = config('services.didit.webhook_secret');

        // Si pas de secret configuré (dev), on accepte tout
        if (empty($secret)) {
            return true;
        }

        if (!$signature || !$timestamp) {
            return false;
        }

        // Rejeter les webhooks de plus de 5 minutes
        if (abs(time() - (int) $timestamp) > 300) {
            return false;
        }

        $expected = hash_hmac('sha256', $body, $secret);

        return hash_equals($expected, $signature);
    }
}
