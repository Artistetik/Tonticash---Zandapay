import { Search, Download } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { PaginationControls } from "./PaginationControls";

interface AdminTransactionsProps {
  searchTx: string;
  setSearchTx: (s: string) => void;
  filterTxType: string;
  setFilterTxType: (t: string) => void;
  filterTxStatus: string;
  setFilterTxStatus: (s: string) => void;
  exportTransactions: () => void;
  paginatedTx: any[];
  pageTx: number;
  setPageTx: (p: number) => void;
  totalPages: number;
  totalResults: number;
  statusBadgeClass: (status: string) => string;
}

export const AdminTransactions = ({
  searchTx, setSearchTx, filterTxType, setFilterTxType, filterTxStatus,
  setFilterTxStatus, exportTransactions, paginatedTx, pageTx, setPageTx,
  totalPages, totalResults, statusBadgeClass
}: AdminTransactionsProps) => {
  return (
    <Card className="border-slate-100 dark:border-slate-800 shadow-lg animate-in fade-in duration-500">
      <CardHeader>
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div>
            <CardTitle>Journal Global des Transactions</CardTitle>
            <CardDescription>Historique complet incluant les échecs et succès.</CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Nom ou référence..."
                className="pl-9 h-9 w-48"
                value={searchTx}
                onChange={e => { setSearchTx(e.target.value); setPageTx(1); }}
              />
            </div>
            <select
              className="h-9 px-3 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-700 dark:text-slate-300"
              value={filterTxType}
              onChange={e => { setFilterTxType(e.target.value); setPageTx(1); }}
            >
              <option value="all">Tous les types</option>
              <option value="deposit">Dépôt</option>
              <option value="withdrawal">Retrait</option>
            </select>
            <select
              className="h-9 px-3 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-700 dark:text-slate-300"
              value={filterTxStatus}
              onChange={e => { setFilterTxStatus(e.target.value); setPageTx(1); }}
            >
              <option value="all">Tous les statuts</option>
              <option value="completed">Succès</option>
              <option value="failed">Échoué</option>
              <option value="pending">En attente</option>
            </select>
            <Button variant="outline" size="sm" className="h-9" onClick={exportTransactions}>
              <Download className="h-4 w-4 mr-1" /> Excel
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-100 dark:border-slate-800">
              <tr className="text-left font-medium text-slate-500">
                <th className="pb-4 px-4">Date & Heure</th>
                <th className="pb-4 px-2">Utilisateur</th>
                <th className="pb-4 px-2">Type</th>
                <th className="pb-4 px-2">Montant</th>
                <th className="pb-4 px-2">Statut</th>
                <th className="pb-4 px-2">Référence</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50 dark:divide-slate-900">
              {paginatedTx.length === 0 ? (
                <tr><td colSpan={6} className="py-20 text-center text-slate-400 italic">Aucune transaction trouvée</td></tr>
              ) : (
                paginatedTx.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-900/50 transition-colors">
                    <td className="py-4 px-4 text-xs text-slate-500">
                      {new Date(tx.created_at).toLocaleString("fr-FR")}
                    </td>
                    <td className="py-4 px-2">
                      <div className="font-medium">{tx.user?.name}</div>
                    </td>
                    <td className="py-4 px-2">
                      <span className={tx.type === "deposit" ? "text-emerald-600" : "text-amber-600 font-medium"}>
                        {tx.type === "deposit" ? "Dépôt" : "Retrait"}
                      </span>
                    </td>
                    <td className="py-4 px-2 font-bold">{Math.floor(tx.amount || 0).toLocaleString()} F</td>
                    <td className="py-4 px-2">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${statusBadgeClass(tx.status)}`}>
                        {tx.status === "completed" ? "Succès" : tx.status === "failed" ? "Échoué" : tx.status}
                      </span>
                    </td>
                    <td className="py-4 px-2 text-xs font-mono">{tx.reference_id || tx.feda_reference || "-"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <PaginationControls
          page={pageTx}
          totalPages={totalPages}
          total={totalResults}
          onPageChange={setPageTx}
        />
      </CardContent>
    </Card>
  );
};
