<?php

namespace App\Http\Controllers;

use App\Models\Transaction;
use App\Services\WalletService;
use Illuminate\Http\Request;

class WalletController extends Controller
{
    public function __construct(private WalletService $walletService) {}

    /**
     * GET /wallet
     * Retourne le solde du wallet + historique des transactions wallet.
     */
    public function index(Request $request)
    {
        $user    = $request->user();
        $wallet  = $this->walletService->getOrCreate($user);
        $summary = $this->walletService->getSummary($user);

        $transactions = Transaction::where('user_id', $user->id)
            ->whereIn('type', ['deposit', 'lock', 'release', 'withdrawal', 'refund'])
            ->with('plan:id,name')
            ->latest()
            ->limit(50)
            ->get();

        return response()->json([
            'wallet'       => $summary,
            'transactions' => $transactions,
        ]);
    }

    /**
     * GET /wallet/summary
     * Retourne uniquement les soldes (pour le dashboard).
     */
    public function summary(Request $request)
    {
        return response()->json(
            $this->walletService->getSummary($request->user())
        );
    }
}
