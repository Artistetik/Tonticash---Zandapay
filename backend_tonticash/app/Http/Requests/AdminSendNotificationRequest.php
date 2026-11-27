<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class AdminSendNotificationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true; // Accès déjà garanti par le middleware EnsureAdminRole
    }

    public function rules(): array
    {
        return [
            'title'   => 'required|string|max:100',
            'message' => 'required|string|max:500',
            'type'    => 'nullable|in:info,success,warning,error',
        ];
    }

    public function messages(): array
    {
        return [
            'title.required'   => 'Le titre est obligatoire.',
            'title.max'        => 'Le titre ne peut pas dépasser 100 caractères.',
            'message.required' => 'Le message est obligatoire.',
            'message.max'      => 'Le message ne peut pas dépasser 500 caractères.',
            'type.in'          => 'Type de notification invalide.',
        ];
    }
}
