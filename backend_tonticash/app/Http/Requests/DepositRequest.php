<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class DepositRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'amount'  => 'required|integer|min:100',
            'plan_id' => 'nullable|integer|exists:plans,id',
            'note'    => 'nullable|string|max:255',
        ];
    }

    public function messages(): array
    {
        return [
            'amount.required' => 'Le montant est obligatoire.',
            'amount.integer'  => 'Le montant doit être un nombre entier.',
            'amount.min'      => 'Le montant minimum est de 100 FCFA.',
            'plan_id.exists'  => 'Le plan sélectionné est introuvable.',
        ];
    }
}
