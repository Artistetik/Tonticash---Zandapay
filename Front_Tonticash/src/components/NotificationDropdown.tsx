import { useNavigate } from "react-router-dom";
import { Bell } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useNotifications, Notification } from "@/hooks/useNotifications";

export function NotificationDropdown() {
  const navigate = useNavigate();
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications();

  const getEmoji = (type: string, title: string): string => {
    const t = title.toLowerCase();
    // Contextes spécifiques d'abord
    if (t.includes('refusé') || t.includes('refus'))                           return '🚫';
    if (t.includes('retrait'))                                                  return '💸';
    if (t.includes('dépôt') || t.includes('depot') || t.includes('recharg'))   return '💰';
    if (t.includes('retard') || t.includes('manqué'))                          return '⏰';
    if (t.includes('cotisation'))                                               return '📆';
    if (t.includes('remboursement'))                                            return '↩️';
    if (t.includes('débloqué') || t.includes('debloqu') || t.includes('libér')) return '🔓';
    if (t.includes('gelé') || t.includes('bloqué') || t.includes('verrouill')) return '🔒';
    if (t.includes('invitation') || t.includes('invit'))                       return '🤝';
    if (t.includes('tontine') || t.includes('groupe'))                         return '👥';
    if (t.includes('membre'))                                                   return '👤';
    if (t.includes('tour') || t.includes('rotation'))                          return '🔄';
    if (t.includes('versement') || t.includes('paiement'))                     return '💳';
    if (t.includes('plan') || t.includes('objectif'))                          return '🎯';
    if (t.includes('sécurité') || t.includes('mot de passe'))                  return '🔐';
    if (t.includes('bienvenu') || t.includes('inscription'))                   return '🎉';
    // Fallback sur le type
    switch (type) {
      case 'success': return '✅';
      case 'warning': return '⚠️';
      case 'error':   return '❌';
      default:        return '💬';
    }
  };

  const handleNotificationClick = (notification: Notification) => {
    if (!notification.is_read) {
      markAsRead(notification.id);
    }

    if (notification.data && notification.data.actionUrl) {
      navigate(notification.data.actionUrl);
    }
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffHours < 1) return "À l'instant";
    if (diffHours < 24) return `Il y a ${diffHours}h`;
    if (diffDays === 1) return "Hier";
    return date.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative rounded-full hover:bg-accent"
          aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} non lues` : ""}`}
        >
          <Bell className="h-6 w-6 text-foreground" />
          {unreadCount > 0 && (
            <Badge
              variant="destructive"
              className="absolute -top-1 -right-1 h-5 w-5 flex items-center justify-center p-0 text-xs shadow-sm border border-background"
            >
              {unreadCount}
            </Badge>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 bg-card/95 backdrop-blur-xl border border-border shadow-2xl rounded-2xl">
        <DropdownMenuLabel className="flex items-center justify-between p-4">
          <span className="font-bold text-foreground">Notifications</span>
          {unreadCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="h-auto p-0 text-xs text-emerald-600 hover:text-emerald-700 hover:bg-transparent font-medium"
              onClick={() => markAllAsRead()}
            >
              Tout marquer comme lu
            </Button>
          )}
        </DropdownMenuLabel>
        <DropdownMenuSeparator className="bg-border" />
        <ScrollArea className="h-[400px]">
          {notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center text-muted-foreground">
              <div className="h-12 w-12 bg-muted rounded-full flex items-center justify-center mb-3">
                <Bell className="h-6 w-6 text-muted-foreground/40" />
              </div>
              <p className="text-sm font-medium">
                Aucune notification
              </p>
            </div>
          ) : (
            <div className="p-2 space-y-1">
              {notifications.map((notification) => (
                <DropdownMenuItem
                  key={notification.id}
                  className={`flex items-start gap-3 p-3 cursor-pointer rounded-xl transition-colors ${!notification.is_read ? "bg-emerald-500/10 dark:bg-emerald-500/20" : "hover:bg-accent"
                    }`}
                  onClick={() => handleNotificationClick(notification)}
                >
                  <div className={`mt-0.5 flex-shrink-0 h-9 w-9 rounded-full flex items-center justify-center text-[18px] select-none ${!notification.is_read ? "bg-white dark:bg-slate-900 shadow-sm" : "bg-muted"
                    }`}>
                    {getEmoji(notification.type, notification.title)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className={`text-sm ${!notification.is_read ? "font-semibold text-foreground" : "font-medium text-foreground/80"}`}>
                        {notification.title}
                      </p>
                    </div>
                    <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">
                      {notification.message}
                    </p>
                    <p className="text-[10px] text-muted-foreground/60 mt-1.5 font-medium">
                      {formatDate(notification.created_at)}
                    </p>
                  </div>
                  {!notification.is_read && (
                    <div className="h-2 w-2 rounded-full bg-emerald-500 flex-shrink-0 mt-2" />
                  )}
                </DropdownMenuItem>
              ))}
            </div>
          )}
        </ScrollArea>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
