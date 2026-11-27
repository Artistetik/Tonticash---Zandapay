<?php

namespace App\Services;

use App\Mail\OtpMail;
use App\Mail\WelcomeMail;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Log;

class MailService
{
    /**
     * Envoie le code OTP professionnellement.
     * Utilise les files d'attente (queues) via ShouldQueue sur le Mailable.
     */
    public function sendOtp($email, $otp, $userName)
    {
        Mail::to($email)->send(new OtpMail($otp, $userName));
        return true;
    }

    /**
     * Notification d'activation de compte (Bienvenue).
     */
    public function sendWelcomeEmail($user)
    {
        Mail::to($user->email)->send(new WelcomeMail($user));
        return true;
    }

    /**
     * Envoie le code OTP de réinitialisation de mot de passe.
     */
    public function sendPasswordReset($email, $otp, $userName)
    {
        Mail::to($email)->send(new \App\Mail\ResetPasswordMail($otp, $userName));
        return true;
    }
}
