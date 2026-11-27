import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ArrowLeft, Calendar, Plus, AlertCircle, Trash2, Users, Clock, Copy, MessageSquare, Share2, User, Ban, Wallet, RefreshCw, Target, TrendingUp } from "lucide-react";
import { toast } from "sonner";
import { usePlansStore } from "@/hooks/usePlansStore";
import { useTransactionsStore } from "@/hooks/useTransactionsStore";
import { useWalletStore } from "@/hooks/useWalletStore";
import { FrozenPlanBanner } from "@/components/FrozenPlanBanner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const PlanDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { plans, fetchPlans, deletePlan, cancelCotisation, claimPlanFunds } = usePlansStore();
  const { transactions, fetchHistory } = useTransactionsStore();
  const { summary: walletSummary, fetchSummary, fundPlan } = useWalletStore();
  const [isDeleting, setIsDeleting] = useState(false);
  const [isClaiming, setIsClaiming] = useState(false);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [showCancelDialog, setShowCancelDialog] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [showFundForm, setShowFundForm] = useState(false);
  const [fundAmount, setFundAmount] = useState("");
  const [isFunding, setIsFunding] = useState(false);

  useEffect(() => {
    document.title = "Détails du plan — Zandapay";
  }, []);

  useEffect(() => {
    if (plans.length === 0) fetchPlans();
    fetchHistory();
    fetchSummary();

    const payment = searchParams.get("payment");
    if (payment === "success") {
      toast.success("Paiement confirmé ! Votre plan est maintenant actif.");
      fetchPlans();
    }
    if (payment === "failed") {
      toast.error("Le paiement a échoué. Votre plan est toujours en attente.");
    }
    if (payment === "pending") {
      toast.info("Paiement en attente de confirmation...");
    }
  }, []);

  const handleFundPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Math.round(Number(fundAmount));
    if (!amount || amount < 100) { toast.error("Montant minimum : 100 FCFA"); return; }
    if (amount > walletSummary.available_balance) {
      toast.error(`Solde insuffisant. Disponible : ${walletSummary.available_balance.toLocaleString()} FCFA`);
      return;
    }
    setIsFunding(true);
    try {
      const success = await fundPlan({ plan_id: plan!.id, amount });
      if (success) {
        setShowFundForm(false);
        setFundAmount("");
        fetchPlans();
        fetchSummary();
      }
    } finally {
      setIsFunding(false);
    }
  };

  const plan = plans.find(p => p.id === Number(id));

  if (plan && plan.type === 'group') {
    navigate(`/groups/${plan.id}/details`, { replace: true });
    return null;
  }

  if (!plan) {
    return (
      <div className="flex flex-col items-center justify-center h-64 space-y-4">
        <AlertCircle className="h-12 w-12 text-muted-foreground" />
        <p className="text-muted-foreground">Cotisation introuvable</p>
        <Button onClick={() => navigate("/plans")}>Retour aux cotisations</Button>
      </div>
    );
  }

  const handleDelete = async () => {
    setIsDeleting(true);
    const success = await deletePlan(plan.id);
    setIsDeleting(false);
    if (success) navigate("/plans");
  };

  const handleCancel = async () => {
    setIsCancelling(true);
    const success = await cancelCotisation(plan.id);
    setIsCancelling(false);
    if (success) setShowCancelDialog(false);
  };

  const handleClaimFunds = async () => {
    setIsClaiming(true);
    const result = await claimPlanFunds(plan.id);
    setIsClaiming(false);
    if (result) {
      fetchSummary();
      navigate("/wallet");
    }
  };

  const copyInvitationLink = (phone: string) => {
    const baseUrl = window.location.origin;
    const link = `${baseUrl}/register?phone=${phone.replace(/\+/g, "")}`;
    navigator.clipboard.writeText(link);
    toast.success(`Lien copié pour ${phone}`);
  };

  const shareViaWhatsApp = (phone: string, planName: string) => {
    const baseUrl = window.location.origin;
    const link = `${baseUrl}/register?phone=${phone.replace(/\+/g, "")}`;
    const text = `Salut ! Rejoins ma tontine "${planName}" sur Zandapay en t'inscrivant ici : ${link}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
  };

  const shareViaSMS = (phone: string, planName: string) => {
    const baseUrl = window.location.origin;
    const link = `${baseUrl}/register?phone=${phone.replace(/\+/g, "")}`;
    const text = `Rejoins ma tontine "${planName}" sur Zandapay : ${link}`;
    window.location.href = `sms:${phone}?body=${encodeURIComponent(text)}`;
  };

  const planTransactions = transactions.filter(t => t.plan_id === plan.id && t.status === 'completed');
  const progress = (Number(plan.current_amount) / Number(plan.target_amount)) * 100 || 0;
  const canWithdraw = new Date() >= new Date(plan.withdrawal_date);

  const frequencyLabel: Record<string, string> = {
    daily: "Quotidienne",
    weekly: "Hebdomadaire",
    monthly: "Mensuelle",
  };

  const statusLabel: Record<string, string> = {
    active: "Actif",
    pending: "En attente",
    frozen: "Gelé",
    cancelled: "Résilié",
    completed: "Terminé",
    closed: "Clôturé",
  };

  return (
    <div className="space-y-4 animate-fade-in max-w-4x2 mx-auto">

      {/* ── HERO CARD ── */}
      <Card className="overflow-hidden border-0 shadow-2xl">
        <div className="bg-gradient-to-br from-emerald-900 via-emerald-800 to-emerald-700 p-5 sm:p-7 text-white">

          {/* Top row : retour + badge + actions */}
          <div className="flex items-center justify-between mb-5">
            <Button
              variant="ghost" size="sm"
              className="text-white/70 hover:text-white hover:bg-white/10 -ml-2 gap-1.5"
              onClick={() => navigate(-1)}
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="text-sm hidden sm:inline">Retour</span>
            </Button>

            <div className="flex items-center gap-2">
              <Badge className={
                plan.status === "active"
                  ? "bg-emerald-400/20 text-emerald-100 border border-emerald-400/30 hover:bg-emerald-400/20"
                  : plan.status === "frozen"
                  ? "bg-amber-400/20 text-amber-100 border border-amber-400/30 hover:bg-amber-400/20"
                  : plan.status === "cancelled"
                  ? "bg-red-400/20 text-red-100 border border-red-400/30 hover:bg-red-400/20"
                  : "bg-white/10 text-white border border-white/20 hover:bg-white/10"
              }>
                {statusLabel[plan.status] ?? plan.status}
              </Badge>

              {plan.type === "individual" && plan.status === "active" && !canWithdraw && (
                <Button
                  variant="ghost" size="sm"
                  className="h-7 px-2 text-xs text-amber-300 hover:text-amber-200 hover:bg-amber-400/10 border border-amber-400/30"
                  onClick={() => setShowCancelDialog(true)}
                >
                  <Ban className="h-3 w-3 mr-1" />
                  Résilier
                </Button>
              )}

              {plan.can_delete !== false && (
                <Button
                  variant="ghost" size="icon"
                  className="h-8 w-8 text-white/50 hover:text-red-300 hover:bg-red-400/10"
                  onClick={() => setShowDeleteDialog(true)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>

          {/* Nom + objectif */}
          <div className="mb-6">
            <h1 className="text-2xl sm:text-3xl font-bold text-white leading-tight">{plan.name}</h1>
            {plan.objective && (
              <p className="text-emerald-200/80 text-sm mt-1 line-clamp-2">{plan.objective}</p>
            )}
          </div>

          {/* Barre de progression */}
          <div className="space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-emerald-200">Progression</span>
              <span className="text-white font-semibold">{progress.toFixed(0)}%</span>
            </div>
            <div className="h-2.5 bg-white/20 rounded-full overflow-hidden">
              <div
                className="h-full bg-white rounded-full transition-all duration-700 ease-out"
                style={{ width: `${Math.min(progress, 100)}%` }}
              />
            </div>
            <div className="flex items-baseline justify-between">
              <div>
                <span className="text-2xl sm:text-3xl font-bold text-white">
                  {Number(plan.current_amount).toLocaleString("fr-FR")}
                </span>
                <span className="text-emerald-200 text-sm ml-1">FCFA</span>
              </div>
              <div className="text-right">
                <p className="text-emerald-200/60 text-xs">Objectif</p>
                <p className="text-white/90 font-semibold">
                  {Number(plan.target_amount).toLocaleString("fr-FR")} FCFA
                </p>
              </div>
            </div>
          </div>

          {/* Alimentation du plan */}
          {plan.status === "active" && !canWithdraw && (
            <div className="mt-5 pt-5 border-t border-white/20">
              {showFundForm ? (
                <form onSubmit={handleFundPlan} className="space-y-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-emerald-200">Portefeuille disponible</span>
                    <span className="font-semibold text-white">
                      {walletSummary.available_balance.toLocaleString("fr-FR")} FCFA
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <Input
                      type="number"
                      min="100"
                      max={walletSummary.available_balance}
                      placeholder={`Montant (contribution : ${Number(plan.contribution_amount).toLocaleString()} FCFA)`}
                      value={fundAmount}
                      onChange={(e) => setFundAmount(e.target.value)}
                      className="h-10 rounded-xl bg-white/10 border-white/20 text-white placeholder:text-white/40 focus:bg-white/15"
                      required
                    />
                    <Button
                      type="submit"
                      disabled={isFunding || walletSummary.available_balance < 100}
                      className="rounded-xl bg-white text-emerald-800 hover:bg-white/90 px-5 shrink-0 font-semibold"
                    >
                      {isFunding ? "..." : "OK"}
                    </Button>
                    <Button
                      type="button" variant="ghost" size="sm"
                      onClick={() => setShowFundForm(false)}
                      className="rounded-xl text-white/70 hover:text-white hover:bg-white/10"
                    >
                      Annuler
                    </Button>
                  </div>
                  {walletSummary.available_balance < 100 && (
                    <p className="text-xs text-amber-300">
                      Solde insuffisant.{" "}
                      <button type="button" onClick={() => navigate("/wallet")} className="underline font-medium">
                        Recharger le portefeuille
                      </button>
                    </p>
                  )}
                </form>
              ) : (
                <Button
                  onClick={() => setShowFundForm(true)}
                  className="w-full bg-white/15 hover:bg-white/25 text-white border border-white/20 rounded-xl font-medium"
                >
                  <Wallet className="h-4 w-4 mr-2" />
                  Alimenter ce plan
                </Button>
              )}
            </div>
          )}

          {/* Récupérer les fonds */}
          {canWithdraw && Number(plan.current_amount) > 0 && (
            <div className="mt-5 pt-5 border-t border-white/20">
              <Button
                onClick={handleClaimFunds}
                disabled={isClaiming}
                className="w-full bg-white text-emerald-800 hover:bg-white/90 rounded-xl font-semibold shadow-lg"
              >
                <Wallet className="h-4 w-4 mr-2" />
                {isClaiming ? "Récupération..." : "Récupérer dans mon portefeuille"}
              </Button>
            </div>
          )}
        </div>
      </Card>

      {/* ── BANNERS ── */}
      {plan.status === "frozen" && <FrozenPlanBanner plan={plan} />}

      {plan.status === "cancelled" && plan.penalty_end_date && (
        <Card className="border-2 border-red-300 bg-red-50 dark:bg-red-900/10">
          <CardContent className="p-4">
            <div className="flex items-start gap-3">
              <Ban className="h-5 w-5 text-red-500 mt-0.5" />
              <div>
                <h3 className="font-bold text-red-800 dark:text-red-200">Plan résilié</h3>
                <p className="text-sm text-red-700 dark:text-red-300 mt-1">
                  Vos fonds de <strong>{Number(plan.current_amount).toLocaleString("fr-FR")} FCFA</strong> seront
                  disponibles le <strong>{new Date(plan.penalty_end_date).toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" })}</strong>.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ── CARTES INFO ── */}
      <div className="grid gap-3 grid-cols-3">
        {/* Fréquence */}
        <Card className="border border-border/60 shadow-sm hover:shadow-md transition-shadow">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-3">
              <div className="h-8 w-8 rounded-lg bg-emerald-100 dark:bg-emerald-950/50 flex items-center justify-center shrink-0">
                <RefreshCw className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              </div>
              <span className="text-xs text-muted-foreground font-medium">Fréquence</span>
            </div>
            <p className="font-bold text-sm sm:text-base leading-tight">
              {frequencyLabel[plan.frequency] ?? plan.frequency}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              {Number(plan.contribution_amount).toLocaleString("fr-FR")} FCFA
            </p>
          </CardContent>
        </Card>

        {/* Date de début */}
        <Card className="border border-border/60 shadow-sm hover:shadow-md transition-shadow">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-3">
              <div className="h-8 w-8 rounded-lg bg-blue-100 dark:bg-blue-950/50 flex items-center justify-center shrink-0">
                <Calendar className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              </div>
              <span className="text-xs text-muted-foreground font-medium">Début</span>
            </div>
            <p className="font-bold text-sm sm:text-base leading-tight">
              {new Date(plan.start_date).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              {new Date(plan.start_date).toLocaleDateString("fr-FR", { year: "numeric" })}
            </p>
          </CardContent>
        </Card>

        {/* Date de fin */}
        <Card className="border border-border/60 shadow-sm hover:shadow-md transition-shadow">
          <CardContent className="p-4">
            <div className="flex items-center gap-2 mb-3">
              <div className="h-8 w-8 rounded-lg bg-purple-100 dark:bg-purple-950/50 flex items-center justify-center shrink-0">
                <Target className="h-4 w-4 text-purple-600 dark:text-purple-400" />
              </div>
              <span className="text-xs text-muted-foreground font-medium">Fin</span>
            </div>
            <p className="font-bold text-sm sm:text-base leading-tight">
              {new Date(plan.withdrawal_date).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}
            </p>
            <p className="text-xs text-muted-foreground mt-1">
              {new Date(plan.withdrawal_date).toLocaleDateString("fr-FR", { year: "numeric" })}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* ── AVERTISSEMENT RETRAIT ── */}
      {!canWithdraw && (
        <Card className="border-amber-200/60 bg-amber-50/50 dark:bg-amber-950/20 dark:border-amber-800/40">
          <CardContent className="flex items-start gap-3 py-4">
            <Clock className="h-4 w-4 text-amber-500 mt-0.5 shrink-0" />
            <div>
              <p className="font-medium text-amber-900 dark:text-amber-200 text-sm">Retrait non disponible</p>
              <p className="text-xs text-amber-700/80 dark:text-amber-300/80 mt-0.5">
                Les retraits ne sont possibles qu'à partir du{" "}
                {new Date(plan.withdrawal_date).toLocaleDateString("fr-FR")}
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ── CTA AJOUTER UN DÉPÔT ── */}
      {!canWithdraw && plan.status === "active" && (
        <Button
          className="w-full bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl h-12 text-base font-semibold shadow-lg shadow-emerald-500/20"
          onClick={() => navigate("/deposits")}
        >
          <Plus className="mr-2 h-5 w-5" />
          Ajouter un dépôt
        </Button>
      )}

      {/* ── MEMBRES DU GROUPE ── */}
      {plan.type === "group" && plan.members && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Membres du groupe</CardTitle>
                <CardDescription>
                  {plan.members.length} participant{plan.members.length > 1 ? "s" : ""} au total
                </CardDescription>
              </div>
              <Users className="h-5 w-5 text-muted-foreground" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {plan.members.map((member: any) => (
                <div key={member.id} className="flex flex-col gap-3 p-3 border border-border dark:border-slate-800 rounded-lg bg-card/50">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className={`h-8 w-8 rounded-full flex items-center justify-center ${member.status === 'joined' ? 'bg-success/10' : 'bg-warning/10'}`}>
                        {member.status === 'joined' ? (
                          <User className="h-4 w-4 text-success" />
                        ) : (
                          <Clock className="h-4 w-4 text-warning" />
                        )}
                      </div>
                      <div>
                        <p className="text-sm font-medium">{member.phone}</p>
                        <p className="text-xs text-muted-foreground">
                          {{ admin: "Administrateur", creator: "Créateur", owner: "Propriétaire", member: "Membre" }[member.role as string] ?? member.role}
                        </p>
                      </div>
                    </div>
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${member.status === 'joined' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400' : 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400'}`}>
                      {member.status === 'joined' ? 'Inscrit' : 'En attente'}
                    </span>
                  </div>

                  {member.status === 'pending' && (
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" className="flex-1 text-xs h-8 gap-1" onClick={() => copyInvitationLink(member.phone)}>
                        <Copy className="h-3 w-3" /> Copier
                      </Button>
                      <Button variant="outline" size="sm" className="flex-1 text-xs h-8 gap-1 text-green-600 border-green-200 hover:bg-green-50" onClick={() => shareViaWhatsApp(member.phone, plan.name)}>
                        <MessageSquare className="h-3 w-3" /> WhatsApp
                      </Button>
                      <Button variant="outline" size="sm" className="flex-1 text-xs h-8 gap-1" onClick={() => shareViaSMS(member.phone, plan.name)}>
                        <Share2 className="h-3 w-3" /> SMS
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* ── HISTORIQUE (TIMELINE) ── */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base">Historique du plan</CardTitle>
            <span className="text-xs text-muted-foreground bg-muted px-2.5 py-1 rounded-full">
              {planTransactions.length} opération{planTransactions.length !== 1 ? "s" : ""}
            </span>
          </div>
        </CardHeader>
        <CardContent>
          {planTransactions.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <div className="h-14 w-14 rounded-full bg-muted flex items-center justify-center mb-3">
                <TrendingUp className="h-7 w-7 text-muted-foreground/50" />
              </div>
              <p className="text-sm font-medium text-muted-foreground">Aucune opération pour le moment</p>
              <p className="text-xs text-muted-foreground/60 mt-1">Les dépôts confirmés apparaîtront ici</p>
            </div>
          ) : (
            <div className="relative pl-6">
              <div className="absolute left-2 top-1 bottom-1 w-0.5 bg-border rounded-full" />
              <div className="space-y-5">
                {planTransactions.map((tx) => {
                  const isOut = tx.type === 'release' || tx.type === 'withdrawal';
                  return (
                    <div key={tx.id} className="relative flex items-center justify-between">
                      <div className={`absolute -left-4 h-3.5 w-3.5 rounded-full border-2 border-background shadow-sm ${isOut ? 'bg-red-500' : 'bg-emerald-500'}`} />
                      <div>
                        <p className="font-semibold text-sm">{isOut ? 'Retrait effectué' : 'Dépôt effectué'}</p>
                        <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                          <Calendar className="h-3 w-3" />
                          {new Date(tx.created_at).toLocaleDateString("fr-FR")}
                        </p>
                      </div>
                      <span className={`text-base font-bold ${isOut ? 'text-red-500' : 'text-emerald-600 dark:text-emerald-400'}`}>
                        {isOut ? '−' : '+'}{Number(tx.amount).toLocaleString("fr-FR")} FCFA
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* ── DIALOGS ── */}
      <AlertDialog open={showCancelDialog} onOpenChange={setShowCancelDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Résilier cette cotisation ?</AlertDialogTitle>
            <AlertDialogDescription>
              Vos fonds seront débloqués après un délai de pénalité. Vous récupérerez 100% de votre argent, sans pénalité financière.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleCancel}
              disabled={isCancelling}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isCancelling ? "Résiliation..." : "Confirmer la résiliation"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer ce plan ?</AlertDialogTitle>
            <AlertDialogDescription>
              Cette action est irréversible. Toutes les données liées à ce plan seront définitivement supprimées.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={isDeleting}
            >
              {isDeleting ? "Suppression..." : "Supprimer"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default PlanDetails;
