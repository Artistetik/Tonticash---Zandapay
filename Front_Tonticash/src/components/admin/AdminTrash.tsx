import { CheckCircle2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface AdminTrashProps {
  trash: { deleted_users: any[]; deleted_plans: any[] };
  onRestoreUser: (id: number, name: string) => void;
  onRestorePlan: (id: number, name: string) => void;
}

export const AdminTrash = ({ trash, onRestoreUser, onRestorePlan }: AdminTrashProps) => {
  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <Card className="border-amber-100 dark:border-amber-900/30 shadow-lg">
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-amber-700 dark:text-amber-400">Comptes archivés</CardTitle>
            <CardDescription>Ces comptes sont masqués mais toutes leurs données sont intactes. Restaurez-les à tout moment.</CardDescription>
          </div>
          <Badge variant="outline" className="text-amber-600 border-amber-300">{trash.deleted_users.length}</Badge>
        </CardHeader>
        <CardContent>
          {trash.deleted_users.length === 0 ? (
            <p className="text-center text-slate-400 italic py-8">Aucun compte archivé</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-slate-100 dark:border-slate-800">
                  <tr className="text-left font-medium text-slate-500">
                    <th className="pb-3 px-2">Compte</th>
                    <th className="pb-3 px-2">Archivé le</th>
                    <th className="pb-3 px-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50 dark:divide-slate-900">
                  {trash.deleted_users.map((u) => (
                    <tr key={u.id} className="hover:bg-amber-50/30 dark:hover:bg-amber-900/10">
                      <td className="py-3 px-2">
                        <div className="font-medium">{u.name}</div>
                        <div className="text-xs text-slate-500">{u.email}</div>
                      </td>
                      <td className="py-3 px-2 text-xs text-slate-500">
                        {new Date(u.deleted_at).toLocaleString("fr-FR")}
                      </td>
                      <td className="py-3 px-2 text-right">
                        <Button
                          size="sm" variant="outline"
                          className="text-emerald-600 border-emerald-200 hover:bg-emerald-50 dark:hover:bg-emerald-900/20"
                          onClick={() => onRestoreUser(u.id, u.name)}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Restaurer
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="border-amber-100 dark:border-amber-900/30 shadow-lg">
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-amber-700 dark:text-amber-400">Plans & Tontines archivés</CardTitle>
            <CardDescription>Toutes les données financières sont conservées. Restaurez pour rendre le plan à nouveau accessible.</CardDescription>
          </div>
          <Badge variant="outline" className="text-amber-600 border-amber-300">{trash.deleted_plans.length}</Badge>
        </CardHeader>
        <CardContent>
          {trash.deleted_plans.length === 0 ? (
            <p className="text-center text-slate-400 italic py-8">Aucun plan archivé</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-slate-100 dark:border-slate-800">
                  <tr className="text-left font-medium text-slate-500">
                    <th className="pb-3 px-2">Plan</th>
                    <th className="pb-3 px-2">Propriétaire</th>
                    <th className="pb-3 px-2">Montant épargné</th>
                    <th className="pb-3 px-2">Archivé le</th>
                    <th className="pb-3 px-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50 dark:divide-slate-900">
                  {trash.deleted_plans.map((p) => (
                    <tr key={p.id} className="hover:bg-amber-50/30 dark:hover:bg-amber-900/10">
                      <td className="py-3 px-2">
                        <div className="font-medium">{p.name}</div>
                        <Badge variant="outline" className="text-[10px] h-4 mt-0.5">{p.type === "group" ? "Tontine" : "Cotisation"}</Badge>
                      </td>
                      <td className="py-3 px-2 text-xs text-slate-500">{p.user?.name || `#${p.user_id}`}</td>
                      <td className="py-3 px-2 font-semibold text-emerald-600">{Math.floor(p.current_amount || 0).toLocaleString()} F</td>
                      <td className="py-3 px-2 text-xs text-slate-500">
                        {new Date(p.deleted_at).toLocaleString("fr-FR")}
                      </td>
                      <td className="py-3 px-2 text-right">
                        <Button
                          size="sm" variant="outline"
                          className="text-emerald-600 border-emerald-200 hover:bg-emerald-50 dark:hover:bg-emerald-900/20"
                          onClick={() => onRestorePlan(p.id, p.name)}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Restaurer
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
