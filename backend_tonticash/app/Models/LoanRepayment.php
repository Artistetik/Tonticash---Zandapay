<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class LoanRepayment extends Model
{
    protected $fillable = [
        'loan_id',
        'user_id',
        'installment_number',
        'amount_due',
        'due_date',
        'amount_paid',
        'paid_at',
        'transaction_id',
        'status',
    ];

    protected $casts = [
        'due_date' => 'date',
        'paid_at'  => 'datetime',
    ];

    public function loan(): BelongsTo
    {
        return $this->belongsTo(MicroLoan::class, 'loan_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function transaction(): BelongsTo
    {
        return $this->belongsTo(Transaction::class);
    }

    /** Indique si ce remboursement est en retard. */
    public function isLate(): bool
    {
        return $this->status === 'pending' && $this->due_date->isPast();
    }
}
