import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Plus, Calendar, Target, Wallet, Gift, ArrowRight,
  Flame, TrendingUp, Star, Clock, Zap,
  PiggyBank, BarChart3, CheckCircle2,
} from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { CreatePlanModal } from "@/components/CreatePlanModal";
import { usePlansStore } from "@/hooks/usePlansStore";

const isPlanMatured = (endDate: string) => new Date(endDate) <= new Date();

const getProgressLabel = (progress: number, status: string) => {
  if (status === 'pending')   return { text: 'En attente',       icon: Clock,       color: 'text-amber-600 bg-amber-50 dark:bg-amber-900/20 border-amber-200' };
  if (status === 'frozen')    return { text: 'Gelé',             icon: Clock,       color: 'text-blue-600 bg-blue-50 dark:bg-blue-900/20 border-blue-200' };
  if (status === 'cancelled') return { text: 'Résilié',          icon: Clock,       color: 'text-slate-500 bg-slate-50 dark:bg-slate-800 border-slate-200' };
  if (status === 'completed') return { text: 'Terminé ✓',        icon: Star,        color: 'text-emerald-700 bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200' };
  if (progress < 25)          return { text: 'En cours',         icon: Zap,         color: 'text-slate-600 bg-slate-50 dark:bg-slate-800 border-slate-200' };
  if (progress < 50)          return { text: 'Bon rythme',       icon: Flame,       color: 'text-amber-600 bg-amber-50 dark:bg-amber-900/20 border-amber-200' };
  if (progress < 75)          return { text: 'Plus de la moitié !', icon: TrendingUp, color: 'text-blue-600 bg-blue-50 dark:bg-blue-900/20 border-blue-200' };
  if (progress < 100)         return { text: 'Presque là !',     icon: Star,        color: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200' };
  return                             { text: 'Accompli !',       icon: Star,        color: 'text-emerald-700 bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200' };
};

const getProgressBarClass = (progress: number) => {
  if (progress >= 75) return '[&>div]:bg-emerald-500';
  if (progress >= 50) return '[&>div]:bg-emerald-400';
  if (progress >= 25) return '[&>div]:bg-amber-400';
  return '[&>div]:bg-slate-400';
};

const getStripColor = (progress: number, status: string) => {
  if (status === 'completed') return 'bg-emerald-500';
  if (status === 'frozen')    return 'bg-blue-400';
  if (status === 'cancelled') return 'bg-slate-300 dark:bg-slate-600';
  if (progress >= 75) return 'bg-emerald-500';
  if (progress >= 50) return 'bg-emerald-400';
  if (progress >= 25) return 'bg-amber-400';
  return 'bg-slate-300 dark:bg-slate-600';
};

const getDaysLabel = (endDate: string) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const end = new Date(endDate);
  end.setHours(0, 0, 0, 0);
  const diff = Math.ceil((end.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diff < 0)   return 'Échéance atteinte';
  if (diff === 0) return "Aujourd'hui !";
  if (diff === 1) return 'Demain';
  if (diff <= 30) return `Dans ${diff} jour${diff > 1 ? 's' : ''}`;
  return new Date(endDate).toLocaleDateString("fr-FR", { day: 'numeric', month: 'short' });
};

const MyPlans = () => {
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const { plans, fetchPlans } = usePlansStore();

  const individualPlans = plans.filter(p => p.type === 'individual' || !p.type);

  useEffect(() => {
    document.title = "Mes plans — Zandapay";
  }, []);

  useEffect(() => {
    fetchPlans();
  }, [fetchPlans]);

  const totalSaved       = individualPlans.reduce((s, p) => s + Number(p.current_amount), 0);
  const activePlans      = individualPlans.filter(p => p.status === 'active').length;
  const completedPlans   = individualPlans.filter(p => p.status === 'completed').length;
  const maturedPlansCount = individualPlans.filter(
    p => p.status === "completed" && isPlanMatured(p.withdrawal_date)
  ).length;

  return (
    <div className="space-y-6 animate-fade-in">

      {/* ── Header ────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold">Mes cotisations</h1>
          <p className="text-muted-foreground">Gérez vos cotisations individuelles</p>
        </div>
        <Button
          onClick={() => setIsCreateModalOpen(true)}
          className="bg-emerald-600 hover:bg-emerald-700 text-white"
        >
          <Plus className="mr-2 h-4 w-4" />
          Créer une cotisation
        </Button>
      </div>

      {/* ── Stat summary ──────────────────────────────────── */}
      {individualPlans.length > 0 && (
        <div className="grid grid-cols-3 gap-3">
          {/* Épargné total */}
          <div className="bg-white dark:bg-[#111111] rounded-2xl border border-border px-4 py-3 flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center shrink-0">
              <PiggyBank className="h-5 w-5 text-emerald-600" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] text-muted-foreground leading-none mb-0.5">Épargné</p>
              <p className="font-bold text-sm truncate">
                {totalSaved.toLocaleString('fr-FR')}
                <span className="text-[10px] font-normal opacity-60 ml-0.5">FCFA</span>
              </p>
            </div>
          </div>

          {/* Plans en cours */}
          <div className="bg-white dark:bg-[#111111] rounded-2xl border border-border px-4 py-3 flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center shrink-0">
              <BarChart3 className="h-5 w-5 text-blue-600" />
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground leading-none mb-0.5">En cours</p>
              <p className="font-bold text-sm">{activePlans} plan{activePlans > 1 ? 's' : ''}</p>
            </div>
          </div>

          {/* Plans terminés */}
          <div className="bg-white dark:bg-[#111111] rounded-2xl border border-border px-4 py-3 flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-violet-100 dark:bg-violet-900/30 flex items-center justify-center shrink-0">
              <CheckCircle2 className="h-5 w-5 text-violet-600" />
            </div>
            <div>
              <p className="text-[11px] text-muted-foreground leading-none mb-0.5">Terminés</p>
              <p className="font-bold text-sm">{completedPlans} plan{completedPlans > 1 ? 's' : ''}</p>
            </div>
          </div>
        </div>
      )}

      {/* ── Alerte fonds disponibles ───────────────────────── */}
      {maturedPlansCount > 0 && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-900/20 dark:border-emerald-800 p-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-full bg-emerald-100 dark:bg-emerald-800 flex items-center justify-center shrink-0">
              <Gift className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div>
              <p className="font-semibold text-emerald-800 dark:text-emerald-200">
                {maturedPlansCount} plan{maturedPlansCount > 1 ? "s" : ""} prêt{maturedPlansCount > 1 ? "s" : ""} à retirer
              </p>
              <p className="text-sm text-emerald-700/70 dark:text-emerald-400">
                Vos fonds vous attendent — retirez-les maintenant !
              </p>
            </div>
          </div>
          <Button asChild size="sm" className="bg-emerald-600 hover:bg-emerald-700 text-white shrink-0">
            <Link to="/withdrawal">
              Retirer <ArrowRight className="ml-1 h-4 w-4" />
            </Link>
          </Button>
        </div>
      )}

      {/* ── Liste des plans ────────────────────────────────── */}
      {individualPlans.length === 0 ? (
        <EmptyState
          icon={Wallet}
          title="Aucune cotisation"
          description="Créez votre premier plan et commencez à épargner, même 500 FCFA par jour font la différence."
          actionLabel="Créer une cotisation"
          onAction={() => setIsCreateModalOpen(true)}
        />
      ) : (
        <div className="grid gap-4 sm:gap-5 md:grid-cols-2 lg:grid-cols-3">
          {individualPlans.map((plan) => {
            const progress = plan.target_amount > 0
              ? Math.min((Number(plan.current_amount) / Number(plan.target_amount)) * 100, 100)
              : 0;
            const isWithdrawable = plan.status === "completed" && isPlanMatured(plan.withdrawal_date);
            const statusInfo  = getProgressLabel(progress, plan.status);
            const StatusIcon  = statusInfo.icon;
            const stripColor  = getStripColor(progress, plan.status);
            const daysLabel   = getDaysLabel(plan.withdrawal_date);

            return (
              <Card
                key={plan.id}
                className={`group overflow-hidden transition-all duration-200 hover:shadow-lg hover:-translate-y-0.5 focus-within:ring-2 focus-within:ring-primary ${
                  isWithdrawable ? "border-emerald-300 ring-1 ring-emerald-200 dark:border-emerald-700" : ""
                }`}
              >
                {/* Bande colorée en haut selon progression */}
                <div className={`h-1.5 w-full ${stripColor} transition-colors duration-500`} />

                <CardHeader className="pb-3 pt-4">
                  <div className="flex items-start justify-between gap-2">
                    <CardTitle className="text-base font-bold leading-tight">{plan.name}</CardTitle>
                    {isWithdrawable ? (
                      <Badge className="bg-emerald-500 text-white animate-pulse shrink-0 text-xs">
                        <Gift className="h-3 w-3 mr-1" />
                        À retirer
                      </Badge>
                    ) : (
                      <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium shrink-0 ${statusInfo.color}`}>
                        <StatusIcon className="h-3 w-3" />
                        {statusInfo.text}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
                    <Calendar className="h-3 w-3" />
                    {plan.frequency === 'daily' ? 'Quotidienne' : plan.frequency === 'weekly' ? 'Hebdomadaire' : 'Mensuelle'}
                  </p>
                </CardHeader>

                <CardContent className="space-y-4">
                  {/* Montant principal */}
                  <div className="flex items-end justify-between">
                    <div>
                      <p className="text-[11px] text-muted-foreground mb-0.5">Épargne actuelle</p>
                      <p className="text-2xl font-black text-foreground tabular-nums leading-none">
                        {Number(plan.current_amount).toLocaleString('fr-FR')}
                        <span className="text-xs font-semibold text-muted-foreground ml-1">FCFA</span>
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] text-muted-foreground mb-0.5">Objectif</p>
                      <p className="text-sm font-semibold text-muted-foreground tabular-nums">
                        {Number(plan.target_amount).toLocaleString('fr-FR')} <span className="text-xs">FCFA</span>
                      </p>
                    </div>
                  </div>

                  {/* Barre de progression avec jalons */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-muted-foreground">Progression</span>
                      <span className={`text-xs font-bold ${
                        progress >= 75 ? 'text-emerald-600' :
                        progress >= 50 ? 'text-blue-600' :
                        progress >= 25 ? 'text-amber-600' :
                        'text-slate-500'
                      }`}>{progress.toFixed(0)}%</span>
                    </div>
                    <div className="relative">
                      <Progress
                        value={progress}
                        className={`h-2.5 ${getProgressBarClass(progress)}`}
                        aria-label={`Progression: ${progress.toFixed(0)}%`}
                      />
                      {[25, 50, 75].map(milestone => (
                        <div
                          key={milestone}
                          className={`absolute top-0 h-2.5 w-px ${
                            progress >= milestone ? 'bg-white/50' : 'bg-slate-300 dark:bg-slate-600'
                          }`}
                          style={{ left: `${milestone}%` }}
                          title={`${milestone}%`}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Compte à rebours */}
                  <div className="flex items-center justify-between text-xs pt-1 border-t border-border">
                    <span className="text-muted-foreground flex items-center gap-1">
                      <Target className="h-3 w-3" />
                      Échéance
                    </span>
                    <span className={`font-medium ${
                      daysLabel === "Aujourd'hui !" ? 'text-emerald-600 font-bold' :
                      daysLabel === 'Demain' ? 'text-amber-600' :
                      'text-foreground'
                    }`}>
                      {daysLabel}
                    </span>
                  </div>

                  {/* Bouton d'action */}
                  {isWithdrawable ? (
                    <Button asChild className="w-full bg-emerald-600 hover:bg-emerald-700 text-white">
                      <Link to={`/withdrawal?planId=${plan.id}`}>
                        <Gift className="mr-2 h-4 w-4" />
                        Retirer mes fonds
                      </Link>
                    </Button>
                  ) : (
                    <Button asChild className="w-full" variant="outline">
                      <Link to={`/plans/${plan.id}`}>Voir les détails</Link>
                    </Button>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <CreatePlanModal
        open={isCreateModalOpen}
        onOpenChange={setIsCreateModalOpen}
      />
    </div>
  );
};

export default MyPlans;
