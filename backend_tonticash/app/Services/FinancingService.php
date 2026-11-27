<?php

namespace App\Services;

use App\Models\MicroLoan;
use App\Models\LoanRepayment;
use App\Models\LedgerEntry;
use App\Models\Transaction;
use App\Models\User;
use App\Events\LoanDisbursed;
use App\Events\LoanDefaulted;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * FinancingService — Micro-prêts basés sur l'historique d'épargne.
 *
 * Règle simple : si tu as épargné régulièrement et que ton score est ≥ 600,
 * tu peux emprunter une partie de ce que tu as économisé.
 *
 * Plafonds et taux selon le palier (credit_tier) :
 *  ┌─────────┬──────────────────────────────┬──────────────┐
 *  │ Palier  │ Plafond (% épargne 6 mois)   │ Taux/mois    │
 *  ├─────────┼──────────────────────────────┼──────────────┤
 *  │ Or      │ 30 %                         │ 3 %          │
 *  │ Platine │ 50 %                         │ 2 %          │
 *  │ Diamant │ 70 %                         │ 1 %          │
 *  └─────────┴──────────────────────────────┴──────────────┘
 *
 * Durées disponibles : 1, 2 ou 3 mois.
 * Mensualité = formule PMT (amortissement constant).
 */
class FinancingService
{
    // Règles par palier
    const TIER_RULES = [
        'Diamant' => ['cap_pct' => 70, 'monthly_rate' => 1.0],
        'Platine' => ['cap_pct' => 50, 'monthly_rate' => 2.0],
        'Or'      => ['cap_pct' => 30, 'monthly_rate' => 3.0],
    ];

    const ALLOWED_DURATIONS = [1, 2, 3]; // mois
    const SCORE_MIN         = 600;       // score minimum pour emprunter

    public function __construct(
        private NotificationService $notificationService,
        private LedgerService       $ledger
    ) {}

    // ─────────────────────────────────────────────
    // ÉLIGIBILITÉ
    // ─────────────────────────────────────────────

    /**
     * Calcule si l'utilisateur peut emprunter, combien, et à quel taux.
     *
     * Retourne un tableau avec :
     *  - eligible (bool)
     *  - reasons  (string[]) — raisons de blocage si non éligible
     *  - max_amount (int FCFA)
     *  - monthly_rate (float %)
     *  - credit_tier (string)
     *  - savings_6m (int FCFA — épargne des 6 derniers mois)
     */
    public function getEligibility(User $user): array
    {
        $reasons = [];

        // 1. Score minimum
        $score = (int) $user->credit_score;
        if ($score < self::SCORE_MIN) {
            $reasons[] = "Votre score ({$score}) est inférieur au minimum requis (" . self::SCORE_MIN . ").";
        }

        // 2. Pas de prêt actif ou en attente
        $hasActiveLoan = MicroLoan::where('user_id', $user->id)
            ->whereIn('status', ['active', 'pending'])
            ->exists();
        if ($hasActiveLoan) {
            $reasons[] = "Vous avez déjà un prêt en cours. Remboursez-le avant d'en demander un nouveau.";
        }

        // 3. Déterminer le palier
        $tier = $this->getTierForScore($score);
        if (!$tier && empty($reasons)) {
            $reasons[] = "Votre palier de crédit n'est pas éligible (minimum : palier Or).";
        }

        if (!empty($reasons)) {
            return ['eligible' => false, 'reasons' => $reasons, 'max_amount' => 0,
                    'monthly_rate' => 0, 'credit_tier' => null, 'savings_6m' => 0];
        }

        // 4. Épargne des 6 derniers mois (transactions de type lock complétées)
        $savings6m = (int) Transaction::where('user_id', $user->id)
            ->where('type', 'lock')
            ->where('status', 'completed')
            ->where('created_at', '>=', now()->subMonths(6))
            ->sum('amount');

        $rules     = self::TIER_RULES[$tier];
        $maxAmount = (int) ($savings6m * $rules['cap_pct'] / 100);

        // Plafond absolu : 500 000 FCFA
        $maxAmount = min($maxAmount, 500_000);

        // Plancher : au moins 5 000 FCFA sinon pas d'offre
        if ($maxAmount < 5_000) {
            return [
                'eligible'     => false,
                'reasons'      => ["Votre épargne des 6 derniers mois est insuffisante pour un prêt (minimum 5 000 FCFA)."],
                'max_amount'   => 0,
                'monthly_rate' => 0,
                'credit_tier'  => $tier,
                'savings_6m'   => $savings6m,
            ];
        }

        return [
            'eligible'     => true,
            'reasons'      => [],
            'max_amount'   => $maxAmount,
            'monthly_rate' => $rules['monthly_rate'],
            'credit_tier'  => $tier,
            'savings_6m'   => $savings6m,
            'cap_pct'      => $rules['cap_pct'],
        ];
    }

    // ─────────────────────────────────────────────
    // SIMULATION
    // ─────────────────────────────────────────────

    /**
     * Simule un prêt : retourne le tableau des mensualités.
     *
     * @param int $amount      Montant souhaité (FCFA)
     * @param int $durationMonths  1, 2 ou 3 mois
     * @param float $monthlyRate   Taux mensuel en % (ex: 2.0 = 2 %)
     */
    public function simulate(int $amount, int $durationMonths, float $monthlyRate): array
    {
        $r              = $monthlyRate / 100;
        $monthlyPayment = $this->calcPMT($amount, $r, $durationMonths);
        $totalToRepay   = $monthlyPayment * $durationMonths;
        $totalInterest  = $totalToRepay - $amount;

        $schedule = [];
        $startDate = Carbon::today()->addMonth();
        for ($i = 1; $i <= $durationMonths; $i++) {
            $schedule[] = [
                'installment_number' => $i,
                'due_date'           => $startDate->copy()->addMonths($i - 1)->toDateString(),
                'amount_due'         => $monthlyPayment,
            ];
        }

        return [
            'amount'          => $amount,
            'duration_months' => $durationMonths,
            'monthly_rate'    => $monthlyRate,
            'monthly_payment' => $monthlyPayment,
            'total_to_repay'  => $totalToRepay,
            'total_interest'  => $totalInterest,
            'schedule'        => $schedule,
        ];
    }

    // ─────────────────────────────────────────────
    // DEMANDE DE PRÊT
    // ─────────────────────────────────────────────

    /**
     * Crée un micro-prêt, génère le calendrier de remboursement,
     * et crédite immédiatement le wallet de l'utilisateur.
     *
     * @throws \RuntimeException si l'utilisateur n'est pas éligible
     */
    public function apply(User $user, int $amount, int $durationMonths): MicroLoan
    {
        $eligibility = $this->getEligibility($user);

        if (!$eligibility['eligible']) {
            throw new \RuntimeException(implode(' ', $eligibility['reasons']));
        }

        if (!in_array($durationMonths, self::ALLOWED_DURATIONS)) {
            throw new \RuntimeException("Durée invalide. Choisissez 1, 2 ou 3 mois.");
        }

        if ($amount < 5_000 || $amount > $eligibility['max_amount']) {
            throw new \RuntimeException(
                "Montant invalide. Minimum 5 000 FCFA, maximum {$eligibility['max_amount']} FCFA."
            );
        }

        $monthlyRate    = $eligibility['monthly_rate'];
        $simulation     = $this->simulate($amount, $durationMonths, $monthlyRate);
        $monthlyPayment = $simulation['monthly_payment'];
        $totalToRepay   = $simulation['total_to_repay'];

        return DB::transaction(function () use (
            $user, $amount, $durationMonths, $monthlyRate,
            $monthlyPayment, $totalToRepay, $simulation, $eligibility
        ) {
            $now = now();

            // ── 1. Crée le prêt ──────────────────────────────────────────────
            $loan = MicroLoan::create([
                'user_id'         => $user->id,
                'amount'          => $amount,
                'duration_months' => $durationMonths,
                'monthly_rate'    => $monthlyRate,
                'monthly_payment' => $monthlyPayment,
                'total_to_repay'  => $totalToRepay,
                'status'          => 'active',   // auto-approuvé pour la démo
                'credit_tier'     => $eligibility['credit_tier'],
                'approved_at'     => $now,
                'starts_at'       => $now,
                'ends_at'         => $now->copy()->addMonths($durationMonths),
                'notes'           => 'Approuvé automatiquement — Zandapay démo',
            ]);

            // ── 2. Génère le calendrier de remboursement ─────────────────────
            foreach ($simulation['schedule'] as $installment) {
                LoanRepayment::create([
                    'loan_id'            => $loan->id,
                    'user_id'            => $user->id,
                    'installment_number' => $installment['installment_number'],
                    'amount_due'         => $installment['amount_due'],
                    'due_date'           => $installment['due_date'],
                    'status'             => 'pending',
                ]);
            }

            // ── 3. Crédite le wallet de l'utilisateur ────────────────────────
            $wallet = $user->wallet()->lockForUpdate()->firstOrFail();
            $balanceBefore = $wallet->available_balance;
            $wallet->increment('available_balance', $amount);

            $loanRef  = 'LOAN-' . Str::upper(Str::random(8));
            $loanDesc = "Micro-prêt Zandapay — {$durationMonths} mois à {$monthlyRate}%/mois";

            Transaction::create([
                'user_id'       => $user->id,
                'plan_id'       => null,
                'type'          => 'deposit',
                'amount'        => $amount,
                'balance_before'=> $balanceBefore,
                'balance_after' => $balanceBefore + $amount,
                'status'        => 'completed',
                'payment_method'=> 'loan',
                'reference_id'  => $loanRef,
                'description'   => $loanDesc,
            ]);

            // Comptabilité en partie double : prêt accordé (loan_pool → user_available)
            $this->ledger->record(
                LedgerEntry::ACCOUNT_LOAN_POOL,
                LedgerEntry::ACCOUNT_USER_AVAILABLE,
                $amount,
                $user->id,
                $loanRef,
                $loanDesc
            );

            // Événement métier
            event(new LoanDisbursed($loan, $user));

            // ── 4. Notification ──────────────────────────────────────────────
            $this->notificationService->success(
                $user,
                'Prêt accordé !',
                new \Illuminate\Support\HtmlString(
                    number_format($amount, 0, ',', ' ') . " FCFA ont été ajoutés à votre portefeuille. " .
                    "Remboursez " . number_format($monthlyPayment, 0, ',', ' ') . " FCFA/mois pendant {$durationMonths} mois."
                ),
                ['action' => 'loan_granted', 'loan_id' => $loan->id]
            );

            return $loan;
        });
    }

    // ─────────────────────────────────────────────
    // REMBOURSEMENT
    // ─────────────────────────────────────────────

    /**
     * Rembourse une mensualité depuis le wallet de l'utilisateur.
     *
     * @throws \RuntimeException si fonds insuffisants ou remboursement déjà payé
     */
    public function repay(User $user, LoanRepayment $repayment): void
    {
        if ($repayment->user_id !== $user->id) {
            throw new \RuntimeException("Ce remboursement ne vous appartient pas.");
        }

        if ($repayment->status === 'paid') {
            throw new \RuntimeException("Ce remboursement a déjà été effectué.");
        }

        DB::transaction(function () use ($user, $repayment) {
            $wallet = $user->wallet()->lockForUpdate()->firstOrFail();

            if ($wallet->available_balance < $repayment->amount_due) {
                throw new \RuntimeException(
                    "Solde insuffisant. Vous avez " . number_format($wallet->available_balance, 0, ',', ' ') .
                    " FCFA disponibles et devez rembourser " .
                    number_format($repayment->amount_due, 0, ',', ' ') . " FCFA."
                );
            }

            $balanceBefore = $wallet->available_balance;
            $wallet->decrement('available_balance', $repayment->amount_due);

            // Enregistre la transaction de débit
            $rpyRef  = 'RPY-' . Str::upper(Str::random(8));
            $rpyDesc = "Remboursement prêt #" . $repayment->loan_id .
                       " — mensualité {$repayment->installment_number}";

            $tx = Transaction::create([
                'user_id'        => $user->id,
                'plan_id'        => null,
                'type'           => 'withdrawal',
                'amount'         => $repayment->amount_due,
                'balance_before' => $balanceBefore,
                'balance_after'  => $balanceBefore - $repayment->amount_due,
                'status'         => 'completed',
                'payment_method' => 'wallet',
                'reference_id'   => $rpyRef,
                'description'    => $rpyDesc,
            ]);

            // Comptabilité en partie double : remboursement (user_available → loan_pool)
            $this->ledger->record(
                LedgerEntry::ACCOUNT_USER_AVAILABLE,
                LedgerEntry::ACCOUNT_LOAN_POOL,
                $repayment->amount_due,
                $user->id,
                $rpyRef,
                $rpyDesc
            );

            // Met à jour le remboursement
            $repayment->update([
                'amount_paid'    => $repayment->amount_due,
                'paid_at'        => now(),
                'transaction_id' => $tx->id,
                'status'         => 'paid',
            ]);

            // Vérifie si le prêt est entièrement remboursé
            $loan = $repayment->loan;
            $allPaid = $loan->repayments()->where('status', '!=', 'paid')->doesntExist();

            if ($allPaid) {
                $loan->update(['status' => 'completed']);
                $this->notificationService->success(
                    $user,
                    'Prêt entièrement remboursé !',
                    "Félicitations ! Votre prêt de " .
                    number_format($loan->amount, 0, ',', ' ') .
                    " FCFA est soldé. Votre historique de remboursement améliore votre score.",
                    ['action' => 'loan_completed', 'loan_id' => $loan->id]
                );
            } else {
                $this->notificationService->success(
                    $user,
                    'Remboursement enregistré',
                    "Mensualité {$repayment->installment_number}/{$loan->duration_months} payée : " .
                    number_format($repayment->amount_due, 0, ',', ' ') . " FCFA.",
                    ['action' => 'repayment_done', 'loan_id' => $loan->id]
                );
            }
        });
    }

    // ─────────────────────────────────────────────
    // VÉRIFICATION DES RETARDS (appelée par artisan)
    // ─────────────────────────────────────────────

    /**
     * Marque les remboursements en retard et les prêts en défaut.
     * Un remboursement est "late" dès le lendemain de sa date limite.
     * Après 7 jours de retard → prêt "defaulted".
     */
    public function checkOverdueRepayments(): array
    {
        $markedLate     = 0;
        $markedDefaulted = 0;

        // Remboursements pending dont la date est dépassée
        $overdueRepayments = LoanRepayment::where('status', 'pending')
            ->where('due_date', '<', today())
            ->with(['loan', 'user'])
            ->get();

        foreach ($overdueRepayments as $repayment) {
            $repayment->update(['status' => 'late']);
            $markedLate++;

            // Rappel de paiement
            $this->notificationService->warning(
                $repayment->user,
                'Remboursement en retard',
                "Votre mensualité {$repayment->installment_number}/{$repayment->loan->duration_months} de " .
                number_format($repayment->amount_due, 0, ',', ' ') .
                " FCFA était due le {$repayment->due_date->format('d/m/Y')}. Remboursez dès que possible.",
                ['action' => 'repayment_late', 'loan_id' => $repayment->loan_id]
            );
        }

        // Prêts actifs avec un remboursement en retard depuis > 7 jours → défaut
        $defaultedLoans = MicroLoan::where('status', 'active')
            ->whereHas('repayments', function ($q) {
                $q->where('status', 'late')
                  ->where('due_date', '<', today()->subDays(7));
            })
            ->with('user')
            ->get();

        foreach ($defaultedLoans as $loan) {
            $loan->update(['status' => 'defaulted']);
            event(new LoanDefaulted($loan));
            $markedDefaulted++;

            $this->notificationService->error(
                $loan->user,
                'Prêt en défaut de paiement',
                "Votre prêt de " . number_format($loan->amount, 0, ',', ' ') .
                " FCFA est en défaut. Contactez le support Zandapay pour régulariser votre situation.",
                ['action' => 'loan_defaulted', 'loan_id' => $loan->id]
            );
        }

        return ['late' => $markedLate, 'defaulted' => $markedDefaulted];
    }

    // ─────────────────────────────────────────────
    // HELPERS PRIVÉS
    // ─────────────────────────────────────────────

    /**
     * Calcule la mensualité (PMT) — amortissement constant.
     * Si taux = 0, mensualité = montant / durée.
     */
    private function calcPMT(int $principal, float $monthlyRate, int $months): int
    {
        if ($monthlyRate === 0.0) {
            return (int) ceil($principal / $months);
        }

        $r   = $monthlyRate; // déjà en décimal (ex: 0.02)
        $pmt = $principal * $r / (1 - pow(1 + $r, -$months));

        return (int) ceil($pmt); // arrondi au FCFA supérieur
    }

    /**
     * Retourne le palier actif pour un score donné (uniquement Or, Platine, Diamant).
     * Argent et Bronze ne sont pas éligibles.
     */
    private function getTierForScore(int $score): ?string
    {
        if ($score >= 750) return 'Diamant';
        if ($score >= 650) return 'Platine';
        if ($score >= 500) return 'Or';
        return null;
    }
}
