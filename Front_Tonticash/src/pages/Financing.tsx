import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Landmark, CheckCircle, XCircle, AlertTriangle, Loader2,
  ChevronRight, RefreshCw, BadgeCheck, Lock, Wallet,
  Calendar, TrendingDown, Clock,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useFinancingStore, type MicroLoan, type LoanRepayment } from "@/hooks/useFinancingStore";

// ─────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────

const fmt = (n: number) => n.toLocaleString("fr-FR") + " FCFA";
const fmtDate = (d: string) =>
  new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

const STATUS_COLORS: Record<string, string> = {
  active:    "bg-emerald-500/10 text-emerald-700 border-emerald-500/30",
  completed: "bg-blue-500/10 text-blue-700 border-blue-500/30",
  defaulted: "bg-red-500/10 text-red-700 border-red-500/30",
  pending:   "bg-amber-500/10 text-amber-700 border-amber-500/30",
  rejected:  "bg-slate-500/10 text-slate-700 border-slate-500/30",
};

const STATUS_LABELS: Record<string, string> = {
  active:    "En cours",
  completed: "Remboursé",
  defaulted: "En défaut",
  pending:   "En attente",
  rejected:  "Refusé",
};

const REPAY_STATUS_COLORS: Record<string, string> = {
  pending: "text-muted-foreground",
  paid:    "text-emerald-600",
  late:    "text-amber-600",
  missed:  "text-red-600",
};

const TIER_COLORS: Record<string, string> = {
  Or:      "#fbbf24",
  Platine: "#a78bfa",
  Diamant: "#60a5fa",
};

// ─────────────────────────────────────────────
// Slider de montant
// ─────────────────────────────────────────────

const AmountSlider = ({
  value, max, onChange,
}: { value: number; max: number; onChange: (v: number) => void }) => {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div className="space-y-2">
      <div className="flex justify-between text-sm">
        <span className="text-muted-foreground">5 000 FCFA</span>
        <span className="font-bold text-primary text-base">{fmt(value)}</span>
        <span className="text-muted-foreground">{fmt(max)}</span>
      </div>
      <input
        type="range"
        min={5000}
        max={max}
        step={1000}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-primary h-2 cursor-pointer"
      />
      <p className="text-xs text-muted-foreground text-center">{pct}% du plafond autorisé</p>
    </div>
  );
};

// ─────────────────────────────────────────────
// Tableau d'amortissement
// ─────────────────────────────────────────────

const SimulationTable = ({
  simulation, onConfirm, onCancel, isApplying,
}: {
  simulation: NonNullable<ReturnType<typeof useFinancingStore>["simulation"] >;
  onConfirm: () => void;
  onCancel: () => void;
  isApplying: boolean;
}) => (
  <motion.div
    initial={{ opacity: 0, y: 10 }}
    animate={{ opacity: 1, y: 0 }}
    className="space-y-4"
  >
    <Card className="border-primary/20 bg-primary/5">
      <CardContent className="p-4 space-y-3">
        <div className="grid grid-cols-3 gap-3 text-center">
          <div>
            <p className="text-xs text-muted-foreground">Mensualité</p>
            <p className="font-black text-lg text-primary">{fmt(simulation.monthly_payment)}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Total à rembourser</p>
            <p className="font-black text-lg">{fmt(simulation.total_to_repay)}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Intérêts</p>
            <p className="font-black text-lg text-amber-600">{fmt(simulation.total_interest)}</p>
          </div>
        </div>

        <div className="border-t pt-3 space-y-2">
          {simulation.schedule.map((s) => (
            <div key={s.installment_number} className="flex justify-between text-sm">
              <span className="text-muted-foreground flex items-center gap-1">
                <Calendar className="h-3 w-3" /> Mois {s.installment_number} — {fmtDate(s.due_date)}
              </span>
              <span className="font-semibold">{fmt(s.amount_due)}</span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>

    <div className="flex gap-3">
      <Button variant="outline" className="flex-1" onClick={onCancel} disabled={isApplying}>
        Modifier
      </Button>
      <Button className="flex-1" onClick={onConfirm} disabled={isApplying}>
        {isApplying ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <CheckCircle className="h-4 w-4 mr-2" />}
        Confirmer la demande
      </Button>
    </div>

    <p className="text-xs text-muted-foreground text-center">
      Les fonds seront crédités immédiatement dans votre portefeuille Zandapay.
    </p>
  </motion.div>
);

// ─────────────────────────────────────────────
// Carte prêt actif
// ─────────────────────────────────────────────

const ActiveLoanCard = ({
  loan, onRepay, isRepaying,
}: { loan: MicroLoan; onRepay: (id: number) => void; isRepaying: boolean }) => {
  const progressPct = loan.total_to_repay > 0
    ? Math.round((loan.amount_repaid / loan.total_to_repay) * 100)
    : 0;
  const tierColor = TIER_COLORS[loan.credit_tier ?? ""] ?? "#1B8F50";
  const nextRepayment = loan.repayments.find((r) => r.status === "pending" || r.status === "late");

  return (
    <Card className="border-2" style={{ borderColor: tierColor + "33" }}>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base flex items-center gap-2">
            <Landmark className="h-5 w-5" style={{ color: tierColor }} />
            Prêt en cours
          </CardTitle>
          <span className={cn("text-xs px-2 py-0.5 rounded-full border font-medium",
            STATUS_COLORS[loan.status])}>
            {STATUS_LABELS[loan.status]}
          </span>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Montants */}
        <div className="grid grid-cols-3 gap-3 text-center">
          <div>
            <p className="text-xs text-muted-foreground">Emprunté</p>
            <p className="font-black text-lg" style={{ color: tierColor }}>{fmt(loan.amount)}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Remboursé</p>
            <p className="font-bold text-emerald-600">{fmt(loan.amount_repaid)}</p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Reste</p>
            <p className="font-bold text-foreground">{fmt(loan.amount_remaining)}</p>
          </div>
        </div>

        {/* Barre de progression */}
        <div className="space-y-1">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>Progression du remboursement</span>
            <span className="font-semibold">{progressPct}%</span>
          </div>
          <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
            <motion.div
              className="h-full rounded-full bg-emerald-500"
              initial={{ width: 0 }}
              animate={{ width: `${progressPct}%` }}
              transition={{ duration: 1.2, ease: "easeOut" }}
            />
          </div>
        </div>

        {/* Prochain remboursement */}
        {nextRepayment && (
          <div className={cn(
            "flex items-center justify-between p-3 rounded-lg border",
            nextRepayment.status === "late"
              ? "border-amber-500/30 bg-amber-500/5"
              : "border-primary/20 bg-primary/5"
          )}>
            <div>
              <p className="text-xs text-muted-foreground flex items-center gap-1">
                {nextRepayment.status === "late"
                  ? <><AlertTriangle className="h-3 w-3 text-amber-500" /> En retard</>
                  : <><Clock className="h-3 w-3" /> Mensualité {nextRepayment.installment_number}/{loan.duration_months}</>
                }
              </p>
              <p className="font-bold text-sm">{fmt(nextRepayment.amount_due)}</p>
              <p className="text-xs text-muted-foreground">Échéance : {fmtDate(nextRepayment.due_date)}</p>
            </div>
            <Button
              size="sm"
              onClick={() => onRepay(nextRepayment.id)}
              disabled={isRepaying}
              className={nextRepayment.status === "late" ? "bg-amber-500 hover:bg-amber-600" : ""}
            >
              {isRepaying ? <Loader2 className="h-4 w-4 animate-spin" /> : "Rembourser"}
            </Button>
          </div>
        )}

        {/* Calendrier complet */}
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Calendrier</p>
          {loan.repayments.map((r) => (
            <div key={r.id} className="flex items-center justify-between text-sm py-1 border-b border-muted last:border-0">
              <span className="text-muted-foreground">Mois {r.installment_number} · {fmtDate(r.due_date)}</span>
              <div className="flex items-center gap-2">
                <span className="font-medium">{fmt(r.amount_due)}</span>
                <span className={cn("text-xs font-semibold", REPAY_STATUS_COLORS[r.status])}>
                  {r.status === "paid" ? "✓ Payé" : r.status === "late" ? "En retard" : "À payer"}
                </span>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
};

// ─────────────────────────────────────────────
// PAGE PRINCIPALE
// ─────────────────────────────────────────────

const Financing = () => {
  const {
    eligibility, activeLoan, simulation, isLoading, isApplying, isRepaying,
    fetchEligibility, fetchActiveLoan, fetchLoans,
    simulate, apply, repay, clearSimulation,
  } = useFinancingStore();

  const [amount, setAmount]         = useState(10_000);
  const [duration, setDuration]     = useState(3);
  const [showSimulation, setShowSimulation] = useState(false);

  useEffect(() => {
    document.title = "Micro-crédit — Zandapay";
    fetchEligibility();
    fetchActiveLoan();
    fetchLoans();
  }, []);

  // Ajuste le montant si le plafond change
  useEffect(() => {
    if (eligibility?.max_amount && amount > eligibility.max_amount) {
      setAmount(eligibility.max_amount);
    }
  }, [eligibility?.max_amount]);

  const handleSimulate = async () => {
    if (!eligibility) return;
    await simulate(amount, duration, eligibility.monthly_rate);
    setShowSimulation(true);
  };

  const handleApply = async () => {
    const ok = await apply(amount, duration);
    if (ok) setShowSimulation(false);
  };

  const handleCancelSimulation = () => {
    clearSimulation();
    setShowSimulation(false);
  };

  const tierColor = TIER_COLORS[eligibility?.credit_tier ?? ""] ?? "#1B8F50";

  return (
    <motion.div
      className="space-y-6 pb-24 px-4 sm:px-8 pt-6 max-w-2xl mx-auto"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
    >
      {/* ── HEADER ── */}
      <div className="space-y-1">
        <h1 className="font-display text-2xl font-black tracking-tighter flex items-center gap-2">
          <Landmark className="h-7 w-7 text-primary" />
          Micro-crédit
        </h1>
        <p className="text-sm text-muted-foreground">
          Empruntez basé sur votre historique d'épargne. Remboursez depuis votre portefeuille.
        </p>
      </div>

      {isLoading && !eligibility && (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      )}

      {/* ── PRÊT EN COURS ── */}
      {activeLoan && (
        <ActiveLoanCard loan={activeLoan} onRepay={repay} isRepaying={isRepaying} />
      )}

      {/* ── ÉLIGIBILITÉ ── */}
      {eligibility && !activeLoan && (
        <>
          {/* Non éligible */}
          {!eligibility.eligible && (
            <Card className="border-amber-500/20 bg-amber-500/5">
              <CardContent className="p-5 space-y-3">
                <div className="flex items-center gap-3">
                  <Lock className="h-8 w-8 text-amber-500 shrink-0" />
                  <div>
                    <p className="font-semibold text-sm">Accès non disponible</p>
                    <ul className="mt-1 space-y-0.5">
                      {eligibility.reasons.map((r, i) => (
                        <li key={i} className="text-xs text-muted-foreground flex items-start gap-1.5">
                          <XCircle className="h-3 w-3 text-red-400 mt-0.5 shrink-0" />
                          {r}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Éligible — Formulaire */}
          {eligibility.eligible && !showSimulation && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="space-y-4"
            >
              {/* Résumé éligibilité */}
              <Card className="border-2" style={{ borderColor: tierColor + "33" }}>
                <CardContent className="p-4">
                  <div className="flex items-center gap-3 mb-4">
                    <BadgeCheck className="h-8 w-8" style={{ color: tierColor }} />
                    <div>
                      <p className="font-bold text-sm">
                        Éligible — Palier{" "}
                        <span style={{ color: tierColor }}>{eligibility.credit_tier}</span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Épargne des 6 derniers mois : {fmt(eligibility.savings_6m)} ·{" "}
                        Plafond : {eligibility.cap_pct}% → {fmt(eligibility.max_amount)}
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-center border-t pt-3">
                    <div>
                      <p className="text-xs text-muted-foreground">Taux mensuel</p>
                      <p className="font-black text-xl" style={{ color: tierColor }}>
                        {eligibility.monthly_rate}%
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Plafond max</p>
                      <p className="font-black text-xl">{fmt(eligibility.max_amount)}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Sélection montant */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <Wallet className="h-4 w-4 text-primary" />
                    Combien voulez-vous emprunter ?
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <AmountSlider
                    value={amount}
                    max={eligibility.max_amount}
                    onChange={setAmount}
                  />

                  {/* Durée */}
                  <div>
                    <p className="text-sm font-medium mb-2">Durée de remboursement</p>
                    <div className="grid grid-cols-3 gap-2">
                      {[1, 2, 3].map((d) => (
                        <button
                          key={d}
                          onClick={() => setDuration(d)}
                          className={cn(
                            "py-2.5 rounded-xl border-2 text-sm font-semibold transition-all",
                            duration === d
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-muted hover:border-primary/50"
                          )}
                        >
                          {d} mois
                        </button>
                      ))}
                    </div>
                  </div>

                  <Button className="w-full" onClick={handleSimulate}>
                    <ChevronRight className="h-4 w-4 mr-1" />
                    Simuler mon prêt
                  </Button>
                </CardContent>
              </Card>
            </motion.div>
          )}

          {/* Simulation */}
          {eligibility.eligible && showSimulation && simulation && (
            <SimulationTable
              simulation={simulation}
              onConfirm={handleApply}
              onCancel={handleCancelSimulation}
              isApplying={isApplying}
            />
          )}
        </>
      )}

      {/* ── HISTORIQUE ── */}
      {useFinancingStore.getState().loans.filter(l => l.status !== "active").length > 0 && (
        <Card className="bg-card/70">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <TrendingDown className="h-4 w-4 text-primary" />
              Historique des prêts
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {useFinancingStore.getState().loans
              .filter(l => l.status !== "active")
              .map(loan => (
                <div
                  key={loan.id}
                  className="flex items-center justify-between py-2 border-b border-muted last:border-0"
                >
                  <div>
                    <p className="font-semibold text-sm">{fmt(loan.amount)}</p>
                    <p className="text-xs text-muted-foreground">
                      {loan.duration_months} mois · {loan.monthly_rate}%/mois
                    </p>
                  </div>
                  <span className={cn(
                    "text-xs px-2 py-0.5 rounded-full border font-medium",
                    STATUS_COLORS[loan.status]
                  )}>
                    {STATUS_LABELS[loan.status]}
                  </span>
                </div>
              ))}
          </CardContent>
        </Card>
      )}

      {/* Note légale */}
      <p className="text-[10px] text-muted-foreground text-center leading-relaxed px-4">
        Les micro-prêts Zandapay sont accordés sous réserve d'un partenariat avec un établissement
        financier agréé BCEAO. Les fonds affichés ici sont à des fins de démonstration.
      </p>
    </motion.div>
  );
};

export default Financing;
