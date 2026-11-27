import { Search, Download, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { PaginationControls } from "./PaginationControls";

interface AdminPlansProps {
  searchPlans: string;
  setSearchPlans: (s: string) => void;
  filterPlanStatus: string;
  setFilterPlanStatus: (s: string) => void;
  exportPlans: () => void;
  paginatedPlans: any[];
  pagePlans: number;
  setPagePlans: (p: number) => void;
  totalPages: number;
  totalResults: number;
  statusBadgeClass: (status: string) => string;
  onDelete: (id: number, name: string) => void;
}

export const AdminPlans = ({
  searchPlans, setSearchPlans, filterPlanStatus, setFilterPlanStatus,
  exportPlans, paginatedPlans, pagePlans, setPagePlans, totalPages,
  totalResults, statusBadgeClass, onDelete
}: AdminPlansProps) => {
  return (
    <Card className="border-slate-100 dark:border-slate-800 shadow-lg animate-in fade-in duration-500">
      <CardHeader>
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div>
            <CardTitle>Suivi des Cotisations Individuelles</CardTitle>
            <CardDescription>Vue d'ensemble des plans d'épargne personnels.</CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Nom du plan ou client..."
                className="pl-9 h-9 w-52"
                value={searchPlans}
                onChange={e => { setSearchPlans(e.target.value); setPagePlans(1); }}
              />
            </div>
            <select
              className="h-9 px-3 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-700 dark:text-slate-300"
              value={filterPlanStatus}
              onChange={e => { setFilterPlanStatus(e.target.value); setPagePlans(1); }}
            >
              <option value="all">Tous les statuts</option>
              <option value="active">Actif</option>
              <option value="pending">En attente</option>
              <option value="frozen">Gelé</option>
              <option value="completed">Complété</option>
            </select>
            <Button variant="outline" size="sm" className="h-9" onClick={exportPlans}>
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
                <th className="pb-4 px-4">Client</th>
                <th className="pb-4 px-2">Nom du Plan</th>
                <th className="pb-4 px-2">Cible</th>
                <th className="pb-4 px-2">Épargné</th>
                <th className="pb-4 px-2">Statut</th>
                <th className="pb-4 px-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50 dark:divide-slate-900">
              {paginatedPlans.length === 0 ? (
                <tr><td colSpan={6} className="py-20 text-center text-slate-400 italic">Aucune cotisation trouvée</td></tr>
              ) : (
                paginatedPlans.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-900/50 transition-colors">
                    <td className="py-4 px-4">
                      <div className="font-medium">{p.user?.name}</div>
                      <div className="text-xs text-slate-500">{p.user?.email}</div>
                    </td>
                    <td className="py-4 px-2 font-medium">{p.name}</td>
                    <td className="py-4 px-2 font-semibold text-emerald-600">{Math.floor(p.target_amount || 0).toLocaleString()} F</td>
                    <td className="py-4 px-2 font-semibold">{Math.floor(p.current_amount || 0).toLocaleString()} F</td>
                    <td className="py-4 px-2">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${statusBadgeClass(p.status)}`}>
                        {p.status}
                      </span>
                    </td>
                    <td className="py-4 px-2 text-right">
                      {p.can_delete !== false && (
                        <Button
                          variant="ghost" size="sm"
                          onClick={() => onDelete(p.id, p.name)}
                          className="text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-900/20"
                          title="Supprimer ce plan"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <PaginationControls
          page={pagePlans}
          totalPages={totalPages}
          total={totalResults}
          onPageChange={setPagePlans}
        />
      </CardContent>
    </Card>
  );
};
