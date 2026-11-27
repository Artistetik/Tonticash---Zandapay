<?php

namespace App\Http\Requests;

use Illuminate\Foundation\Http\FormRequest;

class FreezeCotisationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        return [
            'action' => 'required|in:continue,abandon',
        ];
    }

    public function messages(): array
    {
        return [
            'action.required' => "L'action est obligatoire.",
            'action.in'       => "L'action doit être 'continue' ou 'abandon'.",
        ];
    }
}
