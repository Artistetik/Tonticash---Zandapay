<?php

namespace App\Http\Controllers;

use App\Models\Plan;
use App\Services\AnalyticsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AnalyticsController extends Controller
{
    public function __construct(private AnalyticsService $analyticsService) {}

    /**
     * Métriques comportementales de l'utilisateur connecté.
     * GET /api/analytics/me
     */
    public function userMetrics(Request $request): JsonResponse
    {
        try {
            $metrics = $this->analyticsService->getUserMetrics(auth()->user());

            return response()->json([
                'success' => true,
                'data'    => $metrics,
            ]);
        } catch (\Exception $e) {
            \Illuminate\Support\Facades\Log::error('AnalyticsController::userMetrics', [
                'user_id' => auth()->id(),
                'error'   => $e->getMessage(),
            ]);

            return response()->json([
                'success' => false,
                'message' => 'Impossible de calculer les métriques.',
            ], 500);
        }
    }

    /**
     * Fiabilité des membres d'une tontine (organisateur uniquement).
     * GET /api/analytics/tontines/{id}/members
     */
    public function tontineReliability(Request $request, int $id): JsonResponse
    {
        $plan = Plan::findOrFail($id);

        if ($plan->type !== 'group') {
            return response()->json([
                'success' => false,
                'message' => 'Ce plan n\'est pas une tontine.',
            ], 400);
        }

        try {
            $data = $this->analyticsService->getTontineReliability($plan, auth()->user());

            return response()->json([
                'success' => true,
                'data'    => $data,
            ]);
        } catch (\Exception $e) {
            \Illuminate\Support\Facades\Log::error('AnalyticsController::getTontineReliability', ['error' => $e->getMessage()]);
            return response()->json([
                'success' => false,
                'message' => 'Une erreur est survenue lors de la récupération des données.',
            ], 500);
        }
    }
}
