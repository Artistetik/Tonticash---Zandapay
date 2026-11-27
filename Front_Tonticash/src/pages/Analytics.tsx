import { useEffect } from "react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Cell, LineChart, Line, ReferenceLine,
} from "recharts";
import {
  TrendingUp, TrendingDown, CheckCircle, Clock, AlertTriangle,
  Zap, Target, Users, Award, Flame, Gem, Minus,
  ArrowUpRight, ArrowDownRight, Lock, Unlock,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useAnalyticsStore, type CreditTierLabel, type AnalyticsBadge } from "@/hooks/useAnalyticsStore";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";

// ─────────────────────────────────────────────
// Constantes
// ─────────────────────────────────────────────

const SCORE_COLORS: Record<string, string> = {
  success: "#22c55e",
  info:    "#3b82f6",
  warning: "#f59e0b",
  error:   "#ef4444",
};

const BADGE_VARIANTS: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  Excellent:     "default",
  Bon:           "secondary",
  Moyen:         "outline",
  "À améliorer": "destructive",
};

const TIER_ORDER: CreditTierLabel[] = ["Bronze", "Argent", "Or", "Platine", "Diamant"];

// ─────────────────────────────────────────────
// Arc Gauge SVG — jauge demi-cercle 0-850
// ─────────────────────────────────────────────

interface ArcGaugeProps {
  score: number;
  maxScore?: number;
  color: string;
  size?: number;
}

const ArcGauge = ({ score, maxScore = 850, color, size = 220 }: ArcGaugeProps) => {
  const cx      = size / 2;
  const cy      = size * 0.5;
  const r       = size * 0.42;
  const sw      = Math.round(size * 0.065); // stroke width
  const arcLen  = Math.PI * r;
  const progress = Math.min(1, Math.max(0, score / maxScore));
  const needleR = r - sw / 2 - 8;
  const svgH    = cy + sw / 2 + 18;

  // Needle rotation: -90° (left) → +90° (right)
  const needleAngle = progress * 180 - 90;

  // Arc path: counterclockwise sweep (0 0 0) → goes through the TOP
  const arcPath = `M ${cx - r} ${cy} A ${r} ${r} 0 0 0 ${cx + r} ${cy}`;

  return (
    <svg
      viewBox={`0 0 ${size} ${svgH}`}
      style={{ width: "100%", maxWidth: size, height: "auto" }}
      aria-label={`Score crédit : ${score} sur ${maxScore}`}
    >
      {/* Track de fond */}
      <path
        d={arcPath}
        fill="none"
        stroke="hsl(var(--muted))"
        strokeWidth={sw}
        strokeLinecap="round"
      />

      {/* Arc coloré — remplit de gauche à droite */}
      <motion.path
        d={arcPath}
        fill="none"
        stroke={color}
        strokeWidth={sw}
        strokeLinecap="round"
        strokeDasharray={arcLen}
        style={{ filter: `drop-shadow(0 0 6px ${color}55)` }}
        initial={{ strokeDashoffset: arcLen }}
        animate={{ strokeDashoffset: arcLen * (1 - progress) }}
        transition={{ duration: 1.6, ease: [0.25, 0.46, 0.45, 0.94] }}
      />

      {/* Aiguille — pivote autour de (cx, cy) */}
      <g transform={`translate(${cx}, ${cy})`}>
        <motion.line
          x1={0} y1={0}
          x2={0} y2={-needleR}
          stroke={color}
          strokeWidth={3.5}
          strokeLinecap="round"
          style={{ filter: `drop-shadow(0 0 4px ${color}90)` }}
          initial={{ rotate: -90 }}
          animate={{ rotate: needleAngle }}
          transition={{ type: "spring", damping: 26, stiffness: 90, delay: 0.2 }}
        />
      </g>

      {/* Pivot */}
      <circle cx={cx} cy={cy} r={8} fill={color} style={{ filter: `drop-shadow(0 0 4px ${color}70)` }} />
      <circle cx={cx} cy={cy} r={4.5} fill="hsl(var(--card))" />

      {/* Labels 0 et 850 */}
      <text
        x={cx - r + 2} y={cy + sw / 2 + 13}
        fontSize={9} fill="hsl(var(--muted-foreground))"
        textAnchor="middle" fontWeight="600"
      >0</text>
      <text
        x={cx + r - 2} y={cy + sw / 2 + 13}
        fontSize={9} fill="hsl(var(--muted-foreground))"
        textAnchor="middle" fontWeight="600"
      >{maxScore}</text>
    </svg>
  );
};

// ─────────────────────────────────────────────
// Score circulaire SVG (score comportemental 0-100)
// ─────────────────────────────────────────────

interface CircularScoreProps {
  score: number;
  color: string;
  size?: number;
  strokeWidth?: number;
  label?: string;
}

const CircularScore = ({ score, color, size = 110, strokeWidth = 9, label }: CircularScoreProps) => {
  const radius        = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset        = circumference - (score / 100) * circumference;

  return (
    <div className="flex flex-col items-center gap-1">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
          <circle
            cx={size / 2} cy={size / 2} r={radius}
            fill="none" stroke="hsl(var(--muted))" strokeWidth={strokeWidth}
          />
          <motion.circle
            cx={size / 2} cy={size / 2} r={radius}
            fill="none" stroke={color} strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeLinecap="round"
            style={{ filter: `drop-shadow(0 0 5px ${color}50)` }}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: offset }}
            transition={{ duration: 1.3, ease: "easeOut" }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-black">{score}</span>
          <span className="text-[10px] text-muted-foreground font-medium">/ 100</span>
        </div>
      </div>
      {label && (
        <span className="text-xs text-muted-foreground font-medium text-center leading-tight">
          {label}
        </span>
      )}
    </div>
  );
};

// ─────────────────────────────────────────────
// Barre de progression animée
// ─────────────────────────────────────────────

const ScoreBar = ({
  label, value, color, icon: Icon,
}: { label: string; value: number; color: string; icon: React.ElementType }) => (
  <div className="space-y-1.5">
    <div className="flex items-center justify-between text-sm">
      <div className="flex items-center gap-2 text-muted-foreground">
        <Icon className="h-4 w-4" />
        <span>{label}</span>
      </div>
      <span className="font-bold" style={{ color }}>{value}%</span>
    </div>
    <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
      <motion.div
        className="h-full rounded-full"
        style={{ backgroundColor: color }}
        initial={{ width: 0 }}
        animate={{ width: `${value}%` }}
        transition={{ duration: 1, type: "spring", stiffness: 80, damping: 20 }}
      />
    </div>
  </div>
);

// ─────────────────────────────────────────────
// Indicateur de tendance
// ─────────────────────────────────────────────

const TrendBadge = ({ trend }: { trend: number }) => {
  if (trend === 0) return (
    <span className="flex items-center gap-1 text-xs text-muted-foreground font-medium">
      <Minus className="h-3 w-3" /> Stable
    </span>
  );
  const positive = trend > 0;
  return (
    <span className={cn(
      "flex items-center gap-1 text-xs font-semibold",
      positive ? "text-green-500" : "text-red-500"
    )}>
      {positive
        ? <ArrowUpRight className="h-3 w-3" />
        : <ArrowDownRight className="h-3 w-3" />}
      {positive ? "+" : ""}{trend} ce mois
    </span>
  );
};

// ─────────────────────────────────────────────
// Card Credit Score 0-850 — avec jauge arc
// ─────────────────────────────────────────────

const TIER_BG: Record<CreditTierLabel, string> = {
  Bronze:  "from-amber-900/20 to-amber-800/10",
  Argent:  "from-slate-400/20 to-slate-300/10",
  Or:      "from-yellow-500/20 to-yellow-400/10",
  Platine: "from-violet-500/20 to-violet-400/10",
  Diamant: "from-blue-500/20 to-cyan-400/10",
};

const CreditScoreCard = ({
  creditScore,
  creditTier,
  tierColor,
  tierMin,
  tierMax,
  nextTier,
  trend,
}: {
  creditScore: number;
  creditTier: CreditTierLabel;
  tierColor: string;
  tierMin: number;
  tierMax: number;
  nextTier: { label: string; min: number } | null;
  trend: number;
}) => {
  const progressInTier = Math.round(((creditScore - tierMin) / (tierMax - tierMin)) * 100);
  const pointsToNext   = nextTier ? nextTier.min - creditScore : 0;

  return (
    <Card className={cn(
      "overflow-hidden border-2 backdrop-blur-sm",
      `bg-gradient-to-br ${TIER_BG[creditTier]}`
    )}>
      <CardContent className="p-5">
        {/* Header */}
        <div className="flex items-center justify-between mb-1">
          <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider">
            Zandapay Credit Score
          </p>
          <motion.div
            className="h-8 w-8 rounded-lg flex items-center justify-center"
            style={{ backgroundColor: tierColor + "22", border: `1.5px solid ${tierColor}44` }}
            whileHover={{ scale: 1.15 }}
            transition={{ type: "spring", stiffness: 400, damping: 17 }}
          >
            <Gem className="h-4 w-4" style={{ color: tierColor }} />
          </motion.div>
        </div>

        {/* Jauge arc */}
        <div className="flex flex-col items-center">
          <ArcGauge score={creditScore} color={tierColor} size={220} />

          {/* Score + palier en dessous de la jauge */}
          <div className="-mt-1 text-center">
            <motion.span
              className="text-5xl font-black tracking-tighter"
              style={{ color: tierColor }}
              initial={{ opacity: 0, scale: 0.7 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.6, duration: 0.4, type: "spring", stiffness: 200 }}
            >
              {creditScore}
            </motion.span>
            <span className="text-sm text-muted-foreground ml-1.5">/ 850</span>
          </div>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-sm font-bold" style={{ color: tierColor }}>{creditTier}</span>
            <TrendBadge trend={trend} />
          </div>
        </div>

        {/* Progression dans le palier */}
        <div className="space-y-1.5 mt-4 mb-2">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>{tierMin}</span>
            <span className="font-medium" style={{ color: tierColor }}>
              {progressInTier}% du palier {creditTier}
            </span>
            <span>{tierMax}</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
            <motion.div
              className="h-full rounded-full"
              style={{ backgroundColor: tierColor }}
              initial={{ width: 0 }}
              animate={{ width: `${progressInTier}%` }}
              transition={{ duration: 1.2, ease: "easeOut", delay: 0.5 }}
            />
          </div>
        </div>

        {/* Paliers */}
        <div className="flex justify-between mt-2">
          {TIER_ORDER.map((tier) => (
            <div key={tier} className="flex flex-col items-center gap-0.5">
              <div
                className={cn(
                  "h-1.5 w-8 rounded-full",
                  tier === creditTier ? "opacity-100" : "opacity-25"
                )}
                style={{ backgroundColor: tier === creditTier ? tierColor : "#888" }}
              />
              <span
                className={cn(
                  "text-[9px] font-medium",
                  tier === creditTier ? "font-bold" : "text-muted-foreground"
                )}
                style={tier === creditTier ? { color: tierColor } : {}}
              >
                {tier}
              </span>
            </div>
          ))}
        </div>

        {/* Message prochain palier */}
        {nextTier && (
          <p className="text-xs text-muted-foreground mt-3 text-center">
            <span className="font-semibold" style={{ color: tierColor }}>
              {pointsToNext} points
            </span>{" "}
            pour atteindre le palier{" "}
            <span className="font-semibold">{nextTier.label}</span>
          </p>
        )}
        {!nextTier && (
          <p className="text-xs text-center mt-3 font-semibold" style={{ color: tierColor }}>
            Palier maximum atteint — score exemplaire !
          </p>
        )}
      </CardContent>
    </Card>
  );
};

// ─────────────────────────────────────────────
// Badges de gamification — avec effet hover 3D
// ─────────────────────────────────────────────

const BADGE_COLORS: Record<string, string> = {
  first_plan:       "#1B8F50",
  plan_complete:    "#22c55e",
  streak_7:         "#f59e0b",
  streak_30:        "#ef4444",
  diversified:      "#3b82f6",
  excellent_score:  "#8b5cf6",
  tontine_reliable: "#06b6d4",
  diamond:          "#60a5fa",
};

const BadgeCard = ({ badge }: { badge: AnalyticsBadge }) => {
  const color = BADGE_COLORS[badge.id] ?? "#888";
  return (
    <motion.div
      className={cn(
        "flex flex-col items-center gap-1.5 p-3 rounded-xl border text-center cursor-default select-none",
        badge.earned
          ? "border-2 bg-card"
          : "border-dashed opacity-40 grayscale"
      )}
      style={badge.earned ? {
        borderColor: color + "50",
        boxShadow: `0 4px 14px ${color}18, 0 1px 4px ${color}10`,
      } : {}}
      whileHover={badge.earned ? { scale: 1.1, y: -3 } : {}}
      transition={{ type: "spring", stiffness: 400, damping: 17 }}
    >
      <motion.div
        className="h-10 w-10 rounded-full flex items-center justify-center text-xl"
        style={{
          backgroundColor: badge.earned ? color + "20" : "#88888820",
          boxShadow: badge.earned
            ? `0 2px 10px ${color}40, inset 0 1px 1px rgba(255,255,255,0.15)`
            : "none",
        }}
        whileHover={badge.earned ? { rotate: [0, -8, 8, -4, 4, 0] } : {}}
        transition={{ duration: 0.5 }}
      >
        {badge.icon}
      </motion.div>
      <span className="text-[10px] font-bold leading-tight" style={badge.earned ? { color } : {}}>
        {badge.label}
      </span>
      <span className="text-[9px] text-muted-foreground leading-tight">{badge.description}</span>
    </motion.div>
  );
};

// ─────────────────────────────────────────────
// Tooltips graphiques
// ─────────────────────────────────────────────

const MonthTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border bg-card/95 backdrop-blur-sm px-3 py-2 shadow-md text-sm">
      <p className="font-semibold text-foreground">{label}</p>
      <p className="text-primary font-bold">
        {new Intl.NumberFormat("fr-FR").format(payload[0].value)} FCFA
      </p>
    </div>
  );
};

const ScoreTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length || payload[0].value === null) return null;
  return (
    <div className="rounded-lg border bg-card/95 backdrop-blur-sm px-3 py-2 shadow-md text-sm">
      <p className="font-semibold text-foreground">{label}</p>
      <p className="font-bold" style={{ color: "#1B8F50" }}>
        {payload[0].value}% de ponctualité
      </p>
    </div>
  );
};

// ─────────────────────────────────────────────
// Carte Micro-Crédit Débloqué / En cours
// ─────────────────────────────────────────────

const MicroCreditCard = ({
  unlocked,
  creditScore,
  updatedAt,
}: {
  unlocked: boolean;
  creditScore: number;
  updatedAt: string | null;
}) => {
  const pointsNeeded = Math.max(0, 600 - creditScore);
  const updatedLabel = updatedAt
    ? new Date(updatedAt).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })
    : null;

  if (unlocked) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5, type: "spring", stiffness: 200 }}
      >
        <Card className="border-2 border-emerald-500/40 bg-gradient-to-br from-emerald-500/10 to-green-400/5 backdrop-blur-sm overflow-hidden">
          <CardContent className="p-5">
            <div className="flex items-start gap-4">
              {/* Icône animée */}
              <motion.div
                className="h-12 w-12 rounded-xl flex items-center justify-center shrink-0 bg-emerald-500/20 border border-emerald-500/30"
                animate={{ rotate: [0, -5, 5, -3, 3, 0] }}
                transition={{ duration: 1, delay: 0.5 }}
              >
                <Unlock className="h-6 w-6 text-emerald-500" />
              </motion.div>

              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <h3 className="font-bold text-sm text-emerald-600">Micro-crédit disponible !</h3>
                  <span className="text-[10px] bg-emerald-500/15 text-emerald-600 border border-emerald-500/30 px-1.5 py-0.5 rounded-full font-semibold">
                    Score {creditScore}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Votre comportement d'épargne vous ouvre l'accès au micro-crédit Zandapay.
                  Vous pouvez faire une demande directement depuis l'application.
                </p>
                {updatedLabel && (
                  <p className="text-[10px] text-muted-foreground mt-1.5">
                    Score mis à jour le {updatedLabel}
                  </p>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </motion.div>
    );
  }

  // Score < 600 — afficher la progression vers le déblocage
  const progressPct = Math.round((creditScore / 600) * 100);

  return (
    <Card className="border border-muted bg-card/60 backdrop-blur-sm overflow-hidden">
      <CardContent className="p-5">
        <div className="flex items-start gap-4">
          <div className="h-12 w-12 rounded-xl flex items-center justify-center shrink-0 bg-muted border border-muted-foreground/10">
            <Lock className="h-6 w-6 text-muted-foreground" />
          </div>
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-1">
              <h3 className="font-semibold text-sm">Micro-crédit — Verrouillé</h3>
              <span className="text-[10px] bg-muted text-muted-foreground px-1.5 py-0.5 rounded-full font-medium">
                Score {creditScore} / 600
              </span>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed mb-2">
              Encore <span className="font-semibold text-foreground">{pointsNeeded} points</span> pour
              débloquer l'accès au micro-crédit. Payez à temps et complétez vos plans pour progresser.
            </p>
            <div className="space-y-1">
              <div className="flex justify-between text-[10px] text-muted-foreground">
                <span>Progression</span>
                <span>{progressPct}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                <motion.div
                  className="h-full rounded-full bg-primary"
                  initial={{ width: 0 }}
                  animate={{ width: `${progressPct}%` }}
                  transition={{ duration: 1.2, ease: "easeOut", delay: 0.3 }}
                />
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

// ─────────────────────────────────────────────
// Skeleton loader
// ─────────────────────────────────────────────

const AnalyticsSkeleton = () => (
  <div className="space-y-6 animate-pulse">
    <div className="h-8 w-48 rounded bg-muted" />
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div className="h-64 rounded-xl bg-muted" />
      <div className="h-64 rounded-xl bg-muted" />
    </div>
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {[1, 2, 3].map((i) => (
        <div key={i} className="h-40 rounded-xl bg-muted" />
      ))}
    </div>
    <div className="h-52 rounded-xl bg-muted" />
  </div>
);

// ─────────────────────────────────────────────
// PAGE PRINCIPALE
// ─────────────────────────────────────────────

const Analytics = () => {
  const { metrics, isLoading, fetchMetrics } = useAnalyticsStore();

  useEffect(() => {
    document.title = "Analyse comportementale — Zandapay";
    fetchMetrics();
  }, []);

  if (isLoading && !metrics) {
    return (
      <div className="space-y-6 pb-24 px-4 sm:px-8 pt-6 max-w-screen-2xl mx-auto">
        <AnalyticsSkeleton />
      </div>
    );
  }

  if (!metrics) {
    return (
      <div className="flex items-center justify-center min-h-[60vh] text-muted-foreground">
        Impossible de charger les données analytiques.
      </div>
    );
  }

  const scoreColor     = SCORE_COLORS[metrics.global_color] ?? "#3b82f6";
  const punctualColor  = SCORE_COLORS[
    metrics.punctuality_score >= 90 ? "success" :
    metrics.punctuality_score >= 70 ? "info" :
    metrics.punctuality_score >= 50 ? "warning" : "error"
  ];
  const reliabilityColor = SCORE_COLORS[
    metrics.reliability_rate >= 90 ? "success" :
    metrics.reliability_rate >= 70 ? "info" :
    metrics.reliability_rate >= 50 ? "warning" : "error"
  ];
  const tontineColor = SCORE_COLORS[
    metrics.tontine_score >= 90 ? "success" :
    metrics.tontine_score >= 70 ? "info" :
    metrics.tontine_score >= 50 ? "warning" : "error"
  ];

  const maxMonthly = Math.max(...metrics.monthly_savings.map((m) => m.total), 1);

  const badges = metrics.badges ?? [];
  const earnedCount = badges.filter((b) => b.earned).length;

  const hasScoreHistory = metrics.score_history.some((h) => h.score !== null);

  // Variants pour stagger des cartes stats
  const containerVariants = {
    hidden: {},
    show: { transition: { staggerChildren: 0.08 } },
  };
  const cardVariants = {
    hidden: { opacity: 0, y: 16 },
    show:   { opacity: 1, y: 0, transition: { type: "spring" as const, stiffness: 200, damping: 24 } },
  };

  return (
    <motion.div
      className="space-y-8 pb-24 px-4 sm:px-8 pt-6 max-w-screen-2xl mx-auto"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
    >
      {/* ── HEADER ── */}
      <div className="space-y-1">
        <h1 className="font-display text-2xl md:text-3xl font-black tracking-tighter flex items-center gap-2">
          <motion.div
            whileHover={{ scale: 1.15, rotate: 5 }}
            transition={{ type: "spring", stiffness: 400, damping: 17 }}
          >
            <TrendingUp className="h-7 w-7 text-primary" />
          </motion.div>
          Analyse comportementale
        </h1>
        <p className="text-sm text-muted-foreground">
          Votre profil d'épargnant basé sur vos habitudes de paiement
        </p>
      </div>

      {/* ── CREDIT SCORE + SCORES DE BASE ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

        {/* Credit Score 0-850 avec jauge arc */}
        <CreditScoreCard
          creditScore={metrics.credit_score}
          creditTier={metrics.credit_tier}
          tierColor={metrics.credit_tier_color}
          tierMin={metrics.credit_tier_min}
          tierMax={metrics.credit_tier_max}
          nextTier={metrics.credit_next_tier}
          trend={metrics.score_trend}
        />

        {/* Score global 0-100 — glassmorphism */}
        <Card
          className="border-2 bg-card/80 backdrop-blur-sm"
          style={{ borderColor: scoreColor + "33" }}
        >
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold text-muted-foreground flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <motion.div
                  className="h-7 w-7 rounded-lg flex items-center justify-center"
                  style={{ backgroundColor: scoreColor + "20", border: `1.5px solid ${scoreColor}40` }}
                  whileHover={{ scale: 1.1 }}
                  transition={{ type: "spring", stiffness: 400, damping: 17 }}
                >
                  <Award className="h-3.5 w-3.5" style={{ color: scoreColor }} />
                </motion.div>
                Score comportemental
              </span>
              <TrendBadge trend={metrics.score_trend} />
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col items-center gap-3 pt-2">
            <CircularScore score={metrics.global_score} color={scoreColor} size={120} strokeWidth={10} />
            <Badge variant={BADGE_VARIANTS[metrics.global_label] ?? "outline"} className="text-sm px-4 py-1">
              {metrics.global_label}
            </Badge>
            <div className="w-full space-y-2 border-t pt-3">
              <ScoreBar label="Ponctualité" value={metrics.punctuality_score} color={punctualColor} icon={Clock} />
              <ScoreBar label="Fiabilité"   value={metrics.reliability_rate}  color={reliabilityColor} icon={Target} />
              <ScoreBar label="Tontines"    value={metrics.tontine_score}     color={tontineColor} icon={Users} />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ── MICRO-CRÉDIT ── */}
      <MicroCreditCard
        unlocked={metrics.micro_credit_unlocked}
        creditScore={metrics.credit_score}
        updatedAt={metrics.credit_score_updated_at}
      />

      {/* ── STATS RAPIDES ── */}
      <motion.div
        className="grid grid-cols-2 md:grid-cols-4 gap-3"
        variants={containerVariants}
        initial="hidden"
        animate="show"
      >
        {[
          {
            icon: CheckCircle, color: "green",
            value: metrics.on_time_contributions,
            label: "À temps",
            bg: "bg-green-500/5 border-green-500/20",
            textColor: "text-green-600",
            iconColor: "text-green-500",
          },
          {
            icon: AlertTriangle, color: "amber",
            value: metrics.late_contributions + metrics.missed_contributions,
            label: "Retards / Manqués",
            bg: "bg-amber-500/5 border-amber-500/20",
            textColor: "text-amber-600",
            iconColor: "text-amber-500",
          },
          {
            icon: Flame, color: "primary",
            value: metrics.current_streak,
            label: "Cadence actuelle",
            bg: "bg-primary/5 border-primary/20",
            textColor: "text-primary",
            iconColor: "text-primary",
          },
          {
            icon: Zap, color: "blue",
            value: metrics.active_plans_count + metrics.completed_plans_count,
            label: "Plans total",
            bg: "bg-blue-500/5 border-blue-500/20",
            textColor: "text-blue-600",
            iconColor: "text-blue-500",
          },
        ].map(({ icon: Icon, value, label, bg, textColor, iconColor }) => (
          <motion.div key={label} variants={cardVariants}>
            <motion.div whileHover={{ y: -3 }} transition={{ type: "spring", stiffness: 400, damping: 17 }}>
              <Card className={cn(bg, "backdrop-blur-sm cursor-default")}>
                <CardContent className="p-4 flex flex-col gap-1">
                  <div className={cn("h-8 w-8 rounded-lg flex items-center justify-center mb-0.5",
                    bg.replace("border-", "").replace("bg-", "").split(" ")[0] + "/10"
                  )}>
                    <Icon className={cn("h-4 w-4", iconColor)} />
                  </div>
                  <p className={cn("text-2xl font-black", textColor)}>{value}</p>
                  <p className="text-xs text-muted-foreground">{label}</p>
                </CardContent>
              </Card>
            </motion.div>
          </motion.div>
        ))}
      </motion.div>

      {/* ── BADGES ── */}
      <Card className="bg-card/80 backdrop-blur-sm">
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-semibold flex items-center justify-between">
            <span className="flex items-center gap-2">
              <motion.div
                className="h-7 w-7 rounded-lg flex items-center justify-center bg-primary/10 border border-primary/20"
                whileHover={{ scale: 1.1, rotate: 10 }}
                transition={{ type: "spring", stiffness: 400, damping: 17 }}
              >
                <Award className="h-3.5 w-3.5 text-primary" />
              </motion.div>
              Récompenses
            </span>
            <span className="text-sm font-medium text-muted-foreground">
              {earnedCount}/{badges.length} obtenu{earnedCount > 1 ? "s" : ""}
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-4 md:grid-cols-8 gap-2">
            {badges.map((badge) => (
              <BadgeCard key={badge.id} badge={badge} />
            ))}
          </div>
        </CardContent>
      </Card>

      {/* ── GRAPHIQUES CÔTE À CÔTE ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

        {/* Historique de ponctualité */}
        <Card className="bg-card/80 backdrop-blur-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              {metrics.score_trend >= 0
                ? <TrendingUp className="h-4 w-4 text-green-500" />
                : <TrendingDown className="h-4 w-4 text-red-500" />}
              Ponctualité mensuelle
            </CardTitle>
          </CardHeader>
          <CardContent>
            {!hasScoreHistory ? (
              <div className="flex items-center justify-center h-32 text-muted-foreground text-sm">
                Aucune cotisation sur cette période.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={180}>
                <LineChart data={metrics.score_history} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--muted))" />
                  <XAxis
                    dataKey="month_short"
                    tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                    axisLine={false} tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                    axisLine={false} tickLine={false}
                    tickFormatter={(v) => `${v}%`}
                  />
                  <Tooltip content={<ScoreTooltip />} />
                  <ReferenceLine y={90} stroke="#22c55e" strokeDasharray="4 4" strokeOpacity={0.5} />
                  <Line
                    type="monotone"
                    dataKey="score"
                    stroke="#1B8F50"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: "#1B8F50", strokeWidth: 2, stroke: "#fff" }}
                    activeDot={{ r: 6 }}
                    connectNulls={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Épargne mensuelle */}
        <Card className="bg-card/80 backdrop-blur-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-primary" />
              Épargne mensuelle
            </CardTitle>
          </CardHeader>
          <CardContent>
            {metrics.monthly_savings.every((m) => m.total === 0) ? (
              <div className="flex items-center justify-center h-32 text-muted-foreground text-sm">
                Aucune cotisation enregistrée sur cette période.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={180}>
                <BarChart data={metrics.monthly_savings} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--muted))" />
                  <XAxis
                    dataKey="month_short"
                    tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                    axisLine={false} tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }}
                    axisLine={false} tickLine={false}
                    tickFormatter={(v) => v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v)}
                  />
                  <Tooltip content={<MonthTooltip />} />
                  <Bar dataKey="total" radius={[6, 6, 0, 0]}>
                    {metrics.monthly_savings.map((entry, index) => (
                      <Cell
                        key={index}
                        fill={entry.total === maxMonthly ? "hsl(var(--primary))" : "hsl(var(--primary) / 0.4)"}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ── PROJECTION + RÉSUMÉ ── */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">

        {/* Projection 3 mois */}
        <motion.div whileHover={{ y: -2 }} transition={{ type: "spring", stiffness: 300 }}>
          <Card className="bg-primary/5 border-primary/20 backdrop-blur-sm h-full">
            <CardContent className="p-5">
              <p className="text-xs text-muted-foreground font-medium uppercase tracking-wider mb-2">
                Projection 3 mois
              </p>
              <p className="text-3xl font-black text-primary tracking-tighter">
                {metrics.savings_projection > 0
                  ? `+${new Intl.NumberFormat("fr-FR").format(metrics.savings_projection)}`
                  : "—"
                }
              </p>
              {metrics.savings_projection > 0 && (
                <p className="text-xs text-muted-foreground mt-1">FCFA estimés</p>
              )}
              <p className="text-xs text-muted-foreground mt-3 leading-relaxed">
                {metrics.savings_projection > 0
                  ? "Basé sur la moyenne de vos 3 derniers mois d'épargne."
                  : "Créez votre premier plan pour voir votre projection."}
              </p>
            </CardContent>
          </Card>
        </motion.div>

        {/* Résumé textuel */}
        <Card className="md:col-span-2 bg-muted/30 backdrop-blur-sm">
          <CardContent className="p-5">
            <div className="flex items-start gap-3">
              <motion.div
                className="h-10 w-10 rounded-full flex items-center justify-center shrink-0 text-white font-bold text-lg shadow-lg"
                style={{ backgroundColor: scoreColor, boxShadow: `0 4px 12px ${scoreColor}40` }}
                whileHover={{ scale: 1.1 }}
                transition={{ type: "spring", stiffness: 400, damping: 17 }}
              >
                {metrics.global_score}
              </motion.div>
              <div>
                <p className="font-semibold text-sm mb-1">
                  Profil : <span style={{ color: scoreColor }}>{metrics.global_label}</span>
                  {" · "}
                  <span style={{ color: metrics.credit_tier_color }}>{metrics.credit_tier}</span>
                </p>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  {metrics.global_score >= 90 &&
                    "Vous êtes un épargnant exemplaire. Vos paiements sont réguliers et ponctuels. Continuez ainsi !"}
                  {metrics.global_score >= 70 && metrics.global_score < 90 &&
                    "Vous avez de bonnes habitudes d'épargne. Quelques retards ont été notés — essayez d'automatiser vos dépôts."}
                  {metrics.global_score >= 50 && metrics.global_score < 70 &&
                    "Votre discipline d'épargne est moyenne. Des retards fréquents peuvent impacter votre score de caution dans les tontines."}
                  {metrics.global_score < 50 &&
                    "Votre comportement d'épargne nécessite une attention particulière. Mettez en place des rappels automatiques."}
                </p>
                <div className="mt-3 flex flex-wrap gap-3 text-xs text-muted-foreground">
                  <span>✓ {metrics.on_time_contributions} paiements à temps</span>
                  <span>⚡ Cadence : {metrics.current_streak}</span>
                  <span>💰 {new Intl.NumberFormat("fr-FR").format(metrics.total_saved)} FCFA épargnés</span>
                  <span>🏆 {earnedCount} badge{earnedCount > 1 ? "s" : ""} obtenu{earnedCount > 1 ? "s" : ""}</span>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </motion.div>
  );
};

export default Analytics;
