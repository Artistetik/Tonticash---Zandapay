<?php

namespace App\Observers;

use App\Jobs\SendFcmNotification;
use App\Models\Notification as AppNotification;

class NotificationObserver
{
    /**
     * Déclenché après chaque création d'une notification in-app.
     * Dispatch un job en file d'attente → ne bloque pas la réponse HTTP.
     */
    public function created(AppNotification $notification): void
    {
        SendFcmNotification::dispatch(
            $notification->user_id,
            $notification->title,
            $notification->message,
            ['type' => $notification->type, 'notification_id' => (string) $notification->id]
        );
    }
}
