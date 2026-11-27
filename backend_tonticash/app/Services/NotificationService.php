<?php

namespace App\Services;

use App\Models\User;
use App\Models\Notification;
use App\Mail\NotificationMail;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Log;

class NotificationService
{
    /**
     * Envoie une notification via plusieurs canaux.
     *
     * @param User $user L'utilisateur destinataire
     * @param string $title Titre de la notification
     * @param string $message Corps du message
     * @param string $type info|success|warning|error
     * @param array $data Données additionnelles (actionUrl, plan_id, etc.)
     * @param array $channels Canaux d'envoi (database, mail, push)
     * @return Notification
     */
    public function send(
        User $user,
        string $title,
        string $message,
        string $type = 'info',
        array $data = [],
        array $channels = ['database', 'mail']
    ) {
        $notification = null;

        // 1. Enregistrement en base de données
        if (in_array('database', $channels)) {
            $notification = Notification::create([
                'user_id' => $user->id,
                'type'    => $type,
                'title'   => $title,
                'message' => $message,
                'is_read' => false,
                'data'    => $data,
            ]);
        }

        // 2. Envoi par Email (Professionnel)
        if (in_array('mail', $channels) && $user->email) {
            try {
                $actionUrl = $data['actionUrl'] ?? null;
                $actionText = $data['actionText'] ?? 'Voir les détails';

                Mail::to($user->email)->send(
                    new NotificationMail($title, $message, $type, $actionUrl, $actionText)
                );
            } catch (\Exception $e) {
                Log::error("Erreur envoi email notification", [
                    'user_id' => $user->id,
                    'email' => $user->email,
                    'title' => $title,
                    'error' => $e->getMessage(),
                    'trace' => $e->getTraceAsString(),
                ]);
            }
        }

        // 3. TODO: Push Notifications (Firebase/FCM)
        if (in_array('push', $channels) && $user->fcm_token) {
            // Logique FCM ici
            Log::info("Push notification candidate pour {$user->name}");
        }

        return $notification;
    }

    /**
     * Raccourci pour notification de succès
     */
    public function success(User $user, string $title, string $message, array $data = [])
    {
        return $this->send($user, $title, $message, 'success', $data);
    }

    /**
     * Raccourci pour notification d'alerte
     */
    public function warning(User $user, string $title, string $message, array $data = [])
    {
        return $this->send($user, $title, $message, 'warning', $data);
    }

    /**
     * Raccourci pour notification d'erreur
     */
    public function error(User $user, string $title, string $message, array $data = [])
    {
        return $this->send($user, $title, $message, 'error', $data);
    }

    /**
     * Raccourci pour notification d'information
     */
    public function info(User $user, string $title, string $message, array $data = [])
    {
        return $this->send($user, $title, $message, 'info', $data);
    }
}
