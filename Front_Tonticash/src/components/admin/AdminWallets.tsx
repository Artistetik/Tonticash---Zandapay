import { Search, Eye } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { PaginationControls } from "./PaginationControls";

interface AdminWalletsProps {
  searchWallets: string;
  setSearchWallets: (s: string) => void;
  pageWallets: number;
  setPageWallets: (p: number) => void;
  paginatedWallets: any[];
  totalPages: number;
  totalResults: number;
  onOpenDetail: (u: any) => void;
  users: any[];
}

export const AdminWallets = ({
  searchWallets, setSearchWallets, pageWallets, setPageWallets,
  paginatedWallets, totalPages, totalResults, onOpenDetail, users
}: AdminWalletsProps) => {
  return (
    <Card className="border-slate-100 dark:border-slate-800 shadow-lg animate-in fade-in duration-500">
      <CardHeader>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <CardTitle>Surveillance des Portefeuilles</CardTitle>
            <CardDescription>État financier actuel des comptes utilisateurs.</CardDescription>
          </div>
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Nom ou email..."
              className="pl-9 h-9 w-52"
              value={searchWallets}
              onChange={e => { setSearchWallets(e.target.value); setPageWallets(1); }}
            />
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-100 dark:border-slate-800">
              <tr className="text-left font-medium text-slate-500">
                <th className="pb-4 px-4">Utilisateur</th>
                <th className="pb-4 px-2">Solde Actuel</th>
                <th className="pb-4 px-2">Dépôts Cumulés</th>
                <th className="pb-4 px-2">Retraits Cumulés</th>
                <th className="pb-4 px-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50 dark:divide-slate-900">
              {paginatedWallets.length === 0 ? (
                <tr><td colSpan={5} className="py-20 text-center text-slate-400 italic">Aucun portefeuille trouvé</td></tr>
              ) : (
                paginatedWallets.map((w) => (
                  <tr key={w.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-900/50 transition-colors">
                    <td className="py-4 px-4">
                      <div className="font-medium">{w.user?.name}</div>
                      <div className="text-xs text-slate-500">{w.user?.email}</div>
                    </td>
                    <td className="py-4 px-2">
                      <div className="font-bold text-emerald-600">{Math.floor(w.balance || 0).toLocaleString()} F</div>
                    </td>
                    <td className="py-4 px-2">{Math.floor(w.total_deposited || 0).toLocaleString()} F</td>
                    <td className="py-4 px-2">{Math.floor(w.total_withdrawn || 0).toLocaleString()} F</td>
                    <td className="py-4 px-2 text-right">
                      <Button
                        variant="ghost" size="sm"
                        onClick={() => {
                          const found = users.find(u => u.id === (w.user_id ?? w.user?.id));
                          if (found) onOpenDetail(found);
                        }}
                      >
                        <Eye className="h-4 w-4 mr-1" /> Détails
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <PaginationControls
          page={pageWallets}
          totalPages={totalPages}
          total={totalResults}
          onPageChange={setPageWallets}
        />
      </CardContent>
    </Card>
  );
};
