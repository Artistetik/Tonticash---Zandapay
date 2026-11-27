import * as XLSX from "xlsx";

// ── Types (mirrors what the transactions store provides) ──────────────────────
interface TransactionItem {
  id: number;
  type: string;
  amount: number | string;
  status: string;
  created_at: string;
  plan?: { id: number; name: string } | null;
  description?: string | null;
  payment_method?: string | null;
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function typeLabel(type: string): string {
  const map: Record<string, string> = {
    deposit: "Dépôt",
    withdrawal: "Retrait mobile money",
    release: "Récupération vers portefeuille",
    lock: "Cotisation plan",
    creation: "Création de plan",
    group: "Activité de groupe",
  };
  return map[type] ?? type;
}

function statusLabel(status: string): string {
  const map: Record<string, string> = {
    completed: "Succès",
    failed: "Échoué",
    pending: "En attente",
  };
  return map[status] ?? status;
}

function sign(type: string): "+" | "-" {
  return type === "withdrawal" || type === "lock" ? "-" : "+";
}

// ── Excel Export ──────────────────────────────────────────────────────────────
export function exportToExcel(
  transactions: TransactionItem[],
  userName: string = "Utilisateur"
): void {
  const rows = transactions.map((t) => ({
    Date: new Date(t.created_at).toLocaleDateString("fr-FR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }),
    Heure: new Date(t.created_at).toLocaleTimeString("fr-FR", {
      hour: "2-digit",
      minute: "2-digit",
    }),
    "Type d'opération": typeLabel(t.type),
    Plan: t.plan?.name ?? "Général",
    "Montant (FCFA)": `${sign(t.type)}${Number(t.amount).toLocaleString("fr-FR")}`,
    Statut: statusLabel(t.status),
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows);

  // Column widths
  worksheet["!cols"] = [
    { wch: 12 }, // Date
    { wch: 8 },  // Heure
    { wch: 28 }, // Type
    { wch: 22 }, // Plan
    { wch: 16 }, // Montant
    { wch: 12 }, // Statut
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Relevé Zandapay");

  const filename = `releve_zandapay_${new Date().toISOString().slice(0, 10)}.xlsx`;
  XLSX.writeFile(workbook, filename);
}

// ── Print / PDF Export ────────────────────────────────────────────────────────
export function printStatement(
  transactions: TransactionItem[],
  userName: string = "Utilisateur"
): void {
  const rows = transactions
    .map(
      (t) => `
      <tr>
        <td>${new Date(t.created_at).toLocaleDateString("fr-FR")}</td>
        <td>${new Date(t.created_at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}</td>
        <td>${typeLabel(t.type)}</td>
        <td>${t.plan?.name ?? "Général"}</td>
        <td style="text-align:right;font-weight:700;color:${
          t.type === "withdrawal" || t.type === "lock" ? "#c2410c" : "#15803d"
        }">${sign(t.type)}${Number(t.amount).toLocaleString("fr-FR")} FCFA</td>
        <td>${statusLabel(t.status)}</td>
      </tr>`
    )
    .join("");

  const total = transactions
    .filter((t) => t.status === "completed" && t.type === "deposit")
    .reduce((sum, t) => sum + Number(t.amount), 0);

  const html = `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <title>Relevé Zandapay — ${userName}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: "Helvetica Neue", Arial, sans-serif; font-size: 12px; color: #1e293b; padding: 32px; }
    header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 28px; padding-bottom: 16px; border-bottom: 2px solid #1B8F50; }
    header .brand { font-size: 22px; font-weight: 900; color: #1B8F50; letter-spacing: -0.5px; }
    header .meta { text-align: right; color: #64748b; font-size: 11px; line-height: 1.6; }
    h2 { font-size: 15px; font-weight: 800; margin-bottom: 14px; }
    table { width: 100%; border-collapse: collapse; }
    thead th { background: #f1f5f9; text-align: left; padding: 8px 10px; font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em; font-weight: 700; color: #475569; border-bottom: 1px solid #cbd5e1; }
    tbody td { padding: 8px 10px; border-bottom: 1px solid #f1f5f9; vertical-align: middle; }
    tbody tr:last-child td { border-bottom: none; }
    .footer { margin-top: 24px; padding-top: 16px; border-top: 1px solid #e2e8f0; display: flex; justify-content: space-between; color: #64748b; font-size: 11px; }
    .total-box { background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; padding: 12px 18px; margin-top: 20px; }
    .total-box .label { font-size: 11px; color: #166534; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; }
    .total-box .amount { font-size: 22px; font-weight: 900; color: #15803d; }
  </style>
</head>
<body>
  <header>
    <div>
      <div class="brand">Zandapay</div>
      <div style="color:#64748b;font-size:11px;margin-top:4px">Relevé de compte</div>
    </div>
    <div class="meta">
      <div><strong>${userName}</strong></div>
      <div>Édité le ${new Date().toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" })}</div>
      <div>${transactions.length} opération${transactions.length > 1 ? "s" : ""}</div>
    </div>
  </header>

  <h2>Historique des opérations</h2>

  <table>
    <thead>
      <tr>
        <th>Date</th>
        <th>Heure</th>
        <th>Type</th>
        <th>Plan</th>
        <th style="text-align:right">Montant</th>
        <th>Statut</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>

  <div class="total-box">
    <div class="label">Total épargné (dépôts réussis)</div>
    <div class="amount">${total.toLocaleString("fr-FR")} FCFA</div>
  </div>

  <div class="footer">
    <span>Zandapay — Votre épargne, sécurisée.</span>
    <span>Relevé généré automatiquement · Non contractuel</span>
  </div>
</body>
</html>`;

  const win = window.open("", "_blank", "width=900,height=700");
  if (!win) return;
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => {
    win.print();
  }, 400);
}
