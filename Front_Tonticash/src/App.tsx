import { lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as ToasterSonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { SidebarProvider } from "@/components/ui/sidebar";
import { ThemeRipple } from "@/components/ThemeRipple";
import { AnimatePresence } from "framer-motion";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import AppLayout from "@/components/layout/AppLayout";
import { useUserStore } from "@/hooks/useUserStore";
import { useFCM } from "@/hooks/useFCM";
import { useLocation } from "react-router-dom";

// ─── Lazy loading — chaque page chargée à la demande ─────────────────────────
// Réduit le bundle initial : seules Login/Register sont prioritaires.

// Auth (chargées immédiatement, utilisées dès l'ouverture de l'app)
const Login          = lazy(() => import("./pages/Login"));
const AdminLogin     = lazy(() => import("./pages/AdminLogin"));
const Register       = lazy(() => import("./pages/Register"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const ResetPassword  = lazy(() => import("./pages/ResetPassword"));
const JoinTontine    = lazy(() => import("./pages/JoinTontine"));

// Admin (page la plus lourde — lazy en priorité)
const Admin = lazy(() => import("./pages/Admin"));

// App — pages utilisateur
const Dashboard       = lazy(() => import("./pages/Dashboard"));
const MyPlans         = lazy(() => import("./pages/MyPlans"));
const CreatePlan      = lazy(() => import("./pages/CreatePlan"));
const CreateCotisation = lazy(() => import("./pages/CreateCotisation"));
const CreateTontine   = lazy(() => import("./pages/CreateTontine"));
const GroupPlans      = lazy(() => import("./pages/GroupPlans"));
const PlanDetails     = lazy(() => import("./pages/PlanDetails"));
const GroupDetails    = lazy(() => import("./pages/GroupDetails"));
const InviteMembers   = lazy(() => import("./pages/InviteMembers"));
const TontineRotation = lazy(() => import("./pages/TontineRotation"));
const WalletPage      = lazy(() => import("./pages/Wallet"));
const Deposits        = lazy(() => import("./pages/Deposits"));
const Withdrawal      = lazy(() => import("./pages/Withdrawal"));
const History         = lazy(() => import("./pages/History"));
const Profile         = lazy(() => import("./pages/Profile"));
const Notifications   = lazy(() => import("./pages/Notifications"));
const Analytics       = lazy(() => import("./pages/Analytics"));
const Financing       = lazy(() => import("./pages/Financing"));
const FAQ             = lazy(() => import("./pages/FAQ"));
const Terms           = lazy(() => import("./pages/Terms"));
const Settings        = lazy(() => import("./pages/Settings"));
const NotFound        = lazy(() => import("./pages/NotFound"));

// ─── Fallback de chargement ───────────────────────────────────────────────────

const PageLoader = () => (
  <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3">
    <div className="h-8 w-8 border-[3px] border-primary border-t-transparent rounded-full animate-spin" />
    <p className="text-sm text-muted-foreground font-medium">Chargement…</p>
  </div>
);

// ─── Auth helpers ─────────────────────────────────────────────────────────────

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000, // 1 minute before refetching
      retry: 1,
      refetchOnWindowFocus: true,
    },
  },
});

const isAuthenticated = () => !!localStorage.getItem("auth_token");

const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  useUserStore(); // subscribe pour les re-renders
  useFCM();       // enregistre le token FCM dès l'authentification
  if (!isAuthenticated()) return <Navigate to="/login" replace />;
  return <>{children}</>;
};

const AdminRoute = ({ children }: { children: React.ReactNode }) => {
  const { user } = useUserStore();
  if (!isAuthenticated()) return <Navigate to="/admin/login" replace />;
  if (user?.role !== "admin") return <Navigate to="/admin/login" state={{ fromForbidden: true }} replace />;
  return <>{children}</>;
};

// ─── Routes animées ───────────────────────────────────────────────────────────

const AnimatedRoutes = () => {
  const location = useLocation();

  return (
    <Suspense fallback={<PageLoader />}>
      <AnimatePresence mode="wait">
        <Routes location={location} key={location.pathname}>
          {/* Public */}
          <Route path="/login"           element={<Login />} />
          <Route path="/admin/login"     element={<AdminLogin />} />
          <Route path="/register"        element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password"  element={<ResetPassword />} />
          <Route path="/tontine/join/:token" element={<JoinTontine />} />

          {/* Admin */}
          <Route path="/admin" element={
            <AdminRoute>
              <SidebarProvider>
                <AppLayout />
              </SidebarProvider>
            </AdminRoute>
          }>
            <Route index element={<Admin />} />
          </Route>

          {/* App utilisateur */}
          <Route path="/" element={
            <ProtectedRoute>
              <SidebarProvider>
                <AppLayout />
              </SidebarProvider>
            </ProtectedRoute>
          }>
            <Route index                           element={<Dashboard />} />
            <Route path="plans"                    element={<MyPlans />} />
            <Route path="plans/create"             element={<CreatePlan />} />
            <Route path="cotisations/create"       element={<CreateCotisation />} />
            <Route path="tontines/create"          element={<CreateTontine />} />
            <Route path="plans/:id"                element={<PlanDetails />} />
            <Route path="groups"                   element={<GroupPlans />} />
            <Route path="groups/:id"               element={<PlanDetails />} />
            <Route path="groups/:id/details"       element={<GroupDetails />} />
            <Route path="tontines/:id/invite"      element={<InviteMembers />} />
            <Route path="tontines/:id/rotation"    element={<TontineRotation />} />
            <Route path="wallet"                   element={<WalletPage />} />
            <Route path="deposits"                 element={<Deposits />} />
            <Route path="withdrawal"               element={<Withdrawal />} />
            <Route path="history"                  element={<History />} />
            <Route path="notifications"            element={<Notifications />} />
            <Route path="profile"                  element={<Profile />} />
            <Route path="faq"                      element={<FAQ />} />
            <Route path="terms"                    element={<Terms />} />
            <Route path="settings"                 element={<Settings />} />
            <Route path="analytics"                element={<Analytics />} />
            <Route path="financing"               element={<Financing />} />
          </Route>

          {/* 404 */}
          <Route path="*" element={<NotFound />} />
        </Routes>
      </AnimatePresence>
    </Suspense>
  );
};

// ─── App root ─────────────────────────────────────────────────────────────────

const App = () => (
  <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <ThemeRipple />
        <Toaster />
        <ToasterSonner />
        <BrowserRouter>
          <ErrorBoundary>
            <AnimatedRoutes />
          </ErrorBoundary>
        </BrowserRouter>
      </TooltipProvider>
    </QueryClientProvider>
  </ErrorBoundary>
);

export default App;
