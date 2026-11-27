import { CheckCircle2, XCircle, Clock, ShieldAlert, Banknote, Phone, CreditCard, Hash } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface AdminValidationProps {
  anomalies: any;
  onApproveWithdrawal: (id: number) => void;
  onRejectWithdrawal: (id: number) => void;
}

const THRESHOLD = 100_000;

const METHOD_LABELS: Record<string, string> = {
  mtn: "MTN MoMo",
  moov: "Moov Money",
  celtiis: "Celtiis",
};

/** Extrait le numéro de téléphone depuis "Retrait vers 0696... via mtn" */
function parsePhone(description: string | null): string {
  if (!description) return "-";
  const match = description.match(/vers\s+([^\s]+)/i);
  return match ? match[1] : "-";
}

export const AdminValidation = ({ anomalies, onApproveWithdrawal, onRejectWithdrawal }: AdminValidationProps) => {
  const pending: any[] = anomalies?.pending_withdrawals ?? [];

  const totalAmount = pending.reduce((sum: number, tx: any) => sum + (tx.amount ?? 0), 0);
  const largeCount = pending.filter((tx: any) => tx.amount >= THRESHOLD).length;

  return (
    <div className="space-y-6 animate-in fade-in duration-500">

      {/* ── Résumé ────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="dark:bg-[#111111] border-slate-200 dark:border-slate-800">
          <CardContent className="pt-5 flex items-center gap-4">
            <div className="p-2.5 rounded-lg bg-amber-100 dark:bg-amber-900/30">
              <Clock className="h-5 w-5 text-amber-600 dark:text-amber-400" />
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">En attente</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-slate-100">{pending.length}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="dark:bg-[#111111] border-slate-200 dark:border-slate-800">
          <CardContent className="pt-5 flex items-center gap-4">
            <div className="p-2.5 rounded-lg bg-emerald-100 dark:bg-emerald-900/30">
              <Banknote className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">Total à valider</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                {Math.floor(totalAmount).toLocaleString("fr-FR")} F
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="dark:bg-[#111111] border-slate-200 dark:border-slate-800">
          <CardContent className="pt-5 flex items-center gap-4">
            <div className="p-2.5 rounded-lg bg-red-100 dark:bg-red-900/30">
              <ShieldAlert className="h-5 w-5 text-red-600 dark:text-red-400" />
            </div>
            <div>
              <p className="text-xs text-slate-500 dark:text-slate-400">≥ 100 000 F (validation requise)</p>
              <p className="text-2xl font-bold text-slate-900 dark:text-slate-100">{largeCount}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ── Liste des retraits ────────────────────────────────────────────── */}
      <Card className="dark:bg-[#111111] border-slate-200 dark:border-slate-800 shadow-lg">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <CreditCard className="h-5 w-5 text-emerald-500" />
                Demandes de Retrait en Attente
              </CardTitle>
              <CardDescription className="mt-1">
                Les retraits&nbsp;≥&nbsp;100&nbsp;000&nbsp;FCFA nécessitent votre validation avant envoi sur FedaPay.
                Les retraits inférieurs sont traités automatiquement.
              </CardDescription>
            </div>
            {pending.length > 0 && (
              <Badge variant="destructive" className="text-sm h-7 px-3">{pending.length}</Badge>
            )}
          </div>
        </CardHeader>

        <CardContent>
          {!pending.length ? (
            <div className="flex flex-col items-center justify-center py-16 text-slate-400">
              <CheckCircle2 className="h-12 w-12 mb-3 text-emerald-400 opacity-60" />
              <p className="font-medium">Aucun retrait en attente</p>
              <p className="text-sm mt-1">Tous les retraits ont été traités.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {pending.map((tx: any) => {
                const isLarge = tx.amount >= THRESHOLD;
                const phone = parsePhone(tx.description);
                const method = METHOD_LABELS[tx.payment_method] ?? tx.payment_method ?? "-";

                return (
                  <div
                    key={tx.id}
                    className={`rounded-xl border p-4 transition-colors ${
                      isLarge
                        ? "border-amber-200 dark:border-amber-800/60 bg-amber-50/30 dark:bg-amber-900/10"
                        : "border-slate-200 dark:border-slate-700/60 bg-slate-50/30 dark:bg-slate-800/20"
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">

                      {/* Infos utilisateur */}
                      <div className="flex-1 min-w-0 space-y-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {tx.user?.name ?? "-"}
                          </span>
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            {tx.user?.email}
                          </span>
                          {isLarge && (
                            <Badge
                              variant="outline"
                              className="text-[10px] border-amber-400 text-amber-600 dark:text-amber-400 flex items-center gap-1"
                            >
                              <ShieldAlert className="h-3 w-3" /> Validation requise
                            </Badge>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-600 dark:text-slate-400">
                          <span className="flex items-center gap-1.5">
                            <Phone className="h-3.5 w-3.5" /> {phone}
                          </span>
                          <span className="flex items-center gap-1.5">
                            <CreditCard className="h-3.5 w-3.5" /> {method}
                          </span>
                          <span className="flex items-center gap-1.5 font-mono text-xs">
                            <Hash className="h-3.5 w-3.5" /> {tx.reference_id ?? "-"}
                          </span>
                          <span className="text-xs text-slate-400">
                            {new Date(tx.created_at).toLocaleString("fr-FR")}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-500">
                          <span>Solde disponible après retrait :</span>
                          <span className="font-medium text-slate-700 dark:text-slate-300">
                            {Math.floor(tx.wallet?.available_balance ?? 0).toLocaleString("fr-FR")} F
                          </span>
                        </div>
                      </div>

                      {/* Montant + actions */}
                      <div className="flex flex-col items-end gap-3 shrink-0">
                        <p className={`text-2xl font-bold ${isLarge ? "text-amber-600 dark:text-amber-400" : "text-slate-900 dark:text-slate-100"}`}>
                          {Math.floor(tx.amount).toLocaleString("fr-FR")} F
                        </p>
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            className="h-9 px-4 bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                            onClick={() => onApproveWithdrawal(tx.id)}
                          >
                            <CheckCircle2 className="h-4 w-4" /> Approuver
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-9 px-4 border-red-200 text-red-600 hover:bg-red-50 dark:border-red-800 dark:text-red-400 dark:hover:bg-red-950 gap-1.5"
                            onClick={() => onRejectWithdrawal(tx.id)}
                          >
                            <XCircle className="h-4 w-4" /> Rejeter
                          </Button>
                        </div>
                      </div>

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
