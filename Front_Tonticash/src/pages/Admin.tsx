import { useState, useEffect, useCallback, useMemo } from "react";
import * as XLSX from "xlsx";
import { useNavigate, Navigate, useSearchParams } from "react-router-dom";
import {
  Users, TrendingUp, TrendingDown, AlertCircle, RefreshCw, Download,
  Search, Eye, Bell, XCircle, CheckCircle2, ChevronLeft, ChevronRight,
  ArrowUpRight, ArrowDownLeft, ShieldCheck, FileText, CheckCircle, Trash2,
  Trash, Activity, Send
} from "lucide-react";
import {
  Card, CardContent, CardHeader, CardTitle, CardDescription
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { useUserStore } from "@/hooks/useUserStore";
import { motion } from "framer-motion";

import { AdminStats as AdminStatsComponent } from "@/components/admin/AdminStats";
import { AdminUsers } from "@/components/admin/AdminUsers";
import { AdminTransactions } from "@/components/admin/AdminTransactions";
import { AdminPlans } from "@/components/admin/AdminPlans";
import { AdminTontines } from "@/components/admin/AdminTontines";
import { AdminKYC } from "@/components/admin/AdminKYC";
import { AdminAnomalies } from "@/components/admin/AdminAnomalies";
import { AdminLedger } from "@/components/admin/AdminLedger";
import { AdminValidation } from "@/components/admin/AdminValidation";
import { AdminTrash } from "@/components/admin/AdminTrash";
import { AdminAuditLogs } from "@/components/admin/AdminAuditLogs";
import { AdminWallets } from "@/components/admin/AdminWallets";
import { PaginationControls } from "@/components/admin/PaginationControls";
import { AdminUserDetailModal } from "@/components/admin/AdminUserDetailModal";
import { AdminNotificationModal } from "@/components/admin/AdminNotificationModal";
import { AdminExportModal } from "@/components/admin/AdminExportModal";
import { AdminConfirmDialog } from "@/components/admin/AdminConfirmDialog";

// ─── Interfaces TypeScript ────────────────────────────────────────────────────

export interface AdminTransaction {
  id: number;
  type: "deposit" | "withdrawal" | "transfer";
  amount: number;
  status: "pending" | "completed" | "failed";
  payment_method?: string;
  reference_id?: string;
  note?: string;
  description?: string;
  created_at: string;
  user?: { id: number; name: string; email?: string } | null;
  plan?: { id: number; name: string } | null;
  wallet?: { id: number; balance: number } | null;
}

export interface AdminUser {
  id: number;
  name: string;
  email: string;
  phone?: string;
  role: "user" | "admin";
  is_active: boolean;
  kyc_status?: string;
  two_factor_enabled?: boolean;
  created_at: string;
  deleted_at?: string | null;
  plans_count?: number;
}

export interface AdminPlan {
  id: number;
  name: string;
  type: "individual" | "group";
  status: "active" | "completed" | "frozen" | "pending";
  current_amount: number;
  target_amount: number;
  contribution_amount?: number;
  frequency?: string;
  start_date?: string;
  withdrawal_date?: string;
  expected_contributions?: number;
  actual_contributions?: number;
  user_id?: number;
  user?: { id: number; name: string; email: string } | null;
}

export interface AdminWallet {
  id: number;
  balance: number;
  user?: AdminUser | null;
}

export interface AdminAuditLog {
  id: number;
  action: string;
  description: string;
  target_type: string;
  target_id: number;
  ip_address?: string;
  created_at: string;
  admin_name?: string;
  admin_email?: string;
}

export interface AdminKYCItem {
  id: number;
  name: string;
  email: string;
  kyc_status: string;
  kyc_session_id: string | null;
  created_at: string;
}

interface AdminStatsData {
  users_count: number;
  total_deposits: number;
  total_withdrawals: number;
  pending_withdrawals_count: number;
  failed_deposits_count: number;
  active_tontines: number;
  recent_transactions: AdminTransaction[];
}

/** Structure retournée par GET /admin/users/:id/details */
interface UserDetailsData {
  user: AdminUser;
  plans: AdminPlan[];
  wallet: AdminWallet | null;
  transactions: AdminTransaction[];
}

// ─── Constantes ───────────────────────────────────────────────────────────────

/** Nombre d'éléments affichés par page dans les tableaux */
const ITEMS_PER_PAGE = 15;

// ─── Utilitaires ─────────────────────────────────────────────────────────────

/**
 * Génère et télécharge un fichier .xlsx (Excel) avec en-têtes stylés.
 * @param filename  Nom du fichier sans extension
 * @param headers   En-têtes de colonnes
 * @param rows      Tableau de lignes
 * @param colWidths Largeurs de colonnes en caractères (optionnel)
 */
function downloadXLSX(
  filename: string,
  headers: string[],
  rows: (string | number)[][],
  colWidths?: number[]
) {
  // Feuille à partir des données
  const wsData = [headers, ...rows];
  const ws = XLSX.utils.aoa_to_sheet(wsData);

  // Style de l'en-tête : gras + fond vert Zandapay
  const headerStyle = {
    font:      { bold: true, color: { rgb: "FFFFFF" } },
    fill:      { fgColor: { rgb: "1A6B3C" } },
    alignment: { horizontal: "center" },
    border: {
      bottom: { style: "thin", color: { rgb: "AAAAAA" } },
    },
  };
  headers.forEach((_, col) => {
    const cell = XLSX.utils.encode_cell({ r: 0, c: col });
    if (ws[cell]) ws[cell].s = headerStyle;
  });

  // Largeurs de colonnes
  ws["!cols"] = (colWidths ?? headers.map(() => 18)).map(w => ({ wch: w }));

  // Gel de la première ligne (en-tête toujours visible)
  ws["!freeze"] = { xSplit: 0, ySplit: 1 };

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Zandapay");
  XLSX.writeFile(wb, `${filename}.xlsx`);
}


/**
 * Retourne la classe CSS Tailwind pour un badge de statut coloré.
 */
function statusBadgeClass(status: string): string {
  switch (status) {
    case "completed": return "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300";
    case "failed":    return "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300";
    case "active":    return "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300";
    case "pending":   return "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-300";
    case "frozen":    return "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300";
    default:          return "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400";
  }
}

// ─── Composant Principal Admin ────────────────────────────────────────────────

const Admin = () => {
  const { user } = useUserStore();
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get("tab") as any;

  // ── Données brutes chargées depuis l'API ────────────────────────────────
  const [stats, setStats] = useState<AdminStatsData | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [plans, setPlans] = useState<AdminPlan[]>([]);
  const [tontines, setTontines] = useState<AdminPlan[]>([]);
  const [transactions, setTransactions] = useState<AdminTransaction[]>([]);
  const [anomalies, setAnomalies] = useState<{ failed_transactions: AdminTransaction[]; pending_withdrawals: AdminTransaction[] } | null>(null);
  const [wallets, setWallets] = useState<AdminWallet[]>([]);
  const [pendingKYC, setPendingKYC] = useState<AdminKYCItem[]>([]);
  const [_isLoading, setIsLoading] = useState(true);
  const [trash, setTrash] = useState<{ deleted_users: AdminUser[]; deleted_plans: AdminPlan[] }>({ deleted_users: [], deleted_plans: [] });
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);

  // ── Onglet actif ──────────────────────────────────────────────────────
  const ALL_TABS = ["stats", "users", "transactions", "kyc", "plans", "wallets", "tontines", "validation", "anomalies", "ledger", "corbeille", "audit"] as const;
  const [activeTab, setActiveTab] = useState<typeof ALL_TABS[number]>(
    tabParam && (ALL_TABS as readonly string[]).includes(tabParam) ? tabParam as typeof ALL_TABS[number] : "stats"
  );

  useEffect(() => {
    if (tabParam && (ALL_TABS as readonly string[]).includes(tabParam)) {
      setActiveTab(tabParam as typeof ALL_TABS[number]);
    } else {
      setActiveTab("stats");
    }
  }, [tabParam]);

  // ── États de recherche et filtrage ─────────────────────────────────────
  const [searchUsers, setSearchUsers] = useState("");
  const [filterUserRole, setFilterUserRole] = useState("all");
  const [filterUserStatus, setFilterUserStatus] = useState("all");

  const [searchPlans, setSearchPlans] = useState("");
  const [filterPlanStatus, setFilterPlanStatus] = useState("all");

  const [searchTontines, setSearchTontines] = useState("");
  const [filterTontineStatus, setFilterTontineStatus] = useState("all");

  const [searchTx, setSearchTx] = useState("");
  const [filterTxType, setFilterTxType] = useState("all");
  const [filterTxStatus, setFilterTxStatus] = useState("all");

  const [searchWallets, setSearchWallets] = useState("");

  // ── États de pagination ───────────────────────────────────────────────
  const [pageUsers, setPageUsers] = useState(1);
  const [pagePlans, setPagePlans] = useState(1);
  const [pageTontines, setPageTontines] = useState(1);
  const [pageTx, setPageTx] = useState(1);
  const [pageWallets, setPageWallets] = useState(1);

  // ── Métadonnées de pagination (server-side) ───────────────────────────
  const [usersMeta, setUsersMeta] = useState({ total: 0, last_page: 1 });
  const [plansMeta, setPlansMeta] = useState({ total: 0, last_page: 1 });
  const [tontinesMeta, setTontinesMeta] = useState({ total: 0, last_page: 1 });
  const [txMeta, setTxMeta] = useState({ total: 0, last_page: 1 });

  // ── États des modals ──────────────────────────────────────────────────
  // Modal : détail utilisateur
  const [detailUser, setDetailUser] = useState<any>(null);
  const [detailData, setDetailData] = useState<UserDetailsData | null>(null);

  // Modal : notification directe
  const [notifyModalUser, setNotifyModalUser] = useState<any>(null);

  // Modal : export CSV
  const [showExportModal, setShowExportModal] = useState(false);

  // Modal : confirmation action destructrice
  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmText: string;
    variant: "destructive" | "default";
    onConfirm: () => void;
  }>({ open: false, title: "", description: "", confirmText: "Confirmer", variant: "destructive", onConfirm: () => {} });

  const showConfirm = (opts: { title: string; description: string; confirmText?: string; variant?: "destructive" | "default"; onConfirm: () => void }) =>
    setConfirmDialog({ open: true, confirmText: "Confirmer", variant: "destructive", ...opts });

  const closeConfirm = () => setConfirmDialog(prev => ({ ...prev, open: false }));

  // ─────────────────────────────────────────────────────────────────────
  // Wallets : filtrage client-side (dataset petit, pas d'endpoint search)
  // ─────────────────────────────────────────────────────────────────────

  const filteredWallets = useMemo(() => {
    const q = searchWallets.toLowerCase();
    return wallets.filter(w => !q || w.user?.name?.toLowerCase().includes(q) || w.user?.email?.toLowerCase().includes(q));
  }, [wallets, searchWallets]);

  const paginatedWallets = useMemo(() => {
    const start = (pageWallets - 1) * ITEMS_PER_PAGE;
    return filteredWallets.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredWallets, pageWallets]);

  // ─────────────────────────────────────────────────────────────────────
  // Server-side search : useCallback + useEffect debounce 300ms
  // ─────────────────────────────────────────────────────────────────────

  const fetchUsers = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await api.get("/admin/users", {
        params: { search: searchUsers, role: filterUserRole, status: filterUserStatus, page: pageUsers, per_page: 15 }
      });
      setUsers(res.data.data || []);
      setUsersMeta({ total: res.data.total || 0, last_page: res.data.last_page || 1 });
    } catch {
      toast.error("Erreur lors de la récupération des utilisateurs");
    } finally {
      setIsLoading(false);
    }
  }, [searchUsers, filterUserRole, filterUserStatus, pageUsers]);

  const fetchPlans = useCallback(async () => {
    try {
      const res = await api.get("/admin/plans", {
        params: { search: searchPlans, status: filterPlanStatus, page: pagePlans, per_page: 15 }
      });
      setPlans(res.data.data || []);
      setPlansMeta({ total: res.data.total || 0, last_page: res.data.last_page || 1 });
    } catch (error) {
      console.error("Plans fetch error", error);
    }
  }, [searchPlans, filterPlanStatus, pagePlans]);

  const fetchTontines = useCallback(async () => {
    try {
      const res = await api.get("/admin/tontines", {
        params: { search: searchTontines, status: filterTontineStatus, page: pageTontines, per_page: 15 }
      });
      setTontines(res.data.data || []);
      setTontinesMeta({ total: res.data.total || 0, last_page: res.data.last_page || 1 });
    } catch (error) {
      console.error("Tontines fetch error", error);
    }
  }, [searchTontines, filterTontineStatus, pageTontines]);

  const fetchTransactions = useCallback(async () => {
    try {
      const params: Record<string, string | number> = { page: pageTx, per_page: 15 };
      if (searchTx) params.search = searchTx;
      if (filterTxType !== "all") params.type = filterTxType;
      if (filterTxStatus !== "all") params.status = filterTxStatus;
      const res = await api.get("/admin/transactions", { params });
      setTransactions(res.data.data || []);
      setTxMeta({ total: res.data.total || 0, last_page: res.data.last_page || 1 });
    } catch (error) {
      console.error("Transactions fetch error", error);
    }
  }, [searchTx, filterTxType, filterTxStatus, pageTx]);

  // Triggers avec debounce 300ms (annulé si les deps changent avant expiration)
  useEffect(() => {
    const t = setTimeout(() => fetchUsers(), 300);
    return () => clearTimeout(t);
  }, [fetchUsers]);

  useEffect(() => {
    const t = setTimeout(() => fetchPlans(), 300);
    return () => clearTimeout(t);
  }, [fetchPlans]);

  useEffect(() => {
    const t = setTimeout(() => fetchTontines(), 300);
    return () => clearTimeout(t);
  }, [fetchTontines]);

  useEffect(() => {
    const t = setTimeout(() => fetchTransactions(), 300);
    return () => clearTimeout(t);
  }, [fetchTransactions]);

  // ─────────────────────────────────────────────────────────────────────
  // Chargement initial des données
  // ─────────────────────────────────────────────────────────────────────

  // Données non server-side : chargées une seule fois au montage
  useEffect(() => {
    fetchStats();
    fetchKYC();
    fetchWallets();
    fetchAnomalies();
  }, []);

  const fetchStats = async () => {
    try {
      const response = await api.get("/admin/stats");
      setStats(response.data);
    } catch (error) {
      toast.error("Erreur lors de la récupération des statistiques");
    }
  };


  const fetchWallets = async () => {
    try {
      const response = await api.get("/admin/wallets");
      setWallets(response.data.data || []);
    } catch (error) {
      console.error("Wallets fetch error", error);
    }
  };

  const fetchAnomalies = async () => {
    try {
      const response = await api.get("/admin/anomalies");
      setAnomalies(response.data);
    } catch (error) {
      console.error("Anomalies fetch error", error);
    }
  };

  const fetchKYC = async () => {
    try {
      const response = await api.get("/admin/kyc/pending");
      setPendingKYC(response.data.data ?? []);
    } catch {
      setPendingKYC([]);
      toast.error("Impossible de charger les demandes KYC.");
    }
  };

  const fetchTrash = async () => {
    try {
      const response = await api.get("/admin/trash");
      setTrash(response.data);
    } catch (error) {
      console.error("Trash fetch error", error);
    }
  };

  const fetchAuditLogs = async () => {
    try {
      const response = await api.get("/admin/audit-logs");
      setAuditLogs(response.data);
    } catch (error) {
      console.error("Audit logs fetch error", error);
    }
  };

  // ─────────────────────────────────────────────────────────────────────
  // Actions sur les utilisateurs
  // ─────────────────────────────────────────────────────────────────────

  const toggleUserStatus = (userId: number) => {
    const u = users.find(x => x.id === userId);
    const doToggle = async () => {
      try {
        const response = await api.post(`/admin/users/${userId}/toggle-status`);
        toast.success(response.data.message);
        fetchUsers();
      } catch (error: any) {
        toast.error(error.response?.data?.message || "Erreur action impossible");
      }
    };
    if (u?.is_active) {
      showConfirm({
        title: "Bloquer ce compte ?",
        description: `Le compte de "${u.name}" sera bloqué. L'utilisateur ne pourra plus se connecter.`,
        confirmText: "Bloquer",
        onConfirm: () => { closeConfirm(); doToggle(); },
      });
    } else {
      doToggle();
    }
  };

  const deleteUser = (userId: number, userName: string) => {
    showConfirm({
      title: "Archiver ce compte ?",
      description: `Le compte de "${userName}" sera archivé. Les données sont conservées et restaurables depuis la Corbeille.`,
      confirmText: "Archiver",
      onConfirm: async () => {
        closeConfirm();
        try {
          const response = await api.delete(`/admin/users/${userId}`);
          toast.success(response.data.message);
          fetchUsers();
          fetchStats();
        } catch (error: any) {
          toast.error(error.response?.data?.message || "Erreur lors de la suppression");
        }
      },
    });
  };

  /** Ouvre la modal de détail pour un utilisateur */
  const openUserDetail = (u: any) => {
    setDetailUser(u);
    setDetailData(null);
  };

  // ─────────────────────────────────────────────────────────────────────
  // KYC
  // ─────────────────────────────────────────────────────────────────────

  const approveKYC = async (id: number) => {
    try {
      await api.post(`/admin/kyc/${id}/approve`);
      toast.success("Document KYC approuvé");
      fetchKYC();
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? "Impossible d'approuver ce KYC. Réessayez.");
    }
  };

  /** Rejeter un document KYC avec confirmation */
  const rejectKYC = (id: number) => {
    showConfirm({
      title: "Rejeter ce document KYC ?",
      description: "L'utilisateur devra soumettre un nouveau document pour valider son identité.",
      confirmText: "Rejeter",
      onConfirm: async () => {
        closeConfirm();
        try {
          await api.post(`/admin/kyc/${id}/reject`);
          toast.success("Document KYC rejeté");
          fetchKYC();
        } catch (err: any) {
          toast.error(err?.response?.data?.message ?? "Impossible de rejeter ce KYC. Réessayez.");
        }
      },
    });
  };

  // ─────────────────────────────────────────────────────────────────────
  // Plans
  // ─────────────────────────────────────────────────────────────────────

  const deletePlan = (planId: number, planName: string) => {
    showConfirm({
      title: "Archiver ce plan ?",
      description: `Le plan "${planName}" sera archivé. Les données seront conservées et restaurables depuis la Corbeille.`,
      confirmText: "Archiver",
      onConfirm: async () => {
        closeConfirm();
        try {
          const response = await api.delete(`/admin/plans/${planId}`);
          toast.success(response.data.message);
          fetchPlans();
          fetchTontines();
        } catch (error: any) {
          toast.error(error.response?.data?.message || "Erreur lors de l'archivage");
        }
      },
    });
  };

  // ─────────────────────────────────────────────────────────────────────
  // Retraits (anomalies)
  // ─────────────────────────────────────────────────────────────────────

  const handleApproveWithdrawal = async (id: number) => {
    try {
      const response = await api.post(`/admin/withdrawals/${id}/approve`);
      toast.success(response.data.message || "Retrait approuvé avec succès");
      fetchAnomalies();
      fetchStats();
    } catch (error: any) {
      toast.error(error.response?.data?.message || "Erreur lors de l'approbation du retrait");
    }
  };

  const handleRejectWithdrawal = (id: number) => {
    showConfirm({
      title: "Rejeter ce retrait ?",
      description: "Les fonds seront retournés au solde du client. Cette action est irréversible.",
      confirmText: "Rejeter et rembourser",
      onConfirm: async () => {
        closeConfirm();
        try {
          await api.post(`/admin/withdrawals/${id}/reject`);
          toast.success("Retrait rejeté et fonds remboursés");
          fetchAnomalies();
          fetchStats();
        } catch {
          toast.error("Erreur lors du rejet du retrait");
        }
      },
    });
  };

  // ─────────────────────────────────────────────────────────────────────
  // Corbeille
  // ─────────────────────────────────────────────────────────────────────

  const restoreUser = async (userId: number, _userName: string) => {
    try {
      const response = await api.post(`/admin/users/${userId}/restore`);
      toast.success(response.data.message);
      fetchTrash();
      fetchUsers();
    } catch (error: any) {
      toast.error(error.response?.data?.message || "Erreur lors de la restauration");
    }
  };

  const restorePlan = async (planId: number, _planName: string) => {
    try {
      const response = await api.post(`/admin/plans/${planId}/restore`);
      toast.success(response.data.message);
      fetchTrash();
      fetchPlans();
      fetchTontines();
    } catch (error: any) {
      toast.error(error.response?.data?.message || "Erreur lors de la restauration");
    }
  };

  // ─────────────────────────────────────────────────────────────────────
  // Notifications directes
  // ─────────────────────────────────────────────────────────────────────

  /** Ouvre la modal d'envoi de notification pour un utilisateur donné */
  const openNotifyModal = (u: any) => {
    setNotifyModalUser(u);
  };

  // ─────────────────────────────────────────────────────────────────────
  // Export Excel (.xlsx)
  // ─────────────────────────────────────────────────────────────────────

  const exportUsers = () => {
    const headers = ["ID", "Nom", "Email", "Téléphone", "Rôle", "Statut", "Nb Plans", "Date d'inscription"];
    const rows = users.map(u => [
      u.id,
      u.name,
      u.email,
      u.phone || "",
      u.role === "admin" ? "Administrateur" : "Utilisateur",
      u.is_active ? "Actif" : "Bloqué",
      u.plans_count || 0,
      new Date(u.created_at).toLocaleDateString("fr-FR"),
    ]);
    downloadXLSX(
      `zandapay_utilisateurs_${new Date().toISOString().slice(0, 10)}`,
      headers,
      rows,
      [6, 22, 30, 18, 16, 10, 10, 18]
    );
    toast.success(`${users.length} utilisateurs exportés en Excel`);
  };

  const exportPlans = () => {
    const headers = ["ID", "Client", "Email", "Nom du Plan", "Type", "Fréquence", "Objectif (FCFA)", "Épargné (FCFA)", "Statut", "Créé le"];
    const rows = plans.map(p => [
      p.id,
      p.user?.name || "",
      p.user?.email || "",
      p.name,
      p.type === "individual" ? "Individuel" : "Tontine",
      p.frequency ?? "",
      Math.floor(p.target_amount || 0),
      Math.floor(p.current_amount || 0),
      p.status,
      new Date(p.created_at).toLocaleDateString("fr-FR"),
    ]);
    downloadXLSX(
      `zandapay_plans_${new Date().toISOString().slice(0, 10)}`,
      headers,
      rows,
      [6, 22, 30, 24, 12, 12, 16, 16, 12, 14]
    );
    toast.success(`${plans.length} plans exportés en Excel`);
  };

  const exportTransactions = () => {
    const headers = ["ID", "Date", "Utilisateur", "Email", "Type", "Montant (FCFA)", "Statut", "Référence FedaPay"];
    const rows = transactions.map(tx => [
      tx.id,
      new Date(tx.created_at).toLocaleString("fr-FR"),
      tx.user?.name || "",
      tx.user?.email || "",
      tx.type === "deposit" ? "Dépôt" : tx.type === "withdrawal" ? "Retrait" : tx.type,
      Math.floor(tx.amount || 0),
      tx.status,
      tx.reference_id || tx.feda_reference || "",
    ]);
    downloadXLSX(
      `zandapay_transactions_${new Date().toISOString().slice(0, 10)}`,
      headers,
      rows,
      [6, 20, 22, 30, 12, 16, 12, 28]
    );
    toast.success(`${transactions.length} transactions exportées en Excel`);
  };

  // ─────────────────────────────────────────────────────────────────────
  // Guard : accès admin uniquement
  // ─────────────────────────────────────────────────────────────────────────
  if (!user || user.role !== "admin") return <Navigate to="/" replace />;

  return (
    <motion.div
      className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 md:p-6 lg:p-8"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
    >
      {/* ── En-tête ───────────────────────────────────────────────────────────────── */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <ShieldCheck className="h-6 w-6 text-amber-500" />
              Administration
            </h1>
            <p className="text-sm text-slate-500 mt-0.5">
              Supervision et gestion de la plateforme Zandapay
            </p>
          </div>
        </div>
        {/* ── Onglets ────────────────────────────────────────────────────────── */}
        <div className="flex flex-wrap gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-1.5 rounded-xl shadow-sm">
          {(["stats", "users", "transactions", "kyc", "plans", "wallets", "tontines", "validation", "anomalies", "ledger", "corbeille", "audit"] as const).map((tab) => {
            const LABELS: Record<typeof tab, string> = {
              stats: "Stats", users: "Utilisateurs", transactions: "Transactions",
              kyc: "KYC", plans: "Plans", wallets: "Portefeuilles",
              tontines: "Tontines", validation: "Validation", anomalies: "Anomalies",
              ledger: "Ledger", corbeille: "Corbeille", audit: "Audit",
            };
            const pendingCount = tab === "validation" ? (anomalies?.pending_withdrawals?.length ?? 0) : 0;
            return (
              <button
                key={tab}
                onClick={() => { setActiveTab(tab); setSearchParams({ tab }); }}
                className={`relative px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
                  activeTab === tab
                    ? "bg-amber-500 text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                {LABELS[tab]}
                {pendingCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white">
                    {pendingCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-8">
        {activeTab === "stats" && stats && (
          <AdminStatsComponent
            stats={stats}
            onRefresh={() => { fetchStats(); fetchUsers(); fetchTransactions(); fetchWallets(); fetchAnomalies(); }}
            onExport={() => setShowExportModal(true)}
          />
        )}

        {activeTab === "users" && (
          <AdminUsers
            users={users}
            searchUsers={searchUsers}
            setSearchUsers={setSearchUsers}
            filterUserRole={filterUserRole}
            setFilterUserRole={setFilterUserRole}
            filterUserStatus={filterUserStatus}
            setFilterUserStatus={setFilterUserStatus}
            exportUsers={exportUsers}
            paginatedUsers={users}
            pageUsers={pageUsers}
            setPageUsers={setPageUsers}
            totalPages={usersMeta.last_page}
            totalResults={usersMeta.total}
            currentUser={user}
            onOpenDetail={openUserDetail}
            onOpenNotify={openNotifyModal}
            onToggleStatus={toggleUserStatus}
            onDelete={deleteUser}
          />
        )}

        {activeTab === "transactions" && (
          <AdminTransactions
            searchTx={searchTx}
            setSearchTx={setSearchTx}
            filterTxType={filterTxType}
            setFilterTxType={setFilterTxType}
            filterTxStatus={filterTxStatus}
            setFilterTxStatus={setFilterTxStatus}
            exportTransactions={exportTransactions}
            paginatedTx={transactions}
            pageTx={pageTx}
            setPageTx={setPageTx}
            totalPages={txMeta.last_page}
            totalResults={txMeta.total}
            statusBadgeClass={statusBadgeClass}
          />
        )}

        {activeTab === "plans" && (
          <AdminPlans
            searchPlans={searchPlans}
            setSearchPlans={setSearchPlans}
            filterPlanStatus={filterPlanStatus}
            setFilterPlanStatus={setFilterPlanStatus}
            exportPlans={exportPlans}
            paginatedPlans={plans}
            pagePlans={pagePlans}
            setPagePlans={setPagePlans}
            totalPages={plansMeta.last_page}
            totalResults={plansMeta.total}
            statusBadgeClass={statusBadgeClass}
            onDelete={deletePlan}
          />
        )}

        {activeTab === "tontines" && (
          <AdminTontines
            searchTontines={searchTontines}
            setSearchTontines={setSearchTontines}
            filterTontineStatus={filterTontineStatus}
            setFilterTontineStatus={setFilterTontineStatus}
            paginatedTontines={tontines}
            pageTontines={pageTontines}
            setPageTontines={setPageTontines}
            totalPages={tontinesMeta.last_page}
            totalResults={tontinesMeta.total}
            statusBadgeClass={statusBadgeClass}
            onDelete={deletePlan}
          />
        )}

        {activeTab === "wallets" && (
          <AdminWallets
            searchWallets={searchWallets}
            setSearchWallets={setSearchWallets}
            pageWallets={pageWallets}
            setPageWallets={setPageWallets}
            paginatedWallets={paginatedWallets}
            totalPages={Math.ceil(filteredWallets.length / ITEMS_PER_PAGE)}
            totalResults={filteredWallets.length}
            onOpenDetail={openUserDetail}
            users={users}
          />
        )}

        {activeTab === "validation" && (
          <AdminValidation
            anomalies={anomalies}
            onApproveWithdrawal={handleApproveWithdrawal}
            onRejectWithdrawal={handleRejectWithdrawal}
          />
        )}

        {activeTab === "anomalies" && (
          <AdminAnomalies
            anomalies={anomalies}
          />
        )}

        {activeTab === "ledger" && (
          <AdminLedger />
        )}

        {activeTab === "corbeille" && (
          <AdminTrash
            trash={trash}
            onRestoreUser={restoreUser}
            onRestorePlan={restorePlan}
          />
        )}

        {activeTab === "audit" && (
          <AdminAuditLogs
            auditLogs={auditLogs}
          />
        )}

        {activeTab === "kyc" && (
          <AdminKYC
            pendingKYC={pendingKYC}
            onApprove={approveKYC}
            onReject={rejectKYC}
          />
        )}
      </div>

      {/* ── MODALS ──────────────────────────────────────────────────────────── */}

      <AdminUserDetailModal
        user={detailUser}
        onClose={() => { setDetailUser(null); setDetailData(null); }}
        onNotify={(u) => { openNotifyModal(u); }}
      />

      <AdminNotificationModal
        user={notifyModalUser}
        onClose={() => setNotifyModalUser(null)}
      />

      <AdminExportModal
        open={showExportModal}
        onClose={() => setShowExportModal(false)}
        onExportUsers={exportUsers}
        onExportPlans={exportPlans}
        onExportTransactions={exportTransactions}
        counts={{ users: users.length, plans: plans.length, transactions: transactions.length }}
      />

      <AdminConfirmDialog
        open={confirmDialog.open}
        title={confirmDialog.title}
        description={confirmDialog.description}
        confirmText={confirmDialog.confirmText}
        variant={confirmDialog.variant}
        onConfirm={confirmDialog.onConfirm}
        onCancel={closeConfirm}
      />

    </motion.div>
  );
};

export default Admin;
