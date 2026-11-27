import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Plus, Users, PiggyBank, Calendar,
  TrendingUp, CheckCircle,
  Eye, EyeOff, History, RefreshCw, Wallet,
  AlertTriangle, Clock, ArrowRight,
  LayoutGrid, ArrowUpRight, Zap, HelpCircle,
  ChevronRight, X
} from "lucide-react";
import { DashboardCharts } from "@/components/dashboard/DashboardCharts";
import { Button } from "@/components/ui/button";
import { CreatePlanModal } from "@/components/CreatePlanModal";
import { getGreeting } from "@/lib/greetings";
import { useUserStore } from "@/hooks/useUserStore";
import { dashboardApi, type DashboardData } from "@/lib/dashboard";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";

// Compteur animé pour le solde
const AnimatedBalance = ({ value, visible }: { value: number; visible: boolean }) => {
  const ref = useRef<HTMLSpanElement>(null);
  const prevValue = useRef(0);

  useEffect(() => {
    if (!visible) return;
    const el = ref.current;
    if (!el) return;
    const start = prevValue.current;
    const end = value;
    prevValue.current = value;
    const duration = 1200;
    const startTime = performance.now();
    const step = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      el.textContent = Math.round(start + (end - start) * eased).toLocaleString();
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, [value, visible]);

  if (!visible) return <span>••••••</span>;
  return <span ref={ref}>{value.toLocaleString()}</span>;
};

const Dashboard = () => {
  const navigate = useNavigate();
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [showBalance, setShowBalance] = useState(true);
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [lateAlertsDismissed, setLateAlertsDismissed] = useState(false);
  const [kycNudgeDismissed, setKycNudgeDismissed] = useState(false);
  const { user } = useUserStore();

  const userName = user.name || "Utilisateur";
  const greeting = getGreeting();
  const civilityLabel = user.civility === 'm' ? 'M.' : user.civility === 'mme' ? 'Mme' : null;
  const firstName = userName.split(' ')[0];

  useEffect(() => {
    document.title = "Tableau de bord — Zandapay";
  }, []);

  useEffect(() => {
    loadDashboard();
  }, []);

  const loadDashboard = async () => {
    try {
      setIsLoading(true);
      const data = await dashboardApi.getDashboard();
      setDashboardData(data);
    } catch (error) {
      console.error("Erreur chargement dashboard:", error);
      toast.error("Erreur de chargement du tableau de bord");
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-12 pb-24 px-4 sm:px-8 pt-6 max-w-7xl mx-auto animate-pulse">
        {/* Header skeleton */}
        <div className="flex items-center justify-between gap-4 border-b border-border pb-4">
          <div className="space-y-2">
            <div className="h-8 w-48 bg-muted rounded-xl" />
            <div className="h-4 w-32 bg-muted/60 rounded-lg" />
          </div>
          <div className="flex gap-2">
            <div className="h-9 w-9 bg-muted rounded-xl" />
            <div className="h-9 w-9 bg-muted rounded-xl" />
          </div>
        </div>

        {/* Hero card skeleton */}
        <div className="rounded-[3rem] bg-muted h-48 md:h-40" />

        {/* Plans grid skeleton */}
        <div className="space-y-8">
          <div className="flex items-center justify-between px-2">
            <div className="h-7 w-56 bg-muted rounded-xl" />
            <div className="h-7 w-20 bg-muted rounded-full" />
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-[2.5rem] bg-muted h-52" />
            <div className="rounded-[2.5rem] bg-muted h-52" />
          </div>
        </div>

        {/* Bottom hero card skeleton */}
        <div className="rounded-[4rem] bg-muted h-64" />

        {/* Charts skeleton */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="rounded-3xl bg-muted h-64" />
          <div className="rounded-3xl bg-muted h-64" />
          <div className="rounded-3xl bg-muted h-64" />
          <div className="rounded-3xl bg-muted h-64" />
        </div>
      </div>
    );
  }

  const statistics = dashboardData?.statistics || { total_saved: 0, active_plans: 0 };
  const nextContribution = dashboardData?.next_contribution || null;
  const upcomingWithdrawals = dashboardData?.upcoming_withdrawals || [];
  const activePlans = dashboardData?.active_plans || [];
  const lateContributions = dashboardData?.late_contributions || [];

  return (
    <motion.div
      className="space-y-12 pb-24 px-4 sm:px-8 pt-6 max-w-7xl mx-auto"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
    >
      
      {/* ─── HEADER & GREETING ─── */}
      <div className="flex items-center justify-between gap-4 border-b border-border pb-4">
        <div className="space-y-0.5">
          <h1 className="font-display text-2xl md:text-3xl font-black text-foreground tracking-tighter">
            <span className="text-primary">{greeting}</span>
            {', '}
            {civilityLabel ? `${civilityLabel} ${firstName}` : firstName}
          </h1>
          <p className="text-sm text-muted-foreground font-medium">Ravi de vous revoir sur Zandapay</p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="icon"
            onClick={loadDashboard}
            className="h-9 w-9 rounded-xl border-border bg-card/50 hover:border-primary/50 transition-all group shadow-sm"
          >
            <RefreshCw className="h-4 w-4 group-hover:rotate-180 transition-transform duration-500" />
          </Button>
          <Button
            onClick={() => navigate("/faq")}
            variant="outline"
            size="icon"
            className="h-9 w-9 rounded-xl border-border bg-card/50 hover:border-primary/50 transition-all shadow-sm"
            title="Aide"
          >
            <HelpCircle className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* ─── HERO CARD: WEALTH BALANCE ─── */}
      <div className="relative overflow-hidden rounded-[3rem] bg-gradient-wealth p-6 md:p-8 text-white shadow-2xl shadow-primary/20">
        <div className="absolute top-1/2 right-[-10%] transform -translate-y-1/2 opacity-[0.12] pointer-events-none scale-[2.2]">
           <img src="/Logo.png" alt="" className="w-[500px] grayscale invert brightness-0" />
        </div>

        <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-2xl bg-white/10 backdrop-blur-lg flex items-center justify-center border border-white/20 shadow-inner">
                <Wallet className="h-5 w-5" />
              </div>
              <div className="flex flex-col">
                <p className="text-white/60 text-xs font-black uppercase tracking-[0.25em]">Patrimoine Global</p>
                <div className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    <span className="text-emerald-100 text-[10px] font-bold">Actifs Sécurisés</span>
                </div>
              </div>
              <button
                onClick={() => setShowBalance(!showBalance)}
                className="ml-1 p-1.5 hover:bg-white/10 rounded-full transition-colors"
              >
                {showBalance ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>

            <div className="space-y-2">
              <h2 className="text-4xl md:text-5xl font-black tracking-tighter leading-none">
                <AnimatedBalance value={statistics.total_saved} visible={showBalance} />{" "}
                <span className="text-lg md:text-xl opacity-40 font-medium">FCFA</span>
              </h2>
              <div className="flex items-center gap-2 text-emerald-100/90 text-xs font-black bg-emerald-900/40 px-3 py-1.5 rounded-xl w-fit backdrop-blur-md border border-white/10">
                <TrendingUp size={14} className="text-emerald-400" />
                <span>Performance Mensuelle: +12.5%</span>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto mt-2 md:mt-0">
            <Button
              onClick={() => navigate('/deposits')}
              className="bg-white text-primary hover:bg-white/90 rounded-2xl h-12 font-black px-8 shadow-xl text-base flex-1 active:scale-95 transition-all"
            >
              <Plus size={18} className="mr-2 stroke-[3]" /> Déposer
            </Button>
            <Button
              onClick={() => navigate('/withdrawal')}
              variant="outline"
              className="bg-white/5 border-white/10 text-white hover:bg-white/10 rounded-2xl h-12 font-black px-8 backdrop-blur-xl text-base flex-1 active:scale-95 transition-all"
            >
              Retirer <ArrowUpRight size={18} className="ml-2 stroke-[3]" />
            </Button>
          </div>
        </div>
      </div>

      {/* ─── LATE ALERTS (Full Width) ─── */}
      {lateContributions.length > 0 && !lateAlertsDismissed && (
        <div className="space-y-2">
          <div className="group cursor-pointer" onClick={() => navigate("/deposits")}>
            <div className="bg-red-500/10 border border-red-500/20 rounded-[3rem] p-8 flex items-center justify-between hover:bg-red-500/15 shadow-xl transition-all">
              <div className="flex items-center gap-8">
                <div className="h-16 w-16 rounded-[1.5rem] bg-red-500 text-white flex items-center justify-center shadow-2xl shadow-red-500/50">
                  <AlertTriangle size={32} />
                </div>
                <div>
                  <h3 className="text-2xl font-black text-red-500">Urgence : {lateContributions.length} Retard{lateContributions.length > 1 ? 's' : ''}</h3>
                  <p className="text-red-500/70 font-bold uppercase tracking-widest text-xs mt-1">Vos cotisations n'attendent pas. Agissez maintenant.</p>
                </div>
              </div>
              <div className="h-14 w-14 rounded-full border-2 border-red-500/20 flex items-center justify-center group-hover:bg-red-500 transition-all">
                <ArrowRight className="text-red-500 group-hover:text-white transform group-hover:translate-x-1" />
              </div>
            </div>
          </div>
          <div className="flex justify-end pr-2">
            <button
              onClick={() => {
                setLateAlertsDismissed(true);
                dashboardApi.dismissAllAlerts().catch(console.error);
              }}
              className="flex items-center gap-1.5 text-xs text-red-400/60 hover:text-red-400 transition-colors px-3 py-1"
            >
              <X size={12} />
              Masquer l'alerte
            </button>
          </div>
        </div>
      )}

      {/* ─── KYC NUDGE ─── */}
      {user.kyc_status !== 'approved' && !kycNudgeDismissed && (
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 rounded-2xl border border-amber-200 dark:border-amber-800/50 bg-amber-50 dark:bg-amber-950/30">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-8 w-8 rounded-xl bg-amber-100 dark:bg-amber-900/40 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
              {(user.kyc_status === 'pending' || user.kyc_status === 'in_review')
                ? <Clock size={16} />
                : <AlertTriangle size={16} />}
            </div>
            <p className="text-sm font-semibold text-amber-800 dark:text-amber-300">
              {(user.kyc_status === 'pending' || user.kyc_status === 'in_review')
                ? 'Vérification en cours — vous serez notifié dès que votre dossier sera traité.'
                : 'Vérifiez votre identité pour débloquer vos retraits.'}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => navigate('/profile')}
              className="text-xs font-bold text-amber-700 dark:text-amber-400 hover:text-amber-900 dark:hover:text-amber-200 underline underline-offset-2 transition-colors"
            >
              {(user.kyc_status === 'pending' || user.kyc_status === 'in_review') ? 'Suivre' : 'Vérifier →'}
            </button>
            <button
              onClick={() => setKycNudgeDismissed(true)}
              className="p-1 rounded-full hover:bg-amber-100 dark:hover:bg-amber-900/40 text-amber-500 dark:text-amber-600 transition-colors"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* ─── ROW: PLANS & NEXT STEP (As per user drawing) ─── */}
      <div className="space-y-8">
        <div className="flex items-center justify-between px-2">
            <h3 className="text-2xl font-black flex items-center gap-4">
              <LayoutGrid size={28} className="text-primary" />
              Vos Stratégies d'Épargne
            </h3>
            <Link to="/plans" className="text-[10px] font-black pointer-events-auto bg-secondary/50 hover:bg-primary hover:text-white px-4 py-2 rounded-full uppercase tracking-widest transition-all">
              Gérer Tout
            </Link>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
            {/* LEFT: MAIN ACTIVE PLAN CARD */}
            <div className="flex flex-col">
                {activePlans.length > 0 ? (
                    <motion.div whileHover={{ y: -4 }} transition={{ type: "spring", stiffness: 300, damping: 20 }}>
                    <Link
                        to={activePlans[0].type === 'group' ? `/groups/${activePlans[0].id}/details` : `/plans/${activePlans[0].id}`}
                        className="group relative bg-card border border-border rounded-[2.5rem] p-4 transition-all duration-300 hover:border-primary/40 hover:shadow-xl flex-1 block"
                    >
                        <div className="flex justify-between items-start mb-5">
                            <div className={cn(
                                "h-10 w-10 rounded-xl flex items-center justify-center shadow-sm border border-border/50",
                                activePlans[0].type === 'group' ? "bg-purple-100 text-purple-600" : "bg-primary/10 text-primary"
                            )}>
                                {activePlans[0].type === 'group' ? <Users size={18} /> : <PiggyBank size={18} />}
                            </div>
                            <span className={cn(
                                "text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-[0.2em]",
                                activePlans[0].type === 'group' ? "bg-purple-100 text-purple-700" : "bg-primary/10 text-primary"
                            )}>
                                {activePlans[0].type === 'group' ? 'Tontine' : 'Libre'}
                            </span>
                        </div>

                        <div className="space-y-4">
                            <div>
                                <h4 className="text-xl font-black group-hover:text-primary transition-colors tracking-tight leading-tight mb-1">
                                    {activePlans[0].name}
                                </h4>
                                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-widest opacity-50">
                                    {activePlans[0].target_amount ? `Cible : ${activePlans[0].target_amount.toLocaleString()} F` : 'Accumulation Directe'}
                                </p>
                            </div>

                            <div className="space-y-3 pt-4 border-t border-border/50">
                                <div className="flex justify-between items-baseline">
                                    <p className="text-2xl font-black tracking-tight">{activePlans[0].current_amount.toLocaleString()} <span className="text-sm text-muted-foreground">F</span></p>
                                    <p className="text-xs font-black text-primary bg-primary/5 px-2.5 py-1 rounded-full">{Math.round(activePlans[0].progress_percentage)}%</p>
                                </div>
                                <div className="h-2 w-full bg-secondary rounded-full overflow-hidden">
                                    <motion.div
                                        className={cn("h-full rounded-full", activePlans[0].type === 'group' ? "bg-purple-500" : "bg-primary")}
                                        initial={{ width: 0 }}
                                        animate={{ width: `${Math.min(100, activePlans[0].progress_percentage)}%` }}
                                        transition={{ duration: 1.4, type: "spring", stiffness: 60, damping: 18 }}
                                    />
                                </div>
                            </div>
                        </div>
                    </Link>
                    </motion.div>
                ) : (
                    <button onClick={() => setIsCreateModalOpen(true)} className="flex-1 border-2 border-dashed border-border rounded-[2.5rem] py-8 bg-secondary/5 hover:border-primary/50 transition-all flex flex-col items-center justify-center group">
                        <Plus size={36} className="text-primary mb-3 group-hover:scale-110 transition-transform" />
                        <h4 className="text-base font-black">Nouveau Plan</h4>
                    </button>
                )}
            </div>

            {/* RIGHT: NEXT STEP CARD */}
            <div className="bg-card border border-border rounded-[2.5rem] p-4 flex flex-col shadow-sm relative overflow-hidden group">
                <div className="absolute top-0 right-0 p-8 opacity-5 rotate-12 scale-125 group-hover:rotate-45 transition-all duration-1000">
                    <Zap size={80} className="text-primary fill-primary" />
                </div>

                <h3 className="text-base font-black flex items-center gap-3 mb-5 relative z-10">
                    <div className="h-8 w-8 rounded-xl bg-primary/10 text-primary flex items-center justify-center border border-primary/20">
                        <Clock size={16} />
                    </div>
                    Prochaine Étape
                </h3>

                {nextContribution ? (
                    <div className="flex-1 flex flex-col relative z-10">
                        <div className="space-y-3 flex-1">
                            <div className="flex items-center gap-2">
                                <span className="h-2 w-2 rounded-full bg-primary animate-pulse" />
                                <p className="text-xs font-black text-primary uppercase tracking-[0.3em]">
                                    {nextContribution.is_today ? "⚡ AUJOURD'HUI" : nextContribution.expected_date_formatted}
                                </p>
                            </div>

                            <h4 className="text-2xl font-black leading-tight tracking-tight">{nextContribution.plan_name}</h4>
                            <p className="text-2xl font-black text-foreground/40 tracking-tight">{nextContribution.amount.toLocaleString()} <span className="text-base">F</span></p>
                        </div>

                        <div className="pt-5">
                            <Button
                                onClick={() => navigate(`/plans/${nextContribution.plan_id}`)}
                                size="lg"
                                className="w-full rounded-xl h-12 bg-primary text-white hover:bg-primary/90 font-black shadow-md active:scale-[0.98] transition-all text-base"
                            >
                                Épargner <ArrowRight size={18} className="ml-2 stroke-[3]" />
                            </Button>
                        </div>
                    </div>
                ) : (
                    <div className="py-10 text-center flex-1 flex flex-col justify-center items-center relative z-10 opacity-30">
                        <div className="h-16 w-16 bg-secondary rounded-2xl flex items-center justify-center mb-4">
                            <Calendar size={32} />
                        </div>
                        <p className="font-black uppercase text-xs tracking-widest text-balance leading-relaxed">Planning Libéré.<br/>Aucun engagement immédiat détecté.</p>
                    </div>
                )}
            </div>
        </div>
      </div>

      {/* ─── BOTTOM HERO CARD: RELEASED FUNDS (Full Width) ─── */}
      <div className="relative overflow-hidden rounded-[4rem] bg-gradient-to-br from-slate-100 via-emerald-50 to-slate-200 dark:from-gray-950 dark:via-emerald-950/60 dark:to-gray-900 text-slate-900 dark:text-white shadow-2xl shadow-emerald-900/10 dark:shadow-emerald-900/20 p-8 md:p-10">
         <div className="absolute top-1/2 right-0 transform -translate-y-1/2 translate-x-1/4 opacity-5 dark:opacity-10 pointer-events-none scale-[2]">
            <TrendingUp size={400} className="text-primary" />
         </div>

         <div className="relative z-10">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 border-b border-slate-200 dark:border-white/10 pb-6 mb-6">
                <div className="flex items-center gap-4">
                    <div className="h-12 w-12 rounded-2xl bg-primary text-white flex items-center justify-center shadow-xl shadow-primary/20">
                        <History size={24} />
                    </div>
                    <div>
                        <h3 className="text-xl font-black tracking-tight leading-none mb-1">Fonds Disponibles</h3>
                        <p className="text-slate-500 dark:text-slate-400 font-bold uppercase text-xs tracking-[0.25em]">Retirez vos actifs débloqués instantanément</p>
                    </div>
                </div>
                <Button
                    variant="link"
                    onClick={() => navigate('/history')}
                    className="text-primary font-black uppercase text-xs tracking-widest p-0 h-auto hover:text-emerald-700 dark:hover:text-emerald-300 transition-colors"
                >
                    Consulter l'historique <ChevronRight size={16} className="ml-2" />
                </Button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {upcomingWithdrawals.length > 0 ? (
                    upcomingWithdrawals.slice(0, 3).map((w, i) => (
                        <div
                            key={i}
                            onClick={() => w.is_unlocked && navigate(`/withdrawal?planId=${w.plan_id}`)}
                            className={cn(
                                "group relative overflow-hidden rounded-2xl p-5 transition-all duration-300 flex flex-col justify-between gap-4",
                                w.is_unlocked
                                    ? "cursor-pointer bg-gradient-to-br from-emerald-100 via-emerald-50 to-white dark:from-primary/20 dark:via-primary/10 dark:to-emerald-900/20 border border-emerald-300 dark:border-primary/40 hover:border-emerald-500 dark:hover:border-primary/70 hover:shadow-lg hover:shadow-primary/20 hover:-translate-y-0.5"
                                    : "bg-white/60 dark:bg-white/[0.03] border border-slate-200 dark:border-white/8 cursor-default"
                            )}
                        >
                            {/* Ambient glow unlocked */}
                            {w.is_unlocked && (
                                <div className="absolute -top-6 -right-6 w-28 h-28 bg-primary/10 dark:bg-primary/20 rounded-full blur-2xl pointer-events-none" />
                            )}

                            {/* Top row */}
                            <div className="flex justify-between items-start relative z-10">
                                <div className={cn(
                                    "h-9 w-9 rounded-xl flex items-center justify-center transition-all duration-300",
                                    w.is_unlocked
                                        ? "bg-primary text-white shadow-md shadow-primary/50 group-hover:scale-110 group-hover:shadow-primary/70"
                                        : "bg-slate-200 dark:bg-white/10 text-slate-400 dark:text-white/25"
                                )}>
                                    {w.is_unlocked ? <CheckCircle size={17} /> : <Clock size={17} />}
                                </div>
                                {w.is_unlocked ? (
                                    <span className="flex items-center gap-1.5 text-[9px] font-black bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 px-2.5 py-1 rounded-full uppercase tracking-[0.15em] border border-emerald-300 dark:border-emerald-500/25">
                                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400 animate-pulse" />
                                        Libéré
                                    </span>
                                ) : (
                                    <span className="text-[9px] font-black text-slate-400 dark:text-white/20 uppercase tracking-widest">
                                        {w.days_until}j
                                    </span>
                                )}
                            </div>

                            {/* Content */}
                            <div className="relative z-10 space-y-2">
                                <p className="text-xs font-semibold text-slate-500 dark:text-white/40 uppercase tracking-[0.2em] truncate">{w.plan_name}</p>
                                <p className="text-2xl font-black tracking-tighter leading-none text-slate-900 dark:text-white">
                                    {w.amount_available.toLocaleString()}
                                    <span className="text-xs font-bold text-slate-400 dark:text-white/30 ml-1">FCFA</span>
                                </p>
                            </div>

                            {/* Bottom */}
                            <div className="relative z-10">
                                {w.is_unlocked ? (
                                    <div className="flex items-center justify-between bg-emerald-100 dark:bg-primary/20 rounded-xl px-3 py-2 border border-emerald-200 dark:border-primary/20 group-hover:bg-emerald-200 dark:group-hover:bg-primary/30 transition-colors">
                                        <span className="text-[10px] font-black text-primary uppercase tracking-widest">Retirer maintenant</span>
                                        <ArrowRight size={13} className="text-primary stroke-[3] group-hover:translate-x-0.5 transition-transform" />
                                    </div>
                                ) : (
                                    <div className="space-y-1.5">
                                        <div className="flex justify-between text-[9px] font-black text-slate-400 dark:text-white/20 uppercase tracking-widest">
                                            <span>Disponible dans</span>
                                            <span>{w.days_until} jours</span>
                                        </div>
                                        <div className="h-1 bg-slate-200 dark:bg-white/5 rounded-full overflow-hidden">
                                            <div
                                                className="h-full bg-gradient-to-r from-primary/50 dark:from-primary/30 to-primary/20 dark:to-primary/10 rounded-full"
                                                style={{ width: `${Math.max(4, 100 - Math.min(100, (w.days_until / 365) * 100))}%` }}
                                            />
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    ))
                ) : (
                    <div className="col-span-3 py-10 text-center text-slate-500 dark:text-slate-600 border border-dashed border-slate-300 dark:border-white/8 rounded-2xl bg-white/40 dark:bg-white/[0.015]">
                        <Zap size={32} className="mx-auto mb-3 opacity-20 dark:opacity-5" />
                        <p className="font-black uppercase text-xs tracking-[0.3em] leading-loose">Croissance en cours.<br/>Vos fonds se préparent.</p>
                    </div>
                )}
            </div>
         </div>
      </div>

      {/* ─── CHARTS SECTION ─── */}
      <DashboardCharts activePlans={activePlans} />

      <CreatePlanModal
        open={isCreateModalOpen}
        onOpenChange={setIsCreateModalOpen}
      />
    </motion.div>
  );
};

export default Dashboard;
