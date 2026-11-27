import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowLeft, Calendar, Coins, Repeat, Check, AlertCircle, Clock, CreditCard, Ban } from "lucide-react";
import { api } from "@/lib/api";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { usePlansStore } from "@/hooks/usePlansStore";
import {
  createCotisationSchema,
  CreateCotisationFormData,
  AMOUNT_RULES,
  WEEKEND_MODES,
  DAYS_OF_WEEK,
  DURATION_RULES,
  MAX_ACTIVE_COTISATIONS,
  type Frequency,
  type WeekendMode,
} from "@/lib/cotisationValidations";
import {
  calculateCotisationSummary,
  formatFCFA,
  formatDate,
} from "@/lib/cotisationCalculations";

// Montants rapides par fréquence
const AMOUNT_PRESETS: Record<Frequency, number[]> = {
  daily:   [500, 1_000, 2_000, 5_000],
  weekly:  [2_500, 5_000, 10_000, 25_000],
  monthly: [10_000, 25_000, 50_000, 100_000],
};

// Durées rapides
const DURATION_PRESETS = [
  { label: "1 mois",  months: 1  },
  { label: "3 mois",  months: 3  },
  { label: "6 mois",  months: 6  },
  { label: "1 an",    months: 12 },
];

const CreateCotisation = () => {
  const navigate = useNavigate();
  const [createdPlan, setCreatedPlan] = useState<any>(null);
  const [showSuccessDialog, setShowSuccessDialog] = useState(false);
  const { createCotisation, isLoading } = usePlansStore();

  // Vérification directe de la limite (appel API indépendant du store)
  const [limitState, setLimitState] = useState<{ checked: boolean; count: number }>({
    checked: false,
    count: 0,
  });
  const [showLimitDialog, setShowLimitDialog] = useState(false);

  useEffect(() => {
    document.title = "Créer un plan — Zandapay";
  }, []);

  useEffect(() => {
    api.get('/plans')
      .then((res) => {
        const data: any[] = Array.isArray(res.data) ? res.data : [];
        const count = data.filter(
          (p) =>
            p.type === 'individual' &&
            ['pending', 'active', 'frozen'].includes(p.status)
        ).length;
        if (count >= MAX_ACTIVE_COTISATIONS) {
          setShowLimitDialog(true);
        }
        setLimitState({ checked: true, count });
      })
      .catch(() => {
        // En cas d'erreur réseau, on suppose que l'utilisateur n'a pas atteint la limite
        // mais on affiche un avertissement pour qu'il sache que la vérification a échoué
        toast.warning("Impossible de vérifier la limite de plans actifs. Continuez à vos risques.");
        setLimitState({ checked: true, count: 0 });
      });
  }, []);

  const atLimit = limitState.checked && limitState.count >= MAX_ACTIVE_COTISATIONS;

  const {
    register,
    handleSubmit,
    control,
    watch,
    setValue,
    formState: { errors },
  } = useForm<CreateCotisationFormData>({
    resolver: zodResolver(createCotisationSchema),
    mode: "onChange",
    defaultValues: {
      frequency: "daily",
      weekend_mode: "7j7",
      contribution_time: "08:00",
      contribution_amount: "",
      start_date: new Date().toISOString().split("T")[0],
      withdrawal_date: "",
      name: "",
      objective: "",
    },
  });

  const watchedValues = watch();
  const frequency = watchedValues.frequency as Frequency;
  const amountRules = frequency ? AMOUNT_RULES[frequency] : null;

  const todayFormatted = new Date().toISOString().split("T")[0];

  // Reset fields when frequency changes
  useEffect(() => {
    setValue("withdrawal_date", "", { shouldValidate: false });
    setValue("contribution_amount", "", { shouldValidate: false });
    setValue("contribution_day_of_week", undefined);
    setValue("contribution_day_of_month", undefined);
    if (frequency !== "daily") {
      setValue("weekend_mode", "7j7");
    }
  }, [frequency, setValue]);

  // Applique un preset de durée à partir de la date de début
  const applyDurationPreset = (months: number) => {
    const startStr = watchedValues.start_date || todayFormatted;
    const end = new Date(startStr);
    end.setMonth(end.getMonth() + months);
    setValue("withdrawal_date", end.toISOString().split("T")[0], { shouldValidate: true });
  };

  // Calculate summary
  const summary = useMemo(() => {
    const amount = Number(watchedValues.contribution_amount);
    if (!frequency || !amount || !watchedValues.start_date || !watchedValues.withdrawal_date || isNaN(amount)) {
      return null;
    }

    return calculateCotisationSummary(
      amount,
      frequency,
      new Date(watchedValues.start_date),
      new Date(watchedValues.withdrawal_date),
      (watchedValues.weekend_mode as WeekendMode) || "7j7",
      watchedValues.contribution_day_of_week,
      watchedValues.contribution_day_of_month,
      watchedValues.contribution_time || "08:00"
    );
  }, [
    watchedValues.contribution_amount,
    frequency,
    watchedValues.start_date,
    watchedValues.withdrawal_date,
    watchedValues.weekend_mode,
    watchedValues.contribution_day_of_week,
    watchedValues.contribution_day_of_month,
    watchedValues.contribution_time,
  ]);

  const onSubmit = async (data: CreateCotisationFormData) => {
    if (!summary || !summary.isValid) {
      toast.error("La configuration du plan n'est pas valide");
      return;
    }

    const apiData = {
      name: data.name,
      objective: data.objective || undefined,
      frequency: data.frequency,
      contribution_amount: Number(data.contribution_amount),
      start_date: data.start_date,
      withdrawal_date: data.withdrawal_date,
      weekend_mode: data.weekend_mode,
      contribution_time: data.contribution_time,
      contribution_day_of_week: data.contribution_day_of_week,
      contribution_day_of_month: data.contribution_day_of_month,
    };

    const result = await createCotisation(apiData);

    if (result) {
      setCreatedPlan(result);
      setShowSuccessDialog(true);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in max-w-8xl">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => navigate(-1)} aria-label="Retour">
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div>
          <h1 className="font-display text-3xl font-bold">Nouvelle cotisation</h1>
          <p className="text-muted-foreground">Créez votre plan d'épargne individuel</p>
        </div>
      </div>

      {/* ── Skeleton pendant le chargement de la vérification ── */}
      {!limitState.checked && (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full rounded-2xl" />
        </div>
      )}

      {/* ── Dialog : limite de 3 cotisations atteinte ── */}
      <Dialog open={showLimitDialog} onOpenChange={() => { setShowLimitDialog(false); navigate('/plans'); }}>
        <DialogContent className="sm:max-w-md" onInteractOutside={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Ban className="h-5 w-5 text-destructive" />
              Limite de cotisations atteinte
            </DialogTitle>
            <DialogDescription>
              Zandapay limite chaque utilisateur à <strong>{MAX_ACTIVE_COTISATIONS} plans de cotisation actifs maximum</strong> pour vous aider à rester concentré sur vos objectifs d'épargne.
            </DialogDescription>
          </DialogHeader>
          <div className="pt-2 space-y-3">
            <p className="text-sm text-muted-foreground">
              Vous avez déjà <strong>{limitState.count} cotisation{limitState.count > 1 ? 's' : ''} active{limitState.count > 1 ? 's' : ''}</strong>. Terminez ou annulez un plan existant pour pouvoir en créer un nouveau.
            </p>
            <Button className="w-full" onClick={() => { setShowLimitDialog(false); navigate('/plans'); }}>
              <Coins className="h-4 w-4 mr-2" />
              Voir mes cotisations
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <form onSubmit={handleSubmit(onSubmit)} className={!limitState.checked || atLimit ? "hidden" : "space-y-6"}>
        {/* Section 1: Plan Info */}
        <Card>
          <CardHeader>
            <CardTitle>Informations</CardTitle>
            <CardDescription>Donnez un nom à votre cotisation</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Nom de la cotisation *</Label>
              <Input
                id="name"
                placeholder="Ex: Vacances 2026, Objectif Moto..."
                {...register("name")}
                className={errors.name ? "border-destructive" : ""}
              />
              {errors.name && <p className="form-error">{errors.name.message}</p>}
            </div>

            <div className="space-y-2">
              <Label htmlFor="objective">Objectif (optionnel)</Label>
              <Textarea
                id="objective"
                placeholder="Décrivez votre objectif..."
                {...register("objective")}
                rows={2}
              />
            </div>
          </CardContent>
        </Card>

        {/* Section 2: Frequency */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Repeat className="h-5 w-5" />
              Fréquence de cotisation *
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Controller
              name="frequency"
              control={control}
              render={({ field }) => (
                <div className="grid grid-cols-3 gap-3">
                  {[
                    { value: "daily", label: "Quotidienne", desc: "Chaque jour" },
                    { value: "weekly", label: "Hebdomadaire", desc: "Chaque semaine" },
                    { value: "monthly", label: "Mensuelle", desc: "Chaque mois" },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => field.onChange(opt.value)}
                      className={cn(
                        "flex flex-col items-center justify-center p-4 rounded-xl border-2 transition-all",
                        field.value === opt.value
                          ? "border-primary bg-primary/5 shadow-sm"
                          : "border-input hover:border-primary/50"
                      )}
                    >
                      <Repeat className={cn("h-5 w-5 mb-2", field.value === opt.value ? "text-primary" : "text-muted-foreground")} />
                      <span className="text-sm font-semibold">{opt.label}</span>
                      <span className="text-xs text-muted-foreground mt-1">{opt.desc}</span>
                    </button>
                  ))}
                </div>
              )}
            />
            {errors.frequency && <p className="form-error mt-2">{errors.frequency.message}</p>}
          </CardContent>
        </Card>

        {/* Section 3: Amount */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Coins className="h-5 w-5" />
              Montant de cotisation *
            </CardTitle>
            {amountRules && (
              <CardDescription>
                Min : {amountRules.min.toLocaleString("fr-FR")} FCFA — Max : {amountRules.max.toLocaleString("fr-FR")} FCFA
              </CardDescription>
            )}
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="relative">
              <Coins className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                type="number"
                placeholder={amountRules ? `${amountRules.min.toLocaleString("fr-FR")}` : "Montant"}
                {...register("contribution_amount")}
                className={cn("pl-10", errors.contribution_amount ? "border-destructive" : "")}
                min={amountRules?.min}
                max={amountRules?.max}
              />
            </div>
            {errors.contribution_amount && (
              <p className="form-error">{errors.contribution_amount.message}</p>
            )}

            {/* Montants rapides */}
            {frequency && AMOUNT_PRESETS[frequency] && (
              <div className="flex flex-wrap gap-2 pt-1">
                <span className="text-xs text-muted-foreground self-center">Rapide :</span>
                {AMOUNT_PRESETS[frequency].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setValue("contribution_amount", String(preset), { shouldValidate: true })}
                    className={cn(
                      "px-3 py-1 rounded-full text-xs font-medium border transition-all",
                      String(watchedValues.contribution_amount) === String(preset)
                        ? "border-primary bg-primary/10 text-primary font-semibold"
                        : "border-input hover:border-primary/50 text-muted-foreground"
                    )}
                  >
                    {preset.toLocaleString("fr-FR")} F
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Section 4: Duration — Date début + Date fin */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Calendar className="h-5 w-5" />
              Durée du plan *
            </CardTitle>
            <CardDescription>
              Choisissez la date de début et la date de fin de votre plan.
              {frequency && DURATION_RULES[frequency] && (
                <span className="block mt-1 font-semibold text-primary">
                  Durée : min {DURATION_RULES[frequency].min} {DURATION_RULES[frequency].unit} — max {DURATION_RULES[frequency].max} {DURATION_RULES[frequency].unit}
                </span>
              )}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Durées rapides */}
            <div className="flex flex-wrap gap-2">
              <span className="text-xs text-muted-foreground self-center">Durée rapide :</span>
              {DURATION_PRESETS.map((preset) => (
                <button
                  key={preset.months}
                  type="button"
                  onClick={() => applyDurationPreset(preset.months)}
                  className="px-3 py-1 rounded-full text-xs font-medium border border-input hover:border-primary/60 hover:bg-primary/5 transition-all text-muted-foreground"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Date début */}
              <div className="space-y-2">
                <Label htmlFor="start_date">Date de début *</Label>
                <div className="relative">
                  <Calendar className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="start_date"
                    type="date"
                    {...register("start_date")}
                    onChange={(e) => {
                      setValue("start_date", e.target.value, { shouldValidate: true });
                    }}
                    min={todayFormatted}
                    className={cn("pl-10", errors.start_date ? "border-destructive" : "")}
                  />
                </div>
                {errors.start_date && (
                  <p className="form-error">{errors.start_date.message}</p>
                )}
              </div>

              {/* Date fin */}
              <div className="space-y-2">
                <Label htmlFor="withdrawal_date">Date de fin *</Label>
                <div className="relative">
                  <Calendar className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="withdrawal_date"
                    type="date"
                    {...register("withdrawal_date")}
                    onChange={(e) => {
                      setValue("withdrawal_date", e.target.value, { shouldValidate: true });
                    }}
                    min={watchedValues.start_date || todayFormatted}
                    className={cn("pl-10", errors.withdrawal_date ? "border-destructive" : "")}
                  />
                </div>
                {errors.withdrawal_date && (
                  <p className="form-error">{errors.withdrawal_date.message}</p>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Section 5: Weekend Config (daily only) */}
        {frequency === "daily" && (
          <Card>
            <CardHeader>
              <CardTitle>Jours de cotisation</CardTitle>
              <CardDescription>Choisissez quels jours vous souhaitez cotiser</CardDescription>
            </CardHeader>
            <CardContent>
              <Controller
                name="weekend_mode"
                control={control}
                render={({ field }) => (
                  <div className="grid grid-cols-3 gap-3">
                    {(Object.entries(WEEKEND_MODES) as [WeekendMode, { label: string; description: string }][]).map(
                      ([key, mode]) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => field.onChange(key)}
                          className={cn(
                            "flex flex-col items-center p-3 rounded-xl border-2 transition-all",
                            field.value === key
                              ? "border-primary bg-primary/5"
                              : "border-input hover:border-primary/50"
                          )}
                        >
                          <span className="text-sm font-semibold">{mode.label}</span>
                          <span className="text-xs text-muted-foreground mt-1">{mode.description}</span>
                        </button>
                      )
                    )}
                  </div>
                )}
              />
            </CardContent>
          </Card>
        )}

        {/* Section 6: Day Selector (weekly/monthly) */}
        {frequency === "weekly" && (
          <Card>
            <CardHeader>
              <CardTitle>Jour de cotisation *</CardTitle>
              <CardDescription>Choisissez le jour de la semaine pour votre cotisation</CardDescription>
            </CardHeader>
            <CardContent>
              <Controller
                name="contribution_day_of_week"
                control={control}
                render={({ field }) => (
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-7">
                    {DAYS_OF_WEEK.map((day) => (
                      <button
                        key={day.value}
                        type="button"
                        onClick={() => field.onChange(day.value)}
                        className={cn(
                          "py-2 px-3 rounded-lg border-2 text-sm font-medium transition-all",
                          field.value === day.value
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-input hover:border-primary/50"
                        )}
                      >
                        {day.label}
                      </button>
                    ))}
                  </div>
                )}
              />
              {errors.contribution_day_of_week && (
                <p className="form-error mt-2">{errors.contribution_day_of_week.message}</p>
              )}
            </CardContent>
          </Card>
        )}

        {frequency === "monthly" && (
          <Card>
            <CardHeader>
              <CardTitle>Jour du mois *</CardTitle>
              <CardDescription>
                Choisissez le jour du mois pour votre cotisation (1-31).
                Si le jour n'existe pas dans un mois, le dernier jour sera utilisé.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Input
                type="number"
                min={1}
                max={31}
                placeholder="Ex: 15"
                {...register("contribution_day_of_month", { valueAsNumber: true })}
                className={errors.contribution_day_of_month ? "border-destructive" : ""}
              />
              {errors.contribution_day_of_month && (
                <p className="form-error mt-2">{errors.contribution_day_of_month.message}</p>
              )}
            </CardContent>
          </Card>
        )}

        {/* Section 7: Contribution Time */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Clock className="h-5 w-5" />
              Heure de cotisation *
            </CardTitle>
            <CardDescription>
              Vous recevrez un rappel à cette heure. Une alerte apparaîtra sur votre tableau de bord après 15 min si non payé.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Input
              type="time"
              {...register("contribution_time")}
              className={errors.contribution_time ? "border-destructive" : ""}
            />
            {errors.contribution_time && (
              <p className="form-error mt-2">{errors.contribution_time.message}</p>
            )}
          </CardContent>
        </Card>

        {/* Section 8: Auto-calculated Summary */}
        {summary && summary.isValid && (
          <Card className="border-2 border-primary/30 bg-primary/5 overflow-hidden">
            <div className="bg-primary/10 px-6 py-3 border-b border-primary/20">
              <h3 className="font-bold text-primary flex items-center gap-2">
                <Check className="h-5 w-5" />
                Résumé de votre cotisation
              </h3>
            </div>
            <CardContent className="p-6 space-y-6">
              <div className="grid grid-cols-2 md:grid-cols-3 gap-6">
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold mb-1">
                    Nombre de cotisations
                  </p>
                  <p className="text-2xl font-bold text-primary">
                    {summary.contributionCount} fois
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold mb-1">
                    Montant par cotisation
                  </p>
                  <p className="text-2xl font-bold text-primary">
                    {formatFCFA(Number(watchedValues.contribution_amount))}
                  </p>
                </div>
                <div className="col-span-2 md:col-span-1">
                  <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold mb-1">
                    Total à la fin
                  </p>
                  <p className="text-2xl font-bold text-primary">
                    {formatFCFA(summary.totalAmount)}
                  </p>
                </div>
              </div>

              <div className="pt-4 border-t border-primary/10 space-y-3">
                <div className="flex items-start gap-3">
                  <div className="mt-1 bg-primary/20 p-1.5 rounded-full">
                    <Calendar className="h-4 w-4 text-primary" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-primary">Période</p>
                    <p className="text-sm text-muted-foreground">
                      Du {formatDate(summary.startDate)} au {formatDate(summary.endDate)}
                    </p>
                  </div>
                </div>

                <div className="bg-primary/10 border border-primary/20 rounded-xl p-4 flex items-start gap-4">
                  <div className="bg-primary p-2 rounded-lg text-primary-foreground">
                    <Check className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-primary mb-1">
                      Déblocage : {formatDate(summary.unlockDate)} à {summary.releaseTime}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Vos fonds seront disponibles dans votre portefeuille à cette date.
                    </p>
                  </div>
                </div>

                <div className="bg-amber-50 dark:bg-amber-900/10 border border-amber-200 dark:border-amber-800 rounded-xl p-4">
                  <p className="text-xs text-amber-800 dark:text-amber-200">
                    <strong>Première cotisation :</strong> Après création, vous pourrez effectuer votre premier paiement de {formatFCFA(Number(watchedValues.contribution_amount))} pour activer le plan.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Summary errors */}
        {summary && !summary.isValid && (
          <div className="bg-destructive/10 border-2 border-destructive rounded-lg p-4">
            <div className="flex gap-3">
              <AlertCircle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
              <div>
                {summary.errors.map((err, i) => (
                  <p key={i} className="text-destructive font-medium">{err}</p>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Submit */}
        <div className="flex gap-4">
          <Button type="button" variant="outline" onClick={() => navigate(-1)} className="flex-1">
            Annuler
          </Button>
          <Button
            type="submit"
            className="flex-1"
            disabled={isLoading || !summary?.isValid}
          >
            {isLoading ? "Création..." : "Créer mon plan"}
          </Button>
        </div>
      </form>

      {/* Success Dialog - Choose payment timing */}
      <Dialog open={showSuccessDialog} onOpenChange={setShowSuccessDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Check className="h-5 w-5 text-emerald-600" />
              C'est parti ! Votre plan est prêt 🎉
            </DialogTitle>
            <DialogDescription>
              <strong>"{createdPlan?.name}"</strong> a été créé avec succès. Effectuez votre première cotisation pour activer le plan et commencer à épargner.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 pt-4">
            <Button
              className="w-full bg-emerald-600 hover:bg-emerald-700"
              onClick={() => {
                navigate(`/deposits?plan_id=${createdPlan?.id}&amount=${createdPlan?.contribution_amount}`);
              }}
            >
              <CreditCard className="h-4 w-4 mr-2" />
              Payer maintenant et activer
            </Button>
            <Button
              variant="outline"
              className="w-full"
              onClick={() => {
                toast.info("Vous pourrez payer votre première cotisation depuis la page Dépôts ou le détail du plan.");
                navigate("/plans");
              }}
            >
              Payer plus tard
            </Button>
            <p className="text-xs text-muted-foreground text-center">
              Le plan sera supprimé automatiquement si aucun paiement n'est reçu dans les 48h.
            </p>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CreateCotisation;
