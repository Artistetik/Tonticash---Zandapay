<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class CreateCotisationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'name'                      => 'required|string|min:3|max:255',
            'objective'                 => 'nullable|string|max:1000',
            'frequency'                 => 'required|in:daily,weekly,monthly',
            'contribution_amount'       => 'required|numeric',
            'start_date'                => 'required|date|after_or_equal:today',
            'withdrawal_date'           => 'required|date|after:start_date',
            'weekend_mode'              => 'nullable|in:7j7,lun_ven,lun_sam',
            'contribution_time'         => ['required', 'regex:/^([01]\d|2[0-3]):[0-5]\d$/'],
            'contribution_day_of_week'  => 'nullable|integer|min:1|max:7',
            'contribution_day_of_month' => 'nullable|integer|min:1|max:31',
            'first_contribution_method' => 'nullable|in:moov,mtn,celtiis',
            'release_time'              => ['nullable', 'regex:/^([01]\d|2[0-3]):[0-5]\d$/'],
        ];
    }

    public function messages(): array
    {
        return [
            'name.required'                  => 'Le nom de la cotisation est obligatoire',
            'name.min'                       => 'Le nom doit contenir au moins 3 caracteres',
            'frequency.required'             => 'La frequence est obligatoire',
            'contribution_amount.required'   => 'Le montant est obligatoire',
            'start_date.required'            => 'La date de debut est obligatoire',
            'start_date.after_or_equal'      => 'La date de debut ne peut pas etre dans le passe',
            'withdrawal_date.required'       => 'La date de fin est obligatoire',
            'withdrawal_date.after'          => 'La date de fin doit etre apres la date de debut',
            'contribution_time.required'     => "L'heure de cotisation est obligatoire",
            'contribution_time.regex'        => "L'heure doit etre au format HH:MM",
            'first_contribution_method.in'   => 'Moyen de paiement invalide',
        ];
    }
}
