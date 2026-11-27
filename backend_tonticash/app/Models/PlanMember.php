<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PlanMember extends Model
{
    protected $fillable = [
        'plan_id',
        'user_id',
        'phone',
        'status',
        'role',
        'number_of_hands',
        'receiving_turns',
        'invitation_token',
        'invitation_sent_at',
        'joined_at',
        'total_to_contribute',
        'guarantee_paid',
        'rotation_order',
        'payout_status',
        // Tontine V2
        'caution_status',
        'caution_locked_at',
        'caution_released_at',
        'caution_used_at',
        // Tontine V3 — pénalités
        'caution_transaction_id',
        'grace_deadline',
        'penalty_amount',
        'penalized_at',
        'demoted_at',
        // Tontine V3 Option C — pénalité progressive sans rétrogradation
        'penalty_rate',
        'payout_on_hold',
        'payout_hold_since',
        'last_escalation_at',
    ];

    protected $casts = [
        'receiving_turns' => 'json',
        'invitation_sent_at' => 'datetime',
        'joined_at' => 'datetime',
        'total_to_contribute' => 'decimal:2',
        'guarantee_paid' => 'decimal:2',
        'number_of_hands' => 'integer',
        'rotation_order' => 'integer',
        'caution_locked_at' => 'datetime',
        'caution_released_at' => 'datetime',
        'caution_used_at' => 'datetime',
        'grace_deadline' => 'datetime',
        'penalty_amount' => 'decimal:2',
        'penalized_at' => 'datetime',
        'demoted_at' => 'datetime',
        'penalty_rate' => 'decimal:4',
        'payout_on_hold' => 'boolean',
        'payout_hold_since' => 'datetime',
        'last_escalation_at' => 'datetime',
    ];

    public function plan()
    {
        return $this->belongsTo(Plan::class);
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }
}
