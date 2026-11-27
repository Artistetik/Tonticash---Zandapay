<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class FundPlanRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'plan_id' => 'required|exists:plans,id',
            'amount'  => 'required|integer|min:100',
        ];
    }

    public function messages(): array
    {
        return [
            'plan_id.required' => 'Le plan est obligatoire.',
            'plan_id.exists'   => 'Le plan sélectionné est introuvable.',
            'amount.required'  => 'Le montant est obligatoire.',
            'amount.min'       => 'Le montant minimum est de 100 FCFA.',
        ];
    }
}
