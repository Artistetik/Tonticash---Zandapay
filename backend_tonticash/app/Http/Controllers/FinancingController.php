<?php

namespace App\Http\Controllers;

use App\Models\LoanRepayment;
use App\Models\MicroLoan;
use App\Services\FinancingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class FinancingController extends Controller
{
    public function __construct(private FinancingService $financingService) {}

    // ── GET /api/financing/eligibility ────────────────────────────────────────
    /** Retourne si l'utilisateur peut emprunter, combien, et à quel taux. */
    public function eligibility(Request $request): JsonResponse
    {
        $data = $this->financingService->getEligibility($request->user());
        return response()->json(['data' => $data]);
    }

    // ── POST /api/financing/simulate ─────────────────────────────────────────
    /** Simule le tableau de remboursement sans créer le prêt. */
    public function simulate(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'amount'          => 'required|integer|min:5000',
            'duration_months' => 'required|integer|in:1,2,3',
            'monthly_rate'    => 'required|numeric|min:0|max:10',
        ]);

        $simulation = $this->financingService->simulate(
            $validated['amount'],
            $validated['duration_months'],
            $validated['monthly_rate']
        );

        return response()->json(['data' => $simulation]);
    }

    // ── POST /api/financing/apply ─────────────────────────────────────────────
    /** Crée le prêt, génère le calendrier, crédite le wallet. */
    public function apply(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'amount'          => 'required|integer|min:5000',
            'duration_months' => 'required|integer|in:1,2,3',
        ]);

        try {
            $loan = $this->financingService->apply(
                $request->user(),
                $validated['amount'],
                $validated['duration_months']
            );

            return response()->json([
                'success' => true,
                'message' => 'Prêt accordé avec succès.',
                'data'    => $this->formatLoan($loan->load('repayments')),
            ], 201);
        } catch (\RuntimeException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }

    // ── GET /api/financing/my ─────────────────────────────────────────────────
    /** Liste tous les prêts de l'utilisateur connecté. */
    public function myLoans(Request $request): JsonResponse
    {
        $loans = MicroLoan::where('user_id', $request->user()->id)
            ->with('repayments')
            ->latest()
            ->get()
            ->map(fn($l) => $this->formatLoan($l));

        return response()->json(['data' => $loans]);
    }

    // ── GET /api/financing/my/active ──────────────────────────────────────────
    /** Retourne le prêt actif en cours (s'il existe). */
    public function activeLoan(Request $request): JsonResponse
    {
        $loan = MicroLoan::where('user_id', $request->user()->id)
            ->whereIn('status', ['active', 'pending'])
            ->with('repayments')
            ->latest()
            ->first();

        return response()->json(['data' => $loan ? $this->formatLoan($loan) : null]);
    }

    // ── POST /api/financing/repay/{repaymentId} ───────────────────────────────
    /** Rembourse une mensualité depuis le wallet. */
    public function repay(Request $request, int $repaymentId): JsonResponse
    {
        $repayment = LoanRepayment::where('id', $repaymentId)
            ->where('user_id', $request->user()->id)
            ->with('loan')
            ->first();

        if (!$repayment) {
            return response()->json(['message' => 'Remboursement introuvable.'], 404);
        }

        try {
            $this->financingService->repay($request->user(), $repayment);
            return response()->json([
                'success' => true,
                'message' => 'Remboursement enregistré avec succès.',
            ]);
        } catch (\RuntimeException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }

    // ── HELPER ────────────────────────────────────────────────────────────────

    private function formatLoan(MicroLoan $loan): array
    {
        $repayments = $loan->repayments->sortBy('installment_number')->map(fn($r) => [
            'id'                 => $r->id,
            'installment_number' => $r->installment_number,
            'amount_due'         => $r->amount_due,
            'due_date'           => $r->due_date?->toDateString(),
            'amount_paid'        => $r->amount_paid,
            'paid_at'            => $r->paid_at?->toIso8601String(),
            'status'             => $r->status,
        ])->values();

        $amountRepaid    = $loan->repayments->where('status', 'paid')->sum('amount_paid');
        $amountRemaining = max(0, $loan->total_to_repay - $amountRepaid);

        return [
            'id'              => $loan->id,
            'amount'          => $loan->amount,
            'duration_months' => $loan->duration_months,
            'monthly_rate'    => (float) $loan->monthly_rate,
            'monthly_payment' => $loan->monthly_payment,
            'total_to_repay'  => $loan->total_to_repay,
            'amount_repaid'   => (int) $amountRepaid,
            'amount_remaining'=> $amountRemaining,
            'status'          => $loan->status,
            'credit_tier'     => $loan->credit_tier,
            'approved_at'     => $loan->approved_at?->toIso8601String(),
            'starts_at'       => $loan->starts_at?->toIso8601String(),
            'ends_at'         => $loan->ends_at?->toIso8601String(),
            'repayments'      => $repayments,
        ];
    }
}
