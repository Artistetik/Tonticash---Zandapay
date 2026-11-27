import { ShieldCheck } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface AdminAuditLogsProps {
  auditLogs: any[];
}

export const AdminAuditLogs = ({ auditLogs }: AdminAuditLogsProps) => {
  return (
    <Card className="border-slate-100 dark:border-slate-800 shadow-lg animate-in fade-in duration-500">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-amber-500" />
          Journal d'audit — Actions administratives
        </CardTitle>
        <CardDescription>Traçabilité complète de toutes les actions sensibles effectuées par les administrateurs.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-slate-100 dark:border-slate-800">
              <tr className="text-left font-medium text-slate-500">
                <th className="pb-3 px-2">Date & Heure</th>
                <th className="pb-3 px-2">Administrateur</th>
                <th className="pb-3 px-2">Action</th>
                <th className="pb-3 px-2">Description</th>
                <th className="pb-3 px-2">IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50 dark:divide-slate-900">
              {auditLogs.length === 0 ? (
                <tr><td colSpan={5} className="py-10 text-center text-slate-400 italic">Aucune entrée dans le journal</td></tr>
              ) : (
                auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-900/50">
                    <td className="py-3 px-2 text-xs text-slate-500 whitespace-nowrap">
                      {new Date(log.created_at).toLocaleString("fr-FR")}
                    </td>
                    <td className="py-3 px-2">
                      <div className="font-medium text-xs">{log.admin_name || "Système"}</div>
                      <div className="text-[10px] text-slate-400">{log.admin_email}</div>
                    </td>
                    <td className="py-3 px-2">
                      <Badge
                        variant={log.action.startsWith("delete") ? "destructive" : "default"}
                        className={`text-[10px] h-5 ${log.action.startsWith("restore") ? "bg-emerald-100 text-emerald-700 border-emerald-200" : ""}`}
                      >
                        {log.action}
                      </Badge>
                    </td>
                    <td className="py-3 px-2 text-xs text-slate-600 dark:text-slate-400 max-w-xs truncate">{log.description}</td>
                    <td className="py-3 px-2 text-xs font-mono text-slate-400">{log.ip_address || "-"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
};
