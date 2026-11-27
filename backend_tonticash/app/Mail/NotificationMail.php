<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class NotificationMail extends Mailable
{
    use Queueable, SerializesModels;

    public string $title;
    public string $notifMessage;
    public string $type;
    public ?string $actionUrl;
    public ?string $actionText;
    public array $data;

    /**
     * Create a new message instance.
     * Note: on utilise $notifMessage au lieu de $message car Laravel réserve $message dans les vues Mailable.
     */
    public function __construct(string $title, string $notifMessage, string $type = 'info', ?string $actionUrl = null, ?string $actionText = 'Voir plus', array $data = [])
    {
        $this->title = $title;
        $this->notifMessage = $notifMessage;
        $this->type = $type;
        $this->actionUrl = $actionUrl;
        $this->actionText = $actionText;
        $this->data = $data;
    }

    /**
     * Get the message envelope.
     */
    public function envelope(): Envelope
    {
        return new Envelope(
            subject: $this->title,
        );
    }

    /**
     * Get the message content definition.
     */
    public function content(): Content
    {
        $view = 'emails.notification';
        
        if ($this->type === 'deposit_success') {
            $view = 'emails.deposit_success';
        } elseif ($this->type === 'deposit_failed') {
            $view = 'emails.deposit_failed';
        } elseif ($this->type === 'payout_received') {
            $view = 'emails.payout_received';
        }

        return new Content(
            view: $view,
            with: array_merge([
                'title' => $this->title,
                'notifMessage' => $this->notifMessage,
                'type' => $this->type,
                'actionUrl' => $this->actionUrl,
                'actionText' => $this->actionText,
            ], $this->data)
        );
    }

    /**
     * Get the attachments for the message.
     *
     * @return array<int, \Illuminate\Mail\Mailables\Attachment>
     */
    public function attachments(): array
    {
        return [];
    }
}
