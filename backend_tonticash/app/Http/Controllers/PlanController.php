<?php

namespace App\Http\Controllers;

use App\Models\Plan;
use App\Services\TontineService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\DB;

class PlanController extends Controller
{
    /**
     * Display a listing of the resource.
     */
    public function index(Request $request)
    {
        // Return plans for the authenticated user, including members
        $plans = $request->user()->plans()->with('members')->latest()->get();
        return response()->json($plans);
    }

    /**
     * Store a newly created resource in storage.
     */
    public function store(Request $request, TontineService $tontineService)
    {
        // Cotisations individuelles utilisent le nouveau endpoint dedie
        if (($request->input('type') ?? 'individual') === 'individual') {
            return response()->json([
                'success' => false,
                'message' => 'Les cotisations individuelles utilisent desormais POST /api/cotisations',
                'redirect' => '/api/cotisations',
            ], 422);
        }

        Log::info('Plan creation attempt', ['user_id' => $request->user()->id, 'data' => $request->all()]);

        try {
            $validated = $request->validate([
                'name' => 'required|string|max:255',
                'objective' => 'nullable|string|max:1000',
                'contribution_amount' => 'required|numeric|min:100|max:10000000',
                'frequency' => 'required|in:daily,weekly,monthly',
                'duration_type' => 'required|in:short,standard', // ✅ NOUVEAU
                'withdrawal_date' => [
                    'required',
                    'date',
                    'after:+6 days', // Modifié de +30 à +6 pour permettre le Plan Court (14j min)
                    'before:+5 years',
                ],
                'minimum_contributions_required' => 'required|integer|min:14|max:50', // ✅ NOUVEAU
                'include_saturdays' => 'boolean',
                'include_sundays' => 'boolean',
                'custom_days' => 'nullable|array',
                'type' => 'in:individual,group',
                'members' => 'nullable|array',
                'members.*.phone' => 'required|string',
                'cycle_duration' => 'nullable|integer|min:1',
                'max_members' => 'nullable|integer|min:2|max:50',
                'start_date' => 'nullable|date',
            ], [
                // Messages en FRANÇAIS
                'name.required' => 'Le nom du plan est obligatoire',
                'contribution_amount.required' => 'Le montant est obligatoire',
                'contribution_amount.min' => 'Le montant minimum est de 100 FCFA',
                'duration_type.required' => 'Vous devez choisir un type de plan',
                'withdrawal_date.required' => 'La date de fin est obligatoire',
                'withdrawal_date.after' => 'La date de fin doit être au moins 7 jours dans le futur',
                'frequency.required' => 'La fréquence est obligatoire',
                'minimum_contributions_required.min' => 'Minimum 14 cotisations requises',
            ]);

            $userId = auth()->id();
            $startDate = $request->input('start_date') ? \Carbon\Carbon::parse($request->input('start_date')) : \Carbon\Carbon::now()->startOfDay();
            $endDate = \Carbon\Carbon::parse($validated['withdrawal_date'])->endOfDay();
            $unlockDate = $endDate->copy()->addDay()->startOfDay(); // ✅ NOUVEAU : Lendemain à 00h00

            // Calculer le calendrier
            $schedule = $this->calculateContributionSchedule(
                $startDate,
                $endDate,
                $validated['frequency'],
                $validated['include_saturdays'] ?? true,
                $validated['include_sundays'] ?? true,
                $validated['custom_days'] ?? null
            );

            $expectedContributions = count($schedule);
            $minRequired = $validated['minimum_contributions_required'];

            // VALIDATION STRICTE du nombre de cotisations
            if ($expectedContributions < $minRequired) {
                $planTypeName = $validated['duration_type'] === 'short' ? 'Plan Court' : 'Plan Standard';
                return response()->json([
                    'success' => false,
                    'message' => "Un {$planTypeName} nécessite au minimum {$minRequired} cotisations. Votre configuration n'en génère que {$expectedContributions}.",
                    'details' => [
                        'expected_contributions' => $expectedContributions,
                        'minimum_required' => $minRequired,
                        'plan_type' => $planTypeName,
                        'suggestion' => 'Augmentez la date de fin ou incluez les week-ends si fréquence quotidienne',
                    ],
                ], 422);
            }

            $targetAmount = $validated['contribution_amount'] * $expectedContributions;

            return DB::transaction(function() use ($request, $validated, $tontineService, $startDate, $endDate, $unlockDate, $schedule, $expectedContributions, $targetAmount, $minRequired) {
                $plan = $request->user()->plans()->create([
                    'name' => $validated['name'],
                    'objective' => $validated['objective'] ?? null,
                    'contribution_amount' => $validated['contribution_amount'],
                    'target_amount' => $targetAmount,
                    'frequency' => $validated['frequency'],
                    'duration_type' => $validated['duration_type'],
                    'include_saturdays' => $validated['include_saturdays'] ?? true,
                    'include_sundays' => $validated['include_sundays'] ?? true,
                    'custom_days' => $validated['custom_days'] ?? null,
                    'start_date' => $startDate,
                    'withdrawal_date' => $endDate,
                    'unlock_date' => $unlockDate,
                    'type' => $validated['type'] ?? 'individual',
                    'status' => ($validated['type'] ?? 'individual') === 'group' ? 'pending' : 'active',
                    'expected_contributions' => $expectedContributions,
                    'minimum_contributions_required' => $minRequired,
                    'actual_contributions' => 0,
                    'cycle_duration' => $validated['cycle_duration'] ?? null,
                    'max_members' => $validated['max_members'] ?? 15,
                ]);

                // Ajouter le créateur comme membre admin
                // Tontines utilisent 'active', cotisations utilisent 'joined'
                $isGroup = ($validated['type'] ?? 'individual') === 'group';
                $plan->members()->create([
                    'user_id' => $request->user()->id,
                    'phone' => $request->user()->phone,
                    'status' => $isGroup ? 'active' : 'joined',
                    'role' => 'admin',
                    'number_of_hands' => 1,
                    'joined_at' => now(),
                ]);

                // Inviter les membres du groupe si applicable
                if ($isGroup && !empty($validated['members'])) {
                    foreach ($validated['members'] as $memberData) {
                        $phone = str_replace(' ', '', $memberData['phone']);
                        $existingUser = \App\Models\User::where('phone', $phone)->first();

                        $plan->members()->create([
                            'user_id' => $existingUser ? $existingUser->id : null,
                            'phone' => $phone,
                            'status' => $existingUser ? 'active' : 'invited',
                            'role' => 'member',
                            'joined_at' => $existingUser ? now() : null,
                        ]);
                    }
                }

                // Note: La rotation de la tontine sera initialisée quand l'admin
                // démarrera la tontine via POST /api/tontines/{id}/start

                Log::info('Plan créé avec succès', [
                    'plan_id' => $plan->id,
                    'expected_contributions' => $expectedContributions,
                    'target_amount' => $targetAmount,
                ]);

                return response()->json([
                    'success' => true,
                    'plan' => $plan->load('members'),
                    'summary' => [
                        'plan_type' => $validated['duration_type'] === 'short' ? 'Plan Court (14 jours minimum)' : 'Plan Standard (30 jours minimum)',
                        'expected_contributions' => $expectedContributions,
                        'target_amount' => $targetAmount,
                        'start_date' => $startDate->format('d/m/Y'),
                        'withdrawal_date' => $endDate->format('d/m/Y'),
                        'unlock_date' => $unlockDate->format('d/m/Y'),
                    ]
                ], 201);
            });
        } catch (\Illuminate\Validation\ValidationException $e) {
            Log::warning('Plan creation validation failed', ['errors' => $e->errors()]);
            throw $e;
        } catch (\Exception $e) {
            Log::error('Plan creation failed', [
                'message' => $e->getMessage(),
                'trace' => $e->getTraceAsString()
            ]);
            return response()->json(['message' => 'Une erreur est survenue lors de la création du plan.'], 500);
        }
    }

    private function calculateContributionSchedule($startDate, $endDate, $frequency, $includeSaturdays, $includeSundays, $customDays = null)
    {
        $dates = [];
        $current = \Carbon\Carbon::parse($startDate)->startOfDay();
        $end = \Carbon\Carbon::parse($endDate)->startOfDay();

        // ✅ CORRECTION : Utiliser lt() pour EXCLURE le jour de fin (withdrawal_date)
        // Le withdrawal_date est le dernier jour AVANT déblocage, pas un jour de cotisation
        // unlock_date = withdrawal_date + 1 jour
        // Exemple : withdrawal_date = 30 mars → cotisations jusqu'au 29 mars inclus
        while ($current->lt($end)) {
            $dayOfWeek = $current->dayOfWeek; // 0=Dimanche, 6=Samedi
            $shouldInclude = true;
            $isWeekend = ($dayOfWeek == 0 || $dayOfWeek == 6);
            
            // Inclusion/Exclusion week-ends
            if ($dayOfWeek == 6 && !$includeSaturdays) {
                $shouldInclude = false;
            }
            if ($dayOfWeek == 0 && !$includeSundays) {
                $shouldInclude = false;
            }
            
            // Jours personnalisés
            if ($customDays !== null && !empty($customDays)) {
                $dayName = strtolower($current->format('l'));
                $shouldInclude = in_array($dayName, $customDays);
            }
            
            if ($shouldInclude) {
                $dates[] = [
                    'date' => $current->format('Y-m-d'),
                    'is_weekend' => $isWeekend,
                ];
            }
            
            // Incrémenter selon fréquence
            switch ($frequency) {
                case 'daily':
                    $current->addDay();
                    break;
                case 'weekly':
                    $current->addWeek();
                    break;
                case 'monthly':
                    $current->addMonth();
                    break;
            }
        }
        
        return $dates;
    }

    /**
     * Block all plan modifications after creation.
     * Plans are immutable once created — only status transitions are allowed via dedicated endpoints.
     */
    public function update(Request $request, Plan $plan)
    {
        return response()->json([
            'success' => false,
            'message' => 'La modification d\'un plan n\'est pas autorisee apres sa creation.',
        ], 403);
    }

    public function show(Plan $plan)
    {
        if ($plan->user_id !== auth()->id()) {
            return response()->json(['message' => 'Non autorisé'], 403);
        }
        return response()->json($plan->load('members'));
    }

    public function destroy(Plan $plan)
    {
        if ($plan->user_id !== auth()->id()) {
            return response()->json(['message' => 'Non autorisé'], 403);
        }

        if ($plan->hasReceivedMoney()) {
            return response()->json([
                'message' => 'Ce plan ne peut pas être supprimé car il a déjà reçu des fonds. Il sera disponible jusqu\'à sa complétion.',
            ], 422);
        }

        DB::transaction(function () use ($plan) {
            $plan->contributionSchedule()->delete();
            $plan->tontineTurns()->delete();
            $plan->tontineContributions()->delete();
            $plan->members()->delete();
            $plan->transactions()->delete();
            $plan->forceDelete();
        });

        return response()->json(['message' => 'Plan supprimé définitivement.']);
    }
}
