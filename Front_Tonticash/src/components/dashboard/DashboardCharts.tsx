import { useEffect, useState, useMemo } from "react";
import {
  AreaChart, Area,
  BarChart, Bar,
  PieChart, Pie, Cell,
  RadialBarChart, RadialBar,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from "recharts";
import { TrendingUp, PieChart as PieIcon, BarChart2, Activity } from "lucide-react";
import { api } from "@/lib/api";
import type { ActivePlan } from "@/lib/dashboard";

// ── Palette ──────────────────────────────────────────────────────────────────
const COLORS = ["#1B8F50", "#22c55e", "#8b5cf6", "#f59e0b", "#3b82f6", "#ec4899"];
const PRIMARY = "#1B8F50";

// ── Types ────────────────────────────────────────────────────────────────────
interface MonthlyPoint {
  month: string;
  montant: number;
}

interface Transaction {
  id: number;
  type: string;
  amount: number;
  status: string;
  created_at: string;
  plan?: { id: number; name: string } | null;
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function buildMonthlyData(transactions: Transaction[]): MonthlyPoint[] {
  const map: Record<string, number> = {};
  const MONTHS = ["Jan", "Fév", "Mar", "Avr", "Mai", "Jun",
    "Jul", "Aoû", "Sep", "Oct", "Nov", "Déc"];

  transactions
    .filter((t) => t.type === "deposit" && t.status === "completed")
    .forEach((t) => {
      const d = new Date(t.created_at);
      const key = `${d.getFullYear()}-${String(d.getMonth()).padStart(2, "0")}`;
      map[key] = (map[key] || 0) + Number(t.amount);
    });

  // Last 6 months
  const now = new Date();
  const result: MonthlyPoint[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth()).padStart(2, "0")}`;
    result.push({ month: MONTHS[d.getMonth()], montant: map[key] || 0 });
  }
  return result;
}

// ── Custom Tooltip ────────────────────────────────────────────────────────────
function FcfaTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-card border border-border rounded-xl px-4 py-3 shadow-xl text-sm">
      {label && <p className="font-bold text-foreground mb-1">{label}</p>}
      {payload.map((p: any, i: number) => (
        <p key={i} style={{ color: p.color || p.fill }} className="font-semibold">
          {p.name}: {Number(p.value).toLocaleString("fr-FR")} FCFA
        </p>
      ))}
    </div>
  );
}

function PctTooltip({ active, payload }: any) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="bg-card border border-border rounded-xl px-4 py-3 shadow-xl text-sm">
      <p className="font-bold text-foreground truncate max-w-[180px]">{d.name}</p>
      <p className="font-semibold" style={{ color: payload[0].fill }}>
        Progression: {Math.round(d.progression)}%
      </p>
    </div>
  );
}

// ── Section wrapper ───────────────────────────────────────────────────────────
function ChartCard({ title, icon: Icon, children }: {
  title: string;
  icon: React.ElementType;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-card border border-border rounded-[2rem] p-6 shadow-sm">
      <h4 className="font-black text-sm uppercase tracking-widest flex items-center gap-2 text-muted-foreground mb-5">
        <Icon size={15} className="text-primary" />
        {title}
      </h4>
      {children}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN COMPONENT
// ─────────────────────────────────────────────────────────────────────────────
interface Props {
  activePlans: ActivePlan[];
}

export function DashboardCharts({ activePlans }: Props) {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loadingTx, setLoadingTx] = useState(true);

  useEffect(() => {
    api.get<Transaction[]>("/transactions/history")
      .then((r) => setTransactions(Array.isArray(r.data) ? r.data : []))
      .catch(() => setTransactions([]))
      .finally(() => setLoadingTx(false));
  }, []);

  // ── Chart 1 : Épargne mensuelle (area) ────────────────────────────────────
  const monthlyData = useMemo(() => buildMonthlyData(transactions), [transactions]);

  // ── Chart 2 : Répartition (donut) ─────────────────────────────────────────
  const pieData = useMemo(
    () =>
      activePlans
        .filter((p) => p.current_amount > 0)
        .map((p) => ({ name: p.name.length > 18 ? p.name.slice(0, 16) + "…" : p.name, value: p.current_amount })),
    [activePlans]
  );

  // ── Chart 3 : Objectifs vs Réalisé (bar) ──────────────────────────────────
  const barData = useMemo(
    () =>
      activePlans
        .filter((p) => p.target_amount > 0)
        .slice(0, 4)
        .map((p) => ({
          name: p.name.length > 12 ? p.name.slice(0, 10) + "…" : p.name,
          Réalisé: p.current_amount,
          Objectif: p.target_amount,
        })),
    [activePlans]
  );

  // ── Chart 4 : Progression radiale ─────────────────────────────────────────
  const radialData = useMemo(
    () =>
      activePlans.slice(0, 5).map((p, i) => ({
        name: p.name.length > 18 ? p.name.slice(0, 16) + "…" : p.name,
        progression: Math.min(100, Math.round(p.progress_percentage)),
        fill: COLORS[i % COLORS.length],
      })),
    [activePlans]
  );

  if (activePlans.length === 0) return null;

  return (
    <div className="space-y-6">
      {/* Section header */}
      <div className="flex items-center justify-between px-2">
        <h3 className="text-2xl font-black flex items-center gap-4">
          <TrendingUp size={28} className="text-primary" />
          Vos Statistiques
        </h3>
      </div>

      {/* Grid 2×2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">

        {/* ── Chart 1 : Évolution mensuelle ──────────────────────────────── */}
        <ChartCard title="Épargne mensuelle" icon={Activity}>
          {loadingTx ? (
            <div className="h-[200px] flex items-center justify-center text-muted-foreground text-xs">
              Chargement…
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <AreaChart data={monthlyData} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
                <defs>
                  <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={PRIMARY} stopOpacity={0.3} />
                    <stop offset="95%" stopColor={PRIMARY} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fontWeight: 700 }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v)}
                  width={36}
                />
                <Tooltip content={<FcfaTooltip />} />
                <Area
                  type="monotone"
                  dataKey="montant"
                  name="Montant"
                  stroke={PRIMARY}
                  strokeWidth={2.5}
                  fill="url(#areaGrad)"
                  dot={{ r: 3, fill: PRIMARY, strokeWidth: 0 }}
                  activeDot={{ r: 5 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        {/* ── Chart 2 : Répartition des fonds ────────────────────────────── */}
        <ChartCard title="Répartition des fonds" icon={PieIcon}>
          {pieData.length === 0 ? (
            <div className="h-[200px] flex items-center justify-center text-muted-foreground text-xs">
              Aucun fond épargné
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={80}
                  paddingAngle={3}
                  dataKey="value"
                >
                  {pieData.map((_, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} stroke="transparent" />
                  ))}
                </Pie>
                <Tooltip content={<FcfaTooltip />} />
                <Legend
                  iconType="circle"
                  iconSize={8}
                  wrapperStyle={{ fontSize: 11, fontWeight: 700 }}
                />
              </PieChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        {/* ── Chart 3 : Objectifs vs Réalisé ─────────────────────────────── */}
        <ChartCard title="Objectifs vs Réalisé" icon={BarChart2}>
          {barData.length === 0 ? (
            <div className="h-[200px] flex items-center justify-center text-muted-foreground text-xs">
              Aucun objectif défini
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={barData} margin={{ top: 4, right: 4, bottom: 0, left: 0 }} barCategoryGap="30%">
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fontWeight: 700 }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => v >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v)}
                  width={36}
                />
                <Tooltip content={<FcfaTooltip />} />
                <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11, fontWeight: 700 }} />
                <Bar dataKey="Objectif" fill="#e2e8f0" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Réalisé" fill={PRIMARY} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>

        {/* ── Chart 4 : Progression des plans ────────────────────────────── */}
        <ChartCard title="Progression des plans" icon={TrendingUp}>
          {radialData.length === 0 ? (
            <div className="h-[200px] flex items-center justify-center text-muted-foreground text-xs">
              Aucun plan actif
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <RadialBarChart
                cx="50%"
                cy="50%"
                innerRadius={20}
                outerRadius={85}
                barSize={12}
                data={radialData}
                startAngle={90}
                endAngle={-270}
              >
                <RadialBar
                  dataKey="progression"
                  background={{ fill: "hsl(var(--secondary))" }}
                  cornerRadius={6}
                  label={false}
                />
                <Tooltip content={<PctTooltip />} />
                <Legend
                  iconType="circle"
                  iconSize={8}
                  formatter={(value, entry: any) => (
                    <span style={{ fontSize: 11, fontWeight: 700, color: entry.payload?.fill }}>
                      {entry.payload?.name} — {entry.payload?.progression}%
                    </span>
                  )}
                />
              </RadialBarChart>
            </ResponsiveContainer>
          )}
        </ChartCard>
      </div>
    </div>
  );
}
