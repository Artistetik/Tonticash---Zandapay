// Ce fichier est un composant React qui affiche les anomalies à l'administrateur.
// Il montre deux choses : les retraits suspects (qui ressemblent à de la fraude)
// et les dépôts qui ont échoué récemment.
// C'est comme un tableau de bord des alertes de sécurité.

// On importe des icônes visuelles depuis la bibliothèque Lucide
import { AlertCircle, CheckCircle2, ShieldAlert } from "lucide-react";
// On importe les composants de mise en page (carte = boîte avec bordure)
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
// On importe Badge = une petite étiquette colorée (comme un autocollant)
import { Badge } from "@/components/ui/badge";

// ── Type : les propriétés attendues par ce composant ─────────────────────────
// "any" signifie "on accepte n'importe quelle forme de données" (pas idéal mais flexible)
interface AdminAnomaliesProps {
  anomalies: any; // L'objet contenant les deux listes d'anomalies (vient de l'API backend)
}

// ── Composant AdminAnomalies ──────────────────────────────────────────────────
// Ce composant reçoit "anomalies" en paramètre (passé par le parent Admin.tsx)
export const AdminAnomalies = ({ anomalies }: AdminAnomaliesProps) => {
  // On extrait les transactions échouées de l'objet anomalies
  // Si anomalies est null ou n'a pas de clé, on prend [] (tableau vide) par défaut
  const failedTransactions: any[]   = anomalies?.failed_transactions   ?? [];
  // On extrait les retraits suspects (comptes < 7 jours qui retirent > 90% du solde)
  const suspiciousWithdrawals: any[] = anomalies?.suspicious_withdrawals ?? [];

  return (
    // "space-y-6" = espace vertical entre les enfants
    // "animate-in fade-in duration-500" = apparition en fondu en 500ms
    <div className="space-y-6 animate-in fade-in duration-500">

      {/* ── Section 1 : Retraits suspects (Règle 3 — nouveau compte + > 90 % du solde) ── */}
      {/* On n'affiche cette section QUE s'il y a au moins un retrait suspect */}
      {suspiciousWithdrawals.length > 0 && (
        // Carte avec bordure rouge = danger / alerte
        <Card className="border-red-200 dark:border-red-900 dark:bg-[#111111] shadow-lg">
          <CardHeader>
            {/* Titre avec icône bouclier + nombre de retraits suspects */}
            <CardTitle className="flex items-center gap-2 text-red-700 dark:text-red-400">
              <ShieldAlert className="h-5 w-5" /> {/* Icône bouclier avec alerte */}
              Retraits Suspects
              {/* Badge rouge qui affiche le nombre total de retraits suspects */}
              <Badge variant="destructive" className="ml-2">{suspiciousWithdrawals.length}</Badge>
            </CardTitle>
            {/* Description courte sous le titre */}
            <CardDescription>
              {/* &gt; = caractère > en HTML, &nbsp; = espace insécable (ne coupe pas la ligne) */}
              Retraits &gt; 90&nbsp;% du solde sur des comptes créés il y a moins de 7&nbsp;jours.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {/* overflow-x-auto = barre de défilement horizontale sur petits écrans */}
            <div className="overflow-x-auto">
              {/* Tableau HTML standard avec des colonnes */}
              <table className="w-full text-sm">
                {/* En-têtes des colonnes du tableau */}
                <thead className="border-b border-slate-100 dark:border-slate-800">
                  <tr className="text-left font-medium text-slate-500">
                    <th className="pb-4 px-4">Date</th>              {/* Colonne date */}
                    <th className="pb-4 px-2">Client</th>            {/* Colonne client */}
                    <th className="pb-4 px-2">Montant retiré</th>    {/* Colonne montant */}
                    <th className="pb-4 px-2">Solde dispo.</th>      {/* Colonne solde */}
                    <th className="pb-4 px-2">% du solde</th>        {/* Colonne pourcentage */}
                    <th className="pb-4 px-2">Statut</th>            {/* Colonne statut */}
                  </tr>
                </thead>
                {/* Lignes du tableau : une par retrait suspect */}
                <tbody className="divide-y divide-slate-50 dark:divide-slate-900">
                  {/* .map() = on boucle sur chaque retrait et on crée une ligne <tr> */}
                  {suspiciousWithdrawals.map((tx: any) => {
                    // On récupère le solde disponible du portefeuille lié à cette transaction
                    // Si pas de portefeuille, on prend 0 par défaut
                    const balance = tx.wallet?.available_balance ?? 0;
                    // On calcule le pourcentage du solde que représente ce retrait
                    // Si le solde est 0 (division par 0 interdite), on met 0
                    const pct     = balance > 0 ? Math.round((tx.amount / balance) * 100) : 0;
                    return (
                      // key={tx.id} = identifiant unique pour que React suive cette ligne
                      // hover = la ligne change de fond quand la souris passe dessus
                      <tr key={tx.id} className="hover:bg-red-50/40 dark:hover:bg-red-950/20 transition-colors">

                        {/* Colonne Date : on formate la date en français */}
                        <td className="py-4 px-4 text-xs text-slate-500">
                          {new Date(tx.created_at).toLocaleString("fr-FR")}
                          {/* new Date(...) = on convertit le texte en objet date */}
                          {/* .toLocaleString("fr-FR") = on l'affiche en format français */}
                        </td>

                        {/* Colonne Client : nom + email sur deux lignes */}
                        <td className="py-4 px-2">
                          <div className="font-medium text-slate-900 dark:text-slate-100">{tx.user?.name}</div>
                          {/* text-[10px] = taille de police 10px (très petite) pour l'email */}
                          <div className="text-[10px] text-slate-500">{tx.user?.email}</div>
                        </td>

                        {/* Colonne Montant retiré : en rouge et en gras (dangereux) */}
                        <td className="py-4 px-2 font-bold text-red-600">
                          {/* Math.floor() = arrondi à l'entier inférieur (pas de centimes) */}
                          {/* .toLocaleString("fr-FR") = format avec espaces (ex: 10 000) */}
                          {Math.floor(tx.amount).toLocaleString("fr-FR")} F
                        </td>

                        {/* Colonne Solde disponible : le solde du portefeuille avant retrait */}
                        <td className="py-4 px-2 text-slate-600 dark:text-slate-400">
                          {Math.floor(balance).toLocaleString("fr-FR")} F
                        </td>

                        {/* Colonne Pourcentage : badge rouge avec le % calculé plus haut */}
                        <td className="py-4 px-2">
                          {/* variant="destructive" = badge rouge (couleur danger) */}
                          <Badge variant="destructive">{pct}&nbsp;%</Badge>
                        </td>

                        {/* Colonne Statut : badge orange "En attente" (transaction non traitée) */}
                        <td className="py-4 px-2">
                          {/* variant="outline" = badge avec juste une bordure (pas de fond) */}
                          <Badge variant="outline" className="text-amber-600 border-amber-400">
                            En attente
                          </Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ── Section 2 : Échecs de dépôts récents ─────────────────────────────── */}
      {/* Cette section s'affiche TOUJOURS (même si la liste est vide) */}
      <Card className="border-slate-100 dark:border-slate-800 dark:bg-[#111111] shadow-lg">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
            <AlertCircle className="h-5 w-5 text-amber-500" /> {/* Icône d'alerte orange */}
            Échecs de Dépôts Récents
            {/* On n'affiche le badge de comptage que s'il y a des échecs */}
            {failedTransactions.length > 0 && (
              <Badge variant="secondary" className="ml-2">{failedTransactions.length}</Badge>
            )}
          </CardTitle>
          <CardDescription>Consultez les anomalies pour aider vos utilisateurs.</CardDescription>
        </CardHeader>
        <CardContent>
          {/* Si pas d'anomalies → message "tout va bien" avec une coche verte */}
          {!failedTransactions.length ? (
            // "flex flex-col items-center justify-center" = centré horizontalement et verticalement
            <div className="flex flex-col items-center justify-center py-16 text-slate-400">
              <CheckCircle2 className="h-12 w-12 mb-3 text-emerald-400 opacity-60" /> {/* Grande coche verte */}
              <p className="font-medium">Aucune anomalie récente</p> {/* Message rassurant */}
            </div>
          ) : (
            // Sinon → tableau des transactions échouées
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                {/* En-têtes des colonnes */}
                <thead className="border-b border-slate-100 dark:border-slate-800">
                  <tr className="text-left font-medium text-slate-500">
                    <th className="pb-4 px-4">Date / Heure</th>    {/* Quand c'est arrivé */}
                    <th className="pb-4 px-2">Client</th>          {/* Qui */}
                    <th className="pb-4 px-2">Montant</th>         {/* Combien */}
                    <th className="pb-4 px-2">Type</th>            {/* Dépôt ou retrait */}
                    <th className="pb-4 px-2">Plan visé</th>       {/* Plan d'épargne concerné */}
                    <th className="pb-4 px-2">Référence</th>       {/* Code unique de la transaction */}
                  </tr>
                </thead>
                {/* Une ligne par transaction échouée */}
                <tbody className="divide-y divide-slate-50 dark:divide-slate-900">
                  {/* .map() = on boucle sur chaque transaction échouée */}
                  {failedTransactions.map((tx: any) => (
                    <tr key={tx.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-900/50 transition-colors">

                      {/* Colonne Date / Heure */}
                      <td className="py-4 px-4 text-xs text-slate-500 dark:text-slate-400">
                        {new Date(tx.created_at).toLocaleString("fr-FR")} {/* Format français */}
                      </td>

                      {/* Colonne Client : nom + email */}
                      <td className="py-4 px-2">
                        <div className="font-medium text-slate-900 dark:text-slate-100">{tx.user?.name}</div>
                        <div className="text-[10px] text-slate-500">{tx.user?.email}</div>
                      </td>

                      {/* Colonne Montant : en rouge car c'est un échec (argent perdu temporairement) */}
                      <td className="py-4 px-2 font-bold text-red-600">
                        {Math.floor(tx.amount).toLocaleString("fr-FR")} F
                      </td>

                      {/* Colonne Type : "deposit" ou "withdrawal" en badge */}
                      <td className="py-4 px-2">
                        {/* capitalize = première lettre en majuscule */}
                        <Badge variant="outline" className="text-xs capitalize">{tx.type}</Badge>
                      </td>

                      {/* Colonne Plan : nom du plan lié, ou "N/A" si pas de plan */}
                      <td className="py-4 px-2 text-slate-600 dark:text-slate-400">{tx.plan?.name || "N/A"}</td>

                      {/* Colonne Référence : on affiche la référence FedaPay ou interne */}
                      {/* font-mono = police à espacement fixe (comme un code) */}
                      <td className="py-4 px-2 font-mono text-xs text-slate-500">
                        {/* On essaie d'abord feda_reference, puis reference_id, puis "-" si rien */}
                        {tx.feda_reference || tx.reference_id || "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
