import { useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Progress } from "@/components/ui/progress";
import {
    ArrowLeft, Calendar, TrendingUp, Loader2,
    AlertCircle, Users, Crown, Shield,
} from "lucide-react";
import { useTontinesStore } from "@/hooks/useTontinesStore";
import { formatFCFA } from "@/lib/utils";

const TontineRotation = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const { currentTontine, turns, members, isLoading, fetchTontine, fetchTurns, fetchMembers } = useTontinesStore();

    const tontineId = parseInt(id ?? "0");

    useEffect(() => {
        document.title = "Rotation de la tontine — Zandapay";
    }, []);

    useEffect(() => {
        if (!tontineId) return;
        fetchTontine(tontineId);
        fetchTurns(tontineId);
        fetchMembers(tontineId);
    }, [tontineId]);

    const getInitials = (name: string) =>
        name.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2);

    const formatDate = (s?: string) => s ? new Date(s).toLocaleDateString("fr-FR", { day: "numeric", month: "long" }) : "—";

    const turnStatusBadge = (status: string) => {
        if (status === "distributed") return <Badge className="bg-emerald-100 text-emerald-700">Distribué</Badge>;
        if (status === "locked")      return <Badge className="bg-blue-100 text-blue-700">Collecté</Badge>;
        if (status === "collecting")  return <Badge className="bg-yellow-100 text-yellow-700">En cours</Badge>;
        if (status === "pending")     return <Badge variant="outline">À venir</Badge>;
        return <Badge variant="secondary">{status}</Badge>;
    };

    const getMemberName = (userId: number | null) => {
        if (!userId) return "Inconnu";
        const m = members.find(m => m.user_id === userId);
        return m?.user?.name ?? m?.phone ?? `Utilisateur #${userId}`;
    };

    const tontine      = currentTontine;
    const currentTurn  = tontine?.current_turn;
    const completed    = turns.filter(t => t.status === "distributed").length;
    const progress     = turns.length > 0 ? (completed / turns.length) * 100 : 0;

    if (isLoading && !tontine) {
        return (
            <div className="flex items-center justify-center min-h-[60vh]">
                <Loader2 className="h-10 w-10 animate-spin text-primary" />
            </div>
        );
    }

    if (!tontine) {
        return <div className="max-w-2xl mx-auto p-8 text-center text-red-500">Tontine introuvable</div>;
    }

    return (
        <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
            {/* Header */}
            <div className="flex items-center gap-4">
                <Button variant="ghost" size="icon" onClick={() => navigate(`/groups/${id}/details`)}>
                    <ArrowLeft className="h-5 w-5" />
                </Button>
                <div className="flex-1">
                    <h1 className="text-2xl font-bold">Rotation de la tontine</h1>
                    <p className="text-muted-foreground">{tontine.name}</p>
                </div>
                <Badge variant={tontine.status === "active" ? "default" : "secondary"}>
                    {tontine.status === "active" ? "Active" : tontine.status === "completed" ? "Terminée" : tontine.status}
                </Badge>
            </div>

            {/* Progression globale */}
            <Card className="bg-gradient-to-br from-primary/5 to-primary/10 border-primary/20">
                <CardHeader className="pb-2">
                    <CardTitle className="flex items-center gap-2">
                        <TrendingUp className="h-5 w-5 text-primary" />
                        Progression
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                    <div className="flex items-center justify-between text-sm">
                        <span className="text-muted-foreground">Tours distribués</span>
                        <span className="font-bold text-lg">{completed} / {turns.length}</span>
                    </div>
                    <Progress value={progress} className="h-2.5" />
                    <div className="grid grid-cols-3 gap-3 pt-1">
                        <div className="text-center">
                            <p className="text-xs text-muted-foreground">Cotisation / tour</p>
                            <p className="font-bold text-primary">{formatFCFA(tontine.contribution_amount)}</p>
                        </div>
                        <div className="text-center">
                            <p className="text-xs text-muted-foreground">Total mains</p>
                            <p className="font-bold text-primary">{tontine.total_hands}</p>
                        </div>
                        <div className="text-center">
                            <p className="text-xs text-muted-foreground">Participants</p>
                            <p className="font-bold text-primary">{members.filter(m => m.status === "active").length}</p>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Tour en cours */}
            {currentTurn && tontine.status === "active" && (
                <Card className="border-yellow-300 bg-yellow-50">
                    <CardHeader className="pb-3">
                        <CardTitle className="flex items-center gap-2">
                            <Crown className="h-5 w-5 text-yellow-600" />
                            Tour en cours — #{currentTurn.turn_number}
                        </CardTitle>
                        <CardDescription>
                            Bénéficiaire : <strong>{getMemberName(currentTurn.receiver_id)}</strong>
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        <div className="flex items-center gap-4 p-4 bg-white rounded-xl">
                            <Avatar className="h-14 w-14">
                                <AvatarFallback className="bg-yellow-100 text-yellow-700 text-lg font-bold">
                                    {getInitials(getMemberName(currentTurn.receiver_id))}
                                </AvatarFallback>
                            </Avatar>
                            <div className="flex-1">
                                <p className="font-semibold text-lg">{getMemberName(currentTurn.receiver_id)}</p>
                                <p className="text-sm text-muted-foreground">
                                    Prévu le {formatDate(currentTurn.scheduled_date)}
                                </p>
                            </div>
                            <div className="text-right">
                                <p className="text-xs text-muted-foreground">Collecté</p>
                                <p className="text-2xl font-bold text-yellow-600">
                                    {formatFCFA(currentTurn.collected_amount)}
                                </p>
                                <p className="text-xs text-muted-foreground">/ {formatFCFA(currentTurn.expected_amount)}</p>
                            </div>
                        </div>
                        <div>
                            <div className="flex justify-between text-sm mb-1">
                                <span className="text-muted-foreground">Collecte</span>
                                <span className="font-medium">
                                    {currentTurn.expected_amount > 0
                                        ? Math.round((currentTurn.collected_amount / currentTurn.expected_amount) * 100)
                                        : 0}%
                                </span>
                            </div>
                            <Progress
                                value={currentTurn.expected_amount > 0
                                    ? (currentTurn.collected_amount / currentTurn.expected_amount) * 100
                                    : 0}
                                className="h-2"
                            />
                        </div>
                        <div className="flex items-center gap-2 p-2 bg-blue-50 rounded-lg">
                            <Shield className="h-4 w-4 text-blue-500 shrink-0" />
                            <p className="text-xs text-blue-700">
                                Les cotisations sont prélevées automatiquement sur les portefeuilles.
                                Un délai de grâce de {tontine.grace_period_hours ?? 24}h est accordé en cas de solde insuffisant.
                            </p>
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Tontine en attente */}
            {tontine.status === "pending" && (
                <Card className="border-orange-200 bg-orange-50">
                    <CardContent className="pt-5 flex items-start gap-3">
                        <AlertCircle className="h-5 w-5 text-orange-500 shrink-0 mt-0.5" />
                        <div>
                            <p className="font-semibold text-orange-800">La tontine n'a pas encore démarré</p>
                            <p className="text-sm text-orange-700">
                                L'organisateur doit définir et verrouiller l'ordre de rotation avant de démarrer.
                            </p>
                            {tontine.is_creator && (
                                <Button size="sm" className="mt-3" onClick={() => navigate(`/tontines/${id}/invite`)}>
                                    Gérer les membres & l'ordre
                                </Button>
                            )}
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Liste de tous les tours */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Calendar className="h-5 w-5" />
                        Tous les tours ({turns.length})
                    </CardTitle>
                    <CardDescription>Ordre de rotation défini par l'organisateur</CardDescription>
                </CardHeader>
                <CardContent>
                    {turns.length === 0 ? (
                        <div className="text-center py-8 text-muted-foreground">
                            <Calendar className="h-10 w-10 mx-auto mb-3 opacity-40" />
                            <p>Les tours seront générés au démarrage</p>
                        </div>
                    ) : (
                        <div className="space-y-2">
                            {turns.map((turn) => {
                                const isCurrent  = currentTurn?.id === turn.id;
                                const receiverName = getMemberName(turn.receiver_id);
                                const pct = turn.expected_amount > 0
                                    ? Math.round((turn.collected_amount / turn.expected_amount) * 100)
                                    : 0;

                                return (
                                    <div
                                        key={turn.id}
                                        className={`p-4 rounded-xl border transition-colors ${
                                            isCurrent
                                                ? "border-yellow-300 bg-yellow-50"
                                                : turn.status === "distributed"
                                                ? "border-emerald-200 bg-emerald-50"
                                                : "border-border hover:bg-slate-50"
                                        }`}
                                    >
                                        <div className="flex items-center gap-3">
                                            <div className={`flex items-center justify-center h-10 w-10 rounded-full font-bold text-sm ${
                                                turn.status === "distributed" ? "bg-emerald-100 text-emerald-700" :
                                                isCurrent ? "bg-yellow-100 text-yellow-700" :
                                                "bg-muted text-muted-foreground"
                                            }`}>
                                                #{turn.turn_number}
                                            </div>
                                            <Avatar className="h-10 w-10">
                                                <AvatarFallback className="text-xs bg-primary/10 text-primary">
                                                    {getInitials(receiverName)}
                                                </AvatarFallback>
                                            </Avatar>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-2">
                                                    <p className="font-medium truncate">{receiverName}</p>
                                                    {isCurrent && <Badge className="bg-yellow-100 text-yellow-700 text-xs">En cours</Badge>}
                                                </div>
                                                <p className="text-xs text-muted-foreground">
                                                    {formatDate(turn.scheduled_date)}
                                                    {turn.status !== "pending" && turn.status !== "collecting" && ` • ${pct}% collecté`}
                                                </p>
                                                {(isCurrent || turn.status === "locked") && (
                                                    <Progress value={pct} className="h-1 mt-1" />
                                                )}
                                            </div>
                                            <div className="flex flex-col items-end gap-1">
                                                {turnStatusBadge(turn.status)}
                                                <p className="text-sm font-semibold">
                                                    {formatFCFA(turn.collected_amount)}
                                                    <span className="text-xs text-muted-foreground font-normal">/{formatFCFA(turn.expected_amount)}</span>
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    );
};

export default TontineRotation;
