<?php

use App\Http\Controllers\AuthController;
use App\Http\Controllers\AdminController;
use App\Http\Controllers\DeviceTokenController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

// Routes d'auth publiques — limite générale 5 req/min par IP
Route::middleware(['throttle:5,1'])->group(function () {
    Route::post('/auth/register', [AuthController::class, 'register']);
    Route::post('/auth/verify-otp', [AuthController::class, 'verifyOtp']);
    Route::post('/auth/forgot-password', [AuthController::class, 'forgotPassword']);
    Route::post('/auth/reset-password', [AuthController::class, 'resetPassword']);
});

// Login : rate limiter nommé double (IP + identifiant) — anti-brute-force ciblé
Route::middleware(['throttle:login'])->group(function () {
    Route::post('/auth/login', [AuthController::class, 'login']);
});

// FedaPay Webhook et Callback (Public)
Route::post('/webhook/fedapay', [\App\Http\Controllers\TransactionController::class, 'handleWebhook']);
Route::get('/transactions/callback', [\App\Http\Controllers\TransactionController::class, 'handleCallback']);

// Didit KYC Webhook (Public — appelé par Didit)
Route::post('/webhook/didit', [\App\Http\Controllers\KYCController::class, 'webhook']);

// Protected routes
Route::middleware('auth:sanctum')->group(function () {
    Route::post('/auth/logout', [AuthController::class, 'logout']);
    Route::get('/me', [AuthController::class, 'me']);
    
    // Changement de mot de passe (utilisateur connecté)
    Route::post('/auth/change-password', [AuthController::class, 'changePassword']);

    // KYC Didit — max 5 tentatives de démarrage par tranche de 10 minutes
    Route::post('/kyc/start',   [\App\Http\Controllers\KYCController::class, 'startVerification'])->middleware('throttle:5,10');
    Route::post('/kyc/refresh', [\App\Http\Controllers\KYCController::class, 'refreshStatus'])->middleware('throttle:10,1');

    // Sécurité & 2FA
    Route::post('/auth/2fa/toggle', [AuthController::class, 'toggle2FA']);
    
    // Protection agressive: max 3 envois par minute pour éviter le spam email/SMS
    Route::middleware(['throttle:3,1'])->group(function () {
        Route::post('/auth/2fa/send', [AuthController::class, 'send2FACode']);
    });

    // Protection anti-bruteforce: max 5 tentatives par minute pour le code
    Route::middleware(['throttle:5,1'])->group(function () {
        Route::post('/auth/2fa/verify', [AuthController::class, 'verify2FA']);
    });
    
    // Admin Routes — throttle 120 req/min par IP (protection scraping et brute-force)
    Route::prefix('admin')->middleware(['ensureAdmin', 'throttle:120,1'])->group(function () {
        Route::get('/stats', [AdminController::class, 'getStats']);
        Route::get('/users', [AdminController::class, 'getUsers']);
        Route::get('/plans', [AdminController::class, 'getPlans']);
        Route::get('/tontines', [AdminController::class, 'getTontines']);
        Route::get('/wallets', [AdminController::class, 'getWallets']);
        Route::get('/transactions', [AdminController::class, 'getTransactions']);
        Route::get('/anomalies', [AdminController::class, 'getAnomalies']);
        Route::get('/ledger/integrity', [AdminController::class, 'getLedgerIntegrity']);
        Route::post('/withdrawals/{id}/approve', [AdminController::class, 'approveWithdrawal']);
        Route::post('/withdrawals/{id}/reject', [AdminController::class, 'rejectWithdrawal']);
        Route::get('/kyc/pending', [AdminController::class, 'getPendingKYC']);
        Route::post('/users/{id}/toggle-status', [AdminController::class, 'toggleUserStatus']);
        Route::post('/users/{id}/reset-password', [AdminController::class, 'resetUserPassword']);
        Route::delete('/users/{id}', [AdminController::class, 'deleteUser']);
        Route::delete('/plans/{id}', [AdminController::class, 'deletePlan']);
        Route::post('/users/{id}/restore', [AdminController::class, 'restoreUser']);
        Route::post('/plans/{id}/restore', [AdminController::class, 'restorePlan']);
        Route::get('/trash', [AdminController::class, 'getTrash']);
        Route::get('/audit-logs', [AdminController::class, 'getAuditLogs']);
        // Détail complet d'un utilisateur (plans, wallet, transactions)
        Route::get('/users/{id}/details', [AdminController::class, 'getUserDetails']);
        Route::get('/users/{id}/analytics', [AdminController::class, 'getUserAnalytics']);
        // Approuver / Rejeter un document KYC
        Route::post('/kyc/{id}/approve', [AdminController::class, 'approveKYC']);
        Route::post('/kyc/{id}/reject',  [AdminController::class, 'rejectKYC']);
        // Envoyer une notification directe à un utilisateur
        Route::post('/users/{id}/notify', [AdminController::class, 'sendNotification']);
    });

    // Tokens FCM pour notifications push
    Route::post('/device-tokens', [DeviceTokenController::class, 'store']);
    Route::delete('/device-tokens', [DeviceTokenController::class, 'destroy']);

    // Analytics comportemental
    Route::get('/analytics/me', [\App\Http\Controllers\AnalyticsController::class, 'userMetrics']);
    Route::get('/analytics/tontines/{id}/members', [\App\Http\Controllers\AnalyticsController::class, 'tontineReliability']);

    // Dashboard
    Route::get('/dashboard', [\App\Http\Controllers\DashboardController::class, 'index']);
    Route::post('/contribution-schedules/dismiss-all', [\App\Http\Controllers\DashboardController::class, 'dismissAllAlerts']);
    Route::post('/contribution-schedules/{id}/dismiss-alert', [\App\Http\Controllers\DashboardController::class, 'dismissAlert']);

    // User Profile
    Route::post('/user/profile', [\App\Http\Controllers\UserController::class, 'updateProfile']);
    Route::delete('/user/account', [\App\Http\Controllers\UserController::class, 'deleteAccount']);

    // Cotisation routes (individual savings plans)
    Route::middleware(['throttle:60,1'])->group(function () {
        Route::get('/cotisations/presets', [\App\Http\Controllers\CotisationController::class, 'presets']);
        Route::post('/cotisations', [\App\Http\Controllers\CotisationController::class, 'store']);
        Route::post('/cotisations/{id}/freeze-response', [\App\Http\Controllers\CotisationController::class, 'freezeResponse']);
        Route::post('/cotisations/{id}/cancel', [\App\Http\Controllers\CotisationController::class, 'cancel']);
        Route::post('/cotisations/{id}/claim', [\App\Http\Controllers\CotisationController::class, 'releaseFunds']);
    });

    // Wallet routes
    Route::middleware(['throttle:60,1'])->group(function () {
        Route::get('/wallet', [\App\Http\Controllers\WalletController::class, 'index']);
        Route::get('/wallet/summary', [\App\Http\Controllers\WalletController::class, 'summary']);
    });

    // Plans & Transactions with moderate rate limiting
    Route::middleware(['throttle:60,1'])->group(function () {
        Route::apiResource('plans', \App\Http\Controllers\PlanController::class);

        // Dépôt vers le wallet via FedaPay
        Route::post('/transactions/deposit', [\App\Http\Controllers\TransactionController::class, 'deposit'])->middleware('risk:deposit');

        // Alimentation d'un plan depuis le wallet (remplace /transfer)
        Route::post('/transactions/fund-plan', [\App\Http\Controllers\TransactionController::class, 'fundPlan']);
        Route::post('/transactions/transfer', [\App\Http\Controllers\TransactionController::class, 'fundPlan']); // compat

        // Retrait depuis le wallet
        Route::post('/transactions/withdraw', [\App\Http\Controllers\TransactionController::class, 'withdraw'])->middleware('risk:withdrawal');

        // Cotisation manuelle (alias fundPlan)
        Route::post('/transactions', [\App\Http\Controllers\TransactionController::class, 'fundPlan']);
    });

    // General routes (throttle identique aux autres routes plans/transactions)
    Route::middleware(['throttle:60,1'])->group(function () {
        Route::get('/transactions/history', [\App\Http\Controllers\TransactionController::class, 'history']);
    });

    // Notifications routes
    Route::get('/notifications', [\App\Http\Controllers\NotificationController::class, 'index']);
    Route::post('/notifications/{id}/read', [\App\Http\Controllers\NotificationController::class, 'markAsRead']);
    Route::post('/notifications/read-all', [\App\Http\Controllers\NotificationController::class, 'markAllAsRead']);
    Route::delete('/notifications/read', [\App\Http\Controllers\NotificationController::class, 'deleteAllRead']);
    Route::delete('/notifications/{id}', [\App\Http\Controllers\NotificationController::class, 'destroy']);

    // Tontines routes
    Route::middleware(['throttle:60,1'])->group(function () {
        // Créer une tontine
        Route::post('/tontines', [\App\Http\Controllers\TontineController::class, 'store']);

        // Lister les tontines de l'utilisateur
        Route::get('/tontines', [\App\Http\Controllers\TontineController::class, 'index']);

        // Inviter un membre
        Route::post('/tontines/{id}/invite', [\App\Http\Controllers\TontineController::class, 'invite']);

        // Rejoindre une tontine via token
        Route::post('/tontines/join/{token}', [\App\Http\Controllers\TontineController::class, 'join']);

        // Définir l'ordre de rotation (drag-and-drop admin)
        Route::post('/tontines/{id}/set-order', [\App\Http\Controllers\TontineController::class, 'setOrder']);

        // Verrouiller l'ordre (immuable après cette action)
        Route::post('/tontines/{id}/lock-order', [\App\Http\Controllers\TontineController::class, 'lockOrder']);

        // Démarrer la tontine (ordre doit être verrouillé)
        Route::post('/tontines/{id}/start', [\App\Http\Controllers\TontineController::class, 'start']);

        // Obtenir les tours
        Route::get('/tontines/{id}/turns', [\App\Http\Controllers\TontineController::class, 'turns']);

        // Obtenir les membres
        Route::get('/tontines/{id}/members', [\App\Http\Controllers\TontineController::class, 'members']);

        // Détails d'une tontine
        Route::get('/tontines/{id}', [\App\Http\Controllers\TontineController::class, 'show']);

        // Supprimer une tontine en setup (aucun invité)
        Route::delete('/tontines/{id}', [\App\Http\Controllers\TontineController::class, 'destroy']);

        // Exclure un membre (admin uniquement)
        Route::post('/tontines/{id}/members/{memberId}/exclude', [\App\Http\Controllers\TontineController::class, 'exclude']);

        // Chat de la tontine (polling)
        Route::get('/tontines/{id}/messages', [\App\Http\Controllers\MessageController::class, 'index']);
        Route::post('/tontines/{id}/messages', [\App\Http\Controllers\MessageController::class, 'store']);

        // ── Micro-prêts (FinancingService) ─────────────────────────────────
        Route::get('/financing/eligibility',          [\App\Http\Controllers\FinancingController::class, 'eligibility']);
        Route::post('/financing/simulate',            [\App\Http\Controllers\FinancingController::class, 'simulate']);
        Route::post('/financing/apply',               [\App\Http\Controllers\FinancingController::class, 'apply']);
        Route::get('/financing/my',                   [\App\Http\Controllers\FinancingController::class, 'myLoans']);
        Route::get('/financing/my/active',            [\App\Http\Controllers\FinancingController::class, 'activeLoan']);
        Route::post('/financing/repay/{repaymentId}', [\App\Http\Controllers\FinancingController::class, 'repay']);
    });
});

// Route publique pour aperçu de tontine (sans authentification)
Route::get('/tontines/preview/{token}', [\App\Http\Controllers\TontineController::class, 'preview']);
