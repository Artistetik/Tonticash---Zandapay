<?php

namespace App\Mail;

use Illuminate\Bus\Queueable;
use Illuminate\Mail\Mailable;
use Illuminate\Mail\Mailables\Content;
use Illuminate\Mail\Mailables\Envelope;
use Illuminate\Queue\SerializesModels;

class NewLoginAlertMail extends Mailable
{
    use Queueable, SerializesModels;

    public string $userName;
    public string $ipAddress;
    public string $userAgent;
    public string $loginAt;
    public string $device;
    public string $browser;

    public function __construct(string $userName, string $ipAddress, string $userAgent, \Carbon\Carbon $loginAt)
    {
        $this->userName  = $userName;
        $this->ipAddress = $ipAddress;
        $this->userAgent = $userAgent;
        $this->loginAt   = $loginAt->setTimezone('Africa/Brazzaville')->format('d/m/Y \à H\hi (T)');
        $this->device    = $this->parseDevice($userAgent);
        $this->browser   = $this->parseBrowser($userAgent);
    }

    public function envelope(): Envelope
    {
        return new Envelope(
            subject: '⚠️ Nouvelle connexion détectée sur votre compte Zandapay',
        );
    }

    public function content(): Content
    {
        return new Content(
            view: 'emails.new_login_alert',
        );
    }

    public function attachments(): array
    {
        return [];
    }

    // ─────────────────────────────────────────
    // Helpers User-Agent parsing (léger, sans dépendance)
    // ─────────────────────────────────────────

    private function parseDevice(string $ua): string
    {
        if (preg_match('/iPhone|iPad|iPod/i', $ua))  return 'Appareil Apple iOS';
        if (preg_match('/Android/i', $ua))            return 'Appareil Android';
        if (preg_match('/Windows Phone/i', $ua))      return 'Windows Phone';
        if (preg_match('/Windows/i', $ua))            return 'Ordinateur Windows';
        if (preg_match('/Macintosh|Mac OS X/i', $ua)) return 'Mac / MacBook';
        if (preg_match('/Linux/i', $ua))              return 'Ordinateur Linux';
        return 'Appareil inconnu';
    }

    private function parseBrowser(string $ua): string
    {
        if (preg_match('/Edg\//i', $ua))          return 'Microsoft Edge';
        if (preg_match('/OPR\//i', $ua))           return 'Opera';
        if (preg_match('/Chrome\//i', $ua))        return 'Google Chrome';
        if (preg_match('/Firefox\//i', $ua))       return 'Mozilla Firefox';
        if (preg_match('/Safari\//i', $ua))        return 'Safari';
        if (preg_match('/MSIE|Trident/i', $ua))    return 'Internet Explorer';
        return 'Navigateur inconnu';
    }
}
