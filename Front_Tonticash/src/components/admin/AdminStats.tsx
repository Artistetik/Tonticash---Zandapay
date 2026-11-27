// Ce fichier est un composant React qui affiche les statistiques globales à l'administrateur.
// Il montre : le nombre d'utilisateurs, les dépôts totaux, les retraits totaux,
// les alertes (retraits en attente, dépôts échoués, retraits suspects),
// et un tableau des 5 dernières transactions.
// C'est comme la page d'accueil du tableau de bord administrateur.

// On importe les composants de mise en page (carte = boîte avec bordure)
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
// Badge = petite étiquette colorée, Button = bouton cliquable
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
// On importe des icônes depuis la bibliothèque Lucide
import {
  Users,          // Icône groupe de personnes
  TrendingUp,     // Icône courbe montante (pour les dépôts)
  TrendingDown,   // Icône courbe descendante (pour les retraits)
  AlertCircle,    // Icône point d'exclamation (alertes)
  RefreshCw,      // Icône de rafraîchissement circulaire
  Download,       // Icône de téléchargement
  ArrowUpRight,   // Icône flèche haut-droite (argent qui entre)
  ArrowDownLeft   // Icône flèche bas-gauche (argent qui sort)
} from "lucide-react";

// ── Type : les propriétés que ce composant attend ────────────────────────────
interface AdminStatsProps {
  stats: any;           // Les données statistiques venant de l'API (any = on accepte tout)
  onRefresh: () => void; // Fonction à appeler quand on clique "Actualiser" (passée par le parent)
  onExport: () => void;  // Fonction à appeler quand on clique "Exporter CSV" (passée par le parent)
}

// ── Composant AdminStats ──────────────────────────────────────────────────────
// Ce composant reçoit stats, onRefresh et onExport depuis Admin.tsx (le composant parent)
export const AdminStats = ({ stats, onRefresh, onExport }: AdminStatsProps) => {
  // Si les données ne sont pas encore chargées (stats est null), on n'affiche rien
  if (!stats) return null;

  return (
    // "space-y-8" = espace vertical de 2rem entre les sections
    // "animate-in slide-in-from-bottom-4 duration-500" = apparition en glissant depuis le bas
    <div className="space-y-8 animate-in slide-in-from-bottom-4 duration-500">

      {/* ── Rangée de 4 cartes KPI (Key Performance Indicators) ── */}
      {/* grid : 1 colonne sur mobile, 2 sur tablette, 4 sur ordinateur */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">

        {/* ── KPI 1 : Nombre total d'utilisateurs ── */}
        <Card className="border-slate-100 dark:border-slate-800 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Utilisateurs</CardTitle>
            <Users className="h-4 w-4 text-slate-400" /> {/* Icône personnes en gris */}
          </CardHeader>
          <CardContent>
            {/* On affiche le nombre total d'utilisateurs inscrits */}
            <div className="text-2xl font-bold">{stats?.users_count}</div>
            <p className="text-xs text-muted-foreground mt-1">Inscrits au total</p>
          </CardContent>
        </Card>

        {/* ── KPI 2 : Total des dépôts (argent entrant) ── */}
        {/* "overflow-hidden relative" = pour que l'icône de fond ne dépasse pas */}
        <Card className="border-slate-100 dark:border-slate-800 shadow-sm overflow-hidden relative">
          {/* Icône géante semi-transparente en arrière-plan (effet décoratif) */}
          <div className="absolute top-0 right-0 p-2 opacity-10">
            <TrendingUp className="h-12 w-12 text-emerald-500" />
          </div>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Flux Entrants (Dépôts)</CardTitle>
            <ArrowUpRight className="h-4 w-4 text-emerald-500" /> {/* Flèche verte = argent entrant */}
          </CardHeader>
          <CardContent>
            {/* Montant en vert (c'est de l'argent qui rentre = positif) */}
            <div className="text-2xl font-bold text-emerald-600">
              {/* Math.floor() = arrondi vers le bas, || 0 = si null on affiche 0 */}
              {/* .toLocaleString() = format avec séparateurs de milliers */}
              {Math.floor(stats?.total_deposits || 0).toLocaleString()} F
            </div>
            <p className="text-xs text-muted-foreground mt-1">Total dépôts réussis</p>
          </CardContent>
        </Card>

        {/* ── KPI 3 : Total des retraits (argent sortant) ── */}
        <Card className="border-slate-100 dark:border-slate-800 shadow-sm relative overflow-hidden">
          {/* Icône géante semi-transparente en arrière-plan */}
          <div className="absolute top-0 right-0 p-2 opacity-10">
            <TrendingDown className="h-12 w-12 text-amber-500" />
          </div>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Flux Sortants (Retraits)</CardTitle>
            <ArrowDownLeft className="h-4 w-4 text-amber-500" /> {/* Flèche orange = argent sortant */}
          </CardHeader>
          <CardContent>
            {/* Montant en orange (c'est de l'argent qui sort = attention) */}
            <div className="text-2xl font-bold text-amber-600">
              {Math.floor(stats?.total_withdrawals || 0).toLocaleString()} F
            </div>
            <p className="text-xs text-muted-foreground mt-1">Total retraits effectués</p>
          </CardContent>
        </Card>

        {/* ── KPI 4 : Alertes et anomalies ── */}
        {/* Si des alertes existent, la carte a un contour rouge et un fond légèrement rouge */}
        <Card className={`border-slate-100 dark:border-slate-800 shadow-sm transition-all duration-300 ${(stats?.pending_withdrawals_count || stats?.suspicious_withdrawals_count) ? "ring-2 ring-red-500/20 bg-red-50/10" : ""}`}>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium">Alertes / Anomalies</CardTitle>
            {/* L'icône d'alerte pulse (clignote) s'il y a des anomalies → attire l'attention */}
            {/* "animate-pulse" = animation de pulsation CSS */}
            <AlertCircle className={`h-4 w-4 ${stats?.pending_withdrawals_count || stats?.failed_deposits_count || stats?.suspicious_withdrawals_count ? "text-red-500 animate-pulse" : "text-slate-400"}`} />
          </CardHeader>
          <CardContent>
            {/* flex-col = les éléments s'empilent verticalement */}
            <div className="flex flex-col gap-1">

              {/* Ligne 1 : Retraits en attente de validation manuelle */}
              <div className="flex justify-between items-center">
                <span className="text-xs text-slate-500 font-medium">Retraits en attente</span>
                {/* Badge rouge si > 0, badge gris si 0 */}
                <Badge variant={stats?.pending_withdrawals_count ? "destructive" : "outline"} className="h-5 px-1.5 text-[10px]">
                  {stats?.pending_withdrawals_count || 0} {/* Affiche 0 si pas de données */}
                </Badge>
              </div>

              {/* Ligne 2 : Dépôts échoués dans les dernières 24h */}
              <div className="flex justify-between items-center">
                <span className="text-xs text-slate-500 font-medium">Dépôts échoués (24h)</span>
                {/* Juste du texte (pas un badge) pour ce compteur */}
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  {stats?.failed_deposits_count || 0}
                </span>
              </div>

              {/* Ligne 3 : Retraits suspects (Règle 3 anti-fraude) */}
              {/* On n'affiche cette ligne QUE si le compteur est > 0 */}
              {/* ?? 0 = si la valeur est null ou undefined, on utilise 0 */}
              {(stats?.suspicious_withdrawals_count ?? 0) > 0 && (
                <div className="flex justify-between items-center">
                  {/* Texte en rouge pour alerter l'admin que c'est important */}
                  <span className="text-xs text-red-600 font-medium">Retraits suspects</span>
                  {/* Badge rouge avec le nombre exact de retraits suspects */}
                  <Badge variant="destructive" className="h-5 px-1.5 text-[10px]">
                    {stats.suspicious_withdrawals_count}
                  </Badge>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ── Rangée de 2 cartes : Transactions récentes + Aide rapide ── */}
      {/* grid : 1 colonne sur mobile, 2 sur grand écran */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">

        {/* ── Carte gauche : Les 5 dernières transactions ── */}
        <Card className="border-slate-100 dark:border-slate-800 shadow-lg">
          <CardHeader>
            <CardTitle>Transactions Récentes</CardTitle>
            <CardDescription>Les 5 dernières opérations sur la plateforme.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* .map() = on boucle sur chaque transaction récente */}
            {stats.recent_transactions.map((tx: any) => (
              // key={tx.id} = identifiant unique pour React
              <div key={tx.id} className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-900/50">

                {/* Partie gauche : icône + nom + date */}
                <div className="flex items-center gap-3">
                  {/* Icône circulaire verte si dépôt, orange si retrait */}
                  <div className={`p-2 rounded-full ${tx.type === "deposit" ? "bg-emerald-100 text-emerald-600" : "bg-amber-100 text-amber-600"}`}>
                    {/* Flèche haut-droite si dépôt, flèche bas-gauche si retrait */}
                    {tx.type === "deposit" ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownLeft className="h-4 w-4" />}
                  </div>
                  <div>
                    {/* Nom de l'utilisateur qui a fait la transaction */}
                    <div className="font-medium text-sm">{tx.user?.name}</div>
                    {/* Date et heure de la transaction */}
                    <div className="text-xs text-slate-500">{new Date(tx.created_at).toLocaleString()}</div>
                  </div>
                </div>

                {/* Partie droite : montant + statut */}
                <div className="text-right">
                  {/* Montant en gras */}
                  <div className="font-bold">{Math.floor(tx.amount || 0).toLocaleString()} F</div>
                  {/* Badge avec le statut : "pending", "completed" ou "failed" */}
                  {/* uppercase = tout en majuscules */}
                  <Badge variant="outline" className="text-[10px] h-4 uppercase">{tx.status}</Badge>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* ── Carte droite : Boutons d'aide rapide ── */}
        <Card className="border-slate-100 dark:border-slate-800 shadow-lg">
          <CardHeader>
            <CardTitle>Aide rapide</CardTitle>
            <CardDescription>Actions courantes pour le support client.</CardDescription>
          </CardHeader>
          {/* grid grid-cols-2 = 2 boutons côte à côte */}
          <CardContent className="grid grid-cols-2 gap-4">

            {/* Bouton 1 : Actualiser les données */}
            {/* onClick={onRefresh} = quand on clique, on appelle la fonction du parent */}
            <Button
              variant="outline"        // Style : juste une bordure, pas de fond coloré
              className="h-20 flex-col gap-2 border-dashed" // Hauteur 80px, bordure en pointillés
              onClick={onRefresh}
            >
              <RefreshCw className="h-5 w-5 text-emerald-500" /> {/* Icône rotation verte */}
              Actualiser données
            </Button>

            {/* Bouton 2 : Exporter les données en fichier CSV */}
            {/* onClick={onExport} = quand on clique, on appelle la fonction du parent */}
            <Button
              variant="outline"
              className="h-20 flex-col gap-2 border-dashed"
              onClick={onExport}
            >
              <Download className="h-5 w-5 text-blue-500" /> {/* Icône téléchargement bleue */}
              Exporter CSV
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
