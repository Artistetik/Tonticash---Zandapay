<?php

// Ce fichier est un "middleware" = un gardien qui se place avant le contrôleur.
// Chaque fois qu'un utilisateur veut faire un dépôt ou un retrait,
// ce gardien vérifie d'abord auprès du détective anti-fraude (FraudDetectionService)
// si l'opération semble normale. Si c'est suspect, la porte est fermée.

namespace App\Http\Middleware;

// On importe le modèle Wallet pour vérifier le solde disponible
use App\Models\Wallet;
// On importe le service anti-fraude (notre détective)
use App\Services\FraudDetectionService;
// Closure = une fonction anonyme que PHP utilise pour "continuer" la requête
use Closure;
// Request = l'objet qui représente la requête HTTP reçue (les données envoyées par l'utilisateur)
use Illuminate\Http\Request;
// Response = le type de réponse HTTP retournée au navigateur
use Symfony\Component\HttpFoundation\Response;

/**
 * RiskCheck — Le gardien anti-fraude des routes financières.
 *
 * Il est enregistré sous l'alias "risk" dans bootstrap/app.php.
 * On l'applique sur deux routes :
 *   ->middleware('risk:deposit')    → sur POST /transactions/deposit
 *   ->middleware('risk:withdrawal') → sur POST /transactions/withdraw
 *
 * Si l'opération est bloquée, il répond avec une erreur 422 et fraud_blocked: true.
 * Si l'opération est autorisée mais suspecte, il ajoute un flag pour le contrôleur.
 */
class RiskCheck
{
    /**
     * Le constructeur reçoit automatiquement le service anti-fraude.
     * Laravel injecte cette dépendance tout seul (Dependency Injection).
     * $fraud = notre détective anti-fraude
     */
    public function __construct(private FraudDetectionService $fraud) {}

    /**
     * Méthode principale appelée à chaque requête sur les routes protégées.
     *
     * @param Request  $request    Les données envoyées par l'utilisateur (montant, type...)
     * @param Closure  $next       La fonction pour "passer à la suite" si tout va bien
     * @param string   $operation  Le type d'opération : 'deposit' ou 'withdrawal'
     * @return Response            La réponse HTTP (soit une erreur, soit la suite normale)
     */
    public function handle(Request $request, Closure $next, string $operation = 'deposit'): Response
    {
        // On récupère l'utilisateur connecté qui fait la requête
        $user   = $request->user();

        // On récupère le montant envoyé dans la requête (0 si non renseigné)
        $amount = (int) $request->input('amount', 0);

        // Si pas d'utilisateur connecté ou montant invalide → on laisse passer
        // (d'autres middlewares géreront l'authentification)
        if (!$user || $amount <= 0) {
            return $next($request); // On passe à la suite sans vérification
        }

        // ── Cas 1 : C'est un dépôt ───────────────────────────────────────
        if ($operation === 'deposit') {
            // On demande au détective anti-fraude si ce dépôt est autorisé
            $result = $this->fraud->checkDeposit($user, $amount);

            // Si le détective dit "bloqué"
            if ($result['blocked']) {
                // On retourne une erreur 422 (Unprocessable Entity = données invalides)
                return response()->json([
                    'message'       => $result['reason'],  // Le message d'explication pour l'utilisateur
                    'fraud_blocked' => true,               // Flag spécial pour que le frontend affiche une alerte orange
                ], 422); // Code HTTP 422 = la requête est refusée
            }
        }

        // ── Cas 2 : C'est un retrait ─────────────────────────────────────
        if ($operation === 'withdrawal') {
            // On récupère le portefeuille de l'utilisateur pour connaître son solde
            $wallet  = Wallet::where('user_id', $user->id)->first();
            $balance = $wallet ? (int) $wallet->available_balance : 0; // Solde disponible (0 si pas de portefeuille)

            // On demande au détective si ce retrait est autorisé
            $result = $this->fraud->checkWithdrawal($user, $amount, $balance);

            // Si le détective dit "bloqué"
            if ($result['blocked']) {
                return response()->json([
                    'message'       => $result['reason'], // Message d'explication pour l'utilisateur
                    'fraud_blocked' => true,              // Flag pour le frontend
                ], 422); // Code HTTP 422 = requête refusée
            }

            // Si le retrait est autorisé mais SUSPECT (Règle 3 : nouveau compte + > 90% du solde)
            // On n'est pas bloqué mais on ajoute un flag discret dans la requête
            // Le contrôleur lira ce flag pour noter la transaction comme "sous surveillance"
            if (($result['flag'] ?? 'none') === 'under_review') {
                // On ajoute une donnée cachée dans la requête pour que le contrôleur la lise
                $request->merge(['_fraud_flag' => 'under_review']);
            }
        }

        // Tout est bon (ou l'opération est autorisée mais sous surveillance)
        // On passe à la suite : le contrôleur va traiter la requête normalement
        return $next($request);
    }
}
