import { Search, Download, Eye, Bell, XCircle, CheckCircle2, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PaginationControls } from "./PaginationControls";

interface AdminUsersProps {
  users: any[];
  searchUsers: string;
  setSearchUsers: (s: string) => void;
  filterUserRole: string;
  setFilterUserRole: (r: string) => void;
  filterUserStatus: string;
  setFilterUserStatus: (s: string) => void;
  exportUsers: () => void;
  paginatedUsers: any[];
  pageUsers: number;
  setPageUsers: (p: number) => void;
  totalPages: number;
  totalResults: number;
  currentUser: any;
  onOpenDetail: (u: any) => void;
  onOpenNotify: (u: any) => void;
  onToggleStatus: (id: number) => void;
  onDelete: (id: number, name: string) => void;
}

export const AdminUsers = ({
  users, searchUsers, setSearchUsers, filterUserRole, setFilterUserRole,
  filterUserStatus, setFilterUserStatus, exportUsers, paginatedUsers,
  pageUsers, setPageUsers, totalPages, totalResults, currentUser,
  onOpenDetail, onOpenNotify, onToggleStatus, onDelete
}: AdminUsersProps) => {
  return (
    <Card className="border-slate-100 dark:border-slate-800 shadow-lg animate-in fade-in duration-500">
      <CardHeader>
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div>
            <CardTitle>Base Utilisateurs</CardTitle>
            <CardDescription>Gérez les accès et surveillez l'activité.</CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Nom, email, téléphone..."
                className="pl-9 h-9 w-52"
                value={searchUsers}
                onChange={e => { setSearchUsers(e.target.value); setPageUsers(1); }}
              />
            </div>
            <select
              className="h-9 px-3 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-700 dark:text-slate-300"
              value={filterUserRole}
              onChange={e => { setFilterUserRole(e.target.value); setPageUsers(1); }}
            >
              <option value="all">Tous les rôles</option>
              <option value="user">Utilisateur</option>
              <option value="admin">Admin</option>
            </select>
            <select
              className="h-9 px-3 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-700 dark:text-slate-300"
              value={filterUserStatus}
              onChange={e => { setFilterUserStatus(e.target.value); setPageUsers(1); }}
            >
              <option value="all">Tous les statuts</option>
              <option value="active">Actif</option>
              <option value="blocked">Bloqué</option>
            </select>
            <Button variant="outline" size="sm" className="h-9" onClick={exportUsers}>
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
                <th className="pb-4 px-4">Membre</th>
                <th className="pb-4 px-2">Rôle</th>
                <th className="pb-4 px-2">Téléphone</th>
                <th className="pb-4 px-2">Plans</th>
                <th className="pb-4 px-2">Statut</th>
                <th className="pb-4 px-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50 dark:divide-slate-900">
              {paginatedUsers.length === 0 ? (
                <tr><td colSpan={6} className="py-16 text-center text-slate-400 italic">Aucun utilisateur trouvé</td></tr>
              ) : (
                paginatedUsers.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-900/50 transition-colors">
                    <td className="py-4 px-4">
                      <div className="font-medium">
                        {u.civility && (
                          <span className="text-xs font-medium text-slate-400 dark:text-slate-500 mr-1">
                            {u.civility === 'm' ? 'M.' : 'Mme'}
                          </span>
                        )}
                        {u.name}
                      </div>
                      <div className="text-xs text-slate-500">{u.email}</div>
                    </td>
                    <td className="py-4 px-2">
                      <Badge variant={u.role === "admin" ? "default" : "secondary"}>
                        {u.role === "admin" ? "Administrateur" : "Utilisateur"}
                      </Badge>
                    </td>
                    <td className="py-4 px-2 font-mono text-xs">{u.phone || "-"}</td>
                    <td className="py-4 px-2">{u.plans_count || 0} plans</td>
                    <td className="py-4 px-2">
                      <div className="flex items-center gap-1.5">
                        <div className={`h-2 w-2 rounded-full ${u.is_active ? "bg-emerald-500" : "bg-red-500"}`} />
                        <span className="text-xs">{u.is_active ? "Actif" : "Bloqué"}</span>
                      </div>
                    </td>
                    <td className="py-4 px-2 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost" size="sm"
                          onClick={() => onOpenDetail(u)}
                          className="text-slate-500 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                          title="Voir le profil complet"
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        {u.id !== currentUser?.id && (
                          <Button
                            variant="ghost" size="sm"
                            onClick={() => onOpenNotify(u)}
                            className="text-blue-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/20"
                            title="Envoyer une notification"
                          >
                            <Bell className="h-4 w-4" />
                          </Button>
                        )}
                        {u.id !== currentUser?.id && u.role !== "admin" && (
                          <Button
                            variant="ghost" size="sm"
                            onClick={() => onToggleStatus(u.id)}
                            className={u.is_active ? "text-red-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20" : "text-emerald-500 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-900/20"}
                            title={u.is_active ? "Bloquer ce compte" : "Activer ce compte"}
                          >
                            {u.is_active ? <XCircle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
                          </Button>
                        )}
                        {u.id !== currentUser?.id && u.role !== "admin" && (
                          <Button
                            variant="ghost" size="sm"
                            onClick={() => onDelete(u.id, u.name)}
                            className="text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-900/20"
                            title="Archiver ce compte"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                        {u.id === currentUser?.id && (
                          <span className="text-xs text-muted-foreground px-2">Votre compte</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <PaginationControls
          page={pageUsers}
          totalPages={totalPages}
          total={totalResults}
          onPageChange={setPageUsers}
        />
      </CardContent>
    </Card>
  );
};
