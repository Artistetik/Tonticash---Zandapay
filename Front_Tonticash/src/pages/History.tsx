import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Coins, Plus, Wallet, Users, Filter, History as HistoryIcon,
  ArrowDownToLine, FileSpreadsheet, Printer, ArrowUpRight,
  Lock, Unlock, TrendingUp, TrendingDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/EmptyState";
import { useTransactionsStore } from "@/hooks/useTransactionsStore";
import { useUserStore } from "@/hooks/useUserStore";
import { exportToExcel, printStatement } from "@/lib/exportStatement";

const History = () => {
  const [filterType, setFilterType] = useState("all");
  const [filterDate, setFilterDate] = useState("all");
  const { transactions, fetchHistory, isLoading } = useTransactionsStore();
  const { user } = useUserStore();

  useEffect(() => {
    document.title = "Historique — Zandapay";
  }, []);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  const history = transactions.filter((item) => {
    if (item.type !== 'withdrawal' && item.status !== 'completed') return false;
    if (filterType !== "all" && item.type !== filterType) return false;

    if (filterDate !== "all") {
      const itemDate = new Date(item.created_at);
      const today    = new Date();
      const weekAgo  = new Date(today.getTime() - 7  * 24 * 60 * 60 * 1000);
      const monthAgo = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000);
      if (filterDate === "week"  && itemDate < weekAgo)  return false;
      if (filterDate === "month" && itemDate < monthAgo) return false;
    }
    return true;
  });

  /* ── Stats ── */
  const totalDeposited = transactions
    .filter(t => t.type === 'deposit' && t.status === 'completed')
    .reduce((s, t) => s + Number(t.amount), 0);
  const totalWithdrawn = transactions
    .filter(t => t.type === 'withdrawal' && t.status === 'completed')
    .reduce((s, t) => s + Number(t.amount), 0);

  const failedTransactions  = transactions.filter(t => t.status === 'failed');
  const pendingTransactions = transactions.filter(t => t.status === 'pending');

  /* ── Type config ── */
  const TYPE_CONFIG: Record<string, {
    icon: React.ReactNode;
    iconBg: string;
    label: string;
    sign: "+" | "-";
    amountColor: string;
    badge: string;
  }> = {
    deposit: {
      icon: <ArrowUpRight className="h-5 w-5" />,
      iconBg: "bg-emerald-500",
      label: "Dépôt",
      sign: "+",
      amountColor: "text-emerald-600 dark:text-emerald-400",
      badge: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
    },
    withdrawal: {
      icon: <ArrowDownToLine className="h-5 w-5" />,
      iconBg: "bg-orange-500",
      label: "Demande de retrait",
      sign: "-",
      amountColor: "text-orange-600 dark:text-orange-400",
      badge: "bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300",
    },
    refund: {
      icon: <ArrowUpRight className="h-5 w-5" />,
      iconBg: "bg-blue-500",
      label: "Remboursement",
      sign: "+",
      amountColor: "text-blue-600 dark:text-blue-400",
      badge: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300",
    },
    release: {
      icon: <Unlock className="h-5 w-5" />,
      iconBg: "bg-primary",
      label: "Fonds débloqués",
      sign: "+",
      amountColor: "text-primary dark:text-primary",
      badge: "bg-primary/10 text-primary dark:bg-primary/20",
    },
    lock: {
      icon: <Lock className="h-5 w-5" />,
      iconBg: "bg-slate-600",
      label: "Cotisation plan",
      sign: "-",
      amountColor: "text-slate-600 dark:text-slate-300",
      badge: "bg-slate-100 text-slate-700 dark:bg-slate-700/60 dark:text-slate-300",
    },
    creation: {
      icon: <Plus className="h-5 w-5" />,
      iconBg: "bg-violet-500",
      label: "Plan créé",
      sign: "+",
      amountColor: "text-violet-600 dark:text-violet-400",
      badge: "bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300",
    },
    group: {
      icon: <Users className="h-5 w-5" />,
      iconBg: "bg-purple-500",
      label: "Activité tontine",
      sign: "+",
      amountColor: "text-purple-600 dark:text-purple-400",
      badge: "bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300",
    },
  };

  const getConfig = (type: string) =>
    TYPE_CONFIG[type] ?? {
      icon: <Wallet className="h-5 w-5" />,
      iconBg: "bg-slate-400",
      label: "Opération",
      sign: "+" as const,
      amountColor: "text-slate-600 dark:text-slate-300",
      badge: "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300",
    };

  /* ── Group transactions by month ── */
  const grouped: Record<string, typeof history> = {};
  for (const item of history) {
    const key = new Date(item.created_at).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
    if (!grouped[key]) grouped[key] = [];
    grouped[key].push(item);
  }

  return (
    <div className="space-y-6 animate-fade-in">

      {/* ── Header ────────────────────────────────────────── */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold">Historique</h1>
          <p className="text-muted-foreground">Toutes vos opérations sur Zandapay</p>
        </div>

        {history.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" className="rounded-xl gap-2 shrink-0">
                <ArrowDownToLine className="h-4 w-4" />
                Exporter
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem
                className="gap-2 cursor-pointer"
                onClick={() => exportToExcel(history, user.name ?? "Utilisateur")}
              >
                <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                Télécharger Excel
              </DropdownMenuItem>
              <DropdownMenuItem
                className="gap-2 cursor-pointer"
                onClick={() => printStatement(history, user.name ?? "Utilisateur")}
              >
                <Printer className="h-4 w-4 text-primary" />
                Imprimer / PDF
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {/* ── Stat cards ───────────────────────────────────── */}
      {transactions.length > 0 && (
        <div className="grid grid-cols-2 gap-4">
          <Card className="border-0 shadow-sm bg-white dark:bg-[#111111] rounded-2xl">
            <CardContent className="p-4 flex items-center gap-3">
              <div className="h-11 w-11 rounded-xl bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center shrink-0">
                <TrendingUp className="h-5 w-5 text-emerald-600" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Total déposé</p>
                <p className="text-lg font-black text-emerald-600 dark:text-emerald-400 tabular-nums leading-tight">
                  +{totalDeposited.toLocaleString('fr-FR')}
                  <span className="text-xs font-semibold ml-1 opacity-70">FCFA</span>
                </p>
              </div>
            </CardContent>
          </Card>

          <Card className="border-0 shadow-sm bg-white dark:bg-[#111111] rounded-2xl">
            <CardContent className="p-4 flex items-center gap-3">
              <div className="h-11 w-11 rounded-xl bg-orange-100 dark:bg-orange-900/30 flex items-center justify-center shrink-0">
                <TrendingDown className="h-5 w-5 text-orange-500" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Total retiré</p>
                <p className="text-lg font-black text-orange-600 dark:text-orange-400 tabular-nums leading-tight">
                  -{totalWithdrawn.toLocaleString('fr-FR')}
                  <span className="text-xs font-semibold ml-1 opacity-70">FCFA</span>
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* ── Filtres ──────────────────────────────────────── */}
      <Card className="border-0 shadow-sm bg-white dark:bg-[#111111] rounded-2xl">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold text-muted-foreground uppercase tracking-widest">
            <Filter className="h-4 w-4" />
            Filtrer l'historique
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col sm:flex-row gap-3 pb-4">
          <Select value={filterType} onValueChange={setFilterType}>
            <SelectTrigger className="h-10 rounded-xl bg-slate-50 border-slate-200 dark:bg-black/40 dark:border-white/10 dark:text-slate-200 flex-1">
              <SelectValue placeholder="Type d'opération" />
            </SelectTrigger>
            <SelectContent className="dark:bg-[#111111] dark:border-white/10">
              <SelectItem value="all">Toutes les opérations</SelectItem>
              <SelectItem value="deposit">Dépôts</SelectItem>
              <SelectItem value="withdrawal">Demandes de retrait</SelectItem>
              <SelectItem value="refund">Remboursements</SelectItem>
              <SelectItem value="release">Récupérations vers portefeuille</SelectItem>
              <SelectItem value="lock">Cotisations plan</SelectItem>
              <SelectItem value="creation">Plans créés</SelectItem>
              <SelectItem value="group">Activité de groupe</SelectItem>
            </SelectContent>
          </Select>

          <Select value={filterDate} onValueChange={setFilterDate}>
            <SelectTrigger className="h-10 rounded-xl bg-slate-50 border-slate-200 dark:bg-black/40 dark:border-white/10 dark:text-slate-200 flex-1">
              <SelectValue placeholder="Période" />
            </SelectTrigger>
            <SelectContent className="dark:bg-[#111111] dark:border-white/10">
              <SelectItem value="all">Tout l'historique</SelectItem>
              <SelectItem value="week">Cette semaine</SelectItem>
              <SelectItem value="month">Ce mois</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>

        {/* Compteur discret pour les transactions en attente / échouées */}
        {(failedTransactions.length > 0 || pendingTransactions.length > 0) && (
          <div className="px-5 pb-4 flex gap-3 text-xs text-slate-400 dark:text-slate-500">
            {pendingTransactions.length > 0 && (
              <span className="flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                {pendingTransactions.length} en attente
              </span>
            )}
            {failedTransactions.length > 0 && (
              <span className="flex items-center gap-1">
                <span className="h-1.5 w-1.5 rounded-full bg-red-400" />
                {failedTransactions.length} échouée{failedTransactions.length > 1 ? 's' : ''}
              </span>
            )}
          </div>
        )}
      </Card>

      {/* ── Liste ────────────────────────────────────────── */}
      {transactions.length === 0 && !isLoading ? (
        <EmptyState
          icon={HistoryIcon}
          title="Aucun historique"
          description="Vous n'avez pas encore effectué d'opérations. Créez un plan d'épargne pour commencer."
          actionLabel="Créer un plan"
          actionLink="/plans/create"
        />
      ) : history.length === 0 && !isLoading ? (
        <div className="flex flex-col items-center justify-center py-14 bg-white dark:bg-[#111111] rounded-3xl shadow-sm border border-border">
          <div className="h-14 w-14 bg-slate-50 dark:bg-slate-800 rounded-full flex items-center justify-center mb-4">
            <Filter className="h-6 w-6 text-slate-300 dark:text-slate-500" />
          </div>
          <p className="text-base font-semibold mb-1 text-slate-800 dark:text-slate-100">Aucun résultat</p>
          <p className="text-sm text-slate-500 dark:text-slate-400">Essayez de modifier vos filtres.</p>
        </div>
      ) : (
        <div className="space-y-6" role="list" aria-label="Liste des opérations">
          {/* Compteur total */}
          <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest px-1">
            {history.length} opération{history.length > 1 ? "s" : ""}
          </p>

          {/* Groupes par mois */}
          {Object.entries(grouped).map(([month, items]) => (
            <div key={month} className="space-y-2">
              {/* Séparateur de mois */}
              <div className="flex items-center gap-3">
                <p className="text-xs font-semibold text-muted-foreground capitalize tracking-wide whitespace-nowrap">
                  {month}
                </p>
                <div className="flex-1 h-px bg-border" />
              </div>

              {/* Transactions du mois */}
              {items.map((item) => {
                const cfg  = getConfig(item.type);
                const date = new Date(item.created_at);
                return (
                  <div
                    key={item.id}
                    className="group flex items-center gap-4 bg-white dark:bg-[#111111] border border-border rounded-2xl px-5 py-4 hover:border-primary/30 hover:shadow-sm transition-all duration-200"
                    role="listitem"
                  >
                    {/* Icône */}
                    <div className={`h-11 w-11 rounded-xl ${cfg.iconBg} text-white flex items-center justify-center shrink-0 shadow-md shadow-black/10`}>
                      {cfg.icon}
                    </div>

                    {/* Infos principales */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-bold text-foreground text-sm">{cfg.label}</p>
                        <span className={`text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wide ${cfg.badge}`}>
                          {item.plan?.name || "Général"}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {date.toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}
                        {" · "}
                        {date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
                      </p>
                    </div>

                    {/* Montant + statut */}
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span className={`text-base font-black tabular-nums ${cfg.amountColor}`}>
                        {cfg.sign}{Number(item.amount).toLocaleString("fr-FR")}
                        <span className="text-xs font-bold opacity-60 ml-1">FCFA</span>
                      </span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        item.status === "completed"
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
                          : item.status === "failed"
                          ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300"
                          : "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300"
                      }`}>
                        {item.type === "withdrawal"
                          ? (item.status === "completed" ? "Effectué" : item.status === "failed" ? "Refusé" : "En cours")
                          : (item.status === "completed" ? "Succès"   : item.status === "failed" ? "Échoué"  : "En attente")}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default History;
