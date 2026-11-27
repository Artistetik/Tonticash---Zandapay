import { useEffect, useState } from "react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  User, LogOut, HelpCircle, FileText, Moon, Sun, ChevronRight, Shield,
  CheckCircle2, Clock, AlertCircle, Bell, CreditCard, Trash2, ExternalLink,
  Smartphone,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useUserStore } from "@/hooks/useUserStore";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";

// ─── Helpers localStorage ────────────────────────────────────────────────────

function getPref<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v !== null ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
}
function setPref(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value));
}

// ─── KYC Badge ───────────────────────────────────────────────────────────────

const KYC_CONFIG: Record<string, { label: string; color: string; icon: React.ElementType }> = {
  approved:    { label: "Vérifié",     color: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400", icon: CheckCircle2 },
  pending:     { label: "En cours",    color: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400",   icon: Clock },
  in_review:   { label: "En examen",   color: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",           icon: Clock },
  rejected:    { label: "Rejeté",      color: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400",               icon: AlertCircle },
  not_started: { label: "Non vérifié", color: "bg-slate-100 text-slate-600 dark:bg-[#111111] dark:text-slate-400",          icon: AlertCircle },
};

const PAYMENT_METHODS = [
  { value: "mtn",     label: "MTN Mobile Money" },
  { value: "moov",    label: "Moov Money" },
  { value: "celtis",  label: "Celtis Cash" },
];

// ─── Page ────────────────────────────────────────────────────────────────────

const Settings = () => {
  useEffect(() => { document.title = "Paramètres — Zandapay"; }, []);

  const { user, clearUser } = useUserStore();
  const navigate = useNavigate();
  const isAdmin = user?.role === "admin";

  // Notification prefs (localStorage)
  const [notifCotisation, setNotifCotisation] = useState(() => getPref("notif_cotisation", true));
  const [notifGel,        setNotifGel]        = useState(() => getPref("notif_gel",        true));
  const [notifRetrait,    setNotifRetrait]     = useState(() => getPref("notif_retrait",    true));

  // Moyen de paiement par défaut (localStorage)
  const [defaultPayment, setDefaultPayment] = useState<string>(() => getPref("default_payment", "mtn"));

  // KYC
  const kycStatus  = user?.kyc_status ?? "not_started";
  const kycConf    = KYC_CONFIG[kycStatus] ?? KYC_CONFIG.not_started;
  const KycIcon    = kycConf.icon;

  const handleToggleNotif = (key: string, value: boolean, setter: (v: boolean) => void) => {
    setter(value);
    setPref(key, value);
  };

  const handleDefaultPayment = (value: string) => {
    setDefaultPayment(value);
    setPref("default_payment", value);
    toast.success("Moyen de paiement par défaut mis à jour");
  };

  const handleStartKYC = async () => {
    // Si vérification déjà en cours, rediriger vers le profil pour suivre l'avancement
    if (kycStatus === "pending" || kycStatus === "in_review") {
      navigate("/profile");
      return;
    }
    try {
      const res = await api.post("/kyc/start");
      if (res.data?.verification_url) {
        window.location.href = res.data.verification_url;
      } else {
        toast.info(res.data?.message ?? "Impossible de démarrer la vérification.");
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message ?? "Impossible de démarrer la vérification KYC.");
    }
  };

  const handleLogout = async () => {
    try { await api.post("/auth/logout"); } catch { /* ignore */ }
    localStorage.removeItem("auth_token");
    clearUser();
    toast.success("Déconnexion réussie");
    navigate("/login");
  };

  const handleDeleteAccount = async () => {
    try {
      await api.delete("/user/account");
      localStorage.removeItem("auth_token");
      clearUser();
      toast.success("Compte supprimé. À bientôt.");
      navigate("/login");
    } catch (err: any) {
      toast.error(err.response?.data?.message ?? "Impossible de supprimer le compte.");
    }
  };

  return (
    <div className="space-y-6 max-w-2xl mx-auto pb-20">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">Paramètres</h1>
        <p className="text-muted-foreground dark:text-slate-400">
          {isAdmin ? "Préférences de l'espace gestionnaire." : "Gérez vos préférences et votre compte."}
        </p>
      </div>

      {/* ── APPARENCE ── */}
      <Card className="border-0 shadow-sm bg-white dark:bg-[#111111] overflow-hidden rounded-2xl">
        <CardHeader className="border-b border-transparent dark:border-slate-700/50">
          <CardTitle className="text-lg text-slate-900 dark:text-slate-100">Apparence</CardTitle>
          <CardDescription className="dark:text-slate-400">Personnalisez l'affichage.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 pt-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-slate-100 dark:bg-slate-700 flex items-center justify-center">
                <Sun className="h-5 w-5 text-slate-600 dark:text-slate-300 dark:hidden" />
                <Moon className="h-5 w-5 text-slate-600 dark:text-slate-300 hidden dark:block" />
              </div>
              <div>
                <Label className="text-base dark:text-slate-200">Thème sombre</Label>
                <p className="text-sm text-muted-foreground dark:text-slate-400">Activer le mode nuit</p>
              </div>
            </div>
            <ThemeToggle />
          </div>
        </CardContent>
      </Card>

      {/* ── COMPTE ── */}
      <Card className="border-0 shadow-sm bg-white dark:bg-[#111111] overflow-hidden rounded-2xl">
        <CardHeader className="border-b border-transparent dark:border-slate-700/50">
          <CardTitle className="text-lg text-slate-900 dark:text-slate-100">Compte</CardTitle>
          <CardDescription className="dark:text-slate-400">Informations et sécurité.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Link to="/profile" className="flex items-center justify-between p-4 hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors border-b border-slate-100 dark:border-slate-700/50">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                <User className="h-5 w-5" />
              </div>
              <span className="font-medium dark:text-slate-200">Profil & Informations</span>
            </div>
            <ChevronRight className="h-5 w-5 text-slate-400" />
          </Link>
          <Link to="/forgot-password" className="flex items-center justify-between p-4 hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-slate-100 dark:bg-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300">
                <div className="font-bold text-xs">***</div>
              </div>
              <span className="font-medium dark:text-slate-200">Changer de mot de passe</span>
            </div>
            <ChevronRight className="h-5 w-5 text-slate-400" />
          </Link>
        </CardContent>
      </Card>

      {/* ── VÉRIFICATION KYC — utilisateurs uniquement ── */}
      {!isAdmin && (
        <Card className="border-0 shadow-sm bg-white dark:bg-[#111111] overflow-hidden rounded-2xl">
          <CardHeader className="border-b border-transparent dark:border-slate-700/50">
            <CardTitle className="text-lg text-slate-900 dark:text-slate-100">Identité (KYC)</CardTitle>
            <CardDescription className="dark:text-slate-400">Vérifiez votre identité pour accéder à toutes les fonctionnalités.</CardDescription>
          </CardHeader>
          <CardContent className="pt-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center text-amber-600 dark:text-amber-400">
                <KycIcon className="h-5 w-5" />
              </div>
              <div>
                <p className="font-medium text-sm dark:text-slate-200">Statut de vérification</p>
                <span className={`inline-flex items-center gap-1 mt-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${kycConf.color}`}>
                  <KycIcon className="h-3 w-3" /> {kycConf.label}
                </span>
              </div>
            </div>
            {kycStatus !== "approved" && (
              <Button
                size="sm"
                variant="outline"
                className="shrink-0 gap-1.5 text-amber-600 border-amber-300 hover:bg-amber-50 dark:text-amber-400 dark:border-amber-700 dark:hover:bg-amber-900/20"
                onClick={handleStartKYC}
              >
                <ExternalLink className="h-4 w-4" />
                {(kycStatus === "pending" || kycStatus === "in_review") ? "Suivre" : "Vérifier"}
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      {/* ── SÉCURITÉ ── */}
      <Card className="border-0 shadow-sm bg-white dark:bg-[#111111] overflow-hidden rounded-2xl">
        <CardHeader className="border-b border-transparent dark:border-slate-700/50">
          <CardTitle className="text-lg text-slate-900 dark:text-slate-100">Sécurité</CardTitle>
          <CardDescription className="dark:text-slate-400">
            {isAdmin ? "Protégez l'accès à l'espace gestionnaire." : "Protégez votre compte et vos transactions."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 pt-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center text-amber-600 dark:text-amber-400">
                <Shield className="h-5 w-5" />
              </div>
              <div>
                <Label className="text-base dark:text-slate-200">Code par e-mail (2FA)</Label>
                <p className="text-sm text-muted-foreground dark:text-slate-400">
                  {isAdmin ? "Sécuriser l'accès à l'espace admin" : "Demander un code pour les retraits"}
                </p>
              </div>
            </div>
            <Switch checked={user?.two_factor_enabled} onCheckedChange={async () => {
              try {
                const res = await api.post("/auth/2fa/toggle");
                if (res.data.success) { toast.success(res.data.message); window.location.reload(); }
              } catch { toast.error("Erreur lors de la modification"); }
            }} />
          </div>
        </CardContent>
      </Card>

      {/* ── NOTIFICATIONS — utilisateurs uniquement ── */}
      {!isAdmin && (
        <Card className="border-0 shadow-sm bg-white dark:bg-[#111111] overflow-hidden rounded-2xl">
          <CardHeader className="border-b border-transparent dark:border-slate-700/50">
            <CardTitle className="text-lg text-slate-900 dark:text-slate-100">Notifications</CardTitle>
            <CardDescription className="dark:text-slate-400">Choisissez les alertes que vous souhaitez recevoir.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 pt-6">
            {[
              { key: "notif_cotisation", label: "Rappels de cotisation", desc: "Avant chaque échéance", value: notifCotisation, setter: setNotifCotisation },
              { key: "notif_gel",        label: "Alertes de gel de plan", desc: "En cas de retard détecté",  value: notifGel,        setter: setNotifGel },
              { key: "notif_retrait",    label: "Confirmations de retrait", desc: "À chaque retrait traité", value: notifRetrait,    setter: setNotifRetrait },
            ].map(({ key, label, desc, value, setter }) => (
              <div key={key} className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                    <Bell className="h-5 w-5" />
                  </div>
                  <div>
                    <Label className="text-base dark:text-slate-200">{label}</Label>
                    <p className="text-sm text-muted-foreground dark:text-slate-400">{desc}</p>
                  </div>
                </div>
                <Switch checked={value} onCheckedChange={(v) => handleToggleNotif(key, v, setter)} />
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* ── PAIEMENT PAR DÉFAUT — utilisateurs uniquement ── */}
      {!isAdmin && (
        <Card className="border-0 shadow-sm bg-white dark:bg-[#111111] overflow-hidden rounded-2xl">
          <CardHeader className="border-b border-transparent dark:border-slate-700/50">
            <CardTitle className="text-lg text-slate-900 dark:text-slate-100">Paiement par défaut</CardTitle>
            <CardDescription className="dark:text-slate-400">Pré-sélectionné lors de vos dépôts et retraits.</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {PAYMENT_METHODS.map((pm, idx) => (
              <button
                key={pm.value}
                onClick={() => handleDefaultPayment(pm.value)}
                className={`w-full flex items-center justify-between p-4 hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors ${idx < PAYMENT_METHODS.length - 1 ? "border-b border-slate-100 dark:border-slate-700/50" : ""}`}
              >
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                    <Smartphone className="h-5 w-5" />
                  </div>
                  <span className="font-medium text-sm dark:text-slate-200">{pm.label}</span>
                </div>
                {defaultPayment === pm.value && (
                  <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                )}
              </button>
            ))}
          </CardContent>
        </Card>
      )}

      {/* ── SUPPORT ── */}
      <Card className="border-0 shadow-sm bg-white dark:bg-[#111111] overflow-hidden rounded-2xl">
        <CardHeader className="border-b border-transparent dark:border-slate-700/50">
          <CardTitle className="text-lg text-slate-900 dark:text-slate-100">Support</CardTitle>
          <CardDescription className="dark:text-slate-400">Aide et informations légales.</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Link to="/faq" className="flex items-center justify-between p-4 hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors border-b border-slate-100 dark:border-slate-700/50">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-purple-100 dark:bg-purple-900/30 flex items-center justify-center text-purple-600 dark:text-purple-400">
                <HelpCircle className="h-5 w-5" />
              </div>
              <span className="font-medium dark:text-slate-200">Centre d'aide (FAQ)</span>
            </div>
            <ChevronRight className="h-5 w-5 text-slate-400" />
          </Link>
          <Link to="/terms" className="flex items-center justify-between p-4 hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors border-b border-slate-100 dark:border-slate-700/50">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-orange-100 dark:bg-orange-900/30 flex items-center justify-center text-orange-600 dark:text-orange-400">
                <FileText className="h-5 w-5" />
              </div>
              <span className="font-medium dark:text-slate-200">Conditions d'utilisation</span>
            </div>
            <ChevronRight className="h-5 w-5 text-slate-400" />
          </Link>
          <Link to="/privacy" className="flex items-center justify-between p-4 hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-slate-100 dark:bg-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-400">
                <Shield className="h-5 w-5" />
              </div>
              <span className="font-medium dark:text-slate-200">Politique de confidentialité</span>
            </div>
            <ChevronRight className="h-5 w-5 text-slate-400" />
          </Link>
        </CardContent>
      </Card>

      {/* ── ACTIONS COMPTE ── */}
      <div className="space-y-3">
        <Button
          variant="destructive"
          className="w-full h-12 rounded-xl text-base font-medium shadow-lg shadow-red-900/20 border-0 ring-0 focus-visible:ring-0 outline-none"
          onClick={handleLogout}
        >
          <LogOut className="mr-2 h-5 w-5" /> Se déconnecter
        </Button>

        {/* Supprimer le compte — utilisateurs uniquement */}
        {!isAdmin && (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                variant="outline"
                className="w-full h-12 rounded-xl text-base font-medium border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700 dark:border-red-900/50 dark:text-red-400 dark:hover:bg-red-900/20 ring-0 focus-visible:ring-0"
              >
                <Trash2 className="mr-2 h-5 w-5" /> Supprimer mon compte
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle className="text-red-600">Supprimer définitivement votre compte ?</AlertDialogTitle>
                <AlertDialogDescription>
                  Cette action est <strong>irréversible</strong>. Vos données personnelles seront anonymisées. Assurez-vous d'avoir retiré tous vos fonds avant de continuer.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Annuler</AlertDialogCancel>
                <AlertDialogAction
                  className="bg-red-600 hover:bg-red-700 text-white"
                  onClick={handleDeleteAccount}
                >
                  Supprimer définitivement
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </div>
    </div>
  );
};

export default Settings;
