import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft, Wallet, AlertCircle, CheckCircle2, TrendingDown, Shield, MessageSquare } from "lucide-react";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { usePlansStore } from "@/hooks/usePlansStore";
import { useTransactionsStore } from "@/hooks/useTransactionsStore";
import { useUserStore } from "@/hooks/useUserStore";
import { api } from "@/lib/api";

const getMethodLabel = (method: string): string => {
  switch (method) {
    case "moov":   return "Moov Money";
    case "mtn":    return "MTN MoMo";
    case "celtiis": return "Celtis Cash";
    default:       return method;
  }
};

const Withdrawal = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const preselectedPlanId = searchParams.get("planId");

  const { plans, fetchPlans } = usePlansStore();
  const { transactions, fetchHistory, makeWithdrawal, isLoading: isProcessingStore } = useTransactionsStore();
  const { user } = useUserStore();

  useEffect(() => {
    document.title = "Retrait — Zandapay";
  }, []);

  useEffect(() => {
    fetchPlans();
    fetchHistory();
  }, [fetchPlans, fetchHistory]);

  const completedPlans = plans.filter(p => {
    const isMatured = new Date() >= new Date(p.withdrawal_date);
    return p.type === 'individual' && isMatured && Number(p.current_amount) > 0;
  });

  // Calculer le total des retraits réussis
  const withdrawalTransactions = transactions.filter(t => t.type === 'withdrawal' && t.status === 'completed');
  const totalWithdrawals = withdrawalTransactions.reduce((sum, w) => sum + Number(w.amount), 0);

  const [selectedPlanId, setSelectedPlanId] = useState(preselectedPlanId || "");
  const [amount, setAmount] = useState("");
  const [withdrawalMethod, setWithdrawalMethod] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [note, setNote] = useState("");
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [show2FADialog, setShow2FADialog] = useState(false);
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [isVerifying2FA, setIsVerifying2FA] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  const selectedPlan = completedPlans.find(p => p.id.toString() === selectedPlanId);
  const maxAmount = Number(selectedPlan?.current_amount) || 0;
  const numericAmount = Number(amount) || 0;

  // Auto-fill amount when coming from a plan's "Retirer" button
  useEffect(() => {
    if (selectedPlan && preselectedPlanId && !amount) {
      setAmount(selectedPlan.current_amount.toString());
    }
  }, [selectedPlan]);

  const isFormValid =
    selectedPlanId &&
    numericAmount > 0 &&
    numericAmount <= maxAmount &&
    withdrawalMethod &&
    phoneNumber.length >= 8;

  const handleWithdrawal = () => {
    if (!isFormValid) return;
    setShowConfirmDialog(true);
  };

  const confirmWithdrawal = async () => {
    setShowConfirmDialog(false);

    if (user?.two_factor_enabled) {
      // Déclencher l'envoi du code 2FA
      try {
        await api.post('/auth/2fa/send');
        setShow2FADialog(true);
        toast.info("Un code de sécurité a été envoyé sur votre e-mail.");
      } catch (error) {
        toast.error("Erreur lors de l'envoi du code de sécurité.");
      }
      return;
    }

    // Sinon procéder normalement
    await executeWithdrawal();
  };

  const handleVerify2FA = async () => {
    if (twoFactorCode.length !== 6) return;

    try {
      setIsVerifying2FA(true);
      const response = await api.post('/auth/2fa/verify', { code: twoFactorCode });
      if (response.data.success) {
        setShow2FADialog(false);
        await executeWithdrawal();
      }
    } catch (error) {
      toast.error("Code invalide ou expiré");
    } finally {
      setIsVerifying2FA(false);
    }
  };

  const executeWithdrawal = async () => {
    const success = await makeWithdrawal({
      plan_id: Number(selectedPlanId),
      amount: numericAmount,
      payment_method: withdrawalMethod,
      phone_number: phoneNumber,
      note: note || undefined,
    });

    if (success) {
      setIsSuccess(true);
      fetchPlans();
      fetchHistory();
    }
  };

  const handleWithdrawAll = () => {
    if (selectedPlan) {
      setAmount(selectedPlan.current_amount.toString());
    }
  };

  // Gate KYC — les retraits nécessitent une identité vérifiée
  if (user?.kyc_status !== 'approved') {
    const isInProgress = user?.kyc_status === 'pending' || user?.kyc_status === 'in_review';
    return (
      <div className="space-y-6 animate-fade-in max-w-3xl mx-auto">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="font-display text-3xl font-bold">Effectuer un retrait</h1>
            <p className="text-muted-foreground">Retirez vos économies sur votre compte mobile</p>
          </div>
        </div>
        <Card className="border-0 shadow-sm rounded-3xl overflow-hidden">
          <CardContent className="flex flex-col items-center justify-center py-14 text-center space-y-4 px-8">
            <div className="h-16 w-16 bg-amber-100 dark:bg-amber-900/30 rounded-full flex items-center justify-center text-amber-600 dark:text-amber-400">
              <Shield className="h-8 w-8" />
            </div>
            <h3 className="font-bold text-slate-800 dark:text-slate-100 text-lg">
              Vérification d'identité requise
            </h3>
            <p className="text-slate-500 dark:text-slate-400 max-w-sm text-sm">
              Pour protéger vos fonds, les retraits nécessitent une vérification d'identité (KYC).
              C'est rapide — environ 2 minutes.
            </p>
            {isInProgress && (
              <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-700 dark:text-amber-400">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                Votre vérification est en cours — nous vous notifierons dès qu'elle sera traitée.
              </div>
            )}
            <Button
              className="mt-2 bg-emerald-600 hover:bg-emerald-700 text-white"
              onClick={() => navigate('/profile')}
            >
              {isInProgress ? 'Suivre ma vérification' : 'Vérifier mon identité'}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isSuccess) {
    return (
      <div className="space-y-6 animate-fade-in max-w-2x1 mx-auto">
        <Card className="border-success/30 bg-success/5">
          <CardContent className="pt-8 pb-8 text-center space-y-4">
            <div className="mx-auto h-16 w-16 rounded-full bg-success/20 flex items-center justify-center">
              <CheckCircle2 className="h-8 w-8 text-success" />
            </div>
            <h2 className="text-2xl font-bold">Retrait effectué !</h2>
            <p className="text-muted-foreground">
              Votre retrait de <strong>{numericAmount.toLocaleString()} FCFA</strong> a été traité avec succès.
            </p>
            <p className="text-sm text-muted-foreground">
              Le montant sera crédité sur votre compte {getMethodLabel(withdrawalMethod)} ({phoneNumber}) dans les prochaines minutes.
            </p>
            <div className="pt-4">
              <Button onClick={() => navigate("/plans")}>
                Retour à mes plans
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in max-w-3xl mx-auto">
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div>
          <h1 className="font-display text-3xl font-bold">Effectuer un retrait</h1>
          <p className="text-muted-foreground">
            Retirez vos économies sur votre compte mobile
          </p>
        </div>
      </div>

      {/* Summary Card - Total Retraits */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-800 to-slate-900 dark:from-slate-900 dark:to-black text-white shadow-xl shadow-slate-900/20 p-6 md:p-8">
        <div
          className="absolute inset-0 opacity-10 pointer-events-none mix-blend-overlay"
          style={{
            backgroundImage: `url('/pattern.jpg')`,
            backgroundSize: '300px',
            backgroundRepeat: 'repeat'
          }}
        />
        <div className="absolute -top-12 -right-12 w-48 h-48 bg-slate-600/20 rounded-full blur-3xl"></div>
        <div className="relative z-10">
          <p className="text-slate-200/70 font-medium mb-1">Total Retraits</p>
          <h2 className="text-4xl font-bold tracking-tight">{totalWithdrawals.toLocaleString()} FCFA</h2>
          <div className="flex items-center gap-2 mt-4 text-sm text-slate-200/80">
            <TrendingDown className="h-4 w-4" />
            <span>{withdrawalTransactions.length} retrait{withdrawalTransactions.length > 1 ? "s" : ""}</span>
          </div>
        </div>
      </div>

      {completedPlans.length === 0 ? (
        <Card className="border-0 shadow-sm bg-orange-50/50 dark:bg-orange-950/20 rounded-3xl">
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <div className="h-16 w-16 bg-orange-100 dark:bg-orange-900/30 rounded-full flex items-center justify-center mb-4 text-orange-600 dark:text-orange-400">
              <AlertCircle className="h-8 w-8" />
            </div>
            <h3 className="font-bold text-slate-800 dark:text-slate-100 text-lg mb-2">Aucun plan disponible</h3>
            <p className="text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
              Vous n'avez pas encore de plan d'épargne arrivé à échéance. Les retraits sont uniquement possibles après la date de fin d'un plan.
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card className="border-0 shadow-md bg-white dark:bg-slate-800 rounded-3xl overflow-hidden">
          <CardHeader className="bg-slate-50/50 dark:bg-slate-800/50 border-b border-slate-100 dark:border-slate-700 pb-6">
            <CardTitle className="flex items-center gap-3 text-xl text-slate-800 dark:text-slate-100">
              <div className="h-10 w-10 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300">
                <Wallet className="h-5 w-5" />
              </div>
              Informations de retrait
            </CardTitle>
            <CardDescription className="ml-13 dark:text-slate-400">
              Sélectionnez le plan source et le montant à retirer
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6 p-6">
            {/* Plan Selection */}
            <div className="space-y-2">
              <Label htmlFor="plan" className="text-slate-600 dark:text-slate-300 font-medium">Plan d'épargne source</Label>
              <Select value={selectedPlanId} onValueChange={setSelectedPlanId}>
                <SelectTrigger id="plan" className="h-14 rounded-xl border-slate-200 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-100">
                  <SelectValue placeholder="Sélectionnez un plan" />
                </SelectTrigger>
                <SelectContent className="dark:bg-slate-800 dark:border-slate-700">
                  {completedPlans.map((plan) => (
                    <SelectItem key={plan.id} value={plan.id.toString()}>
                      <span className="font-medium text-slate-700 dark:text-slate-200">{plan.name}</span>
                      <span className="text-slate-400 ml-2">— {Number(plan.current_amount).toLocaleString()} FCFA</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {selectedPlan && (
              <div className="space-y-6 animate-in slide-in-from-top-2">
                {/* Available Amount Display */}
                <div className="p-5 bg-emerald-50 dark:bg-emerald-950/30 rounded-2xl border border-emerald-100/50 dark:border-emerald-800/30">
                  <p className="text-sm font-medium text-emerald-800/70 dark:text-emerald-300/70 mb-1">Solde disponible pour retrait</p>
                  <p className="text-3xl font-bold text-emerald-700 dark:text-emerald-400">
                    {Number(selectedPlan.current_amount).toLocaleString()} <span className="text-sm font-normal text-emerald-600 dark:text-emerald-500">FCFA</span>
                  </p>
                </div>

                {/* Amount Input */}
                <div className="space-y-2">
                  <Label htmlFor="amount" className="text-slate-600 dark:text-slate-300 font-medium">Montant à retirer</Label>
                  <div className="flex gap-3">
                    <Input
                      id="amount"
                      type="number"
                      placeholder="0"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      max={maxAmount}
                      className="h-12 rounded-xl border-slate-200 text-lg dark:border-slate-700 dark:bg-slate-900/50 dark:text-white"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleWithdrawAll}
                      className="h-12 rounded-xl border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      Tout retirer
                    </Button>
                  </div>
                  {numericAmount > maxAmount && (
                    <p className="text-sm text-red-500 font-medium mt-1">
                      Le montant ne peut pas dépasser {maxAmount.toLocaleString()} FCFA
                    </p>
                  )}
                </div>

                {/* Withdrawal Method */}
                <div className="space-y-2">
                  <Label htmlFor="method" className="text-slate-600 dark:text-slate-300 font-medium">Méthode de réception</Label>
                  <Select value={withdrawalMethod} onValueChange={setWithdrawalMethod}>
                    <SelectTrigger id="method" className="h-12 rounded-xl border-slate-200 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-100">
                      <SelectValue placeholder="Choisissez une méthode" />
                    </SelectTrigger>
                    <SelectContent className="dark:bg-slate-800 dark:border-slate-700">
                      <SelectItem value="moov">Moov Money</SelectItem>
                      <SelectItem value="mtn">MTN MoMo</SelectItem>
                      <SelectItem value="celtiis">Celtis Cash</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Phone Number */}
                <div className="space-y-2">
                  <Label htmlFor="phone" className="text-slate-600 dark:text-slate-300 font-medium">Numéro de téléphone</Label>
                  <Input
                    id="phone"
                    type="tel"
                    placeholder="Ex: 077123456"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    className="h-12 rounded-xl border-slate-200 dark:border-slate-700 dark:bg-slate-900/50 dark:text-white"
                  />
                  <p className="text-xs text-slate-400">
                    Le montant sera envoyé sur ce numéro mobile money.
                  </p>
                </div>

                {/* Note personnelle */}
                <div className="space-y-2">
                  <Label htmlFor="note" className="text-slate-600 dark:text-slate-300 font-medium flex items-center gap-1.5">
                    <MessageSquare className="h-3.5 w-3.5" />
                    Note personnelle <span className="text-xs font-normal text-slate-400">(optionnel)</span>
                  </Label>
                  <Textarea
                    id="note"
                    placeholder="Ex: Loyer, remboursement, achat..."
                    rows={2}
                    maxLength={255}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    className="rounded-xl border-slate-200 dark:border-slate-700 dark:bg-slate-900/50 dark:text-white resize-none"
                  />
                </div>

                {/* Submit Button */}
                <Button
                  className="w-full h-14 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-lg font-medium shadow-lg shadow-slate-900/10 mt-4 dark:bg-emerald-600 dark:hover:bg-emerald-700 dark:shadow-emerald-900/20"
                  size="lg"
                  onClick={handleWithdrawal}
                  disabled={!isFormValid || isProcessingStore}
                >
                  {isProcessingStore ? (
                    <>Traitement en cours...</>
                  ) : (
                    <>Retirer {numericAmount > 0 ? `${numericAmount.toLocaleString()} FCFA` : ""}</>
                  )}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Confirmation Dialog */}
      <AlertDialog open={showConfirmDialog} onOpenChange={setShowConfirmDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmer le retrait</AlertDialogTitle>
            <AlertDialogDescription className="space-y-2">
              <p>Vous êtes sur le point de retirer :</p>
              <p className="text-xl font-bold text-foreground">
                {numericAmount.toLocaleString()} FCFA
              </p>
              <p>
                Vers votre compte {getMethodLabel(withdrawalMethod)} : <strong>{phoneNumber}</strong>
              </p>
              <p className="text-warning">
                Cette action est irréversible.
              </p>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={confirmWithdrawal}>
              Confirmer le retrait
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {/* 2FA Dialog */}
      <AlertDialog open={show2FADialog} onOpenChange={setShow2FADialog}>
        <AlertDialogContent className="sm:max-w-[425px]">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-amber-500" />
              Vérification de sécurité
            </AlertDialogTitle>
            <AlertDialogDescription>
              Pour valider votre retrait de {numericAmount.toLocaleString()} FCFA, veuillez saisir le code à 6 chiffres envoyé à votre adresse e-mail.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="py-4">
            <Label htmlFor="2fa-code" className="sr-only">Code de sécurité</Label>
            <Input
              id="2fa-code"
              placeholder="000000"
              className="text-center text-3xl font-bold tracking-[0.5em] h-16 rounded-xl border-slate-200"
              value={twoFactorCode}
              onChange={(e) => setTwoFactorCode(e.target.value.substring(0, 6))}
              autoFocus
            />
          </div>
          <AlertDialogFooter className="flex-col sm:flex-row gap-2">
            <AlertDialogCancel disabled={isVerifying2FA}>Annuler</AlertDialogCancel>
            <Button 
                onClick={handleVerify2FA} 
                disabled={twoFactorCode.length !== 6 || isVerifying2FA}
                className="bg-slate-900 hover:bg-slate-800 text-white dark:bg-emerald-600 dark:hover:bg-emerald-700 h-10"
            >
              {isVerifying2FA ? "Vérification..." : "Confirmer"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default Withdrawal;