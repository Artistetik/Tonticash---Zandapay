import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Download, Users, FileText, Activity } from "lucide-react";

interface Props {
  open: boolean;
  onClose: () => void;
  onExportUsers: () => void;
  onExportPlans: () => void;
  onExportTransactions: () => void;
  counts: { users: number; plans: number; transactions: number };
}

export function AdminExportModal({ open, onClose, onExportUsers, onExportPlans, onExportTransactions, counts }: Props) {
  return (
    <Dialog open={open} onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Download className="h-5 w-5 text-emerald-500" />
            Exporter des données
          </DialogTitle>
          <DialogDescription>
            Téléchargez un fichier CSV compatible Excel (encodage UTF-8 avec BOM).
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 pt-2">
          <Button
            variant="outline"
            className="w-full justify-start gap-3 h-12"
            onClick={() => { onExportUsers(); onClose(); }}
          >
            <Users className="h-5 w-5 text-blue-500" />
            <div className="text-left">
              <p className="font-medium">Liste des utilisateurs</p>
              <p className="text-xs text-slate-500">{counts.users} utilisateurs</p>
            </div>
          </Button>
          <Button
            variant="outline"
            className="w-full justify-start gap-3 h-12"
            onClick={() => { onExportPlans(); onClose(); }}
          >
            <FileText className="h-5 w-5 text-emerald-500" />
            <div className="text-left">
              <p className="font-medium">Liste des plans</p>
              <p className="text-xs text-slate-500">{counts.plans} cotisations</p>
            </div>
          </Button>
          <Button
            variant="outline"
            className="w-full justify-start gap-3 h-12"
            onClick={() => { onExportTransactions(); onClose(); }}
          >
            <Activity className="h-5 w-5 text-amber-500" />
            <div className="text-left">
              <p className="font-medium">Toutes les transactions</p>
              <p className="text-xs text-slate-500">{counts.transactions} opérations</p>
            </div>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
