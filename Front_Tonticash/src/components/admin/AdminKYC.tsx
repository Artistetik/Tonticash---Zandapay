import { ShieldCheck, User, CheckCircle, XCircle, Clock, ExternalLink } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface KYCItem {
  id: number;
  name: string;
  email: string;
  kyc_status: string;
  kyc_session_id: string | null;
  created_at: string;
}

interface AdminKYCProps {
  pendingKYC: KYCItem[];
  onApprove: (id: number) => void;
  onReject: (id: number) => void;
}

const STATUS_CONFIG: Record<string, { label: string; color: string }> = {
  pending:   { label: "En attente", color: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400" },
  in_review: { label: "En examen",  color: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400" },
};

export const AdminKYC = ({ pendingKYC, onApprove, onReject }: AdminKYCProps) => {
  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <Card className="border-slate-100 dark:border-slate-800 shadow-lg">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-amber-500" />
            Vérifications en attente
          </CardTitle>
          <CardDescription>
            Approuvez ou rejetez les demandes de vérification d'identité.
            Les documents sont consultables sur le{" "}
            <a
              href="https://app.didit.me"
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary underline underline-offset-2 inline-flex items-center gap-1"
            >
              dashboard Didit <ExternalLink className="h-3 w-3" />
            </a>
          </CardDescription>
        </CardHeader>
        <CardContent>
          {pendingKYC.length === 0 ? (
            <div className="py-12 text-center text-slate-500">
              <ShieldCheck className="h-12 w-12 mx-auto mb-3 opacity-20" />
              <p>Aucune demande en attente</p>
            </div>
          ) : (
            <div className="space-y-3">
              {pendingKYC.map((kyc) => {
                const statusConf = STATUS_CONFIG[kyc.kyc_status] ?? STATUS_CONFIG.pending;
                const submittedAt = new Date(kyc.created_at).toLocaleDateString("fr-FR", {
                  day: "numeric", month: "short", year: "numeric",
                });
                return (
                  <div
                    key={kyc.id}
                    className="flex items-center justify-between gap-4 p-4 rounded-xl border border-slate-100 dark:border-slate-800 bg-white dark:bg-[#111111] hover:shadow-sm transition-shadow"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-10 w-10 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                        <User className="h-5 w-5 text-slate-400" />
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                          {kyc.name}
                        </p>
                        <p className="text-xs text-slate-500 truncate">{kyc.email}</p>
                        <div className="flex items-center gap-2 mt-1">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${statusConf.color}`}>
                            <Clock className="h-2.5 w-2.5" />
                            {statusConf.label}
                          </span>
                          <span className="text-[10px] text-slate-400">{submittedAt}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <Button
                        size="sm"
                        className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-8 gap-1.5"
                        onClick={() => onApprove(kyc.id)}
                      >
                        <CheckCircle className="h-3.5 w-3.5" /> Approuver
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-red-500 hover:text-red-600 border-red-200 hover:bg-red-50 dark:border-red-800 dark:hover:bg-red-900/20 text-xs h-8 gap-1.5"
                        onClick={() => onReject(kyc.id)}
                      >
                        <XCircle className="h-3.5 w-3.5" /> Rejeter
                      </Button>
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
