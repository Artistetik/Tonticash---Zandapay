<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    /** @use HasFactory<\Database\Factories\UserFactory> */
    use HasApiTokens, HasFactory, Notifiable, SoftDeletes;

    /**
     * The attributes that are mass assignable.
     *
     * @var list<string>
     */
    protected $fillable = [
        'name',
        'civility',
        'phone',
        'phone_hash',
        'email',
        'password',
        'role',
        'is_active',
        'otp_code',
        'otp_expires_at',
        'email_verified_at',
        'two_factor_enabled',
        'two_factor_code',
        'two_factor_expires_at',
        'fcm_token',
        'date_of_birth',
        'country',
        'profile_photo_path',
        'last_login_ip',
        'last_login_user_agent',
        'last_login_at',
        'kyc_session_id',
        'kyc_status',
        'credit_score',
        'credit_score_updated_at',
        'credit_unlock_notified',
    ];

    /**
     * The attributes that should be hidden for serialization.
     *
     * @var list<string>
     */
    protected $hidden = [
        'password',
        'remember_token',
        'phone_hash',            // Hash SHA256 du téléphone — inutile au frontend
        'last_login_user_agent', // Données internes de tracking, non nécessaires au frontend
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'otp_expires_at' => 'datetime',
            'two_factor_expires_at' => 'datetime',
            'two_factor_enabled' => 'boolean',
            'password' => 'hashed',
            'date_of_birth' => 'date',
            'last_login_at' => 'datetime',
            'credit_score_updated_at' => 'datetime',
            'credit_unlock_notified' => 'boolean',
            // Nous ne mettons plus 'encrypted' ici car cela cause des crashs sur les anciennes données
            // Nous gérons cela manuellement avec des accessors/mutators "Safe"
        ];
    }

    /**
     * Accesseur sécurisé pour le téléphone (Auto-déchiffrement)
     */
    public function getPhoneAttribute($value)
    {
        if (empty($value)) return $value;
        try {
            return decrypt($value);
        } catch (\Exception $e) {
            // Ne jamais exposer la valeur chiffrée brute en cas d'échec de déchiffrement.
            // Les anciennes données non chiffrées doivent être migrées via: php artisan tinker
            \Illuminate\Support\Facades\Log::warning('Phone decryption failed for user', ['error' => $e->getMessage()]);
            return null;
        }
    }

    /**
     * Mutateur pour le téléphone (Chiffrement auto à l'enregistrement)
     */
    public function setPhoneAttribute($value)
    {
        if (empty($value)) {
            $this->attributes['phone'] = $value;
        } else {
            $this->attributes['phone'] = encrypt($value);
        }
    }

    /**
     * Accesseur sécurisé pour le pays
     */
    public function getCountryAttribute($value)
    {
        if (empty($value)) return $value;
        try {
            return decrypt($value);
        } catch (\Exception $e) {
            return null;
        }
    }

    /**
     * Mutateur pour le pays
     */
    public function setCountryAttribute($value)
    {
        if (empty($value)) {
            $this->attributes['country'] = $value;
        } else {
            $this->attributes['country'] = encrypt($value);
        }
    }

    /**
     * Normalisation universelle du numéro de téléphone (E.164)
     */
    public static function normalizePhone($phone)
    {
        if (empty($phone)) return $phone;
        // Supprimer tout ce qui n'est pas chiffre ou +
        $cleaned = preg_replace('/[^0-9+]/', '', $phone);
        // S'assurer qu'il commence par +
        if (!empty($cleaned) && $cleaned[0] !== '+') {
            $cleaned = '+' . $cleaned;
        }
        return $cleaned;
    }

    protected static function boot()
    {
        parent::boot();

        static::saving(function ($user) {
            if ($user->isDirty('phone')) {
                // On hash toujours la version déchiffrée et normalisée
                $normalized = self::normalizePhone($user->phone);
                $user->phone_hash = hash('sha256', $normalized);
            }
        });
    }
    public function plans()
    {
        return $this->hasMany(Plan::class);
    }

    public function transactions()
    {
        return $this->hasMany(Transaction::class);
    }

    public function memberships()
    {
        return $this->hasMany(PlanMember::class);
    }

    public function wallet()
    {
        return $this->hasOne(Wallet::class);
    }

    public function auditLogs()
    {
        return $this->hasMany(AuditLog::class);
    }

    public function notifications()
    {
        return $this->hasMany(Notification::class);
    }
}
