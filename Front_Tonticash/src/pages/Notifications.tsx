import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Bell, Check, CheckCheck, Trash2, AlertCircle, Info, ChevronLeft, ChevronRight, Coins, Users, Shield } from "lucide-react";
import { api } from "@/lib/api";
import { EmptyState } from "@/components/EmptyState";
import { toast } from "sonner";

interface Notification {
  id: number;
  type: 'info' | 'success' | 'warning' | 'error';
  title: string;
  message: string;
  is_read: boolean;
  data?: any;
  created_at: string;
}

interface PaginatedResponse {
  data: Notification[];
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
}

const Notifications = () => {
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  // Filtres
  const [filterType, setFilterType] = useState<string>("all");
  const [filterRead, setFilterRead] = useState<string>("all");

  useEffect(() => {
    document.title = "Notifications — Zandapay";
  }, []);

  useEffect(() => {
    fetchNotifications();
  }, [currentPage, filterType, filterRead]);

  const fetchNotifications = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({
        page: currentPage.toString(),
        per_page: "20",
      });

      if (filterType !== "all") {
        params.append("type", filterType);
      }

      if (filterRead !== "all") {
        params.append("is_read", filterRead === "read" ? "true" : "false");
      }

      const response = await api.get<PaginatedResponse>(`/notifications?${params.toString()}`);
      setNotifications(response.data.data);
      setCurrentPage(response.data.current_page);
      setTotalPages(response.data.last_page);
      setTotal(response.data.total);
    } catch (error) {
      console.error("Failed to fetch notifications:", error);
      toast.error("Erreur lors du chargement des notifications");
    } finally {
      setLoading(false);
    }
  };

  const handleNotificationClick = async (notification: Notification) => {
    if (!notification.is_read) {
      await markAsRead(notification.id);
    }

    if (notification.data && notification.data.actionUrl) {
      navigate(notification.data.actionUrl);
    }
  };

  const markAsRead = async (id: number) => {
    try {
      await api.post(`/notifications/${id}/read`);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
      );
    } catch (error) {
      console.error("Failed to mark as read:", error);
    }
  };

  const markAllAsRead = async () => {
    try {
      await api.post("/notifications/read-all");
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      toast.success("Toutes les notifications marquées comme lues");
    } catch (error) {
      toast.error("Erreur lors de la mise à jour");
    }
  };

  const deleteNotification = async (id: number) => {
    try {
      await api.delete(`/notifications/${id}`);
      setNotifications((prev) => prev.filter((n) => n.id !== id));
      setTotal((prev) => prev - 1);
      toast.success("Notification supprimée");
    } catch (error) {
      toast.error("Erreur lors de la suppression");
    }
  };

  const deleteAllRead = async () => {
    try {
      const response = await api.delete("/notifications/read");
      toast.success(`${response.data.count} notification(s) supprimée(s)`);
      fetchNotifications();
    } catch (error) {
      toast.error("Erreur lors de la suppression");
    }
  };

  const getIcon = (type: string, title: string) => {
    const lowerTitle = title.toLowerCase();
    
    // Icone par catégorie (titre)
    if (lowerTitle.includes('wallet') || lowerTitle.includes('dépôt') || lowerTitle.includes('retrait') || lowerTitle.includes('cagnotte')) {
      return <Coins className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />;
    }
    if (lowerTitle.includes('tontine') || lowerTitle.includes('membre') || lowerTitle.includes('plan')) {
      return <Users className="h-4 w-4 text-blue-500" />;
    }
    if (lowerTitle.includes('sécurité') || lowerTitle.includes('mot de passe') || lowerTitle.includes('otp')) {
      return <Shield className="h-4 w-4 text-amber-500" />;
    }

    // Icone par type (fallback)
    switch (type) {
      case "success":
        return <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />;
      case "warning":
        return <AlertCircle className="h-4 w-4 text-amber-500" />;
      case "error":
        return <AlertCircle className="h-4 w-4 text-red-500" />;
      case "info":
      default:
        return <Info className="h-4 w-4 text-blue-500" />;
    }
  };

  const groupNotifications = () => {
    const groups: { [key: string]: Notification[] } = {
      "Aujourd'hui": [],
      "Hier": [],
      "Plus ancien": []
    };

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    notifications.forEach(n => {
      const d = new Date(n.created_at);
      d.setHours(0, 0, 0, 0);
      
      if (d.getTime() === today.getTime()) {
        groups["Aujourd'hui"].push(n);
      } else if (d.getTime() === yesterday.getTime()) {
        groups["Hier"].push(n);
      } else {
        groups["Plus ancien"].push(n);
      }
    });

    return groups;
  };

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
  };

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="font-display text-3xl font-bold">Notifications</h1>
        <p className="text-muted-foreground">
          Gérez vos notifications et restez informé
        </p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Bell className="h-5 w-5" />
                Toutes les notifications
                {unreadCount > 0 && (
                  <Badge variant="destructive" className="ml-2">
                    {unreadCount} non lues
                  </Badge>
                )}
              </CardTitle>
              <CardDescription>
                {total} notification{total > 1 ? "s" : ""} au total
              </CardDescription>
            </div>

            <div className="flex gap-2">
              {unreadCount > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={markAllAsRead}
                  className="gap-2"
                >
                  <CheckCheck className="h-4 w-4" />
                  Tout marquer comme lu
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={deleteAllRead}
                className="gap-2 text-red-600 hover:text-red-700"
              >
                <Trash2 className="h-4 w-4" />
                Supprimer les lues
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {/* Filtres */}
          <div className="flex gap-4 flex-wrap">
            <div className="flex-1 min-w-[200px]">
              <label className="text-sm font-medium mb-2 block">Type</label>
              <Select value={filterType} onValueChange={setFilterType}>
                <SelectTrigger>
                  <SelectValue placeholder="Tous les types" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les types</SelectItem>
                  <SelectItem value="success">Succès</SelectItem>
                  <SelectItem value="info">Information</SelectItem>
                  <SelectItem value="warning">Avertissement</SelectItem>
                  <SelectItem value="error">Erreur</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex-1 min-w-[200px]">
              <label className="text-sm font-medium mb-2 block">Statut</label>
              <Select value={filterRead} onValueChange={setFilterRead}>
                <SelectTrigger>
                  <SelectValue placeholder="Tous les statuts" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Toutes</SelectItem>
                  <SelectItem value="unread">Non lues</SelectItem>
                  <SelectItem value="read">Lues</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Liste des notifications */}
          {loading ? (
            <div className="text-center py-12 text-muted-foreground">
              Chargement...
            </div>
          ) : notifications.length === 0 ? (
            <EmptyState
              icon={Bell}
              title="Aucune notification"
              description="Vous serez notifié ici lors des événements importants de vos plans."
            />
          ) : (
            <div className="space-y-6">
              {Object.entries(groupNotifications()).map(([groupName, groupItems]) => 
                groupItems.length > 0 && (
                  <div key={groupName} className="space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground px-1 flex items-center gap-2">
                       <span className="h-px bg-muted flex-1" />
                       {groupName}
                       <span className="h-px bg-muted flex-1" />
                    </h3>
                    <div className="space-y-2">
                      {groupItems.map((notification) => (
                        <div
                          key={notification.id}
                          className={`flex items-start gap-4 p-4 rounded-2xl border transition-all duration-300 cursor-pointer group hover:scale-[1.01] ${
                            !notification.is_read
                              ? "bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-100 dark:border-emerald-800 shadow-sm"
                              : "bg-card hover:bg-slate-50 dark:hover:bg-slate-900 border-border"
                          }`}
                          onClick={() => handleNotificationClick(notification)}
                        >
                          <div
                            className={`mt-1 flex-shrink-0 h-11 w-11 rounded-full flex items-center justify-center transition-all ${
                              !notification.is_read ? "bg-white dark:bg-slate-900 shadow-md scale-110" : "bg-muted"
                            }`}
                          >
                            {getIcon(notification.type, notification.title)}
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <p
                                className={`text-sm tracking-tight ${
                                  !notification.is_read
                                    ? "font-bold text-foreground"
                                    : "font-semibold text-foreground/70"
                                }`}
                              >
                                {notification.title}
                              </p>
                              <p className="text-[10px] text-muted-foreground font-bold whitespace-nowrap">
                                {formatDate(notification.created_at)}
                              </p>
                            </div>

                            <p className={`text-xs leading-relaxed ${
                              !notification.is_read ? "text-foreground/90 font-medium" : "text-muted-foreground"
                            }`}>
                              {notification.message}
                            </p>

                            <div className="flex items-center justify-end mt-2">
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-7 px-2 opacity-0 group-hover:opacity-100 transition-opacity text-red-500 hover:text-red-600 hover:bg-red-50 rounded-lg"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  deleteNotification(notification.id);
                                }}
                              >
                                <Trash2 className="h-3.5 w-3.5 mr-1" />
                                <span className="text-[10px] font-bold">Supprimer</span>
                              </Button>
                            </div>
                          </div>

                          {!notification.is_read && (
                            <div className="h-2.5 w-2.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.6)] flex-shrink-0 mt-2.5 animate-pulse" />
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )
              )}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-4 border-t">
              <p className="text-sm text-muted-foreground">
                Page {currentPage} sur {totalPages}
              </p>

              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                  disabled={currentPage === 1}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                  disabled={currentPage === totalPages}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

export default Notifications;
