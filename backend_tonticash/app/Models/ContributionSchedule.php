<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ContributionSchedule extends Model
{
    /**
     * The table associated with the model.
     *
     * @var string
     */
    protected $table = 'contribution_schedule';

    /**
     * The attributes that are mass assignable.
     *
     * @var array<string>
     */
    protected $fillable = [
        'plan_id',
        'expected_date',
        'expected_time',
        'is_weekend',
        'is_excluded',
        'is_completed',
        'transaction_id',
        'alert_triggered_at',
        'user_dismissed_alert',
    ];

    /**
     * The attributes that should be cast.
     *
     * @var array<string, string>
     */
    protected $casts = [
        'expected_date' => 'date',
        'is_weekend' => 'boolean',
        'is_excluded' => 'boolean',
        'is_completed' => 'boolean',
        'user_dismissed_alert' => 'boolean',
        'alert_triggered_at' => 'datetime',
    ];

    /**
     * Get the plan that owns the contribution schedule.
     */
    public function plan(): BelongsTo
    {
        return $this->belongsTo(Plan::class);
    }

    /**
     * Get the transaction associated with this schedule entry.
     */
    public function transaction(): BelongsTo
    {
        return $this->belongsTo(Transaction::class);
    }

    /**
     * Scope to get pending (not completed) contributions.
     */
    public function scopePending($query)
    {
        return $query->where('is_completed', false)
                     ->where('is_excluded', false);
    }

    /**
     * Scope to get completed contributions.
     */
    public function scopeCompleted($query)
    {
        return $query->where('is_completed', true);
    }

    /**
     * Scope to get late contributions (expected date passed but not completed).
     */
    public function scopeLate($query)
    {
        return $query->where('is_completed', false)
                     ->where('is_excluded', false)
                     ->whereDate('expected_date', '<', now());
    }

    /**
     * Scope to get today's contributions.
     */
    public function scopeToday($query)
    {
        return $query->whereDate('expected_date', now());
    }

    /**
     * Check if this contribution is late.
     */
    public function isLate(): bool
    {
        return !$this->is_completed
               && !$this->is_excluded
               && $this->expected_date->isPast();
    }

    /**
     * Calculate days late.
     */
    public function daysLate(): int
    {
        if (!$this->isLate()) {
            return 0;
        }

        return now()->startOfDay()->diffInDays($this->expected_date->startOfDay());
    }
}
