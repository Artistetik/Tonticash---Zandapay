@extends('emails.layout')

@section('title', 'Bienvenue sur Zandapay !')

@section('email_content')

  {{-- Titre --}}
  <h1 style="margin:0 0 8px;font-size:26px;font-weight:800;color:#111827;
             text-align:center;font-family:Arial,sans-serif;letter-spacing:-0.4px;">
    Bienvenue, {{ $user->name }} !
  </h1>
  <p style="margin:0 0 32px;font-size:15px;color:#6B7280;text-align:center;
            line-height:1.65;font-family:Arial,sans-serif;">
    Votre compte Zandapay est maintenant <strong style="color:#1B8F50;">activé</strong>.<br>
    Vous pouvez dès à présent épargner, gérer vos tontines et suivre votre progression.
  </p>

  {{-- Séparateur --}}
  <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation"
         style="margin-bottom:28px;">
    <tr><td height="1" style="background-color:#E5E7EB;font-size:0;line-height:0;">&nbsp;</td></tr>
  </table>

  {{-- Label section --}}
  <p style="margin:0 0 18px;font-size:11px;font-weight:700;color:#9CA3AF;
            text-transform:uppercase;letter-spacing:0.1em;font-family:Arial,sans-serif;">
    Vos premiers pas
  </p>

  {{-- Étapes --}}
  <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation">

    {{-- Étape 1 --}}
    <tr>
      <td valign="top" width="44" style="padding-bottom:20px;">
        <table cellpadding="0" cellspacing="0" border="0" role="presentation">
          <tr>
            <td width="36" height="36" align="center" valign="middle"
                style="background-color:#D1FAE5;border-radius:10px;
                       font-size:18px;line-height:36px;text-align:center;">
              💰
            </td>
          </tr>
        </table>
      </td>
      <td valign="top" style="padding-left:14px;padding-bottom:20px;">
        <p style="margin:0 0 3px;font-size:14px;font-weight:700;color:#111827;
                  font-family:Arial,sans-serif;">Créez votre premier plan d'épargne</p>
        <p style="margin:0;font-size:13px;color:#6B7280;line-height:1.55;
                  font-family:Arial,sans-serif;">Définissez un objectif et laissez Zandapay vous aider à l'atteindre étape par étape.</p>
      </td>
    </tr>

    {{-- Étape 2 --}}
    <tr>
      <td valign="top" width="44" style="padding-bottom:20px;">
        <table cellpadding="0" cellspacing="0" border="0" role="presentation">
          <tr>
            <td width="36" height="36" align="center" valign="middle"
                style="background-color:#D1FAE5;border-radius:10px;
                       font-size:18px;line-height:36px;text-align:center;">
              🤝
            </td>
          </tr>
        </table>
      </td>
      <td valign="top" style="padding-left:14px;padding-bottom:20px;">
        <p style="margin:0 0 3px;font-size:14px;font-weight:700;color:#111827;
                  font-family:Arial,sans-serif;">Rejoignez ou créez une tontine</p>
        <p style="margin:0;font-size:13px;color:#6B7280;line-height:1.55;
                  font-family:Arial,sans-serif;">Épargnez en groupe et accédez au pot à la date convenue avec votre cercle de confiance.</p>
      </td>
    </tr>

    {{-- Étape 3 --}}
    <tr>
      <td valign="top" width="44">
        <table cellpadding="0" cellspacing="0" border="0" role="presentation">
          <tr>
            <td width="36" height="36" align="center" valign="middle"
                style="background-color:#D1FAE5;border-radius:10px;
                       font-size:18px;line-height:36px;text-align:center;">
              📊
            </td>
          </tr>
        </table>
      </td>
      <td valign="top" style="padding-left:14px;">
        <p style="margin:0 0 3px;font-size:14px;font-weight:700;color:#111827;
                  font-family:Arial,sans-serif;">Suivez votre score de fiabilité</p>
        <p style="margin:0;font-size:13px;color:#6B7280;line-height:1.55;
                  font-family:Arial,sans-serif;">Chaque action ponctuelle renforce votre crédibilité et l'accès à de nouvelles tontines.</p>
      </td>
    </tr>

  </table>

  {{-- Séparateur --}}
  <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation"
         style="margin:28px 0;">
    <tr><td height="1" style="background-color:#E5E7EB;font-size:0;line-height:0;">&nbsp;</td></tr>
  </table>

  {{-- CTA --}}
  <table align="center" cellpadding="0" cellspacing="0" border="0" role="presentation"
         style="margin:0 auto;">
    <tr>
      <td align="center" style="background-color:#1B8F50;border-radius:9px;">
        <a href="{{ config('app.frontend_url', '#') }}"
           style="display:inline-block;padding:14px 40px;font-size:15px;font-weight:700;
                  color:#ffffff;text-decoration:none;font-family:Arial,sans-serif;
                  letter-spacing:0.01em;border-radius:9px;">
          Accéder à mon espace &rarr;
        </a>
      </td>
    </tr>
  </table>

  {{-- Note sécurité --}}
  <p style="margin:28px 0 0;font-size:12px;color:#9CA3AF;text-align:center;
            line-height:1.6;font-family:Arial,sans-serif;">
    Vous n'avez pas créé ce compte ? Contactez-nous à
    <a href="mailto:support@zandapay.com"
       style="color:#1B8F50;text-decoration:none;">support@zandapay.com</a>
  </p>

@endsection
