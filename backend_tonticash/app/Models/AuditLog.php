<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class AuditLog extends Model
{
    use HasFactory;

    protected $fillable = [
        'user_id',
        'action',
        'description',
        'ip_address',
        'target_type',
        'target_id',
        'target_data',
    ];

    public function user()
    {
        return $this->belongsTo(User::class);
    }
}
