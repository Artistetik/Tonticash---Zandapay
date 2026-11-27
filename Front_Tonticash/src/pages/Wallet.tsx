import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Wallet as WalletIcon, ArrowDownToLine, ArrowUpFromLine, Lock, Unlock, Plus, History } from "lucide-react";
import { toast } from "sonner";
import { useWalletStore } from "@/hooks/useWalletStore";
import { EmptyState } from "@/components/EmptyState";

const QUICK_AMOUNTS = [1000, 5000, 10000, 25000, 50000];

const Wallet = () => {
  const [searchParams] = useSearchParams();
  const [showDepositForm, setShowDepositForm] = useState(false);
  const [showWithdrawForm, setShowWithdrawForm] = useState(false);
  const [depositAmount, setDepositAmount] = useState("");
  const [withdrawData, setWithdrawData] = useState({ amount: "", payment_method: "", phone_number: "" });
  const [isSubmittingDeposit, setIsSubmittingDeposit] = useState(false);
  const [isSubmittingWithdraw, setIsSubmittingWithdraw] = useState(false);
  const [txFilter, setTxFilter] = useState("all");

  const { summary, transactions, fetchWallet, deposit, withdraw } = useWalletStore();

  useEffect(() => {
    document.title = "Portefeuille — Zandapay";
  }, []);

  useEffect(() => {
    fetchWallet();
    const payment = searchParams.get("payment");
    if (payment === "success") toast.success("Paiement confirmé ! Votre portefeuille a été crédité.");
    if (payment === "failed") toast.error("Le paiement a échoué. Veuillez réessayer.");
    if (payment === "pending") toast.info("Paiement en attente de confirmation...");
  }, []);

  const handleDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Math.round(Number(depositAmount));
    if (!amount || amount < 100) { toast.error("Montant minimum : 100 FCFA"); return; }
    setIsSubmittingDeposit(true);
    try {
      await deposit(amount);
    } finally {
      setIsSubmittingDeposit(false);
    }
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Math.round(Number(withdrawData.amount));
    if (!amount || amount < 100) { toast.error("Montant minimum : 100 FCFA"); return; }
    if (!withdrawData.payment_method) { toast.error("Choisissez un mode de paiement"); return; }
    if (!withdrawData.phone_number) { toast.error("Saisissez votre numéro de téléphone"); return; }
    setIsSubmittingWithdraw(true);
    try {
      const success = await withdraw({
        amount,
        payment_method: withdrawData.payment_method,
        phone_number: withdrawData.phone_number,
      });
      if (success) {
        setShowWithdrawForm(false);
        setWithdrawData({ amount: "", payment_method: "", phone_number: "" });
      }
    } finally {
      setIsSubmittingWithdraw(false);
    }
  };

  const typeConfig = (type: string) => {
    switch (type) {
      case "deposit":    return { label: "Dépôt",          color: "text-emerald-600 dark:text-emerald-400", sign: "+", icon: ArrowUpFromLine, bg: "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400" };
      case "lock":       return { label: "Plan",            color: "text-slate-600 dark:text-slate-300",     sign: "-", icon: Lock,            bg: "bg-slate-200 dark:bg-slate-700/60 text-slate-600 dark:text-slate-300" };
      case "release":    return { label: "Déblocage",       color: "text-emerald-600 dark:text-emerald-400", sign: "+", icon: Unlock,          bg: "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400" };
      case "withdrawal": return { label: "Retrait",         color: "text-red-600 dark:text-red-400",         sign: "-", icon: ArrowDownToLine, bg: "bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400" };
      case "refund":     return { label: "Remboursement",   color: "text-blue-600 dark:text-blue-400",       sign: "+", icon: ArrowUpFromLine, bg: "bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400" };
      case "caution":    return { label: "Caution",         color: "text-violet-600 dark:text-violet-400",   sign: "-", icon: Lock,            bg: "bg-violet-100 dark:bg-violet-900/30 text-violet-600 dark:text-violet-400" };
      case "payout":     return { label: "Versement",       color: "text-emerald-600 dark:text-emerald-400", sign: "+", icon: ArrowUpFromLine, bg: "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400" };
      default:           return { label: "Opération",       color: "text-slate-600",                         sign: "",  icon: WalletIcon,      bg: "bg-slate-100 text-slate-600" };
    }
  };

  const statusBadge = (status: string) => {
    if (status === "completed") return "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300";
    if (status === "failed")    return "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300";
    if (status === "expired")   return "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300";
    return "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-300";
  };

  const statusLabel = (status: string) => {
    if (status === "completed") return "Confirmé";
    if (status === "failed")    return "Échoué";
    if (status === "expired")   return "Expiré";
    return "En attente";
  };

  const TX_FILTERS = [
    { key: "all",        label: "Tout" },
    { key: "deposit",    label: "Dépôts" },
    { key: "withdrawal", label: "Retraits" },
    { key: "lock",       label: "Plans" },
    { key: "refund",     label: "Remboursements" },
  ];

  const filteredTx = txFilter === "all"
    ? transactions
    : transactions.filter(tx => tx.type === txFilter);

  const availablePct = summary.total_balance > 0
    ? Math.round((summary.available_balance / summary.total_balance) * 100)
    : 100;

  const toggleDeposit = () => { setShowDepositForm(v => !v); setShowWithdrawForm(false); };
  const toggleWithdraw = () => { setShowWithdrawForm(v => !v); setShowDepositForm(false); };

  return (
    <div className="space-y-5 animate-fade-in">

      {/* ── HEADER ── */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold">Mon Portefeuille</h1>
          <p className="text-muted-foreground text-sm mt-0.5">Gérez vos fonds Zandapay</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={toggleWithdraw}>
            <ArrowDownToLine className="mr-2 h-4 w-4" />
            Retirer
          </Button>
          <Button onClick={toggleDeposit} className="bg-emerald-600 hover:bg-emerald-700 text-white">
            <Plus className="mr-2 h-4 w-4" />
            Recharger
          </Button>
        </div>
      </div>

      {/* ── CARTES SOLDES ── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="relative overflow-hidden rounded-3xl bg-[#0a3f2f] text-white shadow-xl p-6">
          <div className="absolute -top-8 -right-8 w-32 h-32 bg-emerald-500/20 rounded-full blur-3xl" />
          <div className="relative z-10">
            <div className="flex items-center gap-2 mb-3">
              <Unlock className="h-5 w-5 text-emerald-300" />
              <p className="text-emerald-100/70 text-sm font-medium">Disponible</p>
            </div>
            <p className="text-3xl font-bold tracking-tight">{summary.available_balance.toLocaleString("fr-FR")} F</p>
            <p className="text-xs text-emerald-200/60 mt-1">Retirable ou utilisable pour vos plans</p>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-3xl bg-[#111111] text-white shadow-xl p-6">
          <div className="absolute -top-8 -right-8 w-32 h-32 bg-white/5 rounded-full blur-3xl" />
          <div className="relative z-10">
            <div className="flex items-center gap-2 mb-3">
              <Lock className="h-5 w-5 text-slate-300" />
              <p className="text-slate-300 text-sm font-medium">Dans les plans</p>
            </div>
            <p className="text-3xl font-bold tracking-tight">{summary.locked_balance.toLocaleString("fr-FR")} F</p>
            <p className="text-xs text-slate-400 mt-1">Fonds en épargne active</p>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-600 to-emerald-800 text-white shadow-xl p-6">
          <div className="absolute -top-8 -right-8 w-32 h-32 bg-white/10 rounded-full blur-3xl" />
          <div className="relative z-10">
            <div className="flex items-center gap-2 mb-3">
              <WalletIcon className="h-5 w-5 text-emerald-200" />
              <p className="text-emerald-100/70 text-sm font-medium">Total</p>
            </div>
            <p className="text-3xl font-bold tracking-tight">{summary.total_balance.toLocaleString("fr-FR")} F</p>
            <p className="text-xs text-emerald-200/60 mt-1">Disponible + Plans actifs</p>
          </div>
        </div>
      </div>


      {/* ── FORMULAIRE RECHARGE ── */}
      {showDepositForm && (
        <Card className="border-0 shadow-lg rounded-3xl animate-in slide-in-from-top-4 dark:bg-slate-800">
          <CardHeader className="bg-slate-50/50 dark:bg-slate-800/50 border-b border-slate-100 dark:border-slate-700 rounded-t-3xl">
            <CardTitle className="dark:text-slate-100">Recharger mon portefeuille</CardTitle>
            <CardDescription className="dark:text-slate-400">
              Les fonds seront disponibles après confirmation du paiement Mobile Money
            </CardDescription>
          </CardHeader>
          <CardContent className="p-6 space-y-5">
            {/* Montants rapides */}
            <div className="space-y-2">
              <Label className="dark:text-slate-300 text-sm">Montant rapide</Label>
              <div className="flex flex-wrap gap-2">
                {QUICK_AMOUNTS.map(amount => (
                  <button
                    key={amount}
                    type="button"
                    onClick={() => setDepositAmount(String(amount))}
                    className={`px-3 py-1.5 rounded-xl text-sm font-medium border transition-all ${
                      depositAmount === String(amount)
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "border-border text-muted-foreground hover:border-emerald-500 hover:text-emerald-600"
                    }`}
                  >
                    {amount.toLocaleString("fr-FR")} F
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleDeposit} className="space-y-4">
              <div className="space-y-2">
                <Label className="dark:text-slate-300">Ou saisissez un montant (FCFA)</Label>
                <Input
                  type="number"
                  min="100"
                  placeholder="ex: 25 000"
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(e.target.value)}
                  className="h-12 rounded-xl dark:bg-slate-900/50 dark:border-slate-700 dark:text-white"
                  required
                />
              </div>
              <div className="flex gap-3">
                <Button type="button" variant="ghost" onClick={() => setShowDepositForm(false)} className="flex-1 rounded-xl dark:text-slate-300">
                  Annuler
                </Button>
                <Button type="submit" disabled={isSubmittingDeposit} className="flex-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white">
                  {isSubmittingDeposit ? "Redirection..." : "Payer via Mobile Money"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* ── FORMULAIRE RETRAIT ── */}
      {showWithdrawForm && (
        <Card className="border-0 shadow-lg rounded-3xl animate-in slide-in-from-top-4 dark:bg-slate-800">
          <CardHeader className="bg-slate-50/50 dark:bg-slate-800/50 border-b border-slate-100 dark:border-slate-700 rounded-t-3xl">
            <CardTitle className="dark:text-slate-100">Retirer des fonds</CardTitle>
            <CardDescription className="dark:text-slate-400">
              Disponible : <strong>{summary.available_balance.toLocaleString("fr-FR")} FCFA</strong>
            </CardDescription>
          </CardHeader>
          <CardContent className="p-6">
            <form onSubmit={handleWithdraw} className="space-y-4">
              <div className="space-y-2">
                <Label className="dark:text-slate-300">Montant (FCFA)</Label>
                <Input
                  type="number"
                  min="100"
                  max={summary.available_balance}
                  placeholder="ex: 10 000"
                  value={withdrawData.amount}
                  onChange={(e) => setWithdrawData(p => ({ ...p, amount: e.target.value }))}
                  className="h-12 rounded-xl dark:bg-slate-900/50 dark:border-slate-700 dark:text-white"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label className="dark:text-slate-300">Mode de paiement</Label>
                <Select value={withdrawData.payment_method} onValueChange={(v) => setWithdrawData(p => ({ ...p, payment_method: v }))}>
                  <SelectTrigger className="h-12 rounded-xl dark:bg-slate-900/50 dark:border-slate-700 dark:text-slate-100">
                    <SelectValue placeholder="Choisir un opérateur" />
                  </SelectTrigger>
                  <SelectContent className="dark:bg-slate-800 dark:border-slate-700">
                    <SelectItem value="mtn">MTN Mobile Money</SelectItem>
                    <SelectItem value="moov">Moov Money</SelectItem>
                    <SelectItem value="celtiis">Celtis Cash</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="dark:text-slate-300">Numéro de téléphone</Label>
                <Input
                  type="tel"
                  placeholder="ex: +229 97 00 00 00"
                  value={withdrawData.phone_number}
                  onChange={(e) => setWithdrawData(p => ({ ...p, phone_number: e.target.value }))}
                  className="h-12 rounded-xl dark:bg-slate-900/50 dark:border-slate-700 dark:text-white"
                  required
                />
              </div>
              <div className="flex gap-3">
                <Button type="button" variant="ghost" onClick={() => setShowWithdrawForm(false)} className="flex-1 rounded-xl dark:text-slate-300">
                  Annuler
                </Button>
                <Button type="submit" disabled={isSubmittingWithdraw} className="flex-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white">
                  {isSubmittingWithdraw ? "Traitement..." : "Confirmer le retrait"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* ── HISTORIQUE ── */}
      <Card className="border-0 shadow-sm rounded-3xl dark:bg-[#111111]">
        <CardHeader className="border-b border-slate-50 dark:border-white/5 pb-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <History className="h-5 w-5 text-slate-500" />
              <CardTitle className="text-lg dark:text-slate-100">Historique des transactions</CardTitle>
            </div>
            <span className="text-xs text-muted-foreground bg-muted px-2.5 py-1 rounded-full">
              {filteredTx.length} opération{filteredTx.length !== 1 ? "s" : ""}
            </span>
          </div>

          {/* Filtres */}
          <div className="flex gap-1.5 flex-wrap">
            {TX_FILTERS.map(f => (
              <button
                key={f.key}
                onClick={() => setTxFilter(f.key)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                  txFilter === f.key
                    ? "bg-emerald-600 text-white"
                    : "bg-muted text-muted-foreground hover:bg-muted/80"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {filteredTx.length === 0 ? (
            <EmptyState
              icon={WalletIcon}
              title="Aucune transaction"
              description={txFilter === "all"
                ? "Rechargez votre portefeuille pour commencer à voir votre historique."
                : "Aucune transaction de ce type pour le moment."}
              actionLabel={txFilter === "all" ? "Recharger" : undefined}
              onAction={txFilter === "all" ? () => setShowDepositForm(true) : undefined}
            />
          ) : (
            <div className="divide-y divide-slate-50 dark:divide-white/5">
              {filteredTx.map((tx) => {
                const cfg = typeConfig(tx.type);
                const Icon = cfg.icon;
                return (
                  <div key={tx.id} className="flex items-center justify-between p-4 md:p-5 hover:bg-slate-50/80 dark:hover:bg-white/5 transition-colors">
                    <div className="flex items-center gap-4">
                      <div className={`h-10 w-10 rounded-2xl flex items-center justify-center shrink-0 ${cfg.bg}`}>
                        <Icon className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-slate-100">{cfg.label}</p>
                        {tx.plan && <p className="text-xs text-slate-500 dark:text-slate-400">{tx.plan.name}</p>}
                        {tx.description && !tx.plan && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[180px]">{tx.description}</p>
                        )}
                        <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">
                          {new Date(tx.created_at).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}
                          {" à "}
                          {new Date(tx.created_at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className={`block text-lg font-bold ${cfg.color}`}>
                        {cfg.sign}{tx.amount.toLocaleString("fr-FR")} F
                      </span>
                      <Badge className={`mt-1 text-xs ${statusBadge(tx.status)}`} variant="secondary">
                        {statusLabel(tx.status)}
                      </Badge>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default Wallet;
