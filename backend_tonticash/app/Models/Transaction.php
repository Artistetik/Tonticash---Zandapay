<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Transaction extends Model
{
    protected $fillable = [
        'user_id',
        'wallet_id',
        'plan_id',
        'type',
        'amount',
        'balance_before',
        'balance_after',
        'status',
        'payment_method',
        'reference_id',
        'feda_reference',
        'description',
        'note',
        'expected_date',
        'is_late',
        'days_late',
        'expires_at',
    ];

    protected $casts = [
        'amount'         => 'integer',
        'balance_before' => 'integer',
        'balance_after'  => 'integer',
        'expected_date'  => 'date',
        'expires_at'     => 'datetime',
        'is_late'        => 'boolean',
        'days_late'      => 'integer',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function plan()
    {
        return $this->belongsTo(Plan::class);
    }

    public function wallet()
    {
        return $this->belongsTo(Wallet::class);
    }

    public function fedaTransaction()
    {
        return $this->hasOne(FedaTransaction::class);
    }
}
