<?php

namespace App\Providers;

use App\Events\LoanDefaulted;
use App\Events\LoanDisbursed;
use App\Listeners\SendLoanNotification;
use App\Listeners\UpdateCreditScoreOnDefault;
use App\Models\Notification as AppNotification;
use App\Observers\NotificationObserver;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        $this->configureRateLimiting();

        // Observer FCM : envoie un push à chaque création de notification in-app
        AppNotification::observe(NotificationObserver::class);

        // Événements métier — Micro-prêts
        Event::listen(LoanDisbursed::class, SendLoanNotification::class);
        Event::listen(LoanDefaulted::class, UpdateCreditScoreOnDefault::class);
    }

    /**
     * Définit les rate limiters nommés de l'application.
     *
     * - "login"  : 5 tentatives/min par IP + par identifiant soumis.
     *              Protège contre le brute-force ciblé (même user, IPs différentes)
     *              ET contre les attaques distribuées (même IP, users différents).
     *
     * - "otp"    : 3 envois d'OTP par minute par IP (anti-spam SMS/mail).
     */
    protected function configureRateLimiting(): void
    {
        // Login : double verrou IP + identifiant
        RateLimiter::for('login', function (Request $request) {
            $identifier = mb_strtolower((string) $request->input('phone', $request->input('email', '')));

            return [
                Limit::perMinute(5)->by('ip:' . $request->ip()),
                Limit::perMinute(5)->by('id:' . $identifier),
            ];
        });

        // OTP send : par IP uniquement (pas d'identifiant disponible avant auth)
        RateLimiter::for('otp', function (Request $request) {
            return Limit::perMinute(3)->by($request->ip());
        });
    }
}
