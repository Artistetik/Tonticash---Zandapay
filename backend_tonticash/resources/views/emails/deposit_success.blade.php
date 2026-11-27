@extends('emails.layout')

@section('title', 'Dépôt confirmé — Zandapay')

@section('email_content')

  {{-- Titre --}}
  <h1 style="margin:0 0 6px;font-size:24px;font-weight:800;color:#111827;
             text-align:center;font-family:Arial,sans-serif;letter-spacing:-0.3px;">
    Dépôt confirmé
  </h1>
  <p style="margin:0 0 28px;font-size:15px;color:#6B7280;text-align:center;
            line-height:1.65;font-family:Arial,sans-serif;">
    Votre dépôt a été traité avec succès et crédité sur votre compte.
  </p>

  {{-- Montant mis en avant --}}
  <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation"
         style="margin-bottom:28px;">
    <tr>
      <td align="center">
        <table cellpadding="0" cellspacing="0" border="0" role="presentation">
          <tr>
            <td style="background-color:#F0FDF4;border:2px solid #6EE7B7;
                       border-radius:12px;padding:22px 48px;text-align:center;">
              <span style="font-size:11px;font-weight:700;color:#1B8F50;
                           text-transform:uppercase;letter-spacing:0.1em;
                           display:block;margin-bottom:8px;font-family:Arial,sans-serif;">
                Montant crédité
              </span>
              <span style="font-size:42px;font-weight:900;color:#0B4D2E;
                           font-family:Arial,sans-serif;display:block;line-height:1.1;">
                {{ number_format($amount, 0, ',', ' ') }}
                <span style="font-size:20px;font-weight:600;color:#1B8F50;">FCFA</span>
              </span>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>

  {{-- Récapitulatif --}}
  <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation"
         style="margin-bottom:28px;border:1px solid #E5E7EB;border-radius:10px;overflow:hidden;">
    <tr>
      <td colspan="2" style="background-color:#F9FAFB;padding:11px 20px;border-bottom:1px solid #E5E7EB;">
        <span style="font-size:11px;font-weight:700;color:#9CA3AF;text-transform:uppercase;
                     letter-spacing:0.1em;font-family:Arial,sans-serif;">Récapitulatif</span>
      </td>
    </tr>
    <tr>
      <td style="padding:12px 20px;border-bottom:1px solid #F0F0F0;font-size:13px;
                 color:#6B7280;font-family:Arial,sans-serif;width:45%;">Référence</td>
      <td style="padding:12px 20px;border-bottom:1px solid #F0F0F0;font-size:13px;
                 font-weight:600;color:#111827;text-align:right;
                 font-family:'Courier New',Courier,monospace;">{{ $reference }}</td>
    </tr>
    <tr>
      <td style="padding:12px 20px;font-size:13px;color:#6B7280;font-family:Arial,sans-serif;">Date &amp; heure</td>
      <td style="padding:12px 20px;font-size:13px;font-weight:600;color:#111827;
                 text-align:right;font-family:Arial,sans-serif;">
        {{ now()->setTimezone('Africa/Brazzaville')->format('d/m/Y à H:i') }}
      </td>
    </tr>
  </table>

  <p style="margin:0 0 28px;font-size:13px;color:#6B7280;text-align:center;
            line-height:1.6;font-family:Arial,sans-serif;">
    Les fonds sont disponibles immédiatement sur votre compte.
    Vous pouvez suivre l'évolution de votre épargne depuis l'application.
  </p>

  {{-- CTA --}}
  <table align="center" cellpadding="0" cellspacing="0" border="0" role="presentation"
         style="margin:0 auto;">
    <tr>
      <td align="center" style="background-color:#1B8F50;border-radius:9px;">
        @if($actionUrl ?? false)
          <a href="{{ config('app.frontend_url','http://localhost:5173') }}{{ $actionUrl }}"
             style="display:inline-block;padding:13px 36px;font-size:15px;font-weight:700;
                    color:#ffffff;text-decoration:none;font-family:Arial,sans-serif;border-radius:9px;">
            {{ $actionText ?? 'Voir mon plan' }}
          </a>
        @else
          <a href="{{ config('app.frontend_url','http://localhost:5173') }}/plans"
             style="display:inline-block;padding:13px 36px;font-size:15px;font-weight:700;
                    color:#ffffff;text-decoration:none;font-family:Arial,sans-serif;border-radius:9px;">
            Voir mes plans d'épargne &rarr;
          </a>
        @endif
      </td>
    </tr>
  </table>

@endsection
