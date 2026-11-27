import { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import {
    Plus, Users, Calendar, HandCoins, Settings, Eye,
    AlertCircle, Crown, UserPlus, Link2,
} from "lucide-react";
import {
    Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EmptyState } from "@/components/EmptyState";
import { useTontinesStore } from "@/hooks/useTontinesStore";
import { formatFCFA } from "@/lib/utils";

const FREQ_LABELS: Record<string, string> = {
    daily:   'Quotidienne',
    weekly:  'Hebdomadaire',
    monthly: 'Mensuelle',
};


const GroupPlans = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const { created, joined, isLoading, fetchTontines } = useTontinesStore();
    const [joinDialogOpen, setJoinDialogOpen] = useState(false);
    const [joinLink, setJoinLink] = useState("");
    const [joinError, setJoinError] = useState("");

    useEffect(() => {
        document.title = "Mes tontines — Zandapay";
    }, []);

    useEffect(() => {
        fetchTontines();
    }, []);

    // Ouvrir le dialog si on arrive depuis la sidebar avec openJoin: true
    useEffect(() => {
        if ((location.state as any)?.openJoin) {
            setJoinDialogOpen(true);
            // Nettoyer le state pour éviter de ré-ouvrir au retour arrière
            window.history.replaceState({}, '');
        }
    }, [location.state]);

    const handleJoinSubmit = () => {
        setJoinError("");
        const trimmed = joinLink.trim();
        if (!trimmed) {
            setJoinError("Veuillez coller le lien d'invitation.");
            return;
        }
        // Extraire le token depuis l'URL ou utiliser directement si c'est juste un token
        let token = trimmed;
        try {
            const url = new URL(trimmed);
            const parts = url.pathname.split("/");
            const joinIdx = parts.indexOf("join");
            if (joinIdx !== -1 && parts[joinIdx + 1]) {
                token = parts[joinIdx + 1];
            }
        } catch {
            // trimmed n'est pas une URL valide → on le traite comme token direct
        }
        if (!token) {
            setJoinError("Lien invalide. Vérifiez le lien reçu.");
            return;
        }
        setJoinDialogOpen(false);
        setJoinLink("");
        navigate(`/tontine/join/${token}`);
    };

    const allTontines = [
        ...created.map(t => ({ ...t, _role: 'creator' as const })),
        ...joined.map(t => ({ ...t, _role: 'member' as const })),
    ];

    // Séparer les tontines "en setup" (pending, créateur, aucun invité = member_count <= 1)
    // des tontines normales
    const setupTontines = created.filter(
        t => t.status === 'pending' && (t.member_count ?? 0) <= 1
    );
    const otherTontines = allTontines.filter(t => {
        if (t.status === 'pending' && t.is_creator && (t.member_count ?? 0) <= 1) return false;
        return true;
    });

    const statusBadge = (status: string, isCreator: boolean) => {
        if (status === 'active')    return <Badge className="bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">Active</Badge>;
        if (status === 'pending')   return <Badge variant="outline" className="border-amber-400 text-amber-600 dark:text-amber-400">En préparation</Badge>;
        if (status === 'completed') return <Badge variant="secondary">Terminée</Badge>;
        return <Badge variant="secondary">{status}</Badge>;
    };

    if (isLoading && allTontines.length === 0) {
        return (
            <div className="space-y-6 animate-fade-in">
                <div className="flex items-center justify-between">
                    <Skeleton className="h-10 w-48" />
                    <Skeleton className="h-10 w-40" />
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                    {[1, 2].map(i => <Skeleton key={i} className="h-48 rounded-2xl" />)}
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6 animate-fade-in">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="font-display text-2xl md:text-3xl font-bold">Mes Tontines</h1>
                    <p className="text-muted-foreground">Épargnez ensemble avec vos proches</p>
                </div>
                <div className="flex gap-2">
                    <Button variant="outline" onClick={() => { setJoinError(""); setJoinDialogOpen(true); }}>
                        <Link2 className="mr-2 h-4 w-4" />
                        Rejoindre
                    </Button>
                    <Button onClick={() => navigate('/tontines/create')}>
                        <Plus className="mr-2 h-4 w-4" />
                        Créer une tontine
                    </Button>
                </div>
            </div>

            {/* Tontines en cours de configuration (non encore lancées) */}
            {setupTontines.length > 0 && (
                <div className="space-y-3">
                    <h2 className="text-sm font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wider flex items-center gap-2">
                        <AlertCircle className="h-4 w-4" />
                        Configuration en attente
                    </h2>
                    <div className="grid gap-4 md:grid-cols-2">
                        {setupTontines.map(t => (
                            <Card key={t.id} className="border-amber-300 dark:border-amber-700 bg-amber-50/50 dark:bg-amber-900/10">
                                <CardHeader className="pb-3">
                                    <div className="flex items-start justify-between gap-2">
                                        <div>
                                            <CardTitle className="text-lg flex items-center gap-2">
                                                <Crown className="h-4 w-4 text-amber-500" />
                                                {t.name}
                                            </CardTitle>
                                            <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1">
                                                <Calendar className="h-3 w-3" />
                                                {FREQ_LABELS[t.frequency] ?? t.frequency}
                                                {' · '}
                                                <HandCoins className="h-3 w-3 ml-1" />
                                                {formatFCFA(t.contribution_amount)}/tour
                                            </p>
                                        </div>
                                        <Badge variant="outline" className="border-amber-400 text-amber-600 dark:text-amber-400 shrink-0">
                                            En préparation
                                        </Badge>
                                    </div>
                                </CardHeader>
                                <CardContent className="space-y-3">
                                    <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-900/30 rounded-lg p-2">
                                        Cette tontine n'a pas encore été configurée. Invitez des membres, définissez l'ordre de passage, puis lancez-la.
                                    </p>
                                    <Button
                                        className="w-full bg-amber-500 hover:bg-amber-600 text-white"
                                        onClick={() => navigate(`/tontines/${t.id}/invite`)}
                                    >
                                        <UserPlus className="mr-2 h-4 w-4" />
                                        Continuer la configuration
                                    </Button>
                                </CardContent>
                            </Card>
                        ))}
                    </div>
                </div>
            )}

            {/* Dialog : rejoindre via lien */}
            <Dialog open={joinDialogOpen} onOpenChange={setJoinDialogOpen}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <Link2 className="h-5 w-5 text-emerald-600" />
                            Rejoindre une tontine
                        </DialogTitle>
                        <DialogDescription>
                            Collez le lien d'invitation que vous avez reçu du chef de tontine.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-2 py-2">
                        <Label htmlFor="join-link">Lien d'invitation</Label>
                        <Input
                            id="join-link"
                            placeholder="https://… ou collez directement le lien"
                            value={joinLink}
                            onChange={e => { setJoinLink(e.target.value); setJoinError(""); }}
                            onKeyDown={e => e.key === "Enter" && handleJoinSubmit()}
                            autoFocus
                        />
                        {joinError && <p className="text-sm text-destructive">{joinError}</p>}
                    </div>
                    <DialogFooter className="gap-2">
                        <Button variant="outline" onClick={() => setJoinDialogOpen(false)}>Annuler</Button>
                        <Button onClick={handleJoinSubmit} className="bg-emerald-600 hover:bg-emerald-700 text-white">
                            Voir la tontine
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Tontines actives/pending avec membres / terminées */}
            {otherTontines.length === 0 && setupTontines.length === 0 ? (
                <div className="space-y-4">
                    <EmptyState
                        icon={Users}
                        title="Aucune tontine"
                        description="Vous ne faites partie d'aucune tontine. Créez-en une ou rejoignez-en une avec un lien d'invitation."
                        actionLabel="Créer une tontine"
                        onAction={() => navigate('/tontines/create')}
                    />
                    <div className="text-center">
                        <Button variant="outline" onClick={() => { setJoinError(""); setJoinDialogOpen(true); }}>
                            <Link2 className="mr-2 h-4 w-4" />
                            J'ai un lien d'invitation
                        </Button>
                    </div>
                </div>
            ) : otherTontines.length > 0 ? (
                <div className="space-y-3">
                    {setupTontines.length > 0 && (
                        <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
                            Tontines en cours
                        </h2>
                    )}
                    <div className="grid gap-4 md:grid-cols-2">
                        {otherTontines.map(t => (
                            <Card key={`${t._role}-${t.id}`} className="hover:shadow-lg transition-all">
                                <CardHeader className="pb-3">
                                    <div className="flex items-start justify-between gap-2">
                                        <div>
                                            <CardTitle className="text-lg flex items-center gap-2">
                                                {t.is_creator && <Crown className="h-4 w-4 text-amber-500" />}
                                                {t.name}
                                            </CardTitle>
                                            <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1">
                                                <Calendar className="h-3 w-3" />
                                                {FREQ_LABELS[t.frequency] ?? t.frequency}
                                                {' · '}
                                                <HandCoins className="h-3 w-3 ml-1" />
                                                {formatFCFA(t.contribution_amount)}/tour
                                            </p>
                                        </div>
                                        {statusBadge(t.status, t.is_creator)}
                                    </div>
                                </CardHeader>
                                <CardContent className="space-y-3">
                                    {/* Membres */}
                                    <div className="flex items-center justify-between text-sm">
                                        <span className="text-muted-foreground flex items-center gap-1">
                                            <Users className="h-3 w-3" /> Membres
                                        </span>
                                        <span className="font-semibold">
                                            {t.member_count ?? 0} / {t.max_members}
                                        </span>
                                    </div>

                                    {/* Avatars placeholder */}
                                    <div className="flex -space-x-2">
                                        {Array.from({ length: Math.min(t.member_count ?? 1, 5) }).map((_, i) => (
                                            <Avatar key={i} className="border-2 border-card h-8 w-8">
                                                <AvatarFallback className="text-xs bg-primary/10 text-primary">
                                                    {i === 0 && t.is_creator ? 'M' : 'U'}
                                                </AvatarFallback>
                                            </Avatar>
                                        ))}
                                        {(t.member_count ?? 0) > 5 && (
                                            <div className="h-8 w-8 rounded-full bg-muted border-2 border-card flex items-center justify-center text-xs font-medium">
                                                +{(t.member_count ?? 0) - 5}
                                            </div>
                                        )}
                                    </div>

                                    {/* Rôle */}
                                    {!t.is_creator && (
                                        <p className="text-xs text-muted-foreground">
                                            Organisateur : {(t as any).creator?.name ?? '—'}
                                        </p>
                                    )}

                                    {/* Actions */}
                                    <div className="flex gap-2 pt-1">
                                        <Button
                                            variant="outline"
                                            className="flex-1"
                                            onClick={() => navigate(`/groups/${t.id}/details`)}
                                        >
                                            <Eye className="mr-2 h-4 w-4" />
                                            Voir les détails
                                        </Button>
                                        {t.is_creator && t.status === 'pending' && (
                                            <Button
                                                variant="outline"
                                                className="flex-1 bg-amber-500 border-amber-500 text-white hover:bg-amber-600 hover:border-amber-600 transition-colors"
                                                onClick={() => navigate(`/tontines/${t.id}/invite`)}
                                            >
                                                <Settings className="mr-2 h-4 w-4" />
                                                Gérer
                                            </Button>
                                        )}
                                    </div>
                                </CardContent>
                            </Card>
                        ))}
                    </div>
                </div>
            ) : null}
        </div>
    );
};

export default GroupPlans;
