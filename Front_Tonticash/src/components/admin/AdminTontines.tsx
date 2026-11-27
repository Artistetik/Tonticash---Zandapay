import { Search, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { PaginationControls } from "./PaginationControls";

interface AdminTontinesProps {
  searchTontines: string;
  setSearchTontines: (s: string) => void;
  filterTontineStatus: string;
  setFilterTontineStatus: (s: string) => void;
  paginatedTontines: any[];
  pageTontines: number;
  setPageTontines: (p: number) => void;
  totalPages: number;
  totalResults: number;
  statusBadgeClass: (status: string) => string;
  onDelete: (id: number, name: string) => void;
}

export const AdminTontines = ({
  searchTontines, setSearchTontines, filterTontineStatus, setFilterTontineStatus,
  paginatedTontines, pageTontines, setPageTontines, totalPages,
  totalResults, statusBadgeClass, onDelete
}: AdminTontinesProps) => {
  return (
    <Card className="border-slate-100 dark:border-slate-800 shadow-lg animate-in fade-in duration-500">
      <CardHeader>
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div>
            <CardTitle>Gestion des Tontines Groupées</CardTitle>
            <CardDescription>Surveillance des cercles d'épargne et des membres.</CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Nom tontine ou créateur..."
                className="pl-9 h-9 w-52"
                value={searchTontines}
                onChange={e => { setSearchTontines(e.target.value); setPageTontines(1); }}
              />
            </div>
            <select
              className="h-9 px-3 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-700 dark:text-slate-300"
              value={filterTontineStatus}
              onChange={e => { setFilterTontineStatus(e.target.value); setPageTontines(1); }}
            >
              <option value="all">Tous les statuts</option>
              <option value="active">Actif</option>
              <option value="pending">En attente</option>
              <option value="completed">Terminé</option>
            </select>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-100 dark:border-slate-800">
              <tr className="text-left font-medium text-slate-500">
                <th className="pb-4 px-4">Créateur</th>
                <th className="pb-4 px-2">Nom Tontine</th>
                <th className="pb-4 px-2">Membres</th>
                <th className="pb-4 px-2">Cotisation</th>
                <th className="pb-4 px-2">Statut</th>
                <th className="pb-4 px-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50 dark:divide-slate-900">
              {paginatedTontines.length === 0 ? (
                <tr><td colSpan={6} className="py-20 text-center text-slate-400 italic">Aucune tontine trouvée</td></tr>
              ) : (
                paginatedTontines.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-900/50 transition-colors">
                    <td className="py-4 px-4">
                      <div className="font-medium">{t.user?.name}</div>
                      <div className="text-xs text-slate-500">{t.user?.email}</div>
                    </td>
                    <td className="py-4 px-2 font-bold text-emerald-700 dark:text-emerald-400">{t.name}</td>
                    <td className="py-4 px-2">
                      <div className="flex -space-x-2 overflow-hidden">
                        {t.members?.slice(0, 3).map((m: any, idx: number) => (
                          <div key={idx} className="inline-block h-6 w-6 rounded-full ring-2 ring-white dark:ring-slate-950 bg-emerald-500 flex items-center justify-center text-[10px] text-white">
                            {m.user?.name?.charAt(0)}
                          </div>
                        ))}
                        {t.members?.length > 3 && (
                          <div className="inline-block h-6 w-6 rounded-full ring-2 ring-white dark:ring-slate-950 bg-slate-200 dark:bg-slate-800 flex items-center justify-center text-[10px]">
                            +{t.members.length - 3}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="py-4 px-2">{Math.floor(t.contribution_amount || 0).toLocaleString()} F / {t.frequency}</td>
                    <td className="py-4 px-2">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${statusBadgeClass(t.status)}`}>
                        {t.status}
                      </span>
                    </td>
                    <td className="py-4 px-2 text-right">
                      {t.can_delete !== false && (
                        <Button
                          variant="ghost" size="sm"
                          onClick={() => onDelete(t.id, t.name)}
                          className="text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-900/20"
                          title="Supprimer cette tontine"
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
          page={pageTontines}
          totalPages={totalPages}
          total={totalResults}
          onPageChange={setPageTontines}
        />
      </CardContent>
    </Card>
  );
};
