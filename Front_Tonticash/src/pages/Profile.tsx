import { useState, useRef, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  User, Phone, Lock, Upload, Shield, FileText, Camera, Plus,
  CheckCircle2, Clock, XCircle, AlertCircle, ExternalLink,
  ChevronDown, Mail, Globe, Calendar,
} from "lucide-react";
import { toast } from "sonner";
import { securitySchema, SecurityFormData } from "@/lib/validations";
import { useUserStore } from "@/hooks/useUserStore";
import { api } from "@/lib/api";

// ─── Pays (code ISO → nom + drapeau) ─────────────────────────────────────────
const COUNTRIES = [
  { code: "BJ", name: "Bénin",              flag: "🇧🇯" },
  { code: "BF", name: "Burkina Faso",        flag: "🇧🇫" },
  { code: "CM", name: "Cameroun",            flag: "🇨🇲" },
  { code: "CV", name: "Cap-Vert",            flag: "🇨🇻" },
  { code: "CF", name: "Centrafrique",        flag: "🇨🇫" },
  { code: "CG", name: "Congo",               flag: "🇨🇬" },
  { code: "CD", name: "RDC",                 flag: "🇨🇩" },
  { code: "CI", name: "Côte d'Ivoire",       flag: "🇨🇮" },
  { code: "GA", name: "Gabon",               flag: "🇬🇦" },
  { code: "GM", name: "Gambie",              flag: "🇬🇲" },
  { code: "GH", name: "Ghana",               flag: "🇬🇭" },
  { code: "GN", name: "Guinée",              flag: "🇬🇳" },
  { code: "GW", name: "Guinée-Bissau",       flag: "🇬🇼" },
  { code: "GQ", name: "Guinée Équatoriale",  flag: "🇬🇶" },
  { code: "LR", name: "Liberia",             flag: "🇱🇷" },
  { code: "ML", name: "Mali",                flag: "🇲🇱" },
  { code: "MR", name: "Mauritanie",          flag: "🇲🇷" },
  { code: "NE", name: "Niger",               flag: "🇳🇪" },
  { code: "NG", name: "Nigeria",             flag: "🇳🇬" },
  { code: "SN", name: "Sénégal",             flag: "🇸🇳" },
  { code: "SL", name: "Sierra Leone",        flag: "🇸🇱" },
  { code: "TD", name: "Tchad",               flag: "🇹🇩" },
  { code: "TG", name: "Togo",                flag: "🇹🇬" },
  { code: "MA", name: "Maroc",               flag: "🇲🇦" },
  { code: "DZ", name: "Algérie",             flag: "🇩🇿" },
  { code: "TN", name: "Tunisie",             flag: "🇹🇳" },
  { code: "KE", name: "Kenya",               flag: "🇰🇪" },
  { code: "RW", name: "Rwanda",              flag: "🇷🇼" },
  { code: "ZA", name: "Afrique du Sud",      flag: "🇿🇦" },
  { code: "FR", name: "France",              flag: "🇫🇷" },
];

function getCountry(code?: string) {
  if (!code) return null;
  return COUNTRIES.find(c => c.code === code) ?? null;
}

// ─── KYC config ───────────────────────────────────────────────────────────────
const kycConfig = {
  approved:    { label: "Identité vérifiée",    color: "text-emerald-600 bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-800", icon: CheckCircle2 },
  pending:     { label: "Vérification en cours", color: "text-amber-600 bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800",   icon: Clock         },
  in_review:   { label: "En cours d'examen",    color: "text-blue-600 bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800",         icon: Clock         },
  rejected:    { label: "Vérification refusée", color: "text-red-600 bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800",               icon: XCircle       },
  not_started: { label: "Non vérifié",          color: "text-muted-foreground bg-muted/40 border-border",                                            icon: AlertCircle   },
};

// ─── Ligne d'info ─────────────────────────────────────────────────────────────
function InfoRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center justify-between py-3">
      <div className="flex items-center gap-2.5 text-muted-foreground">
        <span className="h-4 w-4 shrink-0">{icon}</span>
        <span className="text-sm">{label}</span>
      </div>
      <span className="text-sm font-medium text-slate-900 dark:text-slate-100 text-right max-w-[55%] truncate">{value}</span>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────
const Profile = () => {
  const { user, updateUser, updateUserProfile, syncUser } = useUserStore();
  const [showInfo, setShowInfo] = useState(false);
  const [isEditingSecurity, setIsEditingSecurity] = useState(false);
  const [isEditingProfileImage, setIsEditingProfileImage] = useState(false);
  const [kycLoading, setKycLoading] = useState(false);
  const [kycStatus, setKycStatus] = useState<string | null>(user.kyc_status ?? null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [searchParams, setSearchParams] = useSearchParams();

  const securityForm = useForm<SecurityFormData>({
    resolver: zodResolver(securitySchema),
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  });

  useEffect(() => {
    document.title = "Mon profil — Zandapay";
    syncUser(); // Rafraîchit country, civility, date_of_birth depuis l'API
  }, []);

  // Synchronise kycStatus depuis le store Zustand après syncUser()
  useEffect(() => {
    if (user.kyc_status !== undefined) {
      setKycStatus(user.kyc_status ?? null);
    }
  }, [user.kyc_status]);

  useEffect(() => {
    if (searchParams.get('kyc') === 'done') {
      setSearchParams({}, { replace: true });
      refreshKycStatus(false);
    }
  }, []);

  const handleProfileImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) { toast.error("L'image ne doit pas dépasser 2MB"); return; }
    const reader = new FileReader();
    reader.onloadend = async () => {
      try {
        await updateUserProfile({ profileImage: reader.result as string });
        toast.success("Photo de profil mise à jour !");
      } catch { toast.error("Erreur lors de la mise à jour de la photo"); }
    };
    reader.readAsDataURL(file);
  };

  const onSecuritySubmit = async (data: SecurityFormData) => {
    try {
      await api.post('/auth/change-password', {
        current_password: data.currentPassword,
        password: data.newPassword,
        password_confirmation: data.confirmPassword,
      });
      toast.success("Mot de passe modifié avec succès !");
      setIsEditingSecurity(false);
      securityForm.reset();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Erreur lors du changement de mot de passe");
    }
  };

  const refreshKycStatus = async (silent = false) => {
    try {
      const response = await api.post('/kyc/refresh');
      const newStatus = response.data.kyc_status;
      setKycStatus(newStatus);
      updateUser({ kyc_status: newStatus }); // Synchronise le store Zustand
      if (!silent) {
        if (newStatus === 'approved') toast.success("Identité vérifiée avec succès !");
        else if (newStatus === 'rejected') toast.error("Vérification refusée. Vous pouvez réessayer.");
        else if (newStatus === 'in_review') toast.info("Votre dossier est en cours d'examen par notre équipe.");
        else toast.info("Vérification toujours en cours.");
      }
    } catch {
      if (!silent) toast.error("Impossible de vérifier le statut. Réessayez dans quelques instants.");
    }
  };

  const startKYC = async () => {
    setKycLoading(true);
    try {
      const response = await api.post('/kyc/start');
      const url = response.data.verification_url;
      if (!url) {
        toast.error("Réponse inattendue du service de vérification. Contactez le support.");
        setKycLoading(false);
        return;
      }
      window.location.href = url;
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Impossible de démarrer la vérification.");
      setKycLoading(false);
    }
  };

  const getInitials = (name: string) => {
    if (!name) return "U";
    return name.split(" ").map(n => n[0]).join("").toUpperCase();
  };

  const countryInfo = getCountry(user.country);
  const civilityLabel = user.civility === 'm' ? 'M.' : user.civility === 'mme' ? 'Mme' : null;
  const formattedDob = user.date_of_birth
    ? new Date(user.date_of_birth).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })
    : null;

  return (
    <div className="space-y-6 animate-fade-in max-w-screen-2xl mx-auto">
      <div>
        <h1 className="font-display text-3xl font-bold">Mon profil</h1>
        <p className="text-muted-foreground">Gérez vos informations personnelles et votre sécurité</p>
      </div>

      {/* ── CARTE IDENTITÉ ── */}
      <Card className="border-0 shadow-sm bg-white dark:bg-[#111111] rounded-2xl overflow-hidden">
        <CardContent className="p-0">

          {/* Header : avatar + nom + infos résumées */}
          <div className="flex items-center gap-5 p-6">
            {/* Avatar */}
            <div className="relative shrink-0">
              <div
                onClick={() => setIsEditingProfileImage(!isEditingProfileImage)}
                className="relative h-20 w-20 rounded-full overflow-hidden border-2 border-border hover:border-primary transition-all cursor-pointer"
              >
                <Avatar className="h-full w-full">
                  <AvatarImage src={user.profileImage || undefined} alt={user.name || "Utilisateur"} className="object-cover" />
                  <AvatarFallback className="text-xl bg-primary/10 text-primary">{getInitials(user.name || "")}</AvatarFallback>
                </Avatar>
                <div className="absolute inset-0 bg-black/40 flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity">
                  <Camera className="h-5 w-5 text-white" />
                </div>
              </div>

              {isEditingProfileImage && (
                <div className="absolute top-0 left-full ml-4 w-64 bg-card border border-border rounded-xl shadow-xl z-50 p-4 animate-in fade-in zoom-in-95 duration-200">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">Choisir un style</p>
                  <div className="grid grid-cols-5 gap-2 mb-4">
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={async () => {
                          try {
                            await updateUserProfile({ profileImage: `/avatars/user_avatar${num}.jpg` });
                            setIsEditingProfileImage(false);
                            toast.success("Photo mise à jour !");
                          } catch { toast.error("Erreur de mise à jour"); }
                        }}
                        className={`relative rounded-full overflow-hidden aspect-square border-2 transition-all hover:scale-110 ${user.profileImage === `/avatars/user_avatar${num}.jpg` ? "border-primary ring-2 ring-primary/20" : "border-transparent"}`}
                      >
                        <img src={`/avatars/user_avatar${num}.jpg`} alt={`Avatar ${num}`} className="w-full h-full object-cover" />
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => { fileInputRef.current?.click(); setIsEditingProfileImage(false); }}
                      className="flex items-center justify-center rounded-full border-2 border-dashed border-border hover:border-primary hover:bg-primary/5 transition-all aspect-square"
                    >
                      <Plus className="h-5 w-5 text-muted-foreground hover:text-primary" />
                    </button>
                  </div>
                  {user.profileImage && (
                    <div className="border-t pt-2">
                      <button
                        type="button"
                        onClick={async () => { await updateUserProfile({ profileImage: null }); setIsEditingProfileImage(false); toast.success("Photo réinitialisée"); }}
                        className="w-full flex items-center gap-2 text-xs px-2 py-1.5 rounded-md hover:bg-destructive/10 text-destructive transition-colors text-left"
                      >
                        <Upload className="h-3 w-3 rotate-180" />
                        <span>Réinitialiser la photo</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              <input ref={fileInputRef} type="file" accept="image/*" onChange={handleProfileImageChange} className="hidden" />
            </div>

            {/* Résumé nom / contact */}
            <div className="flex-1 min-w-0">
              <p className="font-bold text-lg text-slate-900 dark:text-slate-100 leading-tight">
                {civilityLabel && <span className="text-slate-400 dark:text-slate-500 font-normal mr-1">{civilityLabel}</span>}
                {user.name || "Utilisateur"}
              </p>
              {user.email && (
                <p className="text-sm text-muted-foreground mt-0.5 truncate">{user.email}</p>
              )}
              {user.phone && (
                <p className="text-sm text-muted-foreground truncate">{user.phone}</p>
              )}
              {countryInfo && (
                <p className="text-xs text-muted-foreground mt-1">{countryInfo.flag} {countryInfo.name}</p>
              )}
            </div>
          </div>

          {/* Bouton toggle "Voir mes informations" */}
          <button
            onClick={() => setShowInfo(v => !v)}
            className="w-full flex items-center justify-between px-6 py-3.5 border-t border-border dark:border-slate-700/50 hover:bg-muted/30 transition-colors text-left"
          >
            <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              {showInfo ? "Masquer mes informations" : "Voir mes informations"}
            </span>
            <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform duration-200 ${showInfo ? "rotate-180" : ""}`} />
          </button>

          {/* Section dépliable */}
          {showInfo && (
            <div className="px-6 pb-4 border-t border-border dark:border-slate-700/50 divide-y divide-border dark:divide-slate-700/50">
              {civilityLabel && <InfoRow icon={<User className="h-4 w-4" />} label="Civilité" value={civilityLabel} />}
              <InfoRow icon={<User className="h-4 w-4" />} label="Nom complet" value={user.name || "—"} />
              <InfoRow icon={<Mail className="h-4 w-4" />} label="Adresse e-mail" value={user.email || "—"} />
              <InfoRow icon={<Phone className="h-4 w-4" />} label="N° de téléphone" value={user.phone || "—"} />
              <InfoRow icon={<Globe className="h-4 w-4" />} label="Pays" value={countryInfo ? `${countryInfo.flag} ${countryInfo.name}` : "—"} />
              <InfoRow icon={<Calendar className="h-4 w-4" />} label="Date de naissance" value={formattedDob ?? "—"} />

              {kycStatus === 'approved' && (
                <div className="pt-4 pb-1">
                  <div className="rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-700 p-3 text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
                    Vous ne pouvez pas modifier les informations de votre profil car ce compte a déjà été vérifié. Si vous avez toutefois besoin d'une modification, veuillez contacter le service client.
                  </div>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* ── SÉCURITÉ ── */}
      <Card className="border-0 shadow-sm bg-white dark:bg-[#111111] rounded-2xl overflow-hidden">
        <CardHeader className="border-b border-transparent dark:border-slate-700/50">
          <CardTitle className="flex items-center gap-2 text-base">
            <Shield className="h-5 w-5" />
            Sécurité
          </CardTitle>
          <CardDescription>Modifiez votre mot de passe</CardDescription>
        </CardHeader>
        <CardContent className="pt-5">
          <form onSubmit={securityForm.handleSubmit(onSecuritySubmit)} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="currentPassword">Mot de passe actuel</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input id="currentPassword" type="password" {...securityForm.register("currentPassword")} disabled={!isEditingSecurity} className={`pl-10 bg-background/50 ${securityForm.formState.errors.currentPassword ? "border-destructive" : ""}`} />
              </div>
              {securityForm.formState.errors.currentPassword && <p className="form-error" role="alert">{securityForm.formState.errors.currentPassword.message}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="newPassword">Nouveau mot de passe</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input id="newPassword" type="password" {...securityForm.register("newPassword")} disabled={!isEditingSecurity} className={`pl-10 bg-background/50 ${securityForm.formState.errors.newPassword ? "border-destructive" : ""}`} />
              </div>
              {securityForm.formState.errors.newPassword && <p className="form-error" role="alert">{securityForm.formState.errors.newPassword.message}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirmPassword">Confirmer le nouveau mot de passe</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input id="confirmPassword" type="password" {...securityForm.register("confirmPassword")} disabled={!isEditingSecurity} className={`pl-10 bg-background/50 ${securityForm.formState.errors.confirmPassword ? "border-destructive" : ""}`} />
              </div>
              {securityForm.formState.errors.confirmPassword && <p className="form-error" role="alert">{securityForm.formState.errors.confirmPassword.message}</p>}
            </div>
            <div className="flex gap-3 pt-1">
              {!isEditingSecurity ? (
                <Button type="button" onClick={() => setIsEditingSecurity(true)} variant="outline">Modifier le mot de passe</Button>
              ) : (
                <>
                  <Button type="submit">Enregistrer</Button>
                  <Button type="button" variant="outline" onClick={() => { securityForm.reset(); setIsEditingSecurity(false); }}>Annuler</Button>
                </>
              )}
            </div>
          </form>
        </CardContent>
      </Card>

      {/* ── KYC ── */}
      <Card className="border-0 shadow-sm bg-white dark:bg-[#111111] rounded-2xl overflow-hidden">
        <CardHeader className="border-b border-transparent dark:border-slate-700/50">
          <div className="flex items-start justify-between gap-4">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <FileText className="h-5 w-5" />
                Vérification d'identité (KYC)
              </CardTitle>
              <CardDescription className="mt-1">Vérifiez votre identité pour accéder à toutes les fonctionnalités</CardDescription>
            </div>
            {(() => {
              const cfg = kycConfig[(kycStatus as keyof typeof kycConfig) ?? 'not_started'] ?? kycConfig.not_started;
              const Icon = cfg.icon;
              return (
                <span className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full border whitespace-nowrap ${cfg.color}`}>
                  <Icon className="h-3.5 w-3.5" />
                  {cfg.label}
                </span>
              );
            })()}
          </div>
        </CardHeader>
        <CardContent className="space-y-4 pt-5">
          {kycStatus === 'approved' ? (
            <div className="flex items-center gap-4 p-4 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800">
              <CheckCircle2 className="h-8 w-8 text-emerald-600 shrink-0" />
              <div>
                <p className="font-semibold text-emerald-700 dark:text-emerald-400">Identité vérifiée avec succès</p>
                <p className="text-sm text-emerald-600/80 dark:text-emerald-500">Votre compte bénéficie du niveau de confiance maximum.</p>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-start gap-4 p-4 rounded-xl border border-border bg-muted/30">
                <img src="/didit-logo.png" alt="Didit" className="h-8 w-auto shrink-0 mt-0.5" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                <div className="flex-1">
                  <p className="font-medium text-sm">Vérification via <span className="text-primary font-semibold">Didit</span></p>
                  <p className="text-xs text-muted-foreground mt-0.5">Processus rapide et sécurisé : scan de votre pièce d'identité + vérification biométrique. Conformes RGPD.</p>
                </div>
              </div>
              {kycStatus === 'rejected' && (
                <div className="flex items-center gap-3 p-3 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-sm text-red-700 dark:text-red-400">
                  <XCircle className="h-4 w-4 shrink-0" />
                  Votre vérification précédente a été refusée. Vous pouvez réessayer.
                </div>
              )}
              {(kycStatus === 'pending' || kycStatus === 'in_review') ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-3 p-3 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-sm text-amber-700 dark:text-amber-400">
                    <Clock className="h-4 w-4 shrink-0 animate-pulse" />
                    Vérification en cours — cliquez sur "Vérifier le résultat" une fois votre document soumis.
                  </div>
                  <Button variant="outline" onClick={() => refreshKycStatus(false)} className="w-full gap-2">
                    <CheckCircle2 className="h-4 w-4" />
                    Vérifier le résultat
                  </Button>
                </div>
              ) : (
                <Button onClick={startKYC} disabled={kycLoading} className="w-full gap-2">
                  {kycLoading ? <span className="animate-pulse">Préparation...</span> : <><ExternalLink className="h-4 w-4" />Démarrer la vérification</>}
                </Button>
              )}
            </>
          )}
          <div className="bg-muted/40 rounded-lg p-4 text-sm border border-border">
            <p className="font-medium mb-2">Pourquoi la vérification KYC ?</p>
            <ul className="list-disc list-inside space-y-1 text-muted-foreground">
              <li>Sécuriser votre compte contre la fraude</li>
              <li>Augmenter vos limites de transaction</li>
              <li>Conforme aux exigences réglementaires</li>
              <li>Accès au badge "Compte vérifié"</li>
            </ul>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default Profile;
