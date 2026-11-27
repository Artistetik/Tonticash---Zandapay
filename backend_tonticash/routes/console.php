<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

// ⏱️ Expirer les transactions pending toutes les minutes
Schedule::command('transactions:expire')->everyMinute();

// 💼 Vérifier l'état des cotisations : geler les retardataires, débloquer les pénalités, notifier les milestones
// Tourne deux fois par jour pour ne pas manquer les déblocages
Schedule::command('cotisations:check-status')->twiceDaily(8, 20);

// 📅 Envoyer les rappels de cotisation et notifications de plans débloqués tous les jours à 8h
Schedule::command('notifications:send-reminders')->dailyAt('08:00');

// 🧹 Nettoyer les anciennes notifications lues tous les dimanches à minuit
Schedule::command('notifications:clean-old')->weekly()->sundays()->at('00:00');

// 🤝 Vérifier les délais de grâce des tontines toutes les heures
Schedule::command('tontine:check-grace-periods')->hourly();

// 🏆 Recalculer et persister les credit scores chaque nuit à 2h00
Schedule::command('score:compute')->dailyAt('02:00');

// 💳 Vérifier les remboursements de prêts en retard chaque matin à 9h00
Schedule::command('loans:check-repayments')->dailyAt('09:00');

// ⚖️ Vérifier l'invariant comptable (SUM débits = SUM crédits) et la cohérence wallet/ledger chaque nuit à 3h00
Schedule::command('finance:verify-integrity --alert-only')->dailyAt('03:00');

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');
