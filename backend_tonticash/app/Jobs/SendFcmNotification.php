<?php

namespace App\Jobs;

use App\Services\FCMService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Log;

class SendFcmNotification implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    /**
     * Nombre de tentatives en cas d'échec.
     */
    public int $tries = 2;

    /**
     * Timeout en secondes pour l'appel Firebase.
     */
    public int $timeout = 30;

    public function __construct(
        private readonly int    $userId,
        private readonly string $title,
        private readonly string $body,
        private readonly array  $data = [],
    ) {}

    public function handle(FCMService $fcm): void
    {
        $fcm->sendToUser(
            userId: $this->userId,
            title:  $this->title,
            body:   $this->body,
            data:   $this->data,
        );
    }

    public function failed(\Throwable $e): void
    {
        Log::warning('SendFcmNotification job failed', [
            'user_id' => $this->userId,
            'title'   => $this->title,
            'error'   => $e->getMessage(),
        ]);
    }
}
