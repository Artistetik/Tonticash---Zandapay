<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Wallet extends Model
{
    protected $fillable = [
        'user_id',
        'available_balance',
        'locked_balance',
    ];

    protected $casts = [
        'available_balance' => 'integer',
        'locked_balance'    => 'integer',
    ];

    /**
     * Solde total = disponible + bloqué
     */
    public function getTotalBalanceAttribute(): int
    {
        return $this->available_balance + $this->locked_balance;
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function transactions()
    {
        return $this->hasMany(Transaction::class);
    }
}
