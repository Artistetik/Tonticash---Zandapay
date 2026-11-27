@extends('emails.layout')

@section('title', 'Code de vérification — Zandapay')

@section('email_content')

  {{-- Titre --}}
  <h1 style="margin:0 0 6px;font-size:24px;font-weight:800;color:#111827;
             text-align:center;font-family:Arial,sans-serif;letter-spacing:-0.3px;">
    Code de vérification
  </h1>
  <p style="margin:0 0 32px;font-size:15px;color:#6B7280;text-align:center;
            line-height:1.65;font-family:Arial,sans-serif;">
    Bonjour <strong style="color:#111827;font-weight:700;">{{ $userName }}</strong>,<br>
    Voici votre code pour finaliser la vérification de votre compte Zandapay.
  </p>

  {{-- Code OTP --}}
  <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation"
         style="margin-bottom:28px;">
    <tr>
      <td align="center">
        <table cellpadding="0" cellspacing="0" border="0" role="presentation">
          <tr>
            <td style="background-color:#F0FDF4;border:2px solid #6EE7B7;border-radius:12px;
                       padding:22px 48px;text-align:center;">
              <span style="font-size:46px;font-weight:900;letter-spacing:16px;
                           color:#0B4D2E;font-family:'Courier New',Courier,monospace;
                           display:block;line-height:1;">{{ $otp }}</span>
              <span style="font-size:11px;color:#6B7280;display:block;margin-top:10px;
                           font-family:Arial,sans-serif;letter-spacing:0.05em;">
                CODE À 6 CHIFFRES
              </span>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>

  {{-- Expiration --}}
  <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation"
         style="margin-bottom:16px;">
    <tr>
      <td style="background-color:#FFFBEB;border-left:4px solid #F59E0B;
                 border-radius:0 8px 8px 0;padding:14px 18px;">
        <p style="margin:0;font-size:13px;color:#92400E;line-height:1.65;
                  font-family:Arial,sans-serif;">
          <strong>Ce code expire dans 10 minutes.</strong>
          Ne le partagez avec personne — Zandapay ne vous demandera jamais ce code
          par téléphone ou par chat.
        </p>
      </td>
    </tr>
  </table>

  {{-- Note sécurité --}}
  <p style="margin:0;font-size:13px;color:#9CA3AF;text-align:center;
            line-height:1.6;font-family:Arial,sans-serif;">
    Vous n'avez pas créé de compte Zandapay ? Ignorez simplement cet email.
  </p>

@endsection
