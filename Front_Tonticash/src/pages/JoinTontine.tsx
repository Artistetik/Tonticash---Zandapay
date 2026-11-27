import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Users, Calendar, Coins, AlertCircle, CheckCircle, Loader2, Shield, Wallet, CreditCard, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { formatFCFA } from "@/lib/utils";

interface TontinePreview {
    id: number;
    name: string;
    description?: string;
    contribution_amount: number;
    frequency: string;
    max_members: number;
    current_members: number;
    max_hands_allowed: number;
    start_date?: string;
    payment_deadline?: string;
    creator: { name: string };
}

interface CautionInfo {
    amount_per_hand: number;
    description: string;
    required_balance: number;
}

interface PaymentModalState {
    caution_required: number;
    wallet_balance: number;
}

const FREQ_LABELS: Record<string, string> = {
    daily: "Quotidienne",
    weekly: "Hebdomadaire",
    monthly: "Mensuelle",
};

const JoinTontine = () => {
    const { token } = useParams<{ token: string }>();
    const navigate = useNavigate();

    const [isLoading, setIsLoading] = useState(true);
    const [isJoining, setIsJoining] = useState(false);
    const [isDepositing, setIsDepositing] = useState(false);
    const [tontine, setTontine] = useState<TontinePreview | null>(null);
    const [cautionInfo, setCautionInfo] = useState<CautionInfo | null>(null);
    const [numberOfHands, setNumberOfHands] = useState(1);
    const [error, setError] = useState("");
    const [paymentModal, setPaymentModal] = useState<PaymentModalState | null>(null);

    useEffect(() => {
        document.title = "Rejoindre une tontine — Zandapay";
    }, []);

    useEffect(() => {
        loadPreview();
    }, [token]);

    const loadPreview = async () => {
        if (!token) { setError("Token d'invitation invalide"); setIsLoading(false); return; }
        try {
            setIsLoading(true);
            const res = await api.get(`/tontines/preview/${token}`);
            setTontine(res.data.tontine);
            setCautionInfo(res.data.caution_info);
            setError("");
        } catch (err: any) {
            setError(err.response?.data?.message || "Invitation invalide ou expirée");
        } finally {
            setIsLoading(false);
        }
    };

    const handleJoin = async () => {
        if (!token || !tontine) return;
        setIsJoining(true);
        try {
            const res = await api.post(`/tontines/join/${token}`, { number_of_hands: numberOfHands });
            if (res.data.success) {
                toast.success(res.data.message || "Vous avez rejoint la tontine !");
                setTimeout(() => navigate(`/groups/${tontine.id}/details`), 1200);
            }
        } catch (err: any) {
            const data = err.response?.data;
            if (data?.caution_required !== undefined && data?.wallet_balance !== undefined) {
                // Solde insuffisant → afficher le modal de paiement
                setPaymentModal({ caution_required: data.caution_required, wallet_balance: data.wallet_balance });
            } else {
                toast.error(data?.message || "Erreur lors de l'adhésion");
            }
        } finally {
            setIsJoining(false);
        }
    };

    /**
     * Dépose exactement le montant manquant via FedaPay puis redirige.
     * Après retour de FedaPay, le solde sera suffisant et l'utilisateur
     * pourra cliquer à nouveau sur "Rejoindre".
     */
    const handleDeposit = async () => {
        if (!paymentModal) return;
        setIsDepositing(true);
        try {
            const missing = paymentModal.caution_required - paymentModal.wallet_balance;
            const amountToDeposit = Math.max(Math.ceil(missing), 100);
            const res = await api.post("/transactions/deposit", { amount: amountToDeposit });
            if (res.data.payment_url) {
                window.location.href = res.data.payment_url;
            } else {
                toast.error("Impossible d'initier le dépôt. Réessayez.");
                setIsDepositing(false);
            }
        } catch (err: any) {
            toast.error(err.response?.data?.message || "Erreur lors de l'initiation du dépôt.");
            setIsDepositing(false);
        }
    };

    if (isLoading) {
        return (
            <div className="flex items-center justify-center min-h-[60vh]">
                <div className="text-center">
                    <Loader2 className="h-12 w-12 animate-spin text-primary mx-auto mb-4" />
                    <p className="text-muted-foreground">Chargement de l'invitation...</p>
                </div>
            </div>
        );
    }

    if (error || !tontine) {
        return (
            <div className="max-w-2xl mx-auto px-4 py-12">
                <Card className="border-red-200">
                    <CardHeader>
                        <div className="flex items-center gap-3">
                            <div className="h-12 w-12 rounded-full bg-red-100 flex items-center justify-center">
                                <AlertCircle className="h-6 w-6 text-red-600" />
                            </div>
                            <div>
                                <CardTitle className="text-red-900">Invitation invalide</CardTitle>
                                <CardDescription className="text-red-600">{error}</CardDescription>
                            </div>
                        </div>
                    </CardHeader>
                    <CardContent>
                        <Button onClick={() => navigate("/dashboard")} className="w-full">
                            Retour au tableau de bord
                        </Button>
                    </CardContent>
                </Card>
            </div>
        );
    }

    const cautionRequired     = (cautionInfo?.amount_per_hand ?? tontine.contribution_amount) * numberOfHands;
    const contributionPerTurn = tontine.contribution_amount * numberOfHands;

    return (
        <div className="max-w-2xl mx-auto px-4 py-8 space-y-5">
            {/* Header */}
            <div className="text-center">
                <div className="inline-flex items-center justify-center h-16 w-16 rounded-full bg-primary/10 mb-4">
                    <Users className="h-8 w-8 text-primary" />
                </div>
                <h1 className="text-2xl font-bold">Rejoindre une tontine</h1>
                <p className="text-muted-foreground">Vous avez été invité(e) à rejoindre ce groupe d'épargne rotatif</p>
            </div>

            {/* Info tontine */}
            <Card>
                <CardHeader>
                    <CardTitle>{tontine.name}</CardTitle>
                    {tontine.description && <CardDescription>{tontine.description}</CardDescription>}
                </CardHeader>
                <CardContent className="space-y-4">
                    {/* Créateur */}
                    <div className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg">
                        <div className="h-9 w-9 rounded-full bg-primary/10 flex items-center justify-center">
                            <Users className="h-4 w-4 text-primary" />
                        </div>
                        <div>
                            <p className="text-xs text-muted-foreground">Organisé par</p>
                            <p className="font-semibold">{tontine.creator.name}</p>
                        </div>
                    </div>

                    {/* Grille infos */}
                    <div className="grid grid-cols-2 gap-3">
                        <div className="p-3 bg-muted/50 rounded-lg">
                            <div className="flex items-center gap-2 mb-1">
                                <Coins className="h-4 w-4 text-amber-500" />
                                <p className="text-xs text-muted-foreground">Cotisation / tour</p>
                            </div>
                            <p className="text-lg font-bold">{formatFCFA(tontine.contribution_amount)}</p>
                        </div>
                        <div className="p-3 bg-muted/50 rounded-lg">
                            <div className="flex items-center gap-2 mb-1">
                                <Calendar className="h-4 w-4 text-blue-500" />
                                <p className="text-xs text-muted-foreground">Fréquence</p>
                            </div>
                            <p className="text-lg font-bold">{FREQ_LABELS[tontine.frequency] ?? tontine.frequency}</p>
                        </div>
                        <div className="p-3 bg-muted/50 rounded-lg">
                            <div className="flex items-center gap-2 mb-1">
                                <Users className="h-4 w-4 text-green-500" />
                                <p className="text-xs text-muted-foreground">Participants</p>
                            </div>
                            <p className="text-lg font-bold">{tontine.current_members} / {tontine.max_members}</p>
                        </div>
                        <div className="p-3 bg-muted/50 rounded-lg">
                            <div className="flex items-center gap-2 mb-1">
                                <Shield className="h-4 w-4 text-orange-500" />
                                <p className="text-xs text-muted-foreground">Heure limite</p>
                            </div>
                            <p className="text-lg font-bold">{tontine.payment_deadline ?? "20:00"}</p>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Choix du nombre de mains */}
            <Card>
                <CardHeader>
                    <CardTitle className="text-base">Nombre de "mains"</CardTitle>
                    <CardDescription>
                        Une main = une cotisation par tour + recevoir le pot une fois.
                        Maximum {tontine.max_hands_allowed} mains.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <RadioGroup
                        value={numberOfHands.toString()}
                        onValueChange={v => setNumberOfHands(parseInt(v))}
                        className="space-y-2"
                    >
                        {Array.from({ length: tontine.max_hands_allowed }, (_, i) => i + 1).map((n) => (
                            <div
                                key={n}
                                className={`flex items-center space-x-3 p-3 border-2 rounded-xl transition-colors cursor-pointer ${
                                    numberOfHands === n ? "border-primary bg-primary/5" : "border-gray-200"
                                }`}
                            >
                                <RadioGroupItem value={n.toString()} id={`hands-${n}`} />
                                <Label htmlFor={`hands-${n}`} className="flex-1 cursor-pointer">
                                    <div className="flex items-center justify-between">
                                        <div>
                                            <p className="font-semibold">{n} main{n > 1 ? "s" : ""}</p>
                                            <p className="text-xs text-muted-foreground">
                                                Cotisation : {formatFCFA(tontine.contribution_amount * n)} / tour
                                                {n > 1 && ` — Vous recevrez le pot ${n} fois`}
                                            </p>
                                        </div>
                                    </div>
                                </Label>
                            </div>
                        ))}
                    </RadioGroup>
                </CardContent>
            </Card>

            {/* Caution */}
            <Card className="border-amber-200 bg-amber-50">
                <CardContent className="pt-4">
                    <div className="flex gap-3">
                        <Wallet className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                        <div className="space-y-1">
                            <p className="font-semibold text-amber-800">Caution requise</p>
                            <p className="text-2xl font-bold text-amber-700">{formatFCFA(cautionRequired)}</p>
                            <p className="text-xs text-amber-700">
                                {cautionInfo?.description ?? "Bloquée dans votre portefeuille jusqu'à la fin de la tontine. Restituée si aucune défaillance."}
                            </p>
                            <p className="text-xs text-amber-600 font-medium">
                                Assurez-vous d'avoir au moins {formatFCFA(cautionRequired)} disponibles dans votre portefeuille avant de confirmer.
                            </p>
                        </div>
                    </div>
                </CardContent>
            </Card>

            {/* Résumé */}
            <Card className="border-primary/20 bg-primary/5">
                <CardHeader className="pb-2">
                    <CardTitle className="text-base flex items-center gap-2">
                        <CheckCircle className="h-4 w-4 text-primary" />
                        Résumé de votre participation
                    </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                    <div className="flex justify-between">
                        <span className="text-muted-foreground">Mains choisies</span>
                        <span className="font-medium">{numberOfHands} main{numberOfHands > 1 ? "s" : ""}</span>
                    </div>
                    <div className="flex justify-between">
                        <span className="text-muted-foreground">Fois que vous recevrez le pot</span>
                        <span className="font-semibold">{numberOfHands} fois</span>
                    </div>

                    <div className="border-t border-primary/10 pt-2 space-y-2">
                        <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Calendrier des paiements</p>

                        {/* 1er paiement */}
                        <div className="flex justify-between items-start">
                            <div>
                                <span className="font-semibold text-foreground">1er paiement (au départ)</span>
                                {cautionRequired > 0 && (
                                    <div className="text-xs text-muted-foreground mt-0.5 space-y-0.5">
                                        <div className="flex justify-between gap-8">
                                            <span>Cotisation 1er tour</span>
                                            <span>{formatFCFA(contributionPerTurn)}</span>
                                        </div>
                                        <div className="flex justify-between gap-8">
                                            <span>Caution bloquée</span>
                                            <span className="text-amber-600">+ {formatFCFA(cautionRequired)}</span>
                                        </div>
                                    </div>
                                )}
                            </div>
                            <span className="font-bold text-lg text-primary ml-4">
                                {formatFCFA(contributionPerTurn + cautionRequired)}
                            </span>
                        </div>

                        {/* Tours suivants */}
                        <div className="flex justify-between items-center">
                            <div>
                                <span className="font-semibold text-foreground">Tours suivants</span>
                                <p className="text-xs text-muted-foreground">Par tour, jusqu'à la fin</p>
                            </div>
                            <span className="font-bold text-lg text-primary">
                                {formatFCFA(contributionPerTurn)}
                            </span>
                        </div>

                        {/* Caution restituée */}
                        {cautionRequired > 0 && (
                            <div className="flex justify-between items-center pt-1 border-t border-primary/10">
                                <div>
                                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">Caution restituée en fin</span>
                                    <p className="text-xs text-muted-foreground">Rendue si aucune défaillance</p>
                                </div>
                                <span className="font-bold text-emerald-600">+ {formatFCFA(cautionRequired)}</span>
                            </div>
                        )}
                    </div>
                </CardContent>
            </Card>

            {/* Actions */}
            <div className="flex gap-3 pb-4">
                <Button
                    variant="outline"
                    onClick={() => navigate("/dashboard")}
                    className="flex-1 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400"
                    disabled={isJoining}
                >
                    Annuler
                </Button>
                <Button onClick={handleJoin} className="flex-1" disabled={isJoining}>
                    {isJoining ? (
                        <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Adhésion...</>
                    ) : (
                        <><CheckCircle className="mr-2 h-4 w-4" />Rejoindre la tontine</>
                    )}
                </Button>
            </div>

            {/* ─── Modal : solde insuffisant ─────────────────────────────────── */}
            <Dialog open={paymentModal !== null} onOpenChange={(open) => { if (!open && !isDepositing) setPaymentModal(null); }}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
                            <Wallet className="h-5 w-5 shrink-0" />
                            Solde insuffisant
                        </DialogTitle>
                        <DialogDescription asChild>
                            <div className="space-y-3 pt-2 text-sm text-slate-700 dark:text-slate-300">

                                {/* Détail des montants */}
                                <div className="rounded-lg border border-border bg-background p-3 space-y-2">
                                    <div className="flex justify-between">
                                        <span className="text-muted-foreground">Caution requise</span>
                                        <span className="font-bold text-foreground">
                                            {formatFCFA(paymentModal?.caution_required ?? 0)}
                                        </span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-muted-foreground">Votre solde actuel</span>
                                        <span className="font-medium text-foreground">
                                            {formatFCFA(paymentModal?.wallet_balance ?? 0)}
                                        </span>
                                    </div>
                                    <div className="flex justify-between pt-1.5 border-t border-border">
                                        <span className="font-semibold text-amber-600">Montant manquant</span>
                                        <span className="font-bold text-amber-600">
                                            {formatFCFA(
                                                Math.max(
                                                    (paymentModal?.caution_required ?? 0) - (paymentModal?.wallet_balance ?? 0),
                                                    0
                                                )
                                            )}
                                        </span>
                                    </div>
                                </div>

                                <p>
                                    Déposez le montant manquant via <strong>FedaPay (Mobile Money)</strong>.
                                    Une fois votre dépôt confirmé, revenez sur cette page pour finaliser votre adhésion.
                                </p>

                            </div>
                        </DialogDescription>
                    </DialogHeader>
                    <DialogFooter className="flex gap-2 sm:flex-row flex-col-reverse">
                        <Button
                            variant="outline"
                            className="flex-1"
                            onClick={() => setPaymentModal(null)}
                            disabled={isDepositing}
                        >
                            Annuler
                        </Button>
                        <Button
                            className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                            onClick={handleDeposit}
                            disabled={isDepositing}
                        >
                            {isDepositing ? (
                                <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Redirection...</>
                            ) : (
                                <><CreditCard className="mr-2 h-4 w-4" />Déposer via FedaPay <ArrowRight className="ml-1 h-3 w-3" /></>
                            )}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
};

export default JoinTontine;
