import { z } from "zod";

// ─────────────────────────────────────────────
// BUSINESS RULES (must match backend CotisationService)
// ─────────────────────────────────────────────

export type Frequency = "daily" | "weekly" | "monthly";
export type WeekendMode = "7j7" | "lun_sam" | "lun_ven";

export const AMOUNT_RULES: Record<Frequency, { min: number; max: number }> = {
  daily:   { min: 500,    max: 50000 },
  weekly:  { min: 5000,   max: 500000 },
  monthly: { min: 10000,  max: 1000000 },
};

export const DURATION_RULES: Record<Frequency, { min: number; max: number; unit: string }> = {
  daily:   { min: 14,  max: 365, unit: "jours" },
  weekly:  { min: 4,   max: 52,  unit: "semaines" },
  monthly: { min: 3,   max: 24,  unit: "mois" },
};

// Duration presets removed — users now pick start_date and end_date manually for precision.

export const WEEKEND_MODES: Record<WeekendMode, { label: string; description: string }> = {
  "7j7":     { label: "7j/7",    description: "Tous les jours" },
  "lun_sam": { label: "Lun-Sam", description: "Lundi a Samedi" },
  "lun_ven": { label: "Lun-Ven", description: "Lundi a Vendredi" },
};

export const DAYS_OF_WEEK = [
  { value: 1, label: "Lundi" },
  { value: 2, label: "Mardi" },
  { value: 3, label: "Mercredi" },
  { value: 4, label: "Jeudi" },
  { value: 5, label: "Vendredi" },
  { value: 6, label: "Samedi" },
  { value: 7, label: "Dimanche" },
];

export const PAYMENT_METHODS = [
  { value: "moov",    label: "Moov Money" },
  { value: "mtn",     label: "MTN Money" },
  { value: "celtiis", label: "Celtiis Cash" },
];

export const MAX_ACTIVE_COTISATIONS = 3;

// ─────────────────────────────────────────────
// ZOD SCHEMA
// ─────────────────────────────────────────────

export const createCotisationSchema = z.object({
  name: z
    .string()
    .min(3, "Le nom doit contenir au moins 3 caracteres")
    .max(100, "Le nom ne peut pas depasser 100 caracteres"),
  objective: z
    .string()
    .max(500, "L'objectif ne peut pas depasser 500 caracteres")
    .optional()
    .or(z.literal("")),
  frequency: z.enum(["daily", "weekly", "monthly"], {
    required_error: "La frequence est obligatoire",
  }),
  contribution_amount: z
    .string()
    .min(1, "Le montant est obligatoire")
    .refine((val) => !isNaN(Number(val)) && Number(val) > 0, {
      message: "Le montant doit etre un nombre positif",
    }),
  start_date: z
    .string()
    .min(1, "La date de debut est obligatoire"),
  withdrawal_date: z
    .string()
    .min(1, "La date de fin est obligatoire"),
  weekend_mode: z.enum(["7j7", "lun_sam", "lun_ven"]).default("7j7"),
  contribution_time: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Format HH:MM requis")
    .default("08:00"),
  contribution_day_of_week: z.number().min(1).max(7).optional(),
  contribution_day_of_month: z.number().min(1).max(31).optional(),
  first_contribution_method: z.enum(["moov", "mtn", "celtiis"]).optional(),
}).superRefine((data, ctx) => {
  const freq = data.frequency;
  const amount = Number(data.contribution_amount);

  // Validate amount range based on frequency
  if (freq && !isNaN(amount)) {
    const rules = AMOUNT_RULES[freq];
    if (amount < rules.min || amount > rules.max) {
      const freqLabel = freq === "daily" ? "quotidienne" : freq === "weekly" ? "hebdomadaire" : "mensuelle";
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Pour une cotisation ${freqLabel}, le montant doit etre entre ${rules.min.toLocaleString("fr-FR")} et ${rules.max.toLocaleString("fr-FR")} FCFA`,
        path: ["contribution_amount"],
      });
    }
  }

  // Weekly requires day of week
  if (freq === "weekly" && !data.contribution_day_of_week) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Le jour de la semaine est requis pour une cotisation hebdomadaire",
      path: ["contribution_day_of_week"],
    });
  }

  // Monthly requires day of month
  if (freq === "monthly" && !data.contribution_day_of_month) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Le jour du mois est requis pour une cotisation mensuelle",
      path: ["contribution_day_of_month"],
    });
  }

  // Validate start_date >= today
  if (data.start_date) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const start = new Date(data.start_date);
    start.setHours(0, 0, 0, 0);

    if (start.getTime() < today.getTime()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "La date de debut ne peut pas etre dans le passe",
        path: ["start_date"],
      });
    }
  }

  // Validate withdrawal_date > start_date and duration range
  if (freq && data.start_date && data.withdrawal_date) {
    const start = new Date(data.start_date);
    start.setHours(0, 0, 0, 0);
    const end = new Date(data.withdrawal_date);
    end.setHours(0, 0, 0, 0);

    if (end.getTime() <= start.getTime()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "La date de fin doit etre apres la date de debut",
        path: ["withdrawal_date"],
      });
      return;
    }

    const diffDays = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
    const rules = DURATION_RULES[freq];

    let durationValue: number;
    switch (rules.unit) {
      case "jours":
        durationValue = diffDays;
        break;
      case "semaines":
        durationValue = Math.floor(diffDays / 7);
        break;
      case "mois":
        durationValue = (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth());
        break;
      default:
        durationValue = diffDays;
    }

    if (durationValue < rules.min) {
      const freqLabel = freq === "daily" ? "quotidienne" : freq === "weekly" ? "hebdomadaire" : "mensuelle";
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Pour une cotisation ${freqLabel}, la duree minimum est de ${rules.min} ${rules.unit}`,
        path: ["withdrawal_date"],
      });
    }

    if (durationValue > rules.max) {
      const freqLabel = freq === "daily" ? "quotidienne" : freq === "weekly" ? "hebdomadaire" : "mensuelle";
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Pour une cotisation ${freqLabel}, la duree maximum est de ${rules.max} ${rules.unit}`,
        path: ["withdrawal_date"],
      });
    }
  }
});

export type CreateCotisationFormData = z.infer<typeof createCotisationSchema>;
