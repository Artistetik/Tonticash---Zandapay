<?php

namespace Tests\Unit;

use App\Services\CotisationService;
use App\Services\WalletService;
use Carbon\Carbon;
use PHPUnit\Framework\TestCase;

/**
 * Tests unitaires pour CotisationService::calculateSchedule().
 * Pas de base de données nécessaire — calcul pur.
 */
class CotisationScheduleTest extends TestCase
{
    private CotisationService $service;

    protected function setUp(): void
    {
        parent::setUp();
        $walletService = $this->createMock(WalletService::class);
        $this->service = new CotisationService($walletService);
    }

    // ─────────────────────────────────────────
    // QUOTIDIEN 7J/7
    // ─────────────────────────────────────────

    public function test_daily_7j7_counts_correctly_for_14_days(): void
    {
        // Plan 14j : 2026-02-16 → 2026-03-01 (inclus) = 14 cotisations
        $start = Carbon::parse('2026-02-16');
        $end   = Carbon::parse('2026-03-01');

        $dates = $this->service->calculateSchedule($start, $end, 'daily', '7j7');

        $this->assertCount(14, $dates, 'Un plan 14j doit générer exactement 14 cotisations');
        $this->assertEquals('2026-02-16', $dates[0]['date']);
        $this->assertEquals('2026-03-01', $dates[13]['date']);
    }

    public function test_end_date_is_inclusive(): void
    {
        $start = Carbon::parse('2026-03-01');
        $end   = Carbon::parse('2026-03-03');

        $dates = $this->service->calculateSchedule($start, $end, 'daily', '7j7');

        $this->assertCount(3, $dates);
        $this->assertEquals('2026-03-01', $dates[0]['date']);
        $this->assertEquals('2026-03-03', $dates[2]['date']);
    }

    public function test_single_day_schedule_returns_one_entry(): void
    {
        $start = Carbon::parse('2026-03-06');
        $end   = Carbon::parse('2026-03-06');

        $dates = $this->service->calculateSchedule($start, $end, 'daily', '7j7');

        $this->assertCount(1, $dates);
        $this->assertEquals('2026-03-06', $dates[0]['date']);
    }

    // ─────────────────────────────────────────
    // QUOTIDIEN AVEC FILTRE WEEK-END
    // ─────────────────────────────────────────

    public function test_daily_lun_ven_excludes_saturday_and_sunday(): void
    {
        // 2026-02-16 (Lun) → 2026-02-22 (Dim) : 5 jours ouvrables seulement
        $start = Carbon::parse('2026-02-16');
        $end   = Carbon::parse('2026-02-22');

        $dates = $this->service->calculateSchedule($start, $end, 'daily', 'lun_ven');

        $this->assertCount(5, $dates);

        foreach ($dates as $d) {
            $day = Carbon::parse($d['date'])->dayOfWeek; // 0=Dim, 6=Sam
            $this->assertNotEquals(0, $day, 'Dimanche doit être exclu');
            $this->assertNotEquals(6, $day, 'Samedi doit être exclu');
        }
    }

    public function test_daily_lun_sam_excludes_only_sunday(): void
    {
        // 2026-02-16 (Lun) → 2026-02-22 (Dim) : 6 jours (Lun-Sam), Dim exclu
        $start = Carbon::parse('2026-02-16');
        $end   = Carbon::parse('2026-02-22');

        $dates = $this->service->calculateSchedule($start, $end, 'daily', 'lun_sam');

        $this->assertCount(6, $dates);

        foreach ($dates as $d) {
            $day = Carbon::parse($d['date'])->dayOfWeek;
            $this->assertNotEquals(0, $day, 'Dimanche doit être exclu');
        }
    }

    public function test_daily_lun_ven_for_14_contributions_spans_more_calendar_days(): void
    {
        // 14 cotisations Lun-Ven : il faut ~20 jours calendaires (3 semaines)
        // Début Lundi 2026-02-16 → 14 cotisations → finit Vendredi 2026-03-06
        $start = Carbon::parse('2026-02-16');
        $end   = Carbon::parse('2026-03-06'); // 19 jours calendaires

        $dates = $this->service->calculateSchedule($start, $end, 'daily', 'lun_ven');

        // Lun-Ven × 3 semaines complètes = 15 jours
        // Mais on ne prend que jusqu'au 2026-03-06 (vendredi de la 3e semaine)
        $this->assertCount(15, $dates);
    }

    // ─────────────────────────────────────────
    // HEBDOMADAIRE
    // ─────────────────────────────────────────

    public function test_weekly_generates_correct_count(): void
    {
        // 4 lundis : 2026-02-16, 23, 03-02, 03-09
        $start = Carbon::parse('2026-02-16'); // Lundi
        $end   = Carbon::parse('2026-03-09'); // Lundi

        $dates = $this->service->calculateSchedule($start, $end, 'weekly', '7j7', 1);

        $this->assertCount(4, $dates);

        // Tous les jours doivent être des lundis (dayOfWeekIso=1)
        foreach ($dates as $d) {
            $this->assertEquals(1, Carbon::parse($d['date'])->dayOfWeekIso, 'Toutes les dates doivent être des lundis');
        }
    }

    public function test_weekly_first_occurrence_advances_to_chosen_day(): void
    {
        // Start Mercredi, jour choisi = Vendredi (5)
        $start = Carbon::parse('2026-02-18'); // Mercredi
        $end   = Carbon::parse('2026-03-06'); // Vendredi

        $dates = $this->service->calculateSchedule($start, $end, 'weekly', '7j7', 5); // Vendredi

        // 2026-02-20, 2026-02-27, 2026-03-06 = 3 vendredis
        $this->assertCount(3, $dates);
        $this->assertEquals('2026-02-20', $dates[0]['date']); // Premier vendredi après le 18
    }

    // ─────────────────────────────────────────
    // MENSUEL
    // ─────────────────────────────────────────

    public function test_monthly_generates_correct_count_for_3_months(): void
    {
        $start = Carbon::parse('2026-01-15');
        $end   = Carbon::parse('2026-03-15');

        $dates = $this->service->calculateSchedule($start, $end, 'monthly', '7j7', null, 15);

        // 15 jan, 15 fév, 15 mar = 3 dates
        $this->assertCount(3, $dates);
        $this->assertEquals('2026-01-15', $dates[0]['date']);
        $this->assertEquals('2026-02-15', $dates[1]['date']);
        $this->assertEquals('2026-03-15', $dates[2]['date']);
    }

    public function test_monthly_day_31_handled_for_short_months(): void
    {
        // Jour 31, mais février a 28 jours → doit utiliser le 28
        $start = Carbon::parse('2026-01-31');
        $end   = Carbon::parse('2026-03-31');

        $dates = $this->service->calculateSchedule($start, $end, 'monthly', '7j7', null, 31);

        $this->assertCount(3, $dates);
        $this->assertEquals('2026-01-31', $dates[0]['date']);
        $this->assertEquals('2026-02-28', $dates[1]['date']); // Ajustement février
        $this->assertEquals('2026-03-31', $dates[2]['date']);
    }

    // ─────────────────────────────────────────
    // STRUCTURE DES DONNÉES
    // ─────────────────────────────────────────

    public function test_returned_dates_have_correct_keys(): void
    {
        $start = Carbon::parse('2026-03-06');
        $end   = Carbon::parse('2026-03-08');

        $dates = $this->service->calculateSchedule($start, $end, 'daily', '7j7');

        foreach ($dates as $d) {
            $this->assertArrayHasKey('date', $d);
            $this->assertArrayHasKey('is_weekend', $d);
        }
    }

    public function test_weekend_flag_is_correct(): void
    {
        // 2026-03-07 = samedi, 2026-03-08 = dimanche
        $start = Carbon::parse('2026-03-06'); // Vendredi
        $end   = Carbon::parse('2026-03-08'); // Dimanche

        $dates = $this->service->calculateSchedule($start, $end, 'daily', '7j7');

        $this->assertFalse($dates[0]['is_weekend'], 'Vendredi ne doit pas être marqué week-end');
        $this->assertTrue($dates[1]['is_weekend'],  'Samedi doit être marqué week-end');
        $this->assertTrue($dates[2]['is_weekend'],  'Dimanche doit être marqué week-end');
    }
}
