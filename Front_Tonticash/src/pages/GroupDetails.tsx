import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  ArrowLeft, Users, TrendingUp, Crown, Clock,
  Shield, Lock, UserPlus, Repeat, Loader2, Trash2,
  CalendarClock, Layers, UserX,
} from "lucide-react";
import { useTontinesStore } from "@/hooks/useTontinesStore";
import { formatFCFA } from "@/lib/utils";
import { ChatBubble } from "@/components/ChatBubble";

const FREQ_LABELS: Record<string, string> = {
  daily:   'Quotidienne',
  weekly:  'Hebdomadaire',
  monthly: 'Mensuelle',
};

const ROLE_LABELS: Record<string, string> = {
  admin:   'Administrateur',
  creator: 'Créateur',
  owner:   'Propriétaire',
  member:  'Membre',
};

const GroupDetails = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { currentTontine, members, isLoading, fetchTontine, fetchMembers, deleteTontine, excludeMember } = useTontinesStore();

  const tontineId = parseInt(id ?? "0");

  useEffect(() => {
    document.title = "Détails du groupe — Zandapay";
  }, []);

  useEffect(() => {
    if (!tontineId) return;
    fetchTontine(tontineId);
    fetchMembers(tontineId);
  }, [tontineId]);

  const getInitials = (name: string) =>
    name.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2);

  const statusBadge = (s: string) => {
    if (s === "active")    return <Badge className="bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 border-0">Actif</Badge>;
    if (s === "invited")   return <Badge variant="outline" className="border-amber-300 text-amber-700 dark:text-amber-400">Invité</Badge>;
    if (s === "defaulted") return <Badge className="bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300 border-0">Défaillant</Badge>;
    if (s === "excluded")  return <Badge className="bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300 border-0">Exclu</Badge>;
    return <Badge variant="secondary">{s}</Badge>;
  };

  const cautionBadge = (cs: string) => {
    if (cs === "paid")     return <span className="flex items-center gap-1 text-xs font-medium text-emerald-600"><Shield className="h-3 w-3" />Caution OK</span>;
    if (cs === "used")     return <span className="text-xs font-medium text-red-500">Caution utilisée</span>;
    if (cs === "released") return <span className="text-xs font-medium text-blue-500">Caution libérée</span>;
    return null;
  };

  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const [excludeTarget, setExcludeTarget] = useState<{ id: number; name: string } | null>(null);
  const [isExcluding, setIsExcluding] = useState(false);

  const handleExclude = async () => {
    if (!currentTontine || !excludeTarget) return;
    setIsExcluding(true);
    const ok = await excludeMember(currentTontine.id, excludeTarget.id);
    setIsExcluding(false);
    if (ok) setExcludeTarget(null);
  };

  const handleDelete = async () => {
    if (!currentTontine) return;
    setIsDeleting(true);
    const success = await deleteTontine(currentTontine.id);
    setIsDeleting(false);
    if (success) navigate("/groups");
  };

  const tontine    = currentTontine;
  const isCreator  = tontine?.is_creator ?? false;
  const isPending  = tontine?.status === "pending";
  const isActive   = tontine?.status === "active";
  const orderLocked = tontine?.rotation_order_locked ?? false;
  const activeCount = members.filter(m => m.status === "active").length;

  /* ── Loading ── */
  if (isLoading && !tontine) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
      </div>
    );
  }

  if (!tontine) {
    return (
      <div className="container mx-auto p-6 text-center text-red-500">
        Tontine introuvable
      </div>
    );
  }

  return (
    <div className="container mx-auto p-4 md:p-6 space-y-5 max-w-4xl animate-fade-in">

      {/* ── Back button ─────────────────────────────────── */}
      <Button variant="ghost" size="sm" onClick={() => navigate("/groups")} className="gap-2 -ml-2 text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" />
        Retour aux groupes
      </Button>

      {/* ── Hero card ───────────────────────────────────── */}
      <div className="relative bg-gradient-to-br from-emerald-900 via-emerald-800 to-emerald-700 rounded-3xl overflow-hidden p-6 md:p-8 text-white shadow-xl">
        {/* Decorative circle */}
        <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/5" />
        <div className="absolute -right-4 -bottom-8 h-24 w-24 rounded-full bg-white/5" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="flex-1">
            <div className="flex items-center gap-3 mb-2">
              <div className="h-12 w-12 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
                <Users className="h-6 w-6 text-white" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-white leading-tight">{tontine.name}</h1>
                {tontine.description && (
                  <p className="text-emerald-200 text-sm mt-0.5">{tontine.description}</p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 mt-4">
              <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full ${
                isActive  ? 'bg-emerald-400/20 text-emerald-200 border border-emerald-400/30' :
                isPending ? 'bg-amber-400/20 text-amber-200 border border-amber-400/30' :
                            'bg-white/10 text-white/70 border border-white/20'
              }`}>
                <span className={`h-1.5 w-1.5 rounded-full ${isActive ? 'bg-emerald-400' : isPending ? 'bg-amber-400' : 'bg-white/50'}`} />
                {isActive ? 'Active' : isPending ? 'En préparation' : tontine.status}
              </span>
              <span className="text-xs text-emerald-300 font-medium">
                {FREQ_LABELS[tontine.frequency] ?? tontine.frequency}
              </span>
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex flex-wrap gap-2 shrink-0">
            {isCreator && isPending && (
              <Button
                size="sm"
                variant="outline"
                className="bg-white/10 border-white/20 text-white hover:bg-white/20"
                onClick={() => navigate(`/tontines/${id}/invite`)}
              >
                <UserPlus className="h-4 w-4 mr-1.5" />
                {orderLocked ? "Voir membres & démarrer" : "Inviter & organiser"}
              </Button>
            )}
            {(isActive || isPending) && (
              <Button
                size="sm"
                variant="outline"
                className="bg-white/10 border-white/20 text-white hover:bg-white/20"
                onClick={() => navigate(`/tontines/${id}/rotation`)}
              >
                <Repeat className="h-4 w-4 mr-1.5" />
                Voir la rotation
              </Button>
            )}
            {/* Suppression — visible si créateur et aucune caution payée */}
            {isCreator && tontine.can_delete !== false && (
              <Button
                size="sm"
                variant="outline"
                className="bg-red-500/20 border-red-400/40 text-red-200 hover:bg-red-500/30 hover:text-white"
                onClick={() => setShowDeleteDialog(true)}
              >
                <Trash2 className="h-4 w-4 mr-1.5" />
                Supprimer
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* ── Stat cards ──────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-0 shadow-sm bg-white dark:bg-[#111111] rounded-2xl">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="h-11 w-11 rounded-xl bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center shrink-0">
              <TrendingUp className="h-5 w-5 text-emerald-600" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Cotisation</p>
              <p className="text-lg font-black text-foreground tabular-nums">{formatFCFA(tontine.contribution_amount)}</p>
              <p className="text-[11px] text-muted-foreground">{FREQ_LABELS[tontine.frequency] ?? tontine.frequency}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-0 shadow-sm bg-white dark:bg-[#111111] rounded-2xl">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="h-11 w-11 rounded-xl bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center shrink-0">
              <Users className="h-5 w-5 text-blue-600" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Participants</p>
              <p className="text-lg font-black text-foreground tabular-nums">
                {activeCount} <span className="text-sm font-normal text-muted-foreground">/ {tontine.max_members}</span>
              </p>
              <p className="text-[11px] text-muted-foreground">{tontine.max_hands_per_member} mains max / personne</p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-0 shadow-sm bg-white dark:bg-[#111111] rounded-2xl">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="h-11 w-11 rounded-xl bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center shrink-0">
              <Shield className="h-5 w-5 text-amber-600" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Caution</p>
              <p className="text-lg font-black text-foreground tabular-nums">{formatFCFA(tontine.contribution_amount)}</p>
              <p className="text-[11px] text-muted-foreground">par main (bloquée)</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ── Tour en cours ────────────────────────────────── */}
      {isActive && tontine.current_turn && (
        <Card className="border-amber-200 dark:border-amber-800/60 bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-950/20 dark:to-orange-950/20 rounded-2xl shadow-sm">
          <CardHeader className="pb-2 pt-5 px-5">
            <CardTitle className="flex items-center gap-2 text-base text-amber-800 dark:text-amber-300">
              <Crown className="h-5 w-5 text-amber-500" />
              Tour en cours — #{tontine.current_turn.turn_number}
            </CardTitle>
          </CardHeader>
          <CardContent className="px-5 pb-5 flex items-center gap-4">
            <div className="flex-1">
              <p className="text-xs text-amber-700/60 dark:text-amber-400/60 mb-0.5">Bénéficiaire</p>
              <p className="font-bold text-lg text-amber-900 dark:text-amber-200">
                {members.find(m => m.user_id === tontine.current_turn!.receiver_id)?.user?.name ?? 'Inconnu'}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-amber-700/60 dark:text-amber-400/60 mb-0.5">Collecté</p>
              <p className="text-xl font-black text-amber-700 dark:text-amber-300 tabular-nums">
                {formatFCFA(tontine.current_turn.collected_amount)}
              </p>
              <p className="text-xs text-amber-600/70 dark:text-amber-400/60">
                sur {formatFCFA(tontine.current_turn.expected_amount)}
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ── Règles ───────────────────────────────────────── */}
      <Card className="border-0 shadow-sm bg-white dark:bg-[#111111] rounded-2xl">
        <CardHeader className="pb-3 pt-5 px-5">
          <CardTitle className="text-sm font-semibold flex items-center gap-2 text-muted-foreground uppercase tracking-widest">
            <Clock className="h-4 w-4" />
            Règles de la tontine
          </CardTitle>
        </CardHeader>
        <CardContent className="px-5 pb-5 grid grid-cols-2 gap-4 text-sm">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
              <CalendarClock className="h-4 w-4 text-slate-500" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Heure limite</p>
              <p className="font-semibold">{tontine.payment_deadline_time}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
              <Clock className="h-4 w-4 text-slate-500" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Délai de grâce</p>
              <p className="font-semibold">{tontine.grace_period_hours}h</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
              <Layers className="h-4 w-4 text-slate-500" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Total de tours</p>
              <p className="font-semibold">{tontine.total_hands}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${orderLocked ? 'bg-emerald-100 dark:bg-emerald-900/30' : 'bg-amber-100 dark:bg-amber-900/20'}`}>
              <Lock className={`h-4 w-4 ${orderLocked ? 'text-emerald-600' : 'text-amber-500'}`} />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Ordre de rotation</p>
              <p className={`font-semibold ${orderLocked ? 'text-emerald-600' : 'text-amber-500'}`}>
                {orderLocked ? 'Verrouillé ✓' : 'Non défini'}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ── Membres ──────────────────────────────────────── */}
      <Card className="border-0 shadow-sm bg-white dark:bg-[#111111] rounded-2xl">
        <CardHeader className="pb-3 pt-5 px-5">
          <CardTitle className="flex items-center justify-between">
            <span className="flex items-center gap-2">
              <Users className="h-5 w-5 text-primary" />
              Participants
            </span>
            <span className="text-sm font-normal text-muted-foreground">
              {activeCount} actif{activeCount > 1 ? 's' : ''} / {members.length} total
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="px-5 pb-5">
          {members.length === 0 ? (
            <div className="text-center py-10 text-muted-foreground">
              <Users className="h-10 w-10 mx-auto mb-3 opacity-30" />
              <p>Aucun membre pour l'instant</p>
            </div>
          ) : (
            <div className="space-y-2">
              {members.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center gap-3 p-3 rounded-xl border border-border hover:border-primary/20 hover:bg-muted/30 transition-all duration-150"
                >
                  <Avatar className="h-10 w-10 shrink-0">
                    <AvatarFallback className="bg-primary/10 text-primary text-sm font-bold">
                      {m.user?.name ? getInitials(m.user.name) : "?"}
                    </AvatarFallback>
                  </Avatar>

                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm truncate">{m.user?.name || m.phone}</p>
                    <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                      <span className="text-xs text-muted-foreground">
                        {m.number_of_hands} main{m.number_of_hands > 1 ? 's' : ''}
                      </span>
                      {cautionBadge(m.caution_status)}
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    {statusBadge(m.status)}
                    {m.role === "admin" && (
                      <span className="text-[10px] font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                        Organisateur
                      </span>
                    )}
                    {isCreator && m.role !== "admin" && ["active", "joined", "invited"].includes(m.status) && (
                      <button
                        onClick={() => setExcludeTarget({ id: m.id, name: m.user?.name || m.phone })}
                        className="mt-1 flex items-center gap-1 text-[10px] font-medium text-red-500 hover:text-red-700 dark:hover:text-red-400 transition-colors"
                        title="Exclure ce membre"
                      >
                        <UserX className="h-3 w-3" />
                        Exclure
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* ── Ma participation ──────────────────────────────── */}
      {tontine.my_member && (
        <Card className="border-primary/20 bg-gradient-to-br from-primary/5 to-emerald-50/50 dark:from-primary/10 dark:to-emerald-950/20 rounded-2xl shadow-sm">
          <CardHeader className="pb-3 pt-5 px-5">
            <CardTitle className="text-sm font-semibold text-primary flex items-center gap-2">
              <Shield className="h-4 w-4" />
              Ma participation
            </CardTitle>
          </CardHeader>
          <CardContent className="px-5 pb-5 grid grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-xs text-muted-foreground mb-0.5">Mes mains</p>
              <p className="font-bold text-lg">{tontine.my_member.number_of_hands}</p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground mb-0.5">Ma caution</p>
              <p className={`font-bold text-base ${
                tontine.my_member.caution_status === 'paid'     ? 'text-emerald-600' :
                tontine.my_member.caution_status === 'released' ? 'text-blue-600' :
                tontine.my_member.caution_status === 'used'     ? 'text-red-500' :
                ''
              }`}>
                {tontine.my_member.caution_status === 'paid'     ? 'Bloquée ✓' :
                 tontine.my_member.caution_status === 'released' ? 'Restituée ✓' :
                 tontine.my_member.caution_status === 'used'     ? 'Utilisée ✗' : '—'}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground mb-0.5">Mon rôle</p>
              <p className="font-semibold">
                {ROLE_LABELS[tontine.my_member.role as string] ?? tontine.my_member.role}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground mb-0.5">Mon statut</p>
              {statusBadge(tontine.my_member.status)}
            </div>
          </CardContent>
        </Card>
      )}

      {/* ── Chat bulle flottante ──────────────────────────── */}
      {tontine.my_member && (
        <ChatBubble
          tontineId={tontineId}
          canWrite={tontine.my_member.status === "active"}
        />
      )}

      {/* ── Dialog de confirmation d'exclusion ───────────── */}
      <AlertDialog open={!!excludeTarget} onOpenChange={(open) => { if (!open) setExcludeTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-red-600 dark:text-red-400">
              <UserX className="h-5 w-5" />
              Exclure ce membre ?
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm">
                <p>
                  Vous êtes sur le point d'exclure <strong>{excludeTarget?.name}</strong> de la tontine.
                </p>
                <ul className="list-disc list-inside space-y-1 text-muted-foreground">
                  <li>90% de sa caution lui sera remboursée</li>
                  <li>10% sera retenu à titre de pénalité</li>
                  <li>La rotation sera recalculée automatiquement</li>
                </ul>
                <p className="font-medium text-red-600 dark:text-red-400">Cette action est irréversible.</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isExcluding}>Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleExclude}
              disabled={isExcluding}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              {isExcluding ? "Exclusion..." : "Exclure définitivement"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── Dialog de confirmation de suppression ────────── */}
      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer cette tontine ?</AlertDialogTitle>
            <AlertDialogDescription>
              Cette action est irréversible. La tontine <strong>{tontine.name}</strong> et
              toutes ses données seront définitivement supprimées.
              Cette action n'est possible que si aucun membre n'a encore versé de caution.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={isDeleting}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              {isDeleting ? "Suppression..." : "Supprimer définitivement"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default GroupDetails;
