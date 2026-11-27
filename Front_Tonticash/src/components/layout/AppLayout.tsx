import { useEffect } from "react";
import { Outlet, Link } from "react-router-dom";
import { AppSidebar } from "./AppSidebar";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Settings } from "lucide-react";
import { NotificationDropdown } from "@/components/NotificationDropdown";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useUserStore } from "@/hooks/useUserStore";
import { useDashboardNotifications } from "@/hooks/useDashboardNotifications";
import { motion, AnimatePresence } from "framer-motion";

import { Skeleton } from "@/components/ui/skeleton";

const AppLayout = () => {
  const { user, syncUser, isLoading } = useUserStore();

  // ✅ Notifications contextuelles (retards, cotisation du jour, retraits)
  useDashboardNotifications();

  useEffect(() => {
    syncUser();
  }, [syncUser]);

  const getInitials = (name: string) => {
    if (!name) return "U";
    return name
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase();
  };

  return (
    <div className="flex min-h-screen w-full bg-background">
      <AppSidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 border-b border-border bg-card/70 backdrop-blur-md flex items-center px-6 gap-4 sticky top-0 z-50 transition-all">
          <SidebarTrigger aria-label="Ouvrir le menu" className="hover:bg-accent transition-colors" />

          <div className="flex-1 flex items-center justify-between">
            <h1 className="text-sm font-semibold text-slate-500 hidden md:block">Tableau de bord</h1>

            <div className="ml-auto flex items-center gap-3">
              <NotificationDropdown />

              <div className="h-4 w-[1px] bg-border mx-1" />

              <Button
                variant="ghost"
                size="icon"
                asChild
                className="rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Paramètres"
              >
                <Link to="/settings">
                  <Settings className="h-5 w-5 text-slate-600 dark:text-slate-400" />
                </Link>
              </Button>

              <div className="h-4 w-[1px] bg-border mx-1" />

              {isLoading ? (
                <div className="flex items-center gap-2 pl-2">
                  <div className="flex flex-col items-end hidden sm:flex gap-1">
                    <Skeleton className="h-3 w-20" />
                    <Skeleton className="h-2 w-16" />
                  </div>
                  <Skeleton className="h-8 w-8 rounded-full" />
                </div>
              ) : (
                <Link to="/profile" className="flex items-center gap-2 pl-2 group">
                  <div className="flex flex-col items-end hidden sm:flex">
                    <span className="text-xs font-bold text-foreground group-hover:text-emerald-600 transition-colors">
                      {user?.name || "Utilisateur"}
                    </span>
                  </div>
                  <Avatar className="h-8 w-8 border-2 border-background shadow-sm group-hover:border-emerald-500/30 transition-all">
                    <AvatarImage src={user?.profileImage || undefined} />
                    <AvatarFallback className="bg-emerald-100 text-emerald-700 text-xs font-bold">
                      {getInitials(user?.name || "")}
                    </AvatarFallback>
                  </Avatar>
                </Link>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 overflow-x-hidden">
          <div className="max-w-[1600px] mx-auto px-4 md:px-8 py-6 md:py-10">
            <AnimatePresence mode="wait">
              <motion.div
                key={window.location.pathname}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
              >
                <Outlet />
              </motion.div>
            </AnimatePresence>
          </div>
        </main>

        <footer className="border-t border-border py-3 px-8 flex flex-row justify-between items-center bg-card/50">
          <p className="text-[10px] text-slate-400 font-medium tracking-tight">
            © 2026 Zandapay
          </p>
          <div className="flex gap-4">
            <Link to="/terms" className="text-[10px] text-slate-400 hover:text-emerald-600 transition-colors">
              Conditions
            </Link>
            <Link to="/faq" className="text-[10px] text-slate-400 hover:text-emerald-600 transition-colors">
              Aide
            </Link>
          </div>
        </footer>
      </div>
    </div>
  );
};

export default AppLayout;
