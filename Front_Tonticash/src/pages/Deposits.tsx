import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Plus, Coins, Calendar, Filter, MessageSquare } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

import { EmptyState } from "@/components/EmptyState";
import { usePlansStore } from "@/hooks/usePlansStore";
import { useTransactionsStore } from "@/hooks/useTransactionsStore";


const Deposits = () => {
  const [searchParams] = useSearchParams();
  const prefilledPlanId = searchParams.get("plan_id");
  // Parse amount as integer to strip ".00" from backend's decimal:2 format
  const rawAmount = searchParams.get("amount");
  const prefilledAmount = rawAmount ? String(Math.round(Number(rawAmount))) : "";

  const [showAddForm, setShowAddForm] = useState(!!prefilledPlanId);
  const [filterPlan, setFilterPlan] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    plan_id: prefilledPlanId || "",
    amount: prefilledAmount || "",
    note: "",
  });

  const { plans, fetchPlans } = usePlansStore();
  const { transactions, fetchHistory, makeDeposit } = useTransactionsStore();

  useEffect(() => {
    document.title = "Cotisations — Zandapay";
  }, []);

  useEffect(() => {
    fetchPlans();
    fetchHistory();
  }, []);

  // Si un plan est pré-rempli via l'URL, on l'applique — sinon on laisse vide (= portefeuille)
  useEffect(() => {
    if (prefilledPlanId) {
      setFormData(prev => ({ ...prev, plan_id: prefilledPlanId }));
    }
  }, [prefilledPlanId]);

  // ✅ Filtrer uniquement les dépôts réussis (completed)
  let depositTransactions = transactions.filter(t => t.type === 'deposit' && t.status === 'completed');

  // Filtre par plan
  if (filterPlan !== "all") {
    depositTransactions = depositTransactions.filter(d => d.plan_id?.toString() === filterPlan);
  }

  const deposits = depositTransactions;

  const totalDeposits = depositTransactions.reduce((sum, d) => sum + Number(d.amount), 0);

  const handleAddDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return; // garde anti-double-submit
    if (!formData.amount) {
      toast.error("Veuillez saisir un montant");
      return;
    }

    setIsSubmitting(true);
    try {
      const success = await makeDeposit({
        plan_id: formData.plan_id ? Number(formData.plan_id) : undefined,
        amount: Number(formData.amount),
        payment_method: "fedapay",
        note: formData.note || undefined,
      });

      if (success) {
        setShowAddForm(false);
        setFormData({ plan_id: "", amount: "", note: "" });
        fetchPlans();
        fetchHistory();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold">Dépôts & Portefeuille</h1>
          <p className="text-muted-foreground">Alimentez votre compte Zandapay</p>
        </div>
        <Button onClick={() => setShowAddForm(!showAddForm)}>
          <Plus className="mr-2 h-4 w-4" />
          Nouveau dépôt
        </Button>
      </div>

      {/* Summary Card */}
      <div className="relative overflow-hidden rounded-3xl bg-[#0a3f2f] text-white shadow-xl shadow-emerald-900/20 p-6 md:p-8">
        <div
          className="absolute inset-0 opacity-10 pointer-events-none mix-blend-overlay"
          style={{
            backgroundImage: `url('/pattern.jpg')`,
            backgroundSize: '300px',
            backgroundRepeat: 'repeat'
          }}
        />
        <div className="absolute -top-12 -right-12 w-48 h-48 bg-emerald-500/20 rounded-full blur-3xl"></div>
        <div className="relative z-10">
          <p className="text-emerald-100/70 font-medium mb-1">Total Dépôts</p>
          <h2 className="text-4xl font-bold tracking-tight">{totalDeposits.toLocaleString()} FCFA</h2>
          <div className="flex items-center gap-2 mt-4 text-sm text-emerald-200/80">
            <Coins className="h-4 w-4" />
            <span>{depositTransactions.length} transaction{depositTransactions.length > 1 ? "s" : ""}</span>
          </div>
        </div>
      </div>

      {/* Add Deposit Form */}
      {showAddForm && (
        <Card className="border-0 shadow-lg rounded-3xl overflow-hidden animate-in slide-in-from-top-4 bg-white dark:bg-[#111111]">
          <CardHeader className="bg-slate-50/50 dark:bg-[#111111] border-b border-slate-100 dark:border-slate-700/50">
            <CardTitle className="text-slate-800 dark:text-slate-100">Effectuer un dépôt</CardTitle>
            <CardDescription className="dark:text-slate-400">
              {formData.plan_id
                ? "Le montant sera déposé puis automatiquement alloué au plan sélectionné."
                : "Le montant sera crédité dans votre portefeuille disponible."}
            </CardDescription>
          </CardHeader>
          <CardContent className="p-6">
            <form onSubmit={handleAddDeposit} className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="plan" className="text-slate-600 dark:text-slate-300">
                  Associer à un plan <span className="text-xs text-slate-400">(optionnel)</span>
                </Label>
                <Select
                  value={formData.plan_id}
                  onValueChange={(val) => setFormData(prev => ({ ...prev, plan_id: val === "__wallet__" ? "" : val }))}
                >
                  <SelectTrigger id="plan" className="h-12 rounded-xl border-slate-200 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-100">
                    <SelectValue placeholder="Portefeuille (aucun plan)" />
                  </SelectTrigger>
                  <SelectContent className="dark:bg-slate-800 dark:border-slate-700">
                    <SelectItem value="__wallet__">
                      💼 Portefeuille uniquement
                    </SelectItem>
                    {plans.map((plan) => (
                      <SelectItem key={plan.id} value={plan.id.toString()}>
                        {plan.name} ({plan.type === 'individual' ? 'Cotisation' : plan.type === 'group' ? 'Tontine' : 'Plan'})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="amount" className="text-slate-600 dark:text-slate-300">Montant</Label>
                <div className="relative">
                  <Coins className="absolute left-4 top-3.5 h-5 w-5 text-slate-400" />
                  <Input
                    id="amount"
                    type="number"
                    placeholder="5000"
                    className="pl-12 h-12 rounded-xl border-slate-200 text-lg dark:border-slate-700 dark:bg-slate-900/50 dark:text-white"
                    value={formData.amount}
                    onChange={(e) => setFormData(prev => ({ ...prev, amount: e.target.value }))}
                    required
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="note" className="text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                  <MessageSquare className="h-3.5 w-3.5" />
                  Note personnelle <span className="text-xs text-slate-400">(optionnel)</span>
                </Label>
                <Textarea
                  id="note"
                  placeholder="Ex: Loyer mars 2026, fonds d'urgence..."
                  className="rounded-xl border-slate-200 dark:border-slate-700 dark:bg-slate-900/50 dark:text-white resize-none"
                  rows={2}
                  maxLength={255}
                  value={formData.note}
                  onChange={(e) => setFormData(prev => ({ ...prev, note: e.target.value }))}
                />
              </div>

              <div className="flex gap-4 pt-2">
                <Button type="button" variant="ghost" onClick={() => setShowAddForm(false)} className="flex-1 rounded-xl h-12 dark:text-slate-300 dark:hover:bg-slate-700">
                  Annuler
                </Button>
                <Button type="submit" className="flex-1 rounded-xl h-12 bg-emerald-600 hover:bg-emerald-700 text-white" disabled={isSubmitting}>
                  {isSubmitting ? "Traitement..." : "Confirmer le dépôt"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Filter */}
      <Card className="border-0 shadow-sm bg-white dark:bg-[#111111] rounded-3xl overflow-hidden">
        <CardHeader className="border-b border-slate-50 dark:border-slate-700/50 pb-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <CardTitle className="text-lg text-slate-800 dark:text-slate-100">Historique des dépôts</CardTitle>
            <div className="flex items-center gap-2">
              {/* Filtre par plan — select natif (pas de Portal Radix) */}
              <div className="relative">
                <Filter className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500 dark:text-slate-400" />
                <select
                  value={filterPlan}
                  onChange={(e) => setFilterPlan(e.target.value)}
                  className="h-10 w-full md:w-[200px] appearance-none rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-8 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <option value="all">Tous les plans</option>
                  {plans.map((plan) => (
                    <option key={plan.id} value={plan.id.toString()}>
                      {plan.name}
                    </option>
                  ))}
                </select>
                <svg className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                </svg>
              </div>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="divide-y divide-slate-50 dark:divide-slate-700">
            {deposits.length === 0 ? (
              <EmptyState
                icon={Coins}
                title="Aucun dépôt"
                description="Vous n'avez pas encore effectué de dépôt. Commencez dès maintenant !"
                actionLabel="Faire un dépôt"
                onAction={() => setShowAddForm(true)}
              />
            ) : (
              deposits.map((deposit) => (
                <div
                  key={deposit.id}
                  className="flex items-center justify-between p-4 md:p-6 hover:bg-slate-50/80 dark:hover:bg-slate-700/30 transition-colors"
                >
                  <div className="flex items-center gap-4">
                    <div className="h-12 w-12 rounded-2xl bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shadow-sm">
                      <Coins className="h-6 w-6" />
                    </div>
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        {deposit.plan?.name || "Portefeuille"}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                        <Calendar className="h-3 w-3" />
                        {new Date(deposit.created_at).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}
                        {" à "}
                        {new Date(deposit.created_at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
                      </p>
                      {deposit.note && (
                        <p className="text-xs text-slate-400 dark:text-slate-500 flex items-center gap-1 mt-0.5 italic">
                          <MessageSquare className="h-3 w-3 shrink-0" />
                          {deposit.note}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="block text-lg font-bold text-emerald-600 dark:text-emerald-400">
                      +{Number(deposit.amount).toLocaleString()} F
                    </span>
                    <Badge
                      variant={deposit.status === "completed" ? "default" : deposit.status === "failed" ? "destructive" : "secondary"}
                      className={`mt-1 ${
                        deposit.status === 'completed'
                          ? 'bg-emerald-100 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-900/30 dark:text-emerald-300'
                          : deposit.status === 'failed'
                          ? 'bg-red-100 text-red-700 hover:bg-red-100 dark:bg-red-900/30 dark:text-red-300'
                          : 'bg-yellow-100 text-yellow-700 hover:bg-yellow-100 dark:bg-yellow-900/30 dark:text-yellow-300'
                      }`}
                    >
                      {deposit.status === "completed" ? "✅ Paiement effectué" : deposit.status === "failed" ? "❌ Paiement échoué" : "⏱️ En attente"}
                    </Badge>
                  </div>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default Deposits;
