import { useState } from "react";
import {
  LayoutDashboard,
  Wallet,
  Users,
  Plus,
  Coins,
  History,
  User,
  LogOut,
  ShieldCheck,
  Settings,
  AlertTriangle,
  Archive,
  ScrollText,
  TrendingUp,
  BarChart2,
  Link2,
  Landmark,
} from "lucide-react";
import { NavLink } from "@/components/NavLink";
import { useNavigate, useLocation } from "react-router-dom";
import { useUserStore } from "@/hooks/useUserStore";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
  SidebarFooter,
  useSidebar,
} from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { CreatePlanModal } from "@/components/CreatePlanModal";

const navItems = [
  { title: "Accueil", url: "/", icon: LayoutDashboard },
  { title: "Portefeuille", url: "/wallet", icon: Wallet },
  { title: "Mes Cotisations", url: "/plans", icon: Coins },
  { title: "Mes Tontines", url: "/groups", icon: Users },
  { title: "Historique", url: "/history", icon: History },
  { title: "Analyse", url: "/analytics", icon: BarChart2 },
  { title: "Micro-crédit", url: "/financing", icon: Landmark },
  { title: "Profil", url: "/profile", icon: User },
];

const adminNavItems = [
  { title: "Tableau de Bord", url: "/admin", icon: LayoutDashboard },
  { title: "Utilisateurs", url: "/admin?tab=users", icon: Users },
  { title: "Suivi Tontines", url: "/admin?tab=tontines", icon: Users },
  { title: "Suivi Cotisations", url: "/admin?tab=plans", icon: Coins },
  { title: "Transactions", url: "/admin?tab=transactions", icon: History },
  { title: "Vue Wallets", url: "/admin?tab=wallets", icon: Wallet },
  { title: "Anomalies", url: "/admin?tab=anomalies", icon: AlertTriangle },
  { title: "Corbeille", url: "/admin?tab=corbeille", icon: Archive },
  { title: "Journal d'audit", url: "/admin?tab=audit", icon: ScrollText },
  { title: "Vérification KYC", url: "/admin?tab=kyc", icon: ShieldCheck },
  { title: "Paramètres", url: "/settings", icon: Settings },
];

export function AppSidebar() {
  const { open, isMobile, setOpenMobile } = useSidebar();
  const { user } = useUserStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);

  // Détection active précise : compare pathname ET search params
  const isItemActive = (url: string): boolean => {
    const qIdx = url.indexOf("?");
    const urlPath = qIdx >= 0 ? url.slice(0, qIdx) : url;
    const urlSearch = qIdx >= 0 ? url.slice(qIdx) : "";
    return location.pathname === urlPath && location.search === urlSearch;
  };

  const isAdminView = user?.role === 'admin' && (
      window.location.pathname.startsWith("/admin") || 
      window.location.pathname === "/settings" || 
      window.location.pathname === "/profile"
  );

  const currentNavItems = isAdminView ? adminNavItems : navItems;

  const handleNavClick = () => {
    if (isMobile) {
      setOpenMobile(false);
    }
  };

  const handleLogout = () => {
    handleNavClick();
    localStorage.removeItem("auth_token");
    localStorage.removeItem("zandapay_user");
    navigate("/login");
  };

  return (
    <>
      <Sidebar collapsible="icon" className="border-r border-white/20 dark:border-white/10 bg-white/40 dark:bg-black/40 backdrop-blur-2xl shadow-[0_8px_32px_0_rgba(27,143,80,0.15)]">
        <SidebarHeader className={cn("py-6", open ? "px-4" : "px-0 items-center")}>
          <div className={cn("flex items-center", open ? "gap-3" : "justify-center")}>
            <div className="h-10 w-10 min-w-10 flex items-center justify-center transform transition-transform hover:scale-110 overflow-hidden mix-blend-multiply dark:mix-blend-normal">
              <img src="/Logo.png" alt="Zandapay" className="h-10 w-10 object-contain drop-shadow-md" />
            </div>
            {open && (
              <span className="font-display font-extrabold text-xl tracking-tight text-foreground animate-fade-in" style={{ letterSpacing: '-0.02em' }}>Zandapay</span>
            )}
          </div>
        </SidebarHeader>

        <SidebarContent className={cn(open ? "px-2" : "px-0")}>
          <SidebarGroup className={cn(!open && "p-0")}>
            <SidebarGroupLabel className="px-4 text-[10px] uppercase tracking-[0.2em] font-bold text-muted-foreground/60 mb-2">
              {isAdminView ? "Espace Gestionnaire" : "Menu Principal"}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu className={cn("gap-1", !open && "items-center")}>
                {currentNavItems.map((item) => (
                  <SidebarMenuItem key={item.title} className={cn(!open && "flex justify-center")}>
                    <SidebarMenuButton asChild tooltip={item.title}>
                      <NavLink
                        to={item.url}
                        end={item.url === "/" || item.url === "/admin"}
                        className={cn(
                          "flex items-center gap-3 py-2.5 rounded-xl transition-all duration-200 group",
                          open ? "px-3 border-l-2" : "px-0 border-l-0 justify-center",
                          isItemActive(item.url)
                            ? isAdminView
                              ? "border-amber-500 text-amber-700 dark:text-amber-400 font-semibold"
                              : "border-emerald-500 text-emerald-700 dark:text-emerald-400 font-semibold"
                            : cn(
                                "border-transparent",
                                isAdminView
                                  ? "hover:border-amber-500 hover:bg-amber-500/10 hover:text-amber-700 dark:hover:text-amber-400"
                                  : "hover:border-emerald-500 hover:bg-emerald-500/10 hover:text-emerald-700 dark:hover:text-emerald-400"
                              )
                        )}
                        onClick={handleNavClick}
                      >
                        <item.icon className="h-5 w-5 min-w-5 transition-colors" />
                        {open && <span className="text-sm font-medium">{item.title}</span>}
                      </NavLink>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}

                {!isAdminView && user?.role === 'admin' && (
                  <SidebarMenuItem key="admin-access" className={cn(!open && "flex justify-center")}>
                    <SidebarMenuButton asChild tooltip="Espace Gestionnaire">
                      <NavLink
                        to="/admin"
                        className="flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-200 bg-amber-500/10 text-amber-700 dark:text-amber-400 font-semibold shadow-sm hover:bg-amber-500/20 group"
                        onClick={handleNavClick}
                      >
                        <ShieldCheck className="h-5 w-5 min-w-5" />
                        {open && <span className="text-sm">Espace Gestionnaire</span>}
                      </NavLink>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>

          {!isAdminView && (
            <SidebarGroup className={cn("mt-4", !open && "p-0")}>
              {open && (
                <SidebarGroupLabel className="px-4 text-[10px] uppercase tracking-[0.2em] font-bold text-muted-foreground/60 mb-2">
                  Actions rapides
                </SidebarGroupLabel>
              )}
              <SidebarGroupContent>
                <SidebarMenu className={cn("gap-2", !open && "items-center")}>

                  {/* ── Nouveau Plan ── */}
                  <SidebarMenuItem key="new-plan" className={cn(!open && "flex justify-center")}>
                    <SidebarMenuButton asChild tooltip="Nouveau Plan">
                      <button
                        onClick={() => setIsCreateModalOpen(true)}
                        className={cn(
                          "flex items-center gap-3 py-2.5 rounded-xl transition-all duration-200",
                          "text-muted-foreground hover:text-emerald-700 dark:hover:text-emerald-400 hover:bg-emerald-500/10",
                          open ? "px-3 w-full" : "px-0 justify-center"
                        )}
                      >
                        <Plus className="h-5 w-5 min-w-5" />
                        {open && <span className="text-sm font-medium">Nouveau Plan</span>}
                      </button>
                    </SidebarMenuButton>
                  </SidebarMenuItem>

                  {/* ── Dépôt ── */}
                  <SidebarMenuItem key="depot" className={cn(!open && "flex justify-center")}>
                    <SidebarMenuButton asChild tooltip="Dépôt">
                      <button
                        onClick={() => { navigate('/deposits'); handleNavClick(); }}
                        className={cn(
                          "flex items-center gap-3 py-2.5 rounded-xl transition-all duration-200",
                          "text-muted-foreground hover:text-emerald-700 dark:hover:text-emerald-400 hover:bg-emerald-500/10",
                          open ? "px-3 w-full" : "px-0 justify-center"
                        )}
                      >
                        <TrendingUp className="h-5 w-5 min-w-5" />
                        {open && <span className="text-sm font-medium">Dépôt</span>}
                      </button>
                    </SidebarMenuButton>
                  </SidebarMenuItem>

                  {/* ── Rejoindre ── */}
                  <SidebarMenuItem key="join-tontine" className={cn(!open && "flex justify-center")}>
                    <SidebarMenuButton asChild tooltip="Rejoindre une tontine">
                      <button
                        onClick={() => { navigate('/groups', { state: { openJoin: true } }); handleNavClick(); }}
                        className={cn(
                          "flex items-center gap-3 py-2.5 rounded-xl transition-all duration-200",
                          "text-muted-foreground hover:text-emerald-700 dark:hover:text-emerald-400 hover:bg-emerald-500/10",
                          open ? "px-3 w-full" : "px-0 justify-center"
                        )}
                      >
                        <Link2 className="h-5 w-5 min-w-5" />
                        {open && <span className="text-sm font-medium">Rejoindre</span>}
                      </button>
                    </SidebarMenuButton>
                  </SidebarMenuItem>

                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          )}
        </SidebarContent>

        <SidebarFooter className={cn("mt-auto", open ? "p-4" : "p-2 items-center")}>

          <Button
            variant="ghost"
            key="logout-btn"
            className={cn(
              "rounded-xl text-muted-foreground hover:text-destructive hover:bg-destructive/5 transition-colors",
              open ? "w-full justify-start gap-3 h-11 px-4" : "h-8 w-8 p-0 justify-center"
            )}
            onClick={handleLogout}
          >
            <LogOut className="h-5 w-5 min-w-5" />
            {open && <span className="text-sm font-medium">Déconnexion</span>}
          </Button>
        </SidebarFooter>
      </Sidebar>

      <CreatePlanModal
        open={isCreateModalOpen}
        onOpenChange={setIsCreateModalOpen}
      />
    </>
  );
}
