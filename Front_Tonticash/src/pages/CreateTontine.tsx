import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useForm, Controller } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeft,
  Users,
  HandCoins,
  Clock,
  Shield,
  ChevronRight,
  Info,
  Check,
  Calendar,
  AlertCircle,
  Ban,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { Textarea } from "@/components/ui/textarea";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn, formatFCFA } from "@/lib/utils";
import { useTontinesStore } from "@/hooks/useTontinesStore";

// ─── Validation ───────────────────────────────────────────────

const schema = z
  .object({
    name: z
      .string()
      .min(3, "Le nom doit faire au moins 3 caractères")
      .max(100, "100 caractères maximum"),
    description: z.string().max(500).optional(),
    frequency: z.enum(["daily", "weekly"], {
      required_error: "Choisissez quand les membres paient",
    }),
    include_saturdays: z.boolean(),
    include_sundays: z.boolean(),
    contribution_amount: z
      .number({ invalid_type_error: "Montant invalide" })
      .int("Le montant doit être un nombre entier")
      .min(500, "Le minimum est 500 FCFA"),
    max_members: z
      .number({ invalid_type_error: "Nombre invalide" })
      .int()
      .min(2, "Il faut au moins 2 personnes")
      .max(50, "50 personnes maximum"),
    max_hands_per_member: z.number().int().min(1).max(2),
    contribution_day_of_week: z.number().int().min(0).max(6).optional(),
    payment_deadline_time: z
      .string()
      .regex(/^\d{2}:\d{2}$/, "Format invalide (ex: 20:00)"),
    grace_period_hours: z
      .number({ invalid_type_error: "Nombre invalide" })
      .int()
      .min(1, "Minimum 1 heure")
      .max(72, "Maximum 72 heures"),
    guarantee_percentage: z.number().int().min(0).max(100),
  })
  .refine(
    (d) => {
      if (d.frequency === "weekly" && d.contribution_day_of_week === undefined) {
        return false;
      }
      return true;
    },
    { message: "Choisissez le jour de paiement", path: ["contribution_day_of_week"] }
  );

type FormValues = z.infer<typeof schema>;

// ─── Constantes ───────────────────────────────────────────────

const PRESET_AMOUNTS = [500, 1000, 2000, 5000, 10000, 25000];
const PRESET_MEMBERS = [4, 6, 8, 10, 12, 15, 20];
const GRACE_OPTIONS = [6, 12, 24, 48];
const GUARANTEE_OPTIONS = [
  { value: 0, label: "Pas de garantie", desc: "Aucune somme bloquée. Si quelqu'un ne paie pas, il n'y a pas de filet de sécurité." },
  { value: 25, label: "25%", desc: "Un quart de la cotisation est bloqué. Plus accessible pour les membres." },
  { value: 50, label: "50%", desc: "La moitié de la cotisation est bloquée. Bon compromis entre sécurité et accessibilité." },
  { value: 100, label: "100%", desc: "Le montant total de la cotisation est bloqué. Sécurité maximale." },
];

const DAYS_OF_WEEK = [
  { value: 1, label: "Lundi" },
  { value: 2, label: "Mardi" },
  { value: 3, label: "Mercredi" },
  { value: 4, label: "Jeudi" },
  { value: 5, label: "Vendredi" },
  { value: 6, label: "Samedi" },
  { value: 0, label: "Dimanche" },
];


// ─── Composant ────────────────────────────────────────────────

const MAX_TONTINES = 3;

export default function CreateTontine() {
  const navigate = useNavigate();
  const { createTontine, deleteTontine, isLoading } = useTontinesStore();

  // Vérification directe de la limite (appel API indépendant du store)
  const [limitState, setLimitState] = useState<{ checked: boolean; count: number }>({
    checked: false,
    count: 0,
  });

  // Tontine en cours de configuration (pending, aucun invité)
  const [resumableTontine, setResumableTontine] = useState<{ id: number; name: string } | null>(null);
  const [showResumeDialog, setShowResumeDialog] = useState(false);
  const [isDeletingResumable, setIsDeletingResumable] = useState(false);

  const [showLimitDialog, setShowLimitDialog] = useState(false);

  useEffect(() => {
    document.title = "Créer une tontine — Zandapay";
  }, []);

  useEffect(() => {
    api.get('/tontines')
      .then((res) => {
        const created: any[] = Array.isArray(res.data?.created) ? res.data.created : [];
        const count = created.filter((t) =>
          ['pending', 'active'].includes(t.status)
        ).length;
        // Détecter une tontine en attente sans invités (configurée mais abandonnée)
        const resumable = created.find(
          (t) => t.status === 'pending' && (t.member_count ?? 0) <= 1
        );
        if (resumable) {
          setResumableTontine({ id: resumable.id, name: resumable.name });
          setShowResumeDialog(true);
        } else if (count >= MAX_TONTINES) {
          // Pas de reprise possible mais limite atteinte → modale limite
          setShowLimitDialog(true);
        }
        setLimitState({ checked: true, count });
      })
      .catch(() => {
        setLimitState({ checked: true, count: 0 });
      });
  }, []);

  const handleDeleteAndCreate = async () => {
    if (!resumableTontine) return;
    setIsDeletingResumable(true);
    const ok = await deleteTontine(resumableTontine.id);
    setIsDeletingResumable(false);
    if (ok) {
      setShowResumeDialog(false);
      setResumableTontine(null);
      // Décrementer le compteur pour ne pas bloquer la création
      setLimitState(prev => ({ ...prev, count: Math.max(0, prev.count - 1) }));
    }
  };

  const atLimit = limitState.checked && limitState.count >= MAX_TONTINES;
  const [step, setStep] = useState<1 | 2>(1);
  const [showSuccessDialog, setShowSuccessDialog] = useState(false);
  const [createdTontine, setCreatedTontine] = useState<{
    id: number;
    name: string;
  } | null>(null);

  const {
    register,
    handleSubmit,
    control,
    watch,
    setValue,
    trigger,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    mode: "onChange",
    defaultValues: {
      name: "",
      description: "",
      frequency: "daily",
      include_saturdays: true,
      include_sundays: false,
      contribution_amount: 5000,
      max_members: 6,
      max_hands_per_member: 1,
      contribution_day_of_week: undefined,
      payment_deadline_time: "20:00",
      grace_period_hours: 24,
      guarantee_percentage: 50,
    },
  });

  const values = watch();

  // ── Calculs ──
  const maxTours = values.max_members * values.max_hands_per_member;
  // Tout le monde paie, y compris celui qui reçoit le pot
  const potMin = values.contribution_amount * values.max_members;
  const potMax =
    values.contribution_amount *
    values.max_members * values.max_hands_per_member;
  const cautionPerHand = Math.round(
    values.contribution_amount * (values.guarantee_percentage / 100)
  );

  const selectedDayLabel =
    values.contribution_day_of_week !== undefined
      ? DAYS_OF_WEEK.find((d) => d.value === values.contribution_day_of_week)
          ?.label
      : null;

  const frequencyText =
    values.frequency === "daily"
      ? `Chaque jour${!values.include_saturdays && !values.include_sundays ? " (lundi au vendredi)" : !values.include_sundays ? " (lundi au samedi)" : !values.include_saturdays ? " (dimanche au vendredi)" : " (7j/7)"}`
      : `Chaque ${selectedDayLabel?.toLowerCase() ?? "semaine"}`;

  const onSubmit = async (data: FormValues) => {
    const tontineId = await createTontine({
      name: data.name,
      description: data.description,
      contribution_amount: data.contribution_amount,
      frequency: data.frequency,
      max_members: data.max_members,
      max_hands_per_member: data.max_hands_per_member,
      contribution_day_of_week:
        data.frequency === "weekly" ? data.contribution_day_of_week : undefined,
      payment_deadline_time: data.payment_deadline_time,
      grace_period_hours: data.grace_period_hours,
      guarantee_percentage: data.guarantee_percentage,
    });

    if (tontineId) {
      setCreatedTontine({ id: tontineId, name: data.name });
      setShowSuccessDialog(true);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in max-w-4x2">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => navigate(-1)}
          aria-label="Retour"
        >
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div>
          <h1 className="font-display text-3xl font-bold">
            Créer une tontine
          </h1>
          <p className="text-muted-foreground">
            Configurez votre tontine en quelques étapes simples
          </p>
        </div>
      </div>

      {/* ── Skeleton pendant la vérification ── */}
      {!limitState.checked && (
        <Skeleton className="h-24 w-full rounded-2xl" />
      )}

      {/* ── Dialog : limite de 3 tontines atteinte ── */}
      <Dialog open={showLimitDialog} onOpenChange={() => { setShowLimitDialog(false); navigate('/groups'); }}>
        <DialogContent className="sm:max-w-md" onInteractOutside={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Ban className="h-5 w-5 text-destructive" />
              Limite de tontines atteinte
            </DialogTitle>
            <DialogDescription>
              Zandapay limite chaque utilisateur à <strong>{MAX_TONTINES} tontines actives maximum</strong> pour garantir une gestion optimale de vos groupes d'épargne.
            </DialogDescription>
          </DialogHeader>
          <div className="pt-2 space-y-3">
            <p className="text-sm text-muted-foreground">
              Vous gérez actuellement <strong>{limitState.count} tontine{limitState.count > 1 ? 's' : ''}</strong>. Terminez ou supprimez une tontine existante pour pouvoir en créer une nouvelle.
            </p>
            <Button className="w-full" onClick={() => { setShowLimitDialog(false); navigate('/groups'); }}>
              <Users className="h-4 w-4 mr-2" />
              Voir mes tontines
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Barre d'étapes */}
      <div className={!limitState.checked || atLimit ? "hidden" : "flex gap-2"}>
        {[1, 2].map((s) => (
          <div key={s} className="flex-1 flex flex-col items-center gap-1">
            <div
              className={cn(
                "h-1.5 w-full rounded-full transition-colors",
                step >= s ? "bg-primary" : "bg-muted"
              )}
            />
            <span className="text-[10px] text-muted-foreground">
              {s === 1 ? "Informations de base" : "Règles & validation"}
            </span>
          </div>
        ))}
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className={atLimit ? "hidden" : "space-y-5"}>
        {/* ════════════════ ÉTAPE 1 ════════════════ */}
        {step === 1 && (
          <div className="space-y-5">
            {/* ── Nom et description ── */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <HandCoins className="h-5 w-5 text-primary" />
                  Comment s'appelle votre tontine ?
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="name">Nom de la tontine *</Label>
                  <Input
                    id="name"
                    placeholder="Ex: Tontine des amis, Tontine famille..."
                    {...register("name")}
                    className={errors.name ? "border-destructive" : ""}
                  />
                  {errors.name && (
                    <p className="form-error">{errors.name.message}</p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="description">
                    Description (optionnel)
                  </Label>
                  <Textarea
                    id="description"
                    placeholder="Ex: On cotise pour s'entraider..."
                    rows={2}
                    {...register("description")}
                  />
                </div>
              </CardContent>
            </Card>

            {/* ── Fréquence de paiement ── */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Calendar className="h-5 w-5 text-blue-500" />
                  Les membres paient quand ? *
                </CardTitle>
                <CardDescription>
                  Choisissez à quel rythme chaque personne doit payer sa part
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Controller
                  name="frequency"
                  control={control}
                  render={({ field }) => (
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => field.onChange("daily")}
                        className={cn(
                          "flex flex-col items-center justify-center p-5 rounded-xl border-2 transition-all",
                          field.value === "daily"
                            ? "border-primary bg-primary/5 shadow-sm"
                            : "border-input hover:border-primary/50"
                        )}
                      >
                        <Calendar
                          className={cn(
                            "h-6 w-6 mb-2",
                            field.value === "daily"
                              ? "text-primary"
                              : "text-muted-foreground"
                          )}
                        />
                        <span className="text-sm font-bold">Chaque jour</span>
                        <span className="text-xs text-muted-foreground mt-1">
                          Paiement tous les jours
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => field.onChange("weekly")}
                        className={cn(
                          "flex flex-col items-center justify-center p-5 rounded-xl border-2 transition-all",
                          field.value === "weekly"
                            ? "border-primary bg-primary/5 shadow-sm"
                            : "border-input hover:border-primary/50"
                        )}
                      >
                        <Calendar
                          className={cn(
                            "h-6 w-6 mb-2",
                            field.value === "weekly"
                              ? "text-primary"
                              : "text-muted-foreground"
                          )}
                        />
                        <span className="text-sm font-bold">
                          Une fois par semaine
                        </span>
                        <span className="text-xs text-muted-foreground mt-1">
                          Paiement chaque semaine
                        </span>
                      </button>
                    </div>
                  )}
                />
                {errors.frequency && (
                  <p className="form-error mt-2">{errors.frequency.message}</p>
                )}

                {/* Options samedi/dimanche pour le mode journalier */}
                {values.frequency === "daily" && (
                  <div className="p-4 bg-blue-50 dark:bg-blue-900/10 border border-blue-200 dark:border-blue-800 rounded-xl space-y-3">
                    <p className="text-sm font-medium text-blue-800 dark:text-blue-200">
                      Quels jours on cotise ?
                    </p>
                    <div className="flex flex-wrap gap-4">
                      <label className="flex items-center gap-2 cursor-pointer group">
                        <div className="relative">
                          <input
                            type="checkbox"
                            {...register("include_saturdays")}
                            className="peer sr-only"
                          />
                          <div className="h-5 w-5 border-2 border-blue-400 rounded transition-all peer-checked:bg-primary peer-checked:border-primary" />
                          <Check className="absolute top-0.5 left-0.5 h-4 w-4 text-primary-foreground opacity-0 transition-opacity peer-checked:opacity-100" />
                        </div>
                        <span className="text-sm font-medium">
                          Inclure le samedi
                        </span>
                      </label>

                      <label className="flex items-center gap-2 cursor-pointer group">
                        <div className="relative">
                          <input
                            type="checkbox"
                            {...register("include_sundays")}
                            className="peer sr-only"
                          />
                          <div className="h-5 w-5 border-2 border-blue-400 rounded transition-all peer-checked:bg-primary peer-checked:border-primary" />
                          <Check className="absolute top-0.5 left-0.5 h-4 w-4 text-primary-foreground opacity-0 transition-opacity peer-checked:opacity-100" />
                        </div>
                        <span className="text-sm font-medium">
                          Inclure le dimanche
                        </span>
                      </label>
                    </div>
                    <p className="text-xs text-blue-600 dark:text-blue-400">
                      {!values.include_saturdays && !values.include_sundays
                        ? "Les membres paient du lundi au vendredi uniquement."
                        : values.include_saturdays && !values.include_sundays
                          ? "Les membres paient du lundi au samedi."
                          : !values.include_saturdays && values.include_sundays
                            ? "Les membres paient du lundi au vendredi + le dimanche."
                            : "Les membres paient tous les jours, week-end compris."}
                    </p>
                  </div>
                )}

                {/* Jour de la semaine pour le mode hebdomadaire */}
                {values.frequency === "weekly" && (
                  <div className="p-4 bg-blue-50 dark:bg-blue-900/10 border border-blue-200 dark:border-blue-800 rounded-xl space-y-3">
                    <p className="text-sm font-medium text-blue-800 dark:text-blue-200">
                      Quel jour de la semaine tout le monde paie ? *
                    </p>
                    <Controller
                      name="contribution_day_of_week"
                      control={control}
                      render={({ field }) => (
                        <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                          {DAYS_OF_WEEK.map((day) => (
                            <button
                              key={day.value}
                              type="button"
                              onClick={() => field.onChange(day.value)}
                              className={cn(
                                "py-2 px-2 rounded-lg border-2 text-sm font-medium transition-all text-center",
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
                      <p className="form-error">
                        {errors.contribution_day_of_week.message}
                      </p>
                    )}
                    {values.contribution_day_of_week !== undefined && (
                      <p className="text-xs text-blue-600 dark:text-blue-400">
                        Chaque{" "}
                        {DAYS_OF_WEEK.find(
                          (d) => d.value === values.contribution_day_of_week
                        )?.label.toLowerCase()}
                        , tous les membres devront payer leur part.
                      </p>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* ── Cotisation par personne ── */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <HandCoins className="h-5 w-5 text-amber-500" />
                  Combien chaque personne paie ? *
                </CardTitle>
                <CardDescription>
                  C'est le montant que chaque membre verse à chaque paiement
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <div className="relative">
                    <HandCoins className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input
                      type="number"
                      min={500}
                      step={500}
                      placeholder="5000"
                      {...register("contribution_amount", {
                        valueAsNumber: true,
                      })}
                      className={cn(
                        "pl-10 pr-16",
                        errors.contribution_amount ? "border-destructive" : ""
                      )}
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                      FCFA
                    </span>
                  </div>
                  {errors.contribution_amount && (
                    <p className="form-error">
                      {errors.contribution_amount.message}
                    </p>
                  )}
                </div>

                <div>
                  <p className="text-xs text-muted-foreground mb-2">
                    Montants courants :
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {PRESET_AMOUNTS.map((a) => (
                      <button
                        key={a}
                        type="button"
                        onClick={() =>
                          setValue("contribution_amount", a, {
                            shouldValidate: true,
                          })
                        }
                        className={cn(
                          "px-3 py-1.5 rounded-full text-sm border transition-all",
                          values.contribution_amount === a
                            ? "bg-primary text-primary-foreground border-primary"
                            : "border-input hover:border-primary/50"
                        )}
                      >
                        {formatFCFA(a)}
                      </button>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* ── Nombre de participants ── */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-5 w-5 text-green-500" />
                  Combien de personnes dans la tontine ? *
                </CardTitle>
                <CardDescription>
                  Vous êtes compté dedans. Par exemple : vous + 5 amis = 6
                  personnes.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Input
                    type="number"
                    min={2}
                    max={50}
                    {...register("max_members", { valueAsNumber: true })}
                    className={
                      errors.max_members ? "border-destructive" : ""
                    }
                  />
                  {errors.max_members && (
                    <p className="form-error">{errors.max_members.message}</p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {PRESET_MEMBERS.map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() =>
                        setValue("max_members", n, { shouldValidate: true })
                      }
                      className={cn(
                        "px-3 py-1.5 rounded-full text-sm border transition-all",
                        values.max_members === n
                          ? "bg-primary text-primary-foreground border-primary"
                          : "border-input hover:border-primary/50"
                      )}
                    >
                      {n} personnes
                    </button>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* ── Mains (expliqué simplement) ── */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <HandCoins className="h-5 w-5 text-purple-500" />
                  Est-ce qu'un membre peut faire "deux mains" ?
                </CardTitle>
                <CardDescription>
                  Dans certaines tontines, une personne peut payer le double
                  pour recevoir le pot deux fois. On appelle ça "faire deux
                  mains".
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Controller
                  name="max_hands_per_member"
                  control={control}
                  render={({ field }) => (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => field.onChange(1)}
                        className={cn(
                          "flex flex-col p-4 rounded-xl border-2 transition-all text-left",
                          field.value === 1
                            ? "border-primary bg-primary/5 shadow-sm"
                            : "border-input hover:border-primary/50"
                        )}
                      >
                        <span className="text-sm font-bold">
                          Non, une seule main par personne
                        </span>
                        <span className="text-xs text-muted-foreground mt-1">
                          Chaque personne paie une fois et reçoit le pot une
                          seule fois. C'est le mode le plus simple.
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => field.onChange(2)}
                        className={cn(
                          "flex flex-col p-4 rounded-xl border-2 transition-all text-left",
                          field.value === 2
                            ? "border-primary bg-primary/5 shadow-sm"
                            : "border-input hover:border-primary/50"
                        )}
                      >
                        <span className="text-sm font-bold">
                          Oui, jusqu'à deux mains
                        </span>
                        <span className="text-xs text-muted-foreground mt-1">
                          Un membre qui le souhaite peut payer le double à
                          chaque paiement et recevra le pot 2 fois au total.
                        </span>
                      </button>
                    </div>
                  )}
                />
              </CardContent>
            </Card>

            <Button
              type="button"
              className="w-full"
              onClick={async () => {
                const ok = await trigger([
                  "name",
                  "contribution_amount",
                  "frequency",
                  "contribution_day_of_week",
                  "max_members",
                  "max_hands_per_member",
                ]);
                if (ok) setStep(2);
              }}
            >
              Continuer
              <ChevronRight className="ml-2 h-4 w-4" />
            </Button>
          </div>
        )}

        {/* ════════════════ ÉTAPE 2 ════════════════ */}
        {step === 2 && (
          <div className="space-y-5">
            {/* ── Heure limite ── */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Clock className="h-5 w-5 text-orange-500" />
                  À quelle heure chacun doit avoir payé ? *
                </CardTitle>
                <CardDescription>
                  C'est l'heure limite. Si quelqu'un n'a pas payé avant cette
                  heure, il aura un délai supplémentaire (voir ci-dessous).
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Input
                  type="time"
                  {...register("payment_deadline_time")}
                  className={
                    errors.payment_deadline_time ? "border-destructive" : ""
                  }
                />
                {errors.payment_deadline_time && (
                  <p className="form-error mt-2">
                    {errors.payment_deadline_time.message}
                  </p>
                )}
              </CardContent>
            </Card>

            {/* ── Délai de grâce ── */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <AlertCircle className="h-5 w-5 text-red-500" />
                  Combien de temps en plus si quelqu'un est en retard ? *
                </CardTitle>
                <CardDescription>
                  Si un membre n'a pas payé à l'heure, on lui laisse encore un
                  peu de temps. Passé ce délai, sa garantie est utilisée
                  automatiquement pour couvrir son paiement.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Controller
                  name="grace_period_hours"
                  control={control}
                  render={({ field }) => (
                    <div className="flex flex-wrap gap-2">
                      {GRACE_OPTIONS.map((h) => (
                        <button
                          key={h}
                          type="button"
                          onClick={() => field.onChange(h)}
                          className={cn(
                            "px-4 py-2.5 rounded-xl border-2 text-sm font-medium transition-all",
                            field.value === h
                              ? "border-primary bg-primary/5 text-primary"
                              : "border-input hover:border-primary/50"
                          )}
                        >
                          {h} heures
                        </button>
                      ))}
                    </div>
                  )}
                />
                {errors.grace_period_hours && (
                  <p className="form-error">
                    {errors.grace_period_hours.message}
                  </p>
                )}
                <div className="p-3 bg-orange-50 dark:bg-orange-900/10 border border-orange-200 dark:border-orange-800 rounded-lg">
                  <p className="text-xs text-orange-700 dark:text-orange-300">
                    <strong>Exemple :</strong> l'heure limite est{" "}
                    {values.payment_deadline_time} et le délai est de{" "}
                    {values.grace_period_hours}h. Si Paul n'a pas payé à{" "}
                    {values.payment_deadline_time}, il a encore{" "}
                    {values.grace_period_hours} heures pour régulariser. Sinon,
                    sa garantie est utilisée.
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* ── Niveau de garantie ── */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Shield className="h-5 w-5 text-amber-500" />
                  Quel niveau de garantie pour la tontine ? *
                </CardTitle>
                <CardDescription>
                  Quand quelqu'un rejoint, un montant est bloqué dans son
                  portefeuille. Si un jour il ne paie pas, cette somme couvre
                  son paiement. Il la récupère à la fin s'il n'a jamais eu de
                  retard.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <Controller
                  name="guarantee_percentage"
                  control={control}
                  render={({ field }) => (
                    <div className="grid grid-cols-2 gap-3">
                      {GUARANTEE_OPTIONS.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => field.onChange(opt.value)}
                          className={cn(
                            "flex flex-col p-4 rounded-xl border-2 transition-all text-left",
                            field.value === opt.value
                              ? "border-primary bg-primary/5 shadow-sm"
                              : "border-input hover:border-primary/50"
                          )}
                        >
                          <span className="text-sm font-bold">{opt.label}</span>
                          <span className="text-xs text-muted-foreground mt-1">
                            {opt.desc}
                          </span>
                          {opt.value > 0 && (
                            <span className="text-xs font-semibold text-amber-600 mt-2">
                              = {formatFCFA(Math.round(values.contribution_amount * opt.value / 100))} bloqués par main
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                />

                {values.guarantee_percentage > 0 && (
                  <div className="p-3 bg-amber-50 dark:bg-amber-900/10 border border-amber-200 dark:border-amber-800 rounded-xl space-y-1">
                    <p className="text-xs text-amber-700 dark:text-amber-300">
                      <strong>Chaque membre bloque {formatFCFA(cautionPerHand)}</strong>{" "}
                      en rejoignant la tontine.
                      {values.max_hands_per_member === 2 &&
                        ` Un membre à deux mains bloque ${formatFCFA(cautionPerHand * 2)}.`}
                    </p>
                    <p className="text-xs text-amber-600 dark:text-amber-400 font-medium">
                      Vous, en tant que créateur, n'avez pas besoin de verser
                      de garantie.
                    </p>
                  </div>
                )}

                {values.guarantee_percentage === 0 && (
                  <div className="p-3 bg-red-50 dark:bg-red-900/10 border border-red-200 dark:border-red-800 rounded-xl">
                    <p className="text-xs text-red-700 dark:text-red-300">
                      <strong>Attention :</strong> sans garantie, si un membre
                      ne paie pas, il n'y a pas de filet de sécurité. Ne
                      choisissez cette option que si vous faites confiance à
                      tous les participants.
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* ── Résumé ── */}
            <Card className="border-2 border-primary/30 bg-primary/5 overflow-hidden">
              <div className="bg-primary/10 px-6 py-3 border-b border-primary/20">
                <h3 className="font-bold text-primary flex items-center gap-2">
                  <Check className="h-5 w-5" />
                  Résumé de votre tontine
                </h3>
              </div>
              <CardContent className="p-6 space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold mb-1">
                      Nom
                    </p>
                    <p className="text-sm font-bold">{values.name || "—"}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold mb-1">
                      Paiements
                    </p>
                    <p className="text-sm font-bold">{frequencyText}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold mb-1">
                      Cotisation par main
                    </p>
                    <p className="text-lg font-bold text-primary">
                      {formatFCFA(values.contribution_amount)}
                    </p>
                    {values.max_hands_per_member === 2 && (
                      <p className="text-xs text-muted-foreground mt-0.5">
                        2 mains = {formatFCFA(values.contribution_amount * 2)}/tour
                      </p>
                    )}
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold mb-1">
                      Participants
                    </p>
                    <p className="text-sm font-bold">
                      {values.max_members} personnes
                    </p>
                    {values.max_hands_per_member === 2 && (
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Jusqu'à {values.max_members * 2} places dans la rotation
                      </p>
                    )}
                  </div>
                </div>

                <hr className="border-primary/20" />

                <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                  {values.max_hands_per_member === 2 && (
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold mb-1">
                        Deux mains autorisées
                      </p>
                      <p className="text-sm font-bold">Oui</p>
                    </div>
                  )}
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold mb-1">
                      Passages maximum
                    </p>
                    <p className="text-sm font-bold">{maxTours} fois</p>
                    {values.max_hands_per_member === 2 && (
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Le nombre réel dépend de qui prend 2 mains
                      </p>
                    )}
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold mb-1">
                      Pot reçu par passage
                    </p>
                    <p className="text-lg font-bold text-emerald-600">
                      {formatFCFA(potMin)}
                    </p>
                    {values.max_hands_per_member === 2 && (
                      <p className="text-xs text-muted-foreground mt-0.5">
                        +{formatFCFA(values.contribution_amount)} par main supplémentaire attribuée
                      </p>
                    )}
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold mb-1">
                      Garantie par personne
                    </p>
                    <p className="text-sm font-bold text-amber-600">
                      {values.guarantee_percentage === 0
                        ? "Aucune"
                        : `${formatFCFA(cautionPerHand)} (${values.guarantee_percentage}%)`}
                      {values.guarantee_percentage > 0 &&
                        values.max_hands_per_member === 2 &&
                        ` — ou ${formatFCFA(cautionPerHand * 2)} pour 2 mains`}
                    </p>
                  </div>
                </div>

                <hr className="border-primary/20" />

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold mb-1">
                      Heure limite de paiement
                    </p>
                    <p className="text-sm font-bold">
                      {values.payment_deadline_time}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold mb-1">
                      Délai pour les retardataires
                    </p>
                    <p className="text-sm font-bold">
                      {values.grace_period_hours} heures
                    </p>
                  </div>
                </div>

                <div className="mt-2 p-3 bg-blue-50 dark:bg-blue-900/10 border border-blue-200 dark:border-blue-800 rounded-xl flex gap-2">
                  <Info className="h-4 w-4 text-blue-500 shrink-0 mt-0.5" />
                  <p className="text-xs text-blue-700 dark:text-blue-300">
                    Après la création, vous pourrez inviter vos membres, choisir
                    l'ordre de passage (qui reçoit le pot en premier, en
                    deuxième, etc.), puis lancer la tontine.
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Boutons */}
            <div className="flex gap-3">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => setStep(1)}
              >
                <ArrowLeft className="mr-2 h-4 w-4" />
                Retour
              </Button>
              <Button type="submit" className="flex-1" disabled={isLoading}>
                {isLoading ? (
                  <span className="flex items-center gap-2">
                    <span className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full" />
                    Création en cours...
                  </span>
                ) : (
                  "Créer la tontine"
                )}
              </Button>
            </div>
          </div>
        )}
      </form>

      {/* Dialog de reprise d'une tontine existante */}
      <Dialog open={showResumeDialog} onOpenChange={setShowResumeDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-amber-500" />
              Tontine en cours de configuration
            </DialogTitle>
            <DialogDescription>
              Vous avez déjà une tontine <strong>"{resumableTontine?.name}"</strong> en attente d'invitations. Que souhaitez-vous faire ?
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 pt-4">
            <Button
              className="w-full bg-amber-500 hover:bg-amber-600 text-white"
              onClick={() => {
                setShowResumeDialog(false);
                navigate(`/tontines/${resumableTontine?.id}/invite`);
              }}
            >
              <Users className="h-4 w-4 mr-2" />
              Reprendre "{resumableTontine?.name}"
            </Button>
            <Button
              variant="outline"
              className="w-full border-destructive/50 text-destructive hover:bg-destructive/10"
              disabled={isDeletingResumable}
              onClick={handleDeleteAndCreate}
            >
              {isDeletingResumable ? (
                <span className="flex items-center gap-2">
                  <span className="animate-spin h-4 w-4 border-2 border-current border-t-transparent rounded-full" />
                  Suppression...
                </span>
              ) : (
                <>
                  <Trash2 className="h-4 w-4 mr-2" />
                  Supprimer et créer une nouvelle
                </>
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Dialog de succès */}
      <Dialog open={showSuccessDialog} onOpenChange={setShowSuccessDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Check className="h-5 w-5 text-emerald-600" />
              Tontine créée !
            </DialogTitle>
            <DialogDescription>
              Votre tontine &quot;{createdTontine?.name}&quot; est prête.
              Vous pouvez maintenant inviter vos membres.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 pt-4">
            <Button
              className="w-full bg-emerald-600 hover:bg-emerald-700"
              onClick={() => {
                setShowSuccessDialog(false);
                navigate(`/groups/${createdTontine?.id}/details`);
              }}
            >
              <Users className="h-4 w-4 mr-2" />
              Inviter des membres
            </Button>
            <Button
              variant="outline"
              className="w-full"
              onClick={() => {
                setShowSuccessDialog(false);
                navigate("/groups");
              }}
            >
              Voir mes tontines
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
