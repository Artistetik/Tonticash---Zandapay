<?php

namespace App\Services;

use App\Models\DeviceToken;
use Illuminate\Support\Facades\Log;
use Kreait\Firebase\Contract\Messaging;
use Kreait\Firebase\Messaging\CloudMessage;
use Kreait\Firebase\Messaging\Notification as FcmNotification;

class FCMService
{
    public function __construct(private readonly Messaging $messaging)
    {
    }

    /**
     * Envoie une notification push FCM à tous les tokens d'un utilisateur.
     * Silencieux si l'utilisateur n'a aucun token enregistré.
     *
     * @param  int    $userId  ID de l'utilisateur cible
     * @param  string $title   Titre de la notification
     * @param  string $body    Corps du message
     * @param  array  $data    Données arbitraires (clé => valeur string)
     */
    public function sendToUser(int $userId, string $title, string $body, array $data = []): void
    {
        $tokens = DeviceToken::where('user_id', $userId)
            ->pluck('fcm_token')
            ->toArray();

        if (empty($tokens)) {
            return;
        }

        // FCM n'accepte que des valeurs string dans le payload data
        $stringData = array_map('strval', $data);

        $message = CloudMessage::new()
            ->withNotification(FcmNotification::create($title, $body))
            ->withData($stringData);

        $report = $this->messaging->sendMulticast($message, $tokens);

        // Supprimer les tokens devenus invalides (ex: user a désinstallé l'app)
        if ($report->hasFailures()) {
            $invalidTokens = [];
            foreach ($report->failures()->getItems() as $failure) {
                if ($this->isTokenInvalid($failure->error()?->getMessage() ?? '')) {
                    $invalidTokens[] = $failure->target()->value();
                }
            }
            if (!empty($invalidTokens)) {
                DeviceToken::whereIn('fcm_token', $invalidTokens)->delete();
                Log::info('FCM: suppression de ' . count($invalidTokens) . ' token(s) invalide(s)', [
                    'user_id' => $userId,
                ]);
            }
        }
    }

    private function isTokenInvalid(string $errorMessage): bool
    {
        return str_contains($errorMessage, 'registration-token-not-registered')
            || str_contains($errorMessage, 'invalid-registration-token');
    }
}
