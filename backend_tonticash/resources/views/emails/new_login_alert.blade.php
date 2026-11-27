@extends('emails.layout')

@section('title', 'Nouvelle connexion détectée — Zandapay')

@section('email_content')

  {{-- Bandeau alerte --}}
  <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation"
         style="margin-bottom:28px;">
    <tr>
      <td align="center" style="background-color:#FFFBEB;border-radius:10px;
                                border:1px solid #FDE68A;padding:16px 20px;">
        <p style="margin:0;font-size:13px;font-weight:700;color:#92400E;
                  font-family:Arial,sans-serif;letter-spacing:0.02em;">
          &#x26A0;&#xFE0F;&nbsp; Connexion depuis un nouvel appareil détectée
        </p>
      </td>
    </tr>
  </table>

  {{-- Titre --}}
  <h1 style="margin:0 0 8px;font-size:22px;font-weight:800;color:#111827;
             text-align:center;font-family:Arial,sans-serif;letter-spacing:-0.3px;">
    Nouvelle connexion à votre compte
  </h1>
  <p style="margin:0 0 28px;font-size:15px;color:#6B7280;text-align:center;
            line-height:1.65;font-family:Arial,sans-serif;">
    Bonjour <strong style="color:#111827;font-weight:700;">{{ $userName }}</strong>,<br>
    Une connexion a été enregistrée depuis un appareil ou une localisation inhabituel(le).
  </p>

  {{-- Tableau des détails --}}
  <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation"
         style="margin-bottom:24px;border:1px solid #E5E7EB;border-radius:10px;overflow:hidden;">
    <tr>
      <td colspan="2" style="background-color:#F9FAFB;padding:12px 20px;border-bottom:1px solid #E5E7EB;">
        <span style="font-size:11px;font-weight:700;color:#9CA3AF;text-transform:uppercase;
                     letter-spacing:0.1em;font-family:Arial,sans-serif;">Informations de connexion</span>
      </td>
    </tr>
    <tr>
      <td style="padding:12px 20px;border-bottom:1px solid #F0F0F0;font-size:13px;
                 color:#6B7280;font-family:Arial,sans-serif;width:40%;">Date &amp; heure</td>
      <td style="padding:12px 20px;border-bottom:1px solid #F0F0F0;font-size:13px;
                 font-weight:600;color:#111827;text-align:right;font-family:Arial,sans-serif;">{{ $loginAt }}</td>
    </tr>
    <tr>
      <td style="padding:12px 20px;border-bottom:1px solid #F0F0F0;font-size:13px;
                 color:#6B7280;font-family:Arial,sans-serif;">Appareil</td>
      <td style="padding:12px 20px;border-bottom:1px solid #F0F0F0;font-size:13px;
                 font-weight:600;color:#111827;text-align:right;font-family:Arial,sans-serif;">{{ $device }}</td>
    </tr>
    <tr>
      <td style="padding:12px 20px;border-bottom:1px solid #F0F0F0;font-size:13px;
                 color:#6B7280;font-family:Arial,sans-serif;">Navigateur</td>
      <td style="padding:12px 20px;border-bottom:1px solid #F0F0F0;font-size:13px;
                 font-weight:600;color:#111827;text-align:right;font-family:Arial,sans-serif;">{{ $browser }}</td>
    </tr>
    <tr>
      <td style="padding:12px 20px;font-size:13px;color:#6B7280;font-family:Arial,sans-serif;">Adresse IP</td>
      <td style="padding:12px 20px;font-size:13px;font-weight:600;color:#111827;text-align:right;
                 font-family:'Courier New',Courier,monospace;">{{ $ipAddress }}</td>
    </tr>
  </table>

  {{-- C'était vous --}}
  <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation"
         style="margin-bottom:12px;">
    <tr>
      <td style="background-color:#F0FDF4;border:1px solid #BBF7D0;border-radius:8px;
                 padding:13px 18px;">
        <p style="margin:0;font-size:13px;color:#166534;line-height:1.65;
                  font-family:Arial,sans-serif;">
          <strong>C'était bien vous ?</strong>
          Parfait, vous n'avez rien à faire. Cet email est envoyé automatiquement
          à chaque nouvelle connexion pour protéger votre compte.
        </p>
      </td>
    </tr>
  </table>

  {{-- Ce n'était pas vous --}}
  <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation"
         style="margin-bottom:28px;">
    <tr>
      <td style="background-color:#FEF2F2;border:1px solid #FECACA;border-radius:8px;
                 padding:13px 18px;">
        <p style="margin:0;font-size:13px;color:#991B1B;line-height:1.65;
                  font-family:Arial,sans-serif;">
          <strong>Ce n'était pas vous ?</strong>
          Changez votre mot de passe immédiatement et activez la double authentification
          (2FA) depuis les paramètres. Contactez notre support si nécessaire.
        </p>
      </td>
    </tr>
  </table>

  {{-- CTA --}}
  <table align="center" cellpadding="0" cellspacing="0" border="0" role="presentation"
         style="margin:0 auto;">
    <tr>
      <td align="center" style="background-color:#DC2626;border-radius:9px;">
        <a href="{{ config('app.frontend_url','http://localhost:5173') }}/settings"
           style="display:inline-block;padding:13px 34px;font-size:14px;font-weight:700;
                  color:#ffffff;text-decoration:none;font-family:Arial,sans-serif;
                  letter-spacing:0.01em;border-radius:9px;">
          Sécuriser mon compte &rarr;
        </a>
      </td>
    </tr>
  </table>

@endsection
