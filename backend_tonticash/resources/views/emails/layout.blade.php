<!DOCTYPE html>
<html lang="fr" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <!--[if mso]>
  <noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript>
  <![endif]-->
  <title>@yield('title', 'Zandapay')</title>
  <style type="text/css">
    body, table, td, p, a { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { -ms-interpolation-mode: bicubic; border: 0; }
    @media only screen and (max-width: 620px) {
      .email-card  { border-radius: 0 !important; }
      .pad-content { padding: 30px 24px !important; }
      .pad-header  { padding: 22px 24px !important; }
      .pad-footer  { padding: 18px 24px 26px !important; }
      .hide-sm     { display: none !important; }
    }
  </style>
</head>
<body style="margin:0;padding:0;background-color:#EEF2F7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;mso-line-height-rule:exactly;">

  <!-- Outer wrapper -->
  <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation" style="background-color:#EEF2F7;">
    <tr>
      <td align="center" valign="top" style="padding:36px 16px 52px;">

        <!-- ── Email card ─────────────────────────────────────────────── -->
        <table width="600" cellpadding="0" cellspacing="0" border="0" role="presentation" class="email-card"
               style="max-width:600px;width:100%;background-color:#ffffff;border-radius:14px;overflow:hidden;
                      box-shadow:0 4px 16px rgba(0,0,0,0.10),0 1px 3px rgba(0,0,0,0.06);">

          <!-- ── HEADER ──────────────────────────────────────────────── -->
          <tr>
            <td class="pad-header" bgcolor="#0B4D2E"
                style="background-color:#0B4D2E;padding:26px 44px;">
              <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation">
                <tr>
                  <!-- TC badge -->
                  <td width="1" valign="middle" style="white-space:nowrap;">
                    <table cellpadding="0" cellspacing="0" border="0" role="presentation">
                      <tr>
                        <td style="background-color:rgba(255,255,255,0.15);border-radius:7px;
                                   padding:5px 12px;font-size:14px;font-weight:900;
                                   color:#ffffff;font-family:Arial,sans-serif;
                                   letter-spacing:0.8px;line-height:1.5;">TC</td>
                      </tr>
                    </table>
                  </td>
                  <!-- Brand name -->
                  <td valign="middle" style="padding-left:12px;font-size:20px;font-weight:900;
                                            color:#ffffff;font-family:Arial,sans-serif;
                                            letter-spacing:0.2px;line-height:1;">Zandapay</td>
                </tr>
                <tr>
                  <td colspan="2" style="padding-top:6px;">
                    <span style="font-size:10px;color:rgba(255,255,255,0.50);
                                 text-transform:uppercase;letter-spacing:0.12em;
                                 font-family:Arial,sans-serif;">Votre épargne collaborative digitale</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- ── CONTENT ─────────────────────────────────────────────── -->
          <tr>
            <td class="pad-content" style="padding:40px 48px 36px;">
              @yield('email_content')
            </td>
          </tr>

          <!-- ── FOOTER ──────────────────────────────────────────────── -->
          <tr>
            <td class="pad-footer" style="padding:20px 48px 30px;background-color:#F7F9FB;
                                          border-top:1px solid #E4E8EF;">
              <p style="margin:0 0 10px;font-size:12px;color:#9CA3AF;
                        line-height:1.7;text-align:center;font-family:Arial,sans-serif;">
                © {{ date('Y') }} Zandapay &nbsp;·&nbsp; Tous droits réservés<br>
                Cet email est généré automatiquement — merci de ne pas y répondre.
              </p>
              <p style="margin:0;text-align:center;">
                <a href="{{ config('app.frontend_url','http://localhost:5173') }}/terms"
                   style="color:#9CA3AF;text-decoration:none;font-size:12px;font-family:Arial,sans-serif;">Conditions</a>
                <span style="color:#D1D5DB;font-size:12px;padding:0 8px;">&middot;</span>
                <a href="{{ config('app.frontend_url','http://localhost:5173') }}/privacy"
                   style="color:#9CA3AF;text-decoration:none;font-size:12px;font-family:Arial,sans-serif;">Confidentialité</a>
                <span style="color:#D1D5DB;font-size:12px;padding:0 8px;">&middot;</span>
                <a href="{{ config('app.frontend_url','http://localhost:5173') }}/faq"
                   style="color:#9CA3AF;text-decoration:none;font-size:12px;font-family:Arial,sans-serif;">Aide</a>
              </p>
            </td>
          </tr>

        </table>
        <!-- /Email card -->

      </td>
    </tr>
  </table>

</body>
</html>
