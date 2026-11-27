import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
    ArrowLeft, Users, Send, Copy,
    UserPlus, Clock, CheckCheck, ChevronUp, ChevronDown,
    Lock, Play, Shield, Info, Loader2, CheckCircle, Shuffle
} from "lucide-react";

const WhatsAppIcon = ({ className }: { className?: string }) => (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
        <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
    </svg>
);
import { toast } from "sonner";
import { useTontinesStore, type TontineMember } from "@/hooks/useTontinesStore";

const InviteMembers = () => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();

    const {
        currentTontine, members, isLoading,
        fetchTontine, fetchMembers, inviteMember,
        setRotationOrder, lockRotationOrder, startTontine,
    } = useTontinesStore();

    const [isSending, setIsSending]     = useState(false);
    const [isLocking, setIsLocking]     = useState(false);
    const [isStarting, setIsStarting]   = useState(false);
    const [phoneNumber, setPhoneNumber] = useState("");
    const [numberOfHands, setNumberOfHands] = useState<1 | 2>(1);
    const [lastInvitationUrl, setLastInvitationUrl] = useState("");
    const [orderList, setOrderList]     = useState<TontineMember[]>([]);
    const [orderSaved, setOrderSaved]   = useState(false);
    // État local pour éviter la condition de course avec isLoading global du store
    const [localLoading, setLocalLoading] = useState(true);

    const tontineId = parseInt(id ?? "0");

    useEffect(() => {
        document.title = "Inviter des membres — Zandapay";
    }, []);

    useEffect(() => {
        if (!tontineId) return;
        setLocalLoading(true);
        Promise.all([
            fetchTontine(tontineId),
            fetchMembers(tontineId),
        ]).finally(() => setLocalLoading(false));
    }, [tontineId]);

    // Sync orderList avec les membres actifs
    useEffect(() => {
        const active = members.filter(m => m.status === "active");
        if (active.length > 0 && orderList.length === 0) {
            setOrderList(active);
        } else if (active.length !== orderList.length) {
            setOrderList(active);
            setOrderSaved(false);
        }
    }, [members]);

    const handleInvite = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!phoneNumber.trim() || phoneNumber.trim().length < 8) {
            toast.error("Numéro de téléphone invalide");
            return;
        }
        setIsSending(true);
        const result = await inviteMember(tontineId, phoneNumber.trim(), numberOfHands);
        if (result) {
            setLastInvitationUrl(result.invitation_url);
            setPhoneNumber("");
            setNumberOfHands(1);
            await fetchMembers(tontineId);
        }
        setIsSending(false);
    };

    const copyToClipboard = (text: string) => {
        navigator.clipboard.writeText(text);
        toast.success("Lien copié !");
    };

    const shareViaWhatsApp = (url: string) => {
        const msg = `Vous êtes invité(e) à rejoindre la tontine "${currentTontine?.name}". Rejoignez ici : ${url}`;
        window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank");
    };

    const moveUp = (idx: number) => {
        if (idx === 0) return;
        const next = [...orderList];
        [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
        setOrderList(next);
        setOrderSaved(false);
    };

    const moveDown = (idx: number) => {
        if (idx === orderList.length - 1) return;
        const next = [...orderList];
        [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
        setOrderList(next);
        setOrderSaved(false);
    };

    const handleRandomize = () => {
        const next = [...orderList].sort(() => Math.random() - 0.5);
        setOrderList(next);
        setOrderSaved(false);
        toast.info("L'ordre a été mélangé aléatoirement.");
    };

    const handleSaveOrder = async () => {
        const order: Array<{ member_id: number; hand_number: number }> = [];
        orderList.forEach((m) => {
            for (let h = 1; h <= m.number_of_hands; h++) {
                order.push({ member_id: m.id, hand_number: h });
            }
        });
        const ok = await setRotationOrder(tontineId, order);
        if (ok) setOrderSaved(true);
    };

    const handleLockOrder = async () => {
        setIsLocking(true);
        const ok = await lockRotationOrder(tontineId);
        if (ok) await fetchTontine(tontineId);
        setIsLocking(false);
    };

    const handleStart = async () => {
        setIsStarting(true);
        const ok = await startTontine(tontineId);
        if (ok) navigate(`/tontines/${tontineId}/rotation`);
        setIsStarting(false);
    };

    const getInitials = (name: string) =>
        name.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2);

    const statusBadge = (s: string) => {
        if (s === "active")    return <Badge className="bg-emerald-100 text-emerald-700">Actif</Badge>;
        if (s === "invited")   return <Badge variant="outline" className="border-yellow-300 text-yellow-700">En attente</Badge>;
        if (s === "defaulted") return <Badge variant="destructive">Défaillant</Badge>;
        return <Badge variant="secondary">{s}</Badge>;
    };

    const cautionBadge = (cs: string) => {
        if (cs === "paid")     return <span className="text-xs text-green-600 flex items-center gap-1"><Shield className="h-3 w-3" />Caution OK</span>;
        if (cs === "used")     return <span className="text-xs text-red-500">Caution utilisée</span>;
        if (cs === "released") return <span className="text-xs text-blue-500">Caution libérée</span>;
        return null;
    };

    const tontine       = currentTontine;
    const activeMembers = members.filter(m => m.status === "active").length;
    const pendingInvs   = members.filter(m => m.status === "invited").length;
    const spotsLeft     = (tontine?.max_members ?? 0) - activeMembers;
    const isCreator     = tontine?.is_creator ?? false;
    const orderLocked   = tontine?.rotation_order_locked ?? false;
    const isPending     = tontine?.status === "pending";

    if (localLoading) {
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
                    <h1 className="text-2xl font-bold">Gérer les membres</h1>
                    <p className="text-muted-foreground">{tontine.name}</p>
                </div>
                <Badge variant={isPending ? "outline" : "secondary"}>
                    {isPending ? "En préparation" : tontine.status}
                </Badge>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-3 gap-4">
                <Card>
                    <CardContent className="pt-5 text-center">
                        <p className="text-2xl font-bold">{activeMembers}/{tontine.max_members}</p>
                        <p className="text-xs text-muted-foreground mt-1 flex items-center justify-center gap-1">
                            <Users className="h-3 w-3" /> Membres actifs
                        </p>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="pt-5 text-center">
                        <p className="text-2xl font-bold">{pendingInvs}</p>
                        <p className="text-xs text-muted-foreground mt-1 flex items-center justify-center gap-1">
                            <Clock className="h-3 w-3" /> En attente
                        </p>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="pt-5 text-center">
                        <p className="text-2xl font-bold">{spotsLeft}</p>
                        <p className="text-xs text-muted-foreground mt-1 flex items-center justify-center gap-1">
                            <UserPlus className="h-3 w-3" /> Places restantes
                        </p>
                    </CardContent>
                </Card>
            </div>

            {/* Formulaire d'invitation */}
            {isCreator && isPending && spotsLeft > 0 && (
                <Card className="border-primary/30 bg-primary/5">
                    <CardHeader className="pb-3">
                        <CardTitle className="text-base flex items-center gap-2">
                            <Send className="h-4 w-4 text-primary" />
                            Inviter un participant
                        </CardTitle>
                        <CardDescription>
                            Le lien d'invitation est personnel et lié au numéro renseigné.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <form onSubmit={handleInvite} className="space-y-3">
                            <div>
                                <Label htmlFor="phone">Numéro de téléphone</Label>
                                <div className="flex gap-2 mt-1">
                                    <Input
                                        id="phone"
                                        type="tel"
                                        placeholder="+229 XX XX XX XX"
                                        value={phoneNumber}
                                        onChange={e => setPhoneNumber(e.target.value)}
                                        disabled={isSending}
                                        className="flex-1"
                                    />
                                    <Button type="submit" disabled={isSending || !phoneNumber.trim()}>
                                        {isSending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                                        <span className="ml-2 hidden sm:inline">Inviter</span>
                                    </Button>
                                </div>
                            </div>

                            {/* Sélecteur de mains — visible uniquement si 2 mains autorisées */}
                            {tontine.max_hands_per_member === 2 && (
                                <div className="space-y-2">
                                    <Label>Nombre de mains pour ce participant</Label>
                                    <div className="grid grid-cols-2 gap-2">
                                        <button
                                            type="button"
                                            onClick={() => setNumberOfHands(1)}
                                            className={`flex flex-col p-3 rounded-xl border-2 text-left transition-all ${numberOfHands === 1 ? "border-primary bg-primary/5" : "border-input hover:border-primary/40"}`}
                                        >
                                            <span className="text-sm font-bold">1 main</span>
                                            <span className="text-xs text-muted-foreground mt-0.5">
                                                Cotise {tontine.contribution_amount.toLocaleString()} FCFA/tour • 1 passage dans la rotation
                                            </span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setNumberOfHands(2)}
                                            className={`flex flex-col p-3 rounded-xl border-2 text-left transition-all ${numberOfHands === 2 ? "border-primary bg-primary/5" : "border-input hover:border-primary/40"}`}
                                        >
                                            <span className="text-sm font-bold">2 mains</span>
                                            <span className="text-xs text-muted-foreground mt-0.5">
                                                Cotise {(tontine.contribution_amount * 2).toLocaleString()} FCFA/tour • 2 passages dans la rotation (agrandit le pot commun)
                                            </span>
                                        </button>
                                    </div>
                                    <p className="text-xs text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700 rounded-lg p-2">
                                        En prenant 2 mains, ce participant occupe 2 places dans la rotation. Le pot commun augmente car il cotise double à chaque tour.
                                    </p>
                                </div>
                            )}

                            {lastInvitationUrl && (
                                <div className="p-3 bg-card rounded-lg border space-y-2">
                                    <p className="text-xs font-medium text-green-600 flex items-center gap-1">
                                        <CheckCircle className="h-3 w-3" /> Invitation créée !
                                    </p>
                                    <div className="flex gap-2">
                                        <Input value={lastInvitationUrl} readOnly className="text-xs font-mono" />
                                        <Button type="button" size="icon" variant="outline" title="Copier le lien" onClick={() => copyToClipboard(lastInvitationUrl)}>
                                            <Copy className="h-4 w-4" />
                                        </Button>
                                        <Button type="button" size="icon" variant="outline" title="Partager sur WhatsApp" className="bg-green-50 dark:bg-green-900/20 border-green-300 dark:border-green-700 text-green-600 dark:text-green-400 hover:bg-green-100 dark:hover:bg-green-900/40" onClick={() => shareViaWhatsApp(lastInvitationUrl)}>
                                            <WhatsAppIcon className="h-4 w-4" />
                                        </Button>
                                    </div>
                                </div>
                            )}
                        </form>
                    </CardContent>
                </Card>
            )}

            {/* Liste des membres */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Users className="h-5 w-5" />
                        Participants ({members.length})
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    {members.length === 0 ? (
                        <div className="text-center py-8 text-muted-foreground">
                            <Users className="h-10 w-10 mx-auto mb-3 opacity-40" />
                            <p>Aucun membre encore invité</p>
                        </div>
                    ) : (
                        <div className="space-y-2">
                            {members.map((m) => (
                                <div key={m.id} className="flex items-center gap-3 p-3 rounded-lg border hover:bg-muted/50 transition-colors">
                                    <Avatar className="h-10 w-10">
                                        <AvatarFallback className="bg-primary/10 text-primary font-semibold text-sm">
                                            {m.user?.name ? getInitials(m.user.name) : "?"}
                                        </AvatarFallback>
                                    </Avatar>
                                    <div className="flex-1 min-w-0">
                                        <p className="font-medium truncate">{m.user?.name || m.phone}</p>
                                        <p className="text-xs text-muted-foreground">{m.phone}</p>
                                        <div className="flex items-center gap-2 mt-0.5">
                                            <span className="text-xs text-muted-foreground">
                                                {m.number_of_hands} main{m.number_of_hands > 1 ? "s" : ""}
                                            </span>
                                            {cautionBadge(m.caution_status)}
                                        </div>
                                    </div>
                                    <div className="flex flex-col items-end gap-1">
                                        {statusBadge(m.status)}
                                        {m.role === "admin" && <Badge variant="outline" className="text-xs">Créateur</Badge>}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* ─── Ordre de rotation ─── */}
            {isCreator && isPending && activeMembers >= 2 && (
                <Card className={orderLocked ? "border-green-300 dark:border-green-700 bg-green-50 dark:bg-green-900/10" : "border-amber-200 dark:border-amber-700 bg-amber-50 dark:bg-amber-900/10"}>
                    <CardHeader className="pb-3">
                        <CardTitle className="flex items-center gap-2">
                            {orderLocked
                                ? <><Lock className="h-5 w-5 text-green-600" /> Ordre verrouillé</>
                                : <><ChevronUp className="h-5 w-5 text-amber-600" /> Définir l'ordre de passage</>
                            }
                        </CardTitle>
                        <CardDescription>
                            {orderLocked
                                ? "L'ordre est définitif. Vous pouvez démarrer la tontine."
                                : "Utilisez les flèches pour définir l'ordre dans lequel les participants recevront le pot."
                            }
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        {!orderLocked && (
                            <div className="space-y-2">
                                {orderList.map((m, idx) => (
                                    <div key={m.id} className="flex items-center gap-3 p-3 bg-card rounded-lg border">
                                        <span className="w-6 text-center text-sm font-bold text-muted-foreground">{idx + 1}</span>
                                        <Avatar className="h-9 w-9">
                                            <AvatarFallback className="text-xs bg-primary/10 text-primary">
                                                {m.user?.name ? getInitials(m.user.name) : "?"}
                                            </AvatarFallback>
                                        </Avatar>
                                        <div className="flex-1">
                                            <p className="text-sm font-medium">{m.user?.name || m.phone}</p>
                                            <p className="text-xs text-muted-foreground">
                                                {m.number_of_hands} main{m.number_of_hands > 1 ? `s (${m.number_of_hands} tours)` : ""}
                                            </p>
                                        </div>
                                        <div className="flex flex-col gap-1">
                                            <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => moveUp(idx)} disabled={idx === 0}>
                                                <ChevronUp className="h-4 w-4" />
                                            </Button>
                                            <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => moveDown(idx)} disabled={idx === orderList.length - 1}>
                                                <ChevronDown className="h-4 w-4" />
                                            </Button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}

                        {orderLocked && tontine.rotation_order_draft && (
                            <div className="space-y-2">
                                {(tontine.rotation_order_draft as any[]).map((pos: any, idx: number) => {
                                    const m = members.find(m2 => m2.id === pos.member_id);
                                    return (
                                        <div key={idx} className="flex items-center gap-3 p-3 bg-card rounded-lg border border-green-200 dark:border-green-700">
                                            <span className="w-6 text-center text-sm font-bold text-green-600">{idx + 1}</span>
                                            <p className="text-sm flex-1">{m?.user?.name || m?.phone || `Membre #${pos.member_id}`}</p>
                                            <span className="text-xs text-muted-foreground">Main #{pos.hand_number}</span>
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                        <div className="flex gap-2 p-3 bg-card/70 rounded-lg border border-amber-200 dark:border-amber-700">
                            <Info className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                            <p className="text-xs text-amber-700">
                                Une fois l'ordre verrouillé, il ne pourra plus être modifié.
                                Les cotisations du premier tour seront automatiquement prélevées au démarrage.
                            </p>
                        </div>

                        {!orderLocked && (
                            <div className="flex flex-col gap-3">
                                <div className="flex gap-2">
                                    <Button variant="outline" className="flex-1" onClick={handleRandomize}>
                                        <Shuffle className="mr-2 h-4 w-4" />
                                        Mélanger aléatoirement
                                    </Button>
                                    <Button variant="outline" className="flex-1" onClick={handleSaveOrder}>
                                        {orderSaved
                                            ? <><CheckCheck className="mr-2 h-4 w-4 text-green-600" />Enregistré</>
                                            : "Enregistrer l'ordre"
                                        }
                                    </Button>
                                </div>
                                <Button className="w-full" onClick={handleLockOrder} disabled={isLocking || !orderSaved}>
                                    {isLocking ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Lock className="mr-2 h-4 w-4" />}
                                    Verrouiller l'ordre définitivement
                                </Button>
                            </div>
                        )}

                        {orderLocked && (
                            <Button className="w-full bg-green-600 hover:bg-green-700" size="lg" onClick={handleStart} disabled={isStarting}>
                                {isStarting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Play className="mr-2 h-5 w-5" />}
                                Démarrer la tontine !
                            </Button>
                        )}
                    </CardContent>
                </Card>
            )}
        </div>
    );
};

export default InviteMembers;
