<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class TontineTurn extends Model
{
    /**
     * The table associated with the model.
     *
     * @var string
     */
    protected $table = 'tontine_turns';

    /**
     * The attributes that are mass assignable.
     *
     * @var array<string>
     */
    protected $fillable = [
        'plan_id',
        'turn_number',
        'receiver_id',
        'receiver_hand_number',
        'expected_amount',
        'collected_amount',
        'distributed_amount',
        'scheduled_date',
        'distribution_date',
        'status',
    ];

    /**
     * The attributes that should be cast.
     *
     * @var array<string, string>
     */
    protected $casts = [
        'turn_number' => 'integer',
        'receiver_hand_number' => 'integer',
        'expected_amount' => 'decimal:2',
        'collected_amount' => 'decimal:2',
        'distributed_amount' => 'decimal:2',
        'scheduled_date' => 'date',
        'distribution_date' => 'date',
    ];

    /**
     * Get the plan (tontine) that owns this turn.
     */
    public function plan(): BelongsTo
    {
        return $this->belongsTo(Plan::class);
    }

    /**
     * Get the user who receives the pot this turn.
     */
    public function receiver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'receiver_id');
    }

    /**
     * Get all contributions for this turn.
     */
    public function contributions(): HasMany
    {
        return $this->hasMany(TontineContribution::class, 'turn_id');
    }

    /**
     * Scope to get pending turns.
     */
    public function scopePending($query)
    {
        return $query->where('status', 'pending');
    }

    /**
     * Scope to get collecting turns.
     */
    public function scopeCollecting($query)
    {
        return $query->where('status', 'collecting');
    }

    /**
     * Scope to get completed turns.
     */
    public function scopeCompleted($query)
    {
        return $query->where('status', 'completed');
    }

    /**
     * Scope to get the current turn for a tontine.
     */
    public function scopeCurrent($query, $planId)
    {
        return $query->where('plan_id', $planId)
                     ->whereIn('status', ['pending', 'collecting'])
                     ->orderBy('turn_number', 'asc')
                     ->first();
    }

    /**
     * Check if all members have contributed to this turn.
     */
    public function allMembersContributed(): bool
    {
        $totalMembers = $this->plan->members()->where('status', 'active')->count();

        // Le bénéficiaire du tour ne cotise pas pour son propre tour
        $expectedContributors = $totalMembers - 1;

        $actualContributors = $this->contributions()
                                   ->where('status', 'completed')
                                   ->count();

        return $actualContributors >= $expectedContributors;
    }

    /**
     * Calculate the percentage of contributions collected.
     */
    public function collectionPercentage(): float
    {
        if ($this->expected_amount == 0) {
            return 0;
        }

        return round(($this->collected_amount / $this->expected_amount) * 100, 2);
    }

    /**
     * Mark turn as collecting (in progress).
     */
    public function startCollection(): bool
    {
        return $this->update(['status' => 'collecting']);
    }

    /**
     * Mark turn as completed.
     */
    public function complete(): bool
    {
        return $this->update([
            'status' => 'completed',
            'distribution_date' => now(),
        ]);
    }

    /**
     * Check if this turn is late (scheduled date passed but not completed).
     */
    public function isLate(): bool
    {
        return in_array($this->status, ['pending', 'collecting'])
               && $this->scheduled_date->isPast();
    }

    /**
     * Calculate days late.
     */
    public function daysLate(): int
    {
        if (!$this->isLate()) {
            return 0;
        }

        return now()->startOfDay()->diffInDays($this->scheduled_date->startOfDay());
    }
}
