@extends('emails.layout')

@section('title', 'Échec du dépôt — Zandapay')

@section('email_content')

  {{-- Titre --}}
  <h1 style="margin:0 0 6px;font-size:24px;font-weight:800;color:#111827;
             text-align:center;font-family:Arial,sans-serif;letter-spacing:-0.3px;">
    Dépôt non abouti
  </h1>
  <p style="margin:0 0 28px;font-size:15px;color:#6B7280;text-align:center;
            line-height:1.65;font-family:Arial,sans-serif;">
    Votre tentative de dépôt de
    <strong style="color:#111827;">{{ number_format($amount, 0, ',', ' ') }} FCFA</strong>
    n'a pas pu être traitée.<br>
    Aucune somme n'a été débitée de votre compte.
  </p>

  {{-- Récapitulatif --}}
  <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation"
         style="margin-bottom:20px;border:1px solid #FECACA;border-radius:10px;overflow:hidden;">
    <tr>
      <td colspan="2" style="background-color:#FEF2F2;padding:11px 20px;border-bottom:1px solid #FECACA;">
        <span style="font-size:11px;font-weight:700;color:#F87171;text-transform:uppercase;
                     letter-spacing:0.1em;font-family:Arial,sans-serif;">Détails de la tentative</span>
      </td>
    </tr>
    <tr>
      <td style="padding:12px 20px;border-bottom:1px solid #FECACA;font-size:13px;
                 color:#6B7280;font-family:Arial,sans-serif;width:45%;">Montant tenté</td>
      <td style="padding:12px 20px;border-bottom:1px solid #FECACA;font-size:16px;
                 font-weight:800;color:#DC2626;text-align:right;font-family:Arial,sans-serif;">
        {{ number_format($amount, 0, ',', ' ') }} FCFA
      </td>
    </tr>
    <tr>
      <td style="padding:12px 20px;border-bottom:1px solid #FECACA;font-size:13px;
                 color:#6B7280;font-family:Arial,sans-serif;">Référence</td>
      <td style="padding:12px 20px;border-bottom:1px solid #FECACA;font-size:13px;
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

  {{-- Causes --}}
  <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation"
         style="margin-bottom:28px;">
    <tr>
      <td style="background-color:#FFFBEB;border-left:4px solid #F59E0B;
                 border-radius:0 8px 8px 0;padding:14px 18px;">
        <p style="margin:0;font-size:13px;color:#92400E;line-height:1.65;
                  font-family:Arial,sans-serif;">
          <strong>Causes fréquentes :</strong> solde Mobile Money insuffisant,
          session expirée, ou annulation de votre côté.
          Vérifiez votre solde et réessayez depuis l'application.
        </p>
      </td>
    </tr>
  </table>

  {{-- CTA --}}
  <table align="center" cellpadding="0" cellspacing="0" border="0" role="presentation"
         style="margin:0 auto 20px;">
    <tr>
      <td align="center" style="background-color:#DC2626;border-radius:9px;">
        <a href="{{ config('app.frontend_url','http://localhost:5173') }}/deposits"
           style="display:inline-block;padding:13px 36px;font-size:15px;font-weight:700;
                  color:#ffffff;text-decoration:none;font-family:Arial,sans-serif;
                  border-radius:9px;">
          Réessayer un dépôt &rarr;
        </a>
      </td>
    </tr>
  </table>

  <p style="margin:0;font-size:12px;color:#9CA3AF;text-align:center;
            line-height:1.6;font-family:Arial,sans-serif;">
    Le problème persiste ? Contactez notre support depuis l'application.
  </p>

@endsection
