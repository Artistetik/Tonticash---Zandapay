<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class WithdrawRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'amount'         => 'required|integer|min:100',
            'payment_method' => 'required|string|in:moov,mtn,celtis',
            'phone_number'   => 'required|string',
            'plan_id'        => 'nullable|integer|exists:plans,id',
            'note'           => 'nullable|string|max:255',
        ];
    }

    public function messages(): array
    {
        return [
            'amount.required'         => 'Le montant est obligatoire.',
            'amount.min'              => 'Le montant minimum est de 100 FCFA.',
            'payment_method.required' => 'Le moyen de paiement est obligatoire.',
            'payment_method.in'       => 'Moyen de paiement invalide. Choisissez moov, mtn ou celtis.',
            'phone_number.required'   => 'Le numéro de téléphone est obligatoire.',
            'plan_id.exists'          => 'Le plan sélectionné est introuvable.',
        ];
    }
}
