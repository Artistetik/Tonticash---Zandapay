import { useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { FileDown, Printer, RefreshCw } from "lucide-react";
import { api } from "@/lib/api";
import { toast } from "sonner";

// ─── Types ───────────────────────────────────────────────────────────────────

interface Metrics {
  punctuality_score:     number;
  reliability_rate:      number;
  tontine_score:         number;
  global_score:          number;
  global_label:          string;
  global_color:          string;
  on_time_contributions: number;
  late_contributions:    number;
  missed_contributions:  number;
  current_streak:        number;
  active_plans_count:    number;
  completed_plans_count: number;
  total_saved:           number;
}

interface Props {
  user: { id: number; name: string; email: string } | null;
  onClose: () => void;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

const scoreColor = (score: number) =>
  score >= 90 ? "#22c55e" : score >= 70 ? "#3b82f6" : score >= 50 ? "#f59e0b" : "#ef4444";

const scoreLabel = (score: number) =>
  score >= 90 ? "Excellent" : score >= 70 ? "Bon" : score >= 50 ? "Moyen" : "À améliorer";

const scoreMessage = (score: number) =>
  score >= 90
    ? "Épargnant exemplaire. Paiements réguliers et ponctuels."
    : score >= 70
    ? "Bonnes habitudes d'épargne. Quelques retards notés."
    : score >= 50
    ? "Discipline d'épargne moyenne. Retards fréquents."
    : "Comportement d'épargne à améliorer. Retards importants.";

// ─── Cercle SVG ──────────────────────────────────────────────────────────────

const Circle = ({
  score, color, size = 100, stroke = 9, label,
}: { score: number; color: string; size?: number; stroke?: number; label?: string }) => {
  const r   = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const off  = circ - (score / 100) * circ;
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
      <div style={{ position: "relative", width: size, height: size }}>
        <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
          <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="#e5e7eb" strokeWidth={stroke} />
          <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={color} strokeWidth={stroke}
            strokeDasharray={circ} strokeDashoffset={off} strokeLinecap="round" />
        </svg>
        <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
          <span style={{ fontSize: size > 90 ? 22 : 16, fontWeight: 900, color, lineHeight: 1 }}>{score}</span>
          <span style={{ fontSize: 9, color: "#9ca3af" }}>/ 100</span>
        </div>
      </div>
      {label && <span style={{ fontSize: 11, color: "#6b7280", fontWeight: 600, textAlign: "center" }}>{label}</span>}
    </div>
  );
};

// ─── Contenu du rapport (rendu pour impression) ───────────────────────────────

const ReportContent = ({ user, metrics, date }: { user: Props["user"]; metrics: Metrics; date: string }) => {
  const gc = scoreColor(metrics.global_score);
  return (
    <div id="analytics-pdf-content" style={{ fontFamily: "system-ui, sans-serif", padding: "32px 40px", maxWidth: 680, margin: "0 auto", color: "#111827" }}>

      {/* ── En-tête ── */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", borderBottom: "2px solid #d1fae5", paddingBottom: 16, marginBottom: 24 }}>
        <div>
          <div style={{ fontSize: 10, fontWeight: 700, color: "#6b7280", letterSpacing: 2, textTransform: "uppercase", marginBottom: 4 }}>Zandapay — Rapport analytique</div>
          <h1 style={{ fontSize: 22, fontWeight: 900, color: "#111827", margin: 0 }}>{user?.name}</h1>
          <p style={{ fontSize: 12, color: "#6b7280", margin: "4px 0 0" }}>{user?.email}</p>
        </div>
        <div style={{ textAlign: "right" }}>
          <div style={{ fontSize: 10, color: "#9ca3af" }}>Généré le</div>
          <div style={{ fontSize: 12, fontWeight: 700, color: "#374151" }}>{date}</div>
        </div>
      </div>

      {/* ── Score global ── */}
      <div style={{ display: "flex", alignItems: "center", gap: 24, background: "#f9fafb", borderRadius: 16, padding: "20px 24px", marginBottom: 24 }}>
        <Circle score={metrics.global_score} color={gc} size={120} stroke={11} />
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 13, color: "#6b7280", marginBottom: 6 }}>Score global de confiance</div>
          <div style={{ fontSize: 28, fontWeight: 900, color: gc }}>{metrics.global_score} / 100</div>
          <span style={{ display: "inline-block", background: gc + "22", color: gc, borderRadius: 999, padding: "4px 14px", fontSize: 13, fontWeight: 700, marginTop: 6 }}>
            {metrics.global_label}
          </span>
          <p style={{ fontSize: 12, color: "#6b7280", marginTop: 10, lineHeight: 1.5 }}>
            {scoreMessage(metrics.global_score)}
          </p>
          <p style={{ fontSize: 11, color: "#9ca3af", marginTop: 6 }}>
            Pondération : Ponctualité 40 % · Fiabilité 40 % · Tontines 20 %
          </p>
        </div>
      </div>

      {/* ── 3 sous-scores ── */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 16, marginBottom: 24 }}>
        {[
          { score: metrics.punctuality_score, label: "Ponctualité",  desc: "Paiements à temps" },
          { score: metrics.reliability_rate,  label: "Fiabilité",    desc: "Cotisations réelles / attendues" },
          { score: metrics.tontine_score,     label: "Tontines",     desc: "Score collectif" },
        ].map(({ score, label, desc }) => (
          <div key={label} style={{ background: "#f9fafb", borderRadius: 12, padding: "16px 12px", display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
            <Circle score={score} color={scoreColor(score)} size={90} stroke={8} />
            <div style={{ textAlign: "center" }}>
              <p style={{ fontSize: 13, fontWeight: 700, color: "#374151", margin: 0 }}>{label}</p>
              <p style={{ fontSize: 11, color: "#9ca3af", margin: "2px 0 0" }}>{desc}</p>
            </div>
          </div>
        ))}
      </div>

      {/* ── Stats clés ── */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 12, marginBottom: 24 }}>
        {[
          { value: metrics.on_time_contributions, label: "À temps",          color: "#22c55e" },
          { value: metrics.late_contributions,    label: "En retard",         color: "#f59e0b" },
          { value: metrics.missed_contributions,  label: "Manqués",           color: "#ef4444" },
          { value: metrics.active_plans_count + metrics.completed_plans_count, label: "Plans total", color: "#3b82f6" },
        ].map(({ value, label, color }) => (
          <div key={label} style={{ background: color + "0f", border: `1px solid ${color}33`, borderRadius: 10, padding: "12px 8px", textAlign: "center" }}>
            <p style={{ fontSize: 22, fontWeight: 900, color, margin: 0 }}>{value}</p>
            <p style={{ fontSize: 11, color: "#6b7280", margin: "4px 0 0" }}>{label}</p>
          </div>
        ))}
      </div>

      {/* ── Épargne totale ── */}
      <div style={{ background: "#d1fae5", borderRadius: 12, padding: "16px 20px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ fontSize: 13, color: "#065f46", fontWeight: 600 }}>Épargne totale cumulée</span>
        <span style={{ fontSize: 20, fontWeight: 900, color: "#065f46" }}>
          {new Intl.NumberFormat("fr-FR").format(Math.floor(metrics.total_saved))} FCFA
        </span>
      </div>

      {/* ── Pied de page ── */}
      <div style={{ marginTop: 28, paddingTop: 12, borderTop: "1px solid #e5e7eb", display: "flex", justifyContent: "space-between", fontSize: 10, color: "#9ca3af" }}>
        <span>Zandapay — Document confidentiel</span>
        <span>Ce rapport est généré automatiquement à partir des données de la plateforme.</span>
      </div>
    </div>
  );
};

// ─── Modal principale ────────────────────────────────────────────────────────

export function AdminAnalyticsPDFModal({ user, onClose }: Props) {
  const [metrics, setMetrics]   = useState<Metrics | null>(null);
  const [loading, setLoading]   = useState(false);
  const date = new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

  useEffect(() => {
    if (!user) { setMetrics(null); return; }
    setLoading(true);
    api.get(`/admin/users/${user.id}/analytics`)
      .then(r => setMetrics(r.data.metrics))
      .catch(() => toast.error("Impossible de charger les analytics"))
      .finally(() => setLoading(false));
  }, [user?.id]);

  const handlePrint = () => {
    const content = document.getElementById("analytics-pdf-content");
    if (!content) return;
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(`
      <html><head>
        <title>Rapport analytique — ${user?.name}</title>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body { font-family: system-ui, sans-serif; background: #fff; }
          @page { size: A4; margin: 10mm; }
          @media print { body { print-color-adjust: exact; -webkit-print-color-adjust: exact; } }
        </style>
      </head><body>${content.innerHTML}</body></html>
    `);
    w.document.close();
    w.focus();
    setTimeout(() => { w.print(); w.close(); }, 400);
  };

  return (
    <Dialog open={!!user} onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileDown className="h-5 w-5 text-emerald-500" />
            Rapport analytique — {user?.name}
          </DialogTitle>
          <DialogDescription>Aperçu avant impression / export PDF</DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-16">
            <RefreshCw className="h-6 w-6 animate-spin text-emerald-500" />
            <span className="ml-2 text-slate-500">Chargement des données...</span>
          </div>
        ) : metrics ? (
          <>
            {/* Prévisualisation */}
            <div className="border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden bg-white">
              <ReportContent user={user} metrics={metrics} date={date} />
            </div>

            {/* Actions */}
            <div className="flex gap-3 pt-2">
              <Button variant="ghost" className="flex-1" onClick={onClose}>Fermer</Button>
              <Button
                className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white gap-2"
                onClick={handlePrint}
              >
                <Printer className="h-4 w-4" /> Imprimer / Exporter PDF
              </Button>
            </div>
          </>
        ) : (
          <p className="text-center text-slate-400 py-8">Impossible de charger les données.</p>
        )}
      </DialogContent>
    </Dialog>
  );
}
