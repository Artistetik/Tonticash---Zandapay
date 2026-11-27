<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use App\Models\Plan;
use App\Models\User;
use App\Models\Wallet;

class UserController extends Controller
{
    public function updateProfile(Request $request)
    {
        $user = $request->user();
        // Ne pas logger les valeurs sensibles (téléphone, email en clair)
        Log::info('Profile update attempt', ['user_id' => $user->id, 'fields' => array_keys($request->except('profileImage'))]);

        try {
            $validated = $request->validate([
                'name'         => ['sometimes', 'required', 'string', 'max:255'],
                'email'        => ['sometimes', 'required', 'string', 'email', 'max:255', Rule::unique('users')->ignore($user->id)],
                // phone chiffré en DB → Rule::unique ne fonctionne pas sur champ chiffré
                // La vérification d'unicité est faite manuellement via phone_hash ci-dessous
                'phone'        => ['sometimes', 'required', 'string', 'max:255'],
                'profileImage' => ['nullable', 'string'],
            ]);

            $user->fill(array_filter($validated, function ($key) {
                return in_array($key, ['name', 'email', 'phone']);
            }, ARRAY_FILTER_USE_KEY));

            // Vérification manuelle d'unicité du téléphone via phone_hash
            // (Rule::unique est inefficace sur un champ chiffré)
            if (isset($validated['phone'])) {
                $newHash = hash('sha256', User::normalizePhone($validated['phone']));
                if (User::where('phone_hash', $newHash)->where('id', '!=', $user->id)->exists()) {
                    return response()->json([
                        'message' => 'Ce numéro de téléphone est déjà utilisé par un autre compte.',
                        'errors'  => ['phone' => ['Ce numéro est déjà utilisé.']],
                    ], 422);
                }
            }

            // Si le téléphone a changé, invalider le KYC : le numéro doit correspondre
            // à la carte SIM de l'utilisateur vérifié, donc on repart de zéro
            if ($user->isDirty('phone') && $user->kyc_status === 'approved') {
                $user->kyc_status     = 'not_started';
                $user->kyc_session_id = null; // Efface l'ancienne session Didit pour éviter qu'un /kyc/refresh la réapprouve
                Log::info('KYC invalidé suite au changement de téléphone', ['user_id' => $user->id]);
            }

            if (!empty($validated['profileImage'])) {
                $image = $validated['profileImage'];
                Log::info('Processing profile image', ['type' => str_starts_with($image, '/avatars/') ? 'predefined' : 'upload']);

                if (str_starts_with($image, '/avatars/')) {
                    $user->profile_photo_path = $image;
                } elseif (preg_match('/^data:image\/(\w+);base64,/', $image, $type)) {
                    $image = substr($image, strpos($image, ',') + 1);
                    $type  = strtolower($type[1]);

                    if (!in_array($type, ['jpg', 'jpeg', 'gif', 'png', 'webp'])) {
                        $type = 'png';
                    }

                    $image     = str_replace(' ', '+', $image);
                    $imageName = 'profile_' . $user->id . '_' . time() . '.' . $type;

                    Storage::disk('public')->put('profile_photos/' . $imageName, base64_decode($image));
                    $user->profile_photo_path = 'storage/profile_photos/' . $imageName;
                }
            } elseif ($request->has('profileImage') && $validated['profileImage'] === null) {
                $user->profile_photo_path = null;
            }

            $user->save();
            Log::info('Profile updated successfully', ['user_id' => $user->id]);

            return response()->json([
                'message' => 'Profil mis à jour avec succès',
                'user'    => $user,
            ]);
        } catch (\Exception $e) {
            Log::error('Profile update failed', ['error' => $e->getMessage()]);
            return response()->json(['message' => 'Erreur lors de la mise à jour du profil'], 500);
        }
    }

    public function deleteAccount(Request $request)
    {
        $user = $request->user();

        // Bloquer si des plans actifs ont encore des fonds
        $activePlansWithFunds = Plan::where('user_id', $user->id)
            ->whereIn('status', ['active', 'frozen', 'pending'])
            ->where('current_amount', '>', 0)
            ->exists();

        if ($activePlansWithFunds) {
            return response()->json([
                'message' => 'Impossible de supprimer votre compte : vous avez des fonds bloqués dans des plans actifs. Retirez vos fonds avant de continuer.',
            ], 422);
        }

        // Bloquer si le portefeuille contient encore des fonds disponibles
        $wallet = Wallet::where('user_id', $user->id)->first();
        if ($wallet && $wallet->available_balance > 0) {
            return response()->json([
                'message' => 'Impossible de supprimer votre compte : vous avez ' . number_format($wallet->available_balance, 0, ',', ' ') . ' FCFA disponibles dans votre portefeuille. Retirez vos fonds avant de continuer.',
            ], 422);
        }

        try {
            DB::transaction(function () use ($user) {
                // Révoquer tous les tokens Sanctum
                $user->tokens()->delete();

                // Anonymiser les données personnelles (RGPD)
                $user->update([
                    'name'               => 'Utilisateur supprimé',
                    'email'              => 'deleted_' . $user->id . '@deleted.zandapay',
                    'phone'              => null,
                    'profile_photo_path' => null,
                    'is_active'          => false,
                    'kyc_status'         => null,
                    'kyc_session_id'     => null,
                ]);

                // Supprimer les plans sans fonds
                Plan::where('user_id', $user->id)->delete();
            });

            Log::info('Compte supprimé', ['user_id' => $user->id]);

            return response()->json(['message' => 'Votre compte a été supprimé avec succès.']);

        } catch (\Exception $e) {
            Log::error('deleteAccount error', ['user_id' => $user->id, 'error' => $e->getMessage()]);
            return response()->json(['message' => 'Une erreur est survenue lors de la suppression du compte.'], 500);
        }
    }
}
