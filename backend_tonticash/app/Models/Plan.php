<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

class Plan extends Model
{
    use SoftDeletes;
    protected $fillable = [
        'user_id',
        'name',
        'objective',
        'contribution_amount',
        'target_amount',
        'current_amount',
        'emergency_fund',
        'frequency',
        'contribution_time',
        'contribution_day_of_week',
        'contribution_day_of_month',
        'alert_tolerance_minutes',
        'type',
        'status',
        'start_date',
        'withdrawal_date',
        'include_saturdays',
        'include_sundays',
        'custom_days',
        'expected_contributions',
        'actual_contributions',
        'cycle_duration',
        'max_members',
        'current_rotation_index',
        'next_payout_date',
        'duration_type',
        'minimum_contributions_required',
        'unlock_date',
        'frozen_at',
        'frozen_reason',
        'missed_contributions_count',
        'cancellation_requested_at',
        'penalty_end_date',
        'release_time',
        'weekend_mode',
        'duration_days',
        'timezone_used',
        // Tontine V2 fields
        'max_hands_per_member',
        'caution_amount',
        'grace_period_hours',
        'payment_deadline_time',
        'rotation_order_draft',
        'rotation_order_locked',
        'guarantee_percentage',
    ];

    protected $appends = ['can_delete'];

    protected $casts = [
        'contribution_amount' => 'decimal:2',
        'current_amount' => 'decimal:2',
        'target_amount' => 'decimal:2',
        'emergency_fund' => 'decimal:2',
        'start_date' => 'datetime',
        'withdrawal_date' => 'date',
        'next_payout_date' => 'datetime',
        'include_saturdays' => 'boolean',
        'include_sundays' => 'boolean',
        'custom_days' => 'json',
        'expected_contributions' => 'integer',
        'actual_contributions' => 'integer',
        'minimum_contributions_required' => 'integer',
        'unlock_date' => 'date',
        'frozen_at' => 'datetime',
        'cancellation_requested_at' => 'datetime',
        'penalty_end_date' => 'datetime',
        'missed_contributions_count' => 'integer',
        'duration_days' => 'integer',
        // Tontine V2 casts
        'max_hands_per_member' => 'integer',
        'caution_amount' => 'integer',
        'grace_period_hours' => 'integer',
        'rotation_order_draft' => 'json',
        'rotation_order_locked' => 'boolean',
        'guarantee_percentage' => 'integer',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function transactions()
    {
        return $this->hasMany(Transaction::class);
    }

    public function members()
    {
        return $this->hasMany(PlanMember::class);
    }

    public function contributionSchedule()
    {
        return $this->hasMany(ContributionSchedule::class);
    }

    public function tontineTurns()
    {
        return $this->hasMany(TontineTurn::class);
    }

    public function tontineContributions()
    {
        return $this->hasMany(TontineContribution::class);
    }

    /**
     * Scope to get active plans.
     */
    public function scopeActive($query)
    {
        return $query->where('status', 'active');
    }

    /**
     * Scope to get individual plans.
     */
    public function scopeIndividual($query)
    {
        return $query->where('type', 'individual');
    }

    /**
     * Scope to get group plans (tontines).
     */
    public function scopeGroup($query)
    {
        return $query->where('type', 'group');
    }

    /**
     * Check if plan is a tontine.
     */
    public function isTontine(): bool
    {
        return $this->type === 'group';
    }

    /**
     * Check if plan is unlocked (ready for withdrawal).
     */
    public function isUnlocked(): bool
    {
        return $this->unlock_date && now()->gte($this->unlock_date);
    }

    /**
     * Scope to get frozen plans.
     */
    public function scopeFrozen($query)
    {
        return $query->where('status', 'frozen');
    }

    /**
     * Scope to get cancelled plans.
     */
    public function scopeCancelled($query)
    {
        return $query->where('status', 'cancelled');
    }

    public function isFrozen(): bool
    {
        return $this->status === 'frozen';
    }

    public function isCancelled(): bool
    {
        return $this->status === 'cancelled';
    }

    public function isCotisation(): bool
    {
        return $this->type === 'individual';
    }

    /**
     * Calculate arrears amount (missed contributions × contribution amount).
     */
    public function arrearsAmount(): float
    {
        return $this->missed_contributions_count * $this->contribution_amount;
    }

    /**
     * Whether this plan has ever received money (blocks deletion).
     */
    public function hasReceivedMoney(): bool
    {
        if ((float) $this->current_amount > 0) {
            return true;
        }
        if ($this->transactions()->where('status', 'completed')->exists()) {
            return true;
        }
        if ($this->type === 'group' && $this->members()->where('caution_status', 'paid')->exists()) {
            return true;
        }
        return false;
    }

    /**
     * Appended attribute: plan can be permanently deleted (no money received).
     */
    public function getCanDeleteAttribute(): bool
    {
        return !$this->hasReceivedMoney();
    }

    /**
     * Calculate progress percentage.
     */
    public function progressPercentage(): float
    {
        if ($this->target_amount == 0) {
            return 0;
        }

        return round(($this->current_amount / $this->target_amount) * 100, 2);
    }
}
