@extends('emails.layout')

@section('title', $title . ' — Zandapay')

@section('email_content')

  @php
    $styles = [
      'success' => ['bg' => '#F0FDF4', 'border' => '#6EE7B7', 'color' => '#166534', 'btn' => '#1B8F50', 'label' => '#1B8F50'],
      'warning' => ['bg' => '#FFFBEB', 'border' => '#FDE68A', 'color' => '#92400E', 'btn' => '#D97706', 'label' => '#D97706'],
      'error'   => ['bg' => '#FEF2F2', 'border' => '#FECACA', 'color' => '#991B1B', 'btn' => '#DC2626', 'label' => '#DC2626'],
      'info'    => ['bg' => '#EFF6FF', 'border' => '#BFDBFE', 'color' => '#1E40AF', 'btn' => '#2563EB', 'label' => '#2563EB'],
    ];
    $s = $styles[$type] ?? $styles['info'];
  @endphp

  {{-- Bandeau coloré selon le type --}}
  <table width="100%" cellpadding="0" cellspacing="0" border="0" role="presentation"
         style="margin-bottom:28px;">
    <tr>
      <td style="background-color:{{ $s['bg'] }};border:1px solid {{ $s['border'] }};
                 border-radius:10px;padding:14px 20px;text-align:center;">
        <span style="font-size:13px;font-weight:700;color:{{ $s['color'] }};
                     font-family:Arial,sans-serif;">{{ $title }}</span>
      </td>
    </tr>
  </table>

  {{-- Message principal --}}
  <p style="margin:0 0 28px;font-size:15px;color:#374151;text-align:center;
            line-height:1.7;font-family:Arial,sans-serif;">
    {{ $notifMessage }}
  </p>

  {{-- Contenu étendu (optionnel) --}}
  @yield('content')

  {{-- Bouton d'action (optionnel) --}}
  @if($actionUrl)
    <table align="center" cellpadding="0" cellspacing="0" border="0" role="presentation"
           style="margin:0 auto;">
      <tr>
        <td align="center" style="background-color:{{ $s['btn'] }};border-radius:9px;">
          <a href="{{ config('app.frontend_url','http://localhost:5173') }}{{ $actionUrl }}"
             style="display:inline-block;padding:13px 36px;font-size:15px;font-weight:700;
                    color:#ffffff;text-decoration:none;font-family:Arial,sans-serif;
                    letter-spacing:0.01em;border-radius:9px;">
            {{ $actionText }}
          </a>
        </td>
      </tr>
    </table>
  @endif

@endsection
