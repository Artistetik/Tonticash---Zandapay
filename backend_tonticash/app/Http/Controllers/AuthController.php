<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Services\NotificationService;
use App\Services\MailService;
use App\Mail\NewLoginAlertMail;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Validation\ValidationException;
use Illuminate\Support\Facades\Log;

/**
 * @group Authentification
 *
 * Inscription, connexion, OTP, 2FA, réinitialisation de mot de passe.
 */
class AuthController extends Controller
{
    public function __construct(
        private NotificationService $notificationService,
        private MailService $mailService
    ) {}

    public function register(Request $request)
    {
        try {
            if ($request->phone) {
                $cleanPhone = preg_replace('/\s+/', '', $request->phone);
                // Normalisation E.164 avant hash pour cohérence avec login() et le saving hook du modèle
                $request->merge([
                    'phone' => $cleanPhone,
                    'phone_hash' => hash('sha256', User::normalizePhone($cleanPhone)),
                ]);
            }

            $request->validate([
                'firstname' => 'required|string|max:100',
                'lastname' => 'required|string|max:100',
                'phone' => 'nullable|string|max:255',
                'email' => 'required|string|email|max:255',
                'password' => 'required|string|min:8|confirmed',
                'date_of_birth' => 'nullable|date',
                'country' => 'nullable|string|max:100',
                'civility' => 'nullable|in:m,mme',
            ]);

            $otp = str_pad(random_int(0, 999999), 6, '0', STR_PAD_LEFT);

            // Si un compte INACTIF existe déjà avec cet email → renvoyer un nouveau OTP
            $existingInactive = User::where('email', $request->email)
                ->where('is_active', false)
                ->first();

            if ($existingInactive) {
                $existingInactive->update([
                    'otp_code'       => $otp,
                    'otp_expires_at' => now()->addMinutes(10),
                    'password'       => Hash::make($request->password),
                ]);

                try {
                    $this->mailService->sendOtp($existingInactive->email, $otp, $existingInactive->name);
                } catch (\Exception $e) {
                    Log::error('Erreur envoi OTP (renvoi) : ' . $e->getMessage());
                    return response()->json(['message' => 'Erreur lors de l\'envoi du code de vérification. Veuillez réessayer.'], 500);
                }

                return response()->json([
                    'message' => 'Un nouveau code a été envoyé à ' . $existingInactive->email,
                    'user'    => $existingInactive,
                ], 200);
            }

            // Vérifier doublons (compte ACTIF)
            if (User::where('email', $request->email)->where('is_active', true)->exists()) {
                return response()->json([
                    'message' => 'Les données fournies sont invalides.',
                    'errors'  => ['email' => ['Cette adresse email est déjà utilisée par un compte actif.']],
                ], 422);
            }
            if ($request->phone_hash && User::where('phone_hash', $request->phone_hash)->where('is_active', true)->exists()) {
                return response()->json([
                    'message' => 'Les données fournies sont invalides.',
                    'errors'  => ['phone' => ['Ce numéro est déjà utilisé par un compte actif.']],
                ], 422);
            }

            $user = User::create([
                'name'           => trim($request->firstname . ' ' . $request->lastname),
                'civility'       => $request->civility,
                'phone'          => $request->phone,
                'email'          => $request->email,
                'password'       => Hash::make($request->password),
                'otp_code'       => $otp,
                'otp_expires_at' => now()->addMinutes(10),
                'date_of_birth'  => $request->date_of_birth,
                'country'        => $request->country,
            ]);

            try {
                $this->mailService->sendOtp($user->email, $otp, $user->name);
            } catch (\Exception $e) {
                Log::error('Erreur envoi OTP (inscription) : ' . $e->getMessage());
                return response()->json(['message' => 'Inscription enregistrée mais erreur lors de l\'envoi du code. Veuillez réessayer.'], 500);
            }

            return response()->json([
                'message' => 'Inscription réussie. Veuillez vérifier votre email.',
                'user' => $user,
            ], 201);
        } catch (ValidationException $e) {
            return response()->json([
                'message' => 'Les données fournies sont invalides.',
                'errors' => $e->errors()
            ], 422);
        } catch (\Exception $e) {
            Log::error('Registration error: ' . $e->getMessage());
            return response()->json(['message' => 'Une erreur inattendue est survenue. Veuillez réessayer.'], 500);
        }
    }

    public function verifyOtp(Request $request)
    {
        $request->validate([
            'email' => 'required|email',
            'otp_code' => 'required|string|size:6',
        ]);

        $user = User::where('email', $request->email)
            ->where('otp_code', $request->otp_code)
            ->where('otp_expires_at', '>', now())
            ->first();

        if (!$user) {
            return response()->json(['message' => 'Code invalide ou expiré.'], 422);
        }

        $user->is_active = true;
        $user->otp_code = null;
        $user->otp_expires_at = null;
        $user->email_verified_at = now();
        $user->save();

        $token = $user->createToken('auth_token')->plainTextToken;

        return response()->json([
            'message' => 'Email vérifié avec succès.',
            'access_token' => $token,
            'token_type' => 'Bearer',
            'user' => $user->load('wallet')
        ]);
    }

    public function login(Request $request)
    {
        // Accepte 'phone' ou 'email' comme champ d'identifiant (le frontend envoie 'phone')
        $login    = trim($request->input('phone') ?: $request->input('email') ?: '');
        $password = $request->input('password', '');

        if (!$login || !$password) {
            return response()->json(['message' => 'L\'identifiant et le mot de passe sont requis.'], 422);
        }

        // Normaliser pour la recherche par hash
        $normalized = User::normalizePhone($login);
        $phoneHash  = hash('sha256', $normalized);

        // 1. Chercher par email (exact)
        // 2. Chercher par phone_hash (nouveaux utilisateurs — téléphone chiffré)
        $candidates = User::where('email', $login)
            ->orWhere('phone_hash', $phoneHash)
            ->get();

        $matchedUser = null;
        foreach ($candidates as $candidate) {
            if (Hash::check($password, $candidate->password)) {
                $matchedUser = $candidate;
                break;
            }
        }

        // Fallback : anciens utilisateurs dont le téléphone était stocké en clair
        if (!$matchedUser) {
            $allUsers = User::whereNotNull('phone')->whereNull('phone_hash')->get();
            foreach ($allUsers as $candidate) {
                // getPhoneAttribute déchiffre ou retourne la valeur brute
                $storedPhone = $candidate->phone;
                if (
                    User::normalizePhone($storedPhone) === $normalized
                    && Hash::check($password, $candidate->password)
                ) {
                    $matchedUser = $candidate;
                    // Backfill phone_hash pour éviter ce fallback à l'avenir
                    $candidate->phone_hash = $phoneHash;
                    $candidate->saveQuietly();
                    break;
                }
            }
        }

        if (!$matchedUser) {
            return response()->json(['message' => 'Les identifiants sont incorrects.'], 401);
        }

        if (!$matchedUser->is_active) {
            return response()->json(['message' => 'Compte non activé. Vérifiez votre email.'], 403);
        }

        $currentIp    = $request->ip();
        // Sanitize: forcer UTF-8 valide et tronquer à la limite de la colonne (500 chars)
        $rawAgent     = $request->userAgent() ?? '';
        $currentAgent = mb_substr(mb_convert_encoding($rawAgent, 'UTF-8', 'UTF-8'), 0, 500);

        // Détecter nouvel appareil / nouvelle IP (seulement si déjà connecté au moins une fois)
        $isNewDevice = $matchedUser->last_login_ip !== null && (
            $matchedUser->last_login_ip !== $currentIp ||
            $matchedUser->last_login_user_agent !== $currentAgent
        );

        // Mettre à jour les infos de dernière connexion
        $matchedUser->last_login_ip         = $currentIp;
        $matchedUser->last_login_user_agent = $currentAgent;
        $matchedUser->last_login_at         = now();
        $matchedUser->saveQuietly();

        // Envoyer l'alerte email si nouvel appareil/IP détecté
        // defer() expédie l'email APRÈS que la réponse HTTP est envoyée au client
        // → le login est instantané même si le serveur SMTP est lent ou injoignable
        if ($isNewDevice) {
            $emailTo  = $matchedUser->email;
            $userName = $matchedUser->name;
            $userId   = $matchedUser->id;
            defer(function () use ($emailTo, $userName, $currentIp, $currentAgent, $userId) {
                try {
                    Mail::to($emailTo)->send(
                        new NewLoginAlertMail($userName, $currentIp, $currentAgent, now())
                    );
                    Log::info('NewLoginAlert envoyé', ['user_id' => $userId, 'ip' => $currentIp]);
                } catch (\Exception $e) {
                    Log::warning('NewLoginAlert échec envoi', ['user_id' => $userId, 'error' => $e->getMessage()]);
                }
            });
        }

        $token = $matchedUser->createToken('auth_token')->plainTextToken;

        return response()->json([
            'access_token' => $token,
            'token_type'   => 'Bearer',
            'user'         => $matchedUser->load('wallet'),
        ]);
    }

    public function logout(Request $request)
    {
        $request->user()->currentAccessToken()->delete();
        return response()->json(['message' => 'Déconnecté avec succès.']);
    }

    public function forgotPassword(Request $request)
    {
        $request->validate(['email' => 'required|email']);
        $user = User::where('email', $request->email)->first();
        
        if ($user) {
            $otp = str_pad(random_int(0, 999999), 6, '0', STR_PAD_LEFT);
            $user->update([
                'otp_code' => $otp,
                'otp_expires_at' => now()->addMinutes(15)
            ]);

            try {
                $this->mailService->sendPasswordReset($user->email, $otp, $user->name);
            } catch (\Exception $e) {
                Log::error('Erreur envoi email reset password : ' . $e->getMessage());
            }
        }

        return response()->json(['message' => 'Si cet email est reconnu, un code a été envoyé.']);
    }

    public function resetPassword(Request $request)
    {
        $request->validate([
            'email' => 'required|email',
            'otp_code' => 'required|string',
            'password' => 'required|min:8|confirmed',
        ]);

        $user = User::where('email', $request->email)
            ->where('otp_code', $request->otp_code)
            ->where('otp_expires_at', '>', now())
            ->first();

        if (!$user) {
            return response()->json(['message' => 'Code invalide ou expiré.'], 422);
        }

        $user->update([
            'password' => Hash::make($request->password),
            'otp_code' => null,
            'otp_expires_at' => null
        ]);

        return response()->json(['message' => 'Mot de passe réinitialisé avec succès.']);
    }

    public function changePassword(Request $request)
    {
        $request->validate([
            'current_password'      => 'required|string',
            'password'              => 'required|min:8|confirmed|regex:/[A-Z]/|regex:/[0-9]/',
            'password_confirmation' => 'required|string',
        ], [
            'password.regex'    => 'Le nouveau mot de passe doit contenir au moins une majuscule et un chiffre.',
            'password.min'      => 'Le nouveau mot de passe doit contenir au moins 8 caractères.',
            'password.confirmed'=> 'Les mots de passe ne correspondent pas.',
        ]);

        $user = $request->user();

        if (!Hash::check($request->current_password, $user->password)) {
            return response()->json(['message' => 'Le mot de passe actuel est incorrect.'], 422);
        }

        if (Hash::check($request->password, $user->password)) {
            return response()->json(['message' => 'Le nouveau mot de passe doit être différent de l\'ancien.'], 422);
        }

        $user->update(['password' => Hash::make($request->password)]);

        return response()->json(['message' => 'Mot de passe modifié avec succès.']);
    }

    public function me(Request $request)
    {
        return response()->json($request->user()->load('wallet'));
    }

    /**
     * Active ou désactive la double authentification.
     */
    public function toggle2FA(Request $request)
    {
        $user = $request->user();
        $user->update([
            'two_factor_enabled' => !$user->two_factor_enabled
        ]);

        $status = $user->two_factor_enabled ? 'activée' : 'désactivée';
        
        $this->notificationService->info(
            $user,
            "Sécurité : Double Authentification",
            "La double authentification par e-mail a été {$status} sur votre compte."
        );

        return response()->json([
            'success' => true,
            'enabled' => $user->two_factor_enabled,
            'message' => "La double authentification a été {$status}."
        ]);
    }

    /**
     * Génère et envoie un code 2FA par e-mail.
     */
    public function send2FACode(Request $request)
    {
        $user = $request->user();
        
        if (!$user->two_factor_enabled) {
            return response()->json(['message' => '2FA non activé'], 400);
        }

        $code = str_pad(random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        $user->update([
            'two_factor_code' => $code,
            'two_factor_expires_at' => now()->addMinutes(10)
        ]);

        try {
            $this->mailService->sendOtp($user->email, $code, $user->name);
        } catch (\Exception $e) {
            Log::error('Erreur envoi code 2FA : ' . $e->getMessage());
            return response()->json(['message' => 'Erreur lors de l\'envoi du code. Veuillez réessayer.'], 500);
        }

        return response()->json(['message' => 'Code envoyé par e-mail']);
    }

    /**
     * Vérifie le code 2FA.
     */
    public function verify2FA(Request $request)
    {
        $request->validate([
            'code' => 'required|string|size:6'
        ]);

        $user = $request->user();

        if ($user->two_factor_code === $request->code && $user->two_factor_expires_at && $user->two_factor_expires_at->isFuture()) {
            // Reset le code après usage
            $user->update([
                'two_factor_code' => null,
                'two_factor_expires_at' => null
            ]);

            return response()->json(['success' => true]);
        }

        return response()->json(['message' => 'Code invalide ou expiré'], 422);
    }
}
