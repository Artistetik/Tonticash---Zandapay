@extends('emails.layout')

@section('title', 'Réinitialisation de mot de passe — Zandapay')

@section('email_content')

  {{-- Titre --}}
  <h1 style="margin:0 0 6px;font-size:24px;font-weight:800;color:#111827;
             text-align:center;font-family:Arial,sans-serif;letter-spacing:-0.3px;">
    Réinitialisation de mot de passe
  </h1>
  <p style="margin:0 0 32px;font-size:15px;color:#6B7280;text-align:center;
            line-height:1.65;font-family:Arial,sans-serif;">
    Bonjour <strong style="color:#111827;font-weight:700;">{{ $userName }}</strong>,<br>
    Vous avez demandé à réinitialiser votre mot de passe. Saisissez le code
    ci-dessous dans l'application pour continuer.
  </p>

  {{-- Code OTP --}}
  <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation"
         style="margin-bottom:28px;">
    <tr>
      <td align="center">
        <table cellpadding="0" cellspacing="0" border="0" role="presentation">
          <tr>
            <td style="background-color:#FFFBEB;border:2px solid #FDE68A;border-radius:12px;
                       padding:22px 48px;text-align:center;">
              <span style="font-size:46px;font-weight:900;letter-spacing:16px;
                           color:#D97706;font-family:'Courier New',Courier,monospace;
                           display:block;line-height:1;">{{ $otp }}</span>
              <span style="font-size:11px;color:#92400E;display:block;margin-top:10px;
                           font-family:Arial,sans-serif;letter-spacing:0.05em;">
                CODE DE RÉINITIALISATION
              </span>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>

  {{-- Expiration --}}
  <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation"
         style="margin-bottom:14px;">
    <tr>
      <td style="background-color:#FFFBEB;border-left:4px solid #F59E0B;
                 border-radius:0 8px 8px 0;padding:14px 18px;">
        <p style="margin:0;font-size:13px;color:#92400E;line-height:1.65;
                  font-family:Arial,sans-serif;">
          <strong>Ce code expire dans 15 minutes.</strong>
          Ne le partagez avec personne. Si vous ne l'utilisez pas,
          votre mot de passe actuel reste inchangé.
        </p>
      </td>
    </tr>
  </table>

  {{-- Sécurité --}}
  <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation">
    <tr>
      <td style="background-color:#F0FDF4;border:1px solid #BBF7D0;
                 border-radius:8px;padding:14px 18px;">
        <p style="margin:0;font-size:13px;color:#166534;line-height:1.65;
                  font-family:Arial,sans-serif;">
          <strong>Vous n'avez pas fait cette demande ?</strong>
          Votre compte est en sécurité — ignorez cet email.
          Aucune modification ne sera apportée à votre compte.
        </p>
      </td>
    </tr>
  </table>

@endsection
