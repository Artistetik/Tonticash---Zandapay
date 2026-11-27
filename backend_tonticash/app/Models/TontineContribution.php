<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TontineContribution extends Model
{
    /**
     * The table associated with the model.
     *
     * @var string
     */
    protected $table = 'tontine_contributions';

    /**
     * The attributes that are mass assignable.
     *
     * @var array<string>
     */
    protected $fillable = [
        'plan_id',
        'turn_id',
        'member_id',
        'user_id',
        'expected_amount',
        'paid_amount',
        'payment_method',
        'transaction_id',
        'expected_date',
        'paid_date',
        'is_late',
        'days_late',
        'status',
        // Tontine V3 — pénalités
        'grace_deadline',
        'locked_at',
        'penalty_applied_at',
        'ejection_applied_at',
    ];

    /**
     * The attributes that should be cast.
     *
     * @var array<string, string>
     */
    protected $casts = [
        'expected_amount' => 'decimal:2',
        'paid_amount' => 'decimal:2',
        'expected_date' => 'date',
        'paid_date' => 'datetime',
        'is_late' => 'boolean',
        'days_late' => 'integer',
        'grace_deadline' => 'datetime',
        'locked_at' => 'datetime',
        'penalty_applied_at' => 'datetime',
        'ejection_applied_at' => 'datetime',
    ];

    /**
     * Get the plan (tontine) that owns this contribution.
     */
    public function plan(): BelongsTo
    {
        return $this->belongsTo(Plan::class);
    }

    /**
     * Get the turn this contribution belongs to.
     */
    public function turn(): BelongsTo
    {
        return $this->belongsTo(TontineTurn::class, 'turn_id');
    }

    /**
     * Get the member who made this contribution.
     */
    public function member(): BelongsTo
    {
        return $this->belongsTo(PlanMember::class, 'member_id');
    }

    /**
     * Get the user who made this contribution.
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * Scope to get pending contributions.
     */
    public function scopePending($query)
    {
        return $query->where('status', 'pending');
    }

    /**
     * Scope to get completed contributions.
     */
    public function scopeCompleted($query)
    {
        return $query->where('status', 'completed');
    }

    /**
     * Scope to get failed contributions.
     */
    public function scopeFailed($query)
    {
        return $query->where('status', 'failed');
    }

    /**
     * Scope to get late contributions.
     */
    public function scopeLate($query)
    {
        return $query->where('is_late', true);
    }

    /**
     * Scope to get contributions for a specific turn.
     */
    public function scopeForTurn($query, $turnId)
    {
        return $query->where('turn_id', $turnId);
    }

    /**
     * Scope to get contributions by a specific member.
     */
    public function scopeByMember($query, $memberId)
    {
        return $query->where('member_id', $memberId);
    }

    /**
     * Mark contribution as completed.
     */
    public function markAsCompleted(): bool
    {
        return $this->update([
            'status' => 'completed',
            'paid_date' => now(),
        ]);
    }

    /**
     * Mark contribution as failed.
     */
    public function markAsFailed(): bool
    {
        return $this->update([
            'status' => 'failed',
        ]);
    }

    /**
     * Calculate if contribution is late and by how many days.
     */
    public function calculateLateness(): array
    {
        if ($this->status === 'completed' && $this->paid_date) {
            $expectedDate = $this->expected_date->startOfDay();
            $paidDate = $this->paid_date->startOfDay();

            if ($paidDate->gt($expectedDate)) {
                return [
                    'is_late' => true,
                    'days_late' => $paidDate->diffInDays($expectedDate),
                ];
            }
        }

        return [
            'is_late' => false,
            'days_late' => 0,
        ];
    }
}
