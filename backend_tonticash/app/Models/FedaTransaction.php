<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class FedaTransaction extends Model
{
    protected $fillable = [
        'user_id',
        'transaction_id',
        'feda_id',
        'amount',
        'status',
        'raw_payload',
    ];

    protected $casts = [
        'amount'      => 'integer',
        'raw_payload' => 'array',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function transaction()
    {
        return $this->belongsTo(Transaction::class);
    }
}
