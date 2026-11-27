<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class MicroLoan extends Model
{
    protected $fillable = [
        'user_id',
        'amount',
        'duration_months',
        'monthly_rate',
        'monthly_payment',
        'total_to_repay',
        'status',
        'credit_tier',
        'approved_at',
        'starts_at',
        'ends_at',
        'notes',
    ];

    protected $casts = [
        'approved_at' => 'datetime',
        'starts_at'   => 'datetime',
        'ends_at'     => 'datetime',
    ];

    // ── Relations ────────────────────────────────────────────────────────────

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function repayments(): HasMany
    {
        return $this->hasMany(LoanRepayment::class, 'loan_id');
    }

    // ── Helpers ──────────────────────────────────────────────────────────────

    /** Montant déjà remboursé (somme des paiements effectués). */
    public function amountRepaid(): int
    {
        return (int) $this->repayments()->where('status', 'paid')->sum('amount_paid');
    }

    /** Montant restant à rembourser. */
    public function amountRemaining(): int
    {
        return max(0, $this->total_to_repay - $this->amountRepaid());
    }

    /** Prochain remboursement en attente. */
    public function nextRepayment(): ?LoanRepayment
    {
        return $this->repayments()
            ->whereIn('status', ['pending', 'late'])
            ->orderBy('due_date')
            ->first();
    }
}
