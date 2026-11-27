// Ce fichier est un composant React qui affiche le grand livre comptable à l'administrateur.
// Il montre si les comptes sont équilibrés et le solde de chaque compte interne.
// C'est comme un tableau de bord de la santé financière de l'application.

import { useEffect, useState } from "react"; // useEffect = faire quelque chose au chargement, useState = stocker des données
import { CheckCircle2, AlertCircle, RefreshCw, Scale } from "lucide-react"; // Icônes visuelles
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"; // Composants de carte
import { Badge } from "@/components/ui/badge"; // Petite étiquette colorée
import { Button } from "@/components/ui/button"; // Bouton cliquable
import { api } from "@/lib/api"; // Notre client HTTP pour appeler le backend
import { toast } from "sonner"; // Pour afficher des notifications en bas de l'écran

// ── Types TypeScript : on définit la forme des données reçues de l'API ────────

// Résumé d'un compte interne (ex: user_available, loan_pool...)
interface AccountSummary {
  debits: number;  // Total des débits (argent qui est parti de ce compte)
  credits: number; // Total des crédits (argent qui est arrivé sur ce compte)
  net: number;     // Solde net = débits - crédits
}

// Les données complètes retournées par GET /admin/ledger/integrity
interface LedgerData {
  integrity: {
    balanced: boolean; // true = comptes équilibrés, false = problème détecté
    debits: number;    // Somme totale de TOUS les débits de l'application
    credits: number;   // Somme totale de TOUS les crédits de l'application
    delta: number;     // La différence (devrait toujours être 0)
  };
  accounts: Record<string, AccountSummary>; // Résumé par compte (clé = code du compte)
}

// Dictionnaire : traduit les codes techniques en noms lisibles pour l'admin
const ACCOUNT_LABELS: Record<string, string> = {
  user_available:   "Soldes disponibles utilisateurs",     // Argent que les utilisateurs peuvent retirer
  user_locked:      "Soldes bloqués (plans & cautions)",  // Argent immobilisé dans les plans d'épargne
  platform_transit: "Transit plateforme (FedaPay)",        // Argent en attente de confirmation FedaPay
  loan_pool:        "Pool de prêts (micro-financement)",   // Argent prêté aux utilisateurs
  penalty_absorbed: "Pénalités absorbées",                 // Pénalités retenues sur les retards
};

// Fonction utilitaire : formate un nombre en FCFA lisible
// Exemple : fmt(10000) → "10 000 F"
const fmt = (n: number) => Math.floor(n).toLocaleString("fr-FR") + " F";

// ── Composant AdminLedger ─────────────────────────────────────────────────────
export const AdminLedger = () => {
  const [data, setData]       = useState<LedgerData | null>(null); // null = pas encore chargé
  const [loading, setLoading] = useState(true);                    // true = en cours de chargement

  // Fonction qui appelle l'API backend pour récupérer les données du ledger
  const fetchLedger = async () => {
    setLoading(true); // On active le spinner de chargement
    try {
      const res = await api.get("/admin/ledger/integrity"); // Appel HTTP GET vers le backend Laravel
      setData(res.data);                                    // On stocke les données reçues
    } catch {
      toast.error("Impossible de charger l'intégrité comptable."); // Notification d'erreur rouge
    } finally {
      setLoading(false); // Dans tous les cas, on désactive le spinner
    }
  };

  // Au premier affichage du composant, on charge les données automatiquement
  // Le tableau vide [] signifie "ne s'exécute qu'une seule fois, au montage"
  useEffect(() => { fetchLedger(); }, []);

  return (
    <div className="space-y-6 animate-in fade-in duration-500">

      {/* ── Carte 1 : L'invariant global (débits = crédits ?) ── */}
      {/* La bordure change de couleur selon l'état : rouge si déséquilibré, vert sinon */}
      <Card className={`shadow-lg ${
        data?.integrity.balanced === false
          ? "border-red-300 dark:border-red-800"          // Bordure rouge = problème
          : "border-emerald-200 dark:border-emerald-900"  // Bordure verte = tout va bien
      }`}>

        {/* En-tête de la carte */}
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
              <Scale className="h-5 w-5 text-amber-500" /> {/* Icône balance ⚖️ */}
              Invariant Comptable — Partie Double
            </CardTitle>
            <CardDescription>
              SUM(débits) doit toujours être égal à SUM(crédits).
            </CardDescription>
          </div>
          {/* Bouton actualiser : tourne quand on charge */}
          <Button variant="outline" size="sm" onClick={fetchLedger} disabled={loading}>
            <RefreshCw className={`h-4 w-4 mr-1 ${loading ? "animate-spin" : ""}`} />
            Actualiser
          </Button>
        </CardHeader>

        <CardContent>
          {loading ? (
            // Pendant le chargement : texte "Chargement…"
            <div className="py-10 text-center text-slate-400">Chargement…</div>
          ) : data ? (
            // Quand les données sont là : 3 cases côte à côte
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">

              {/* Case 1 : Total de tous les débits */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 text-center">
                <p className="text-xs text-slate-500 mb-1">Total Débits</p>
                <p className="text-xl font-bold text-slate-800 dark:text-slate-100">
                  {fmt(data.integrity.debits)}
                </p>
              </div>

              {/* Case 2 : Total de tous les crédits */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 text-center">
                <p className="text-xs text-slate-500 mb-1">Total Crédits</p>
                <p className="text-xl font-bold text-slate-800 dark:text-slate-100">
                  {fmt(data.integrity.credits)}
                </p>
              </div>

              {/* Case 3 : Le delta (la différence) - vert si 0, rouge sinon */}
              <div className={`p-4 rounded-xl text-center ${
                data.integrity.balanced
                  ? "bg-emerald-50 dark:bg-emerald-950"  // Fond vert = équilibré
                  : "bg-red-50 dark:bg-red-950"           // Fond rouge = déséquilibré
              }`}>
                <p className="text-xs text-slate-500 mb-1">Delta</p>
                <p className={`text-xl font-bold ${
                  data.integrity.balanced ? "text-emerald-600" : "text-red-600"
                }`}>
                  {fmt(data.integrity.delta)} {/* Doit afficher "0 F" si tout va bien */}
                </p>
                <div className="mt-2">
                  {data.integrity.balanced ? (
                    // Badge vert : les comptes sont équilibrés
                    <Badge className="bg-emerald-100 text-emerald-700 border-emerald-300">
                      <CheckCircle2 className="h-3 w-3 mr-1" /> Équilibré
                    </Badge>
                  ) : (
                    // Badge rouge : ALERTE ! Les comptes ne s'équilibrent pas
                    <Badge variant="destructive">
                      <AlertCircle className="h-3 w-3 mr-1" /> DÉSÉQUILIBRÉ
                    </Badge>
                  )}
                </div>
              </div>

            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* ── Carte 2 : Tableau des comptes internes ── */}
      {/* N'apparaît que si on a des données (data est non-null) */}
      {data && (
        <Card className="border-slate-100 dark:border-slate-800 dark:bg-[#111111] shadow-lg">
          <CardHeader>
            <CardTitle className="text-slate-700 dark:text-slate-300">
              Résumé par Compte Interne
            </CardTitle>
            <CardDescription>
              Solde net = Débits − Crédits pour chaque compte du grand livre.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto"> {/* Scrollable horizontalement sur mobile */}
              <table className="w-full text-sm">
                {/* En-têtes des colonnes */}
                <thead className="border-b border-slate-100 dark:border-slate-800">
                  <tr className="text-left font-medium text-slate-500">
                    <th className="pb-3 px-4">Compte</th>              {/* Nom du compte */}
                    <th className="pb-3 px-2 text-right">Débits</th>  {/* Total débits */}
                    <th className="pb-3 px-2 text-right">Crédits</th> {/* Total crédits */}
                    <th className="pb-3 px-2 text-right">Net</th>     {/* Solde net */}
                  </tr>
                </thead>
                {/* Une ligne par compte interne */}
                <tbody className="divide-y divide-slate-50 dark:divide-slate-900">
                  {Object.entries(data.accounts).map(([key, acc]) => (
                    // Object.entries() convertit l'objet en tableau [[clé, valeur], ...]
                    <tr key={key} className="hover:bg-slate-50/50 dark:hover:bg-slate-900/50 transition-colors">

                      {/* Colonne 1 : Nom lisible + code technique */}
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-800 dark:text-slate-100">
                          {ACCOUNT_LABELS[key] ?? key} {/* Libellé lisible ou code si pas de libellé */}
                        </div>
                        <div className="text-[10px] font-mono text-slate-400">{key}</div> {/* Code technique */}
                      </td>

                      {/* Colonne 2 : Total des débits de ce compte */}
                      <td className="py-3 px-2 text-right text-slate-600">{fmt(acc.debits)}</td>

                      {/* Colonne 3 : Total des crédits de ce compte */}
                      <td className="py-3 px-2 text-right text-slate-600">{fmt(acc.credits)}</td>

                      {/* Colonne 4 : Solde net - vert si positif ou nul, rouge si négatif */}
                      <td className={`py-3 px-2 text-right font-bold ${
                        acc.net >= 0 ? "text-emerald-600" : "text-red-600"
                      }`}>
                        {fmt(acc.net)}
                      </td>

                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};
