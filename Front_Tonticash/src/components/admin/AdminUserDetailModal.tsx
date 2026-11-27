import { useState, useEffect } from "react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RefreshCw, Bell, ArrowUpRight, ArrowDownLeft, Users, FileDown } from "lucide-react";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { AdminAnalyticsPDFModal } from "./AdminAnalyticsPDFModal";

interface UserDetailsData {
  user: any;
  plans: any[];
  wallet: any;
  transactions: any[];
}

function statusBadgeClass(status: string): string {
  switch (status) {
    case "completed": return "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300";
    case "failed":    return "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300";
    case "active":    return "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300";
    case "pending":   return "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-300";
    case "frozen":    return "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300";
    default:          return "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400";
  }
}

interface Props {
  user: any | null;
  onClose: () => void;
  onNotify: (user: any) => void;
}

export function AdminUserDetailModal({ user, onClose, onNotify }: Props) {
  const [data, setData] = useState<UserDetailsData | null>(null);
  const [loading, setLoading] = useState(false);
  const [showAnalyticsPDF, setShowAnalyticsPDF] = useState(false);

  useEffect(() => {
    if (!user) { setData(null); return; }
    setData(null);
    setLoading(true);
    api.get(`/admin/users/${user.id}/details`)
      .then(r => setData(r.data))
      .catch(() => toast.error("Impossible de charger les détails de l'utilisateur"))
      .finally(() => setLoading(false));
  }, [user?.id]);

  return (
    <>
    <Dialog open={!!user} onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users className="h-5 w-5 text-amber-500" />
            Profil — {user?.name}
          </DialogTitle>
          <DialogDescription>{user?.email}</DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <RefreshCw className="h-6 w-6 animate-spin text-amber-500" />
            <span className="ml-2 text-slate-500">Chargement...</span>
          </div>
        ) : data ? (
          <div className="space-y-6 pt-2">
            {/* Informations générales */}
            <div className="grid grid-cols-2 gap-4 p-4 bg-slate-50 dark:bg-slate-900/50 rounded-xl">
              <div>
                <p className="text-xs text-slate-500 mb-0.5">Rôle</p>
                <Badge variant={data.user.role === "admin" ? "default" : "secondary"}>
                  {data.user.role === "admin" ? "Administrateur" : "Utilisateur"}
                </Badge>
              </div>
              <div>
                <p className="text-xs text-slate-500 mb-0.5">Statut du compte</p>
                <div className="flex items-center gap-1.5">
                  <div className={`h-2 w-2 rounded-full ${data.user.is_active ? "bg-emerald-500" : "bg-red-500"}`} />
                  <span className="text-sm font-medium">{data.user.is_active ? "Actif" : "Bloqué"}</span>
                </div>
              </div>
              <div>
                <p className="text-xs text-slate-500 mb-0.5">Téléphone</p>
                <span className="text-sm font-mono">{data.user.phone || "Non renseigné"}</span>
              </div>
              <div>
                <p className="text-xs text-slate-500 mb-0.5">Membre depuis</p>
                <span className="text-sm">{new Date(data.user.created_at).toLocaleDateString("fr-FR")}</span>
              </div>
              <div>
                <p className="text-xs text-slate-500 mb-0.5">Civilité</p>
                <span className="text-sm font-medium">
                  {data.user.civility === 'm' ? 'M.' : data.user.civility === 'mme' ? 'Mme' : '—'}
                </span>
              </div>
            </div>

            {/* Portefeuille */}
            {data.wallet && (
              <div>
                <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-3">Portefeuille</h4>
                <div className="grid grid-cols-3 gap-3">
                  <div className="p-3 bg-emerald-50 dark:bg-emerald-900/20 rounded-xl text-center">
                    <p className="text-xs text-slate-500 mb-1">Solde</p>
                    <p className="font-bold text-emerald-600">{Math.floor(data.wallet.balance || 0).toLocaleString()} F</p>
                  </div>
                  <div className="p-3 bg-slate-50 dark:bg-slate-900/50 rounded-xl text-center">
                    <p className="text-xs text-slate-500 mb-1">Dépôts</p>
                    <p className="font-bold">{Math.floor(data.wallet.total_deposited || 0).toLocaleString()} F</p>
                  </div>
                  <div className="p-3 bg-slate-50 dark:bg-slate-900/50 rounded-xl text-center">
                    <p className="text-xs text-slate-500 mb-1">Retraits</p>
                    <p className="font-bold">{Math.floor(data.wallet.total_withdrawn || 0).toLocaleString()} F</p>
                  </div>
                </div>
              </div>
            )}

            {/* Plans d'épargne */}
            {data.plans.length > 0 && (
              <div>
                <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-3">
                  Plans d'épargne ({data.plans.length})
                </h4>
                <div className="space-y-2">
                  {data.plans.map((p: any) => (
                    <div key={p.id} className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-900/50 rounded-lg">
                      <div>
                        <p className="font-medium text-sm">{p.name}</p>
                        <p className="text-xs text-slate-500">{p.actual_contributions || 0}/{p.expected_contributions || 0} cotisations</p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-sm text-emerald-600">{Math.floor(p.current_amount || 0).toLocaleString()} F</p>
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium ${statusBadgeClass(p.status)}`}>
                          {p.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Transactions récentes */}
            {data.transactions.length > 0 && (
              <div>
                <h4 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-3">
                  Transactions récentes ({data.transactions.length})
                </h4>
                <div className="space-y-2">
                  {data.transactions.slice(0, 8).map((tx: any) => (
                    <div key={tx.id} className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-900/50 rounded-lg">
                      <div className="flex items-center gap-2">
                        <div className={`h-7 w-7 rounded-full flex items-center justify-center ${tx.type === "deposit" ? "bg-emerald-100 text-emerald-600" : "bg-amber-100 text-amber-600"}`}>
                          {tx.type === "deposit" ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownLeft className="h-3.5 w-3.5" />}
                        </div>
                        <div>
                          <p className="text-xs font-medium">{tx.type === "deposit" ? "Dépôt" : "Retrait"}</p>
                          <p className="text-[10px] text-slate-400">{new Date(tx.created_at).toLocaleDateString("fr-FR")}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className={`font-bold text-sm ${tx.type === "deposit" ? "text-emerald-600" : "text-amber-600"}`}>
                          {tx.type === "deposit" ? "+" : "-"}{Math.floor(tx.amount || 0).toLocaleString()} F
                        </p>
                        <span className={`inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-medium ${statusBadgeClass(tx.status)}`}>
                          {tx.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Actions rapides */}
            {user && data.user.id !== user.id && (
              <div className="flex gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <Button
                  variant="outline"
                  className="flex-1 text-blue-600 border-blue-200 hover:bg-blue-50"
                  onClick={() => { onNotify(user); onClose(); }}
                >
                  <Bell className="h-4 w-4 mr-2" /> Notifier
                </Button>
                <Button
                  variant="outline"
                  className="flex-1 text-emerald-600 border-emerald-200 hover:bg-emerald-50"
                  onClick={() => setShowAnalyticsPDF(true)}
                >
                  <FileDown className="h-4 w-4 mr-2" /> Rapport PDF
                </Button>
              </div>
            )}
          </div>
        ) : (
          <p className="text-center text-slate-400 py-8">Impossible de charger les données.</p>
        )}
      </DialogContent>
    </Dialog>

    <AdminAnalyticsPDFModal
      user={showAnalyticsPDF ? user : null}
      onClose={() => setShowAnalyticsPDF(false)}
    />
    </>
  );
}
