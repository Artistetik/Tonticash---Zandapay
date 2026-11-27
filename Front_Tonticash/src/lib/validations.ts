import { z } from "zod";

// Login validation

// Liste des indicatifs pays d'Afrique Centrale et de l'Ouest
// Liste exhaustive des indicatifs pays d'Afrique
const africanCountryCodes = [
  // West Africa
  '229', '226', '225', '221', '223', '227', '228', '234', '233', '231', '232', '220', '224', '245', '238',
  // Central Africa
  '237', '241', '242', '243', '235', '236', '240', '239',
  // North Africa
  '212', '213', '216', '218', '20',
  // East Africa
  '254', '255', '256', '250', '257', '251', '252', '253', '291', '211', '249', '248', '230', '269', '261',
  // Southern Africa
  '27', '263', '264', '267', '266', '268', '265', '260', '258', '244'
];

// Création du pattern regex dynamique
// Pattern regex plus souple pour les numéros internationaux africains
export const countryCodesPattern = africanCountryCodes.join('|');
export const phoneRegex = new RegExp(
  `^\\+(${countryCodesPattern})[0-9]{7,12}$`
);

// Schéma de validation du téléphone réutilisable
export const phoneValidation = z
  .string()
  .min(1, "Le numéro de téléphone est requis")
  .refine((val) => {
    const cleaned = val.replace(/\s+/g, "");
    return cleaned.startsWith('+') && cleaned.length >= 10 && cleaned.length <= 15;
  }, {
    message: "Format invalide. Utilisez l'indicatif (ex: +229...)",
  });

// Login validation
export const loginSchema = z.object({
  phone: z.string().min(1, "L'identifiant est requis"), // phone or email
  password: z
    .string()
    .min(1, "Le mot de passe est requis")
    .min(6, "Le mot de passe doit contenir au moins 6 caractères"),
});

export type LoginFormData = z.infer<typeof loginSchema>;

// Step-based validation schemas for multi-step registration
export const registerStep1Schema = z.object({
  civility: z.enum(['m', 'mme', '']).optional(),
  firstname: z
    .string()
    .min(1, "Le prénom est requis")
    .min(2, "Le prénom doit contenir au moins 2 caractères"),
  lastname: z
    .string()
    .min(1, "Le nom est requis")
    .min(2, "Le nom doit contenir au moins 2 caractères"),
  dateOfBirth: z
    .string()
    .min(1, "La date de naissance est requise")
    .refine((val) => {
      const birthDate = new Date(val);
      const today = new Date();
      let age = today.getFullYear() - birthDate.getFullYear();
      const monthDiff = today.getMonth() - birthDate.getMonth();
      if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
        age--;
      }
      return age >= 18;
    }, "Vous devez avoir au moins 18 ans"),
  email: z
    .string()
    .min(1, "L'email est requis")
    .email("Format d'email invalide"),
});

export const registerStep2Schema = z.object({
  password: z
    .string()
    .min(1, "Le mot de passe est requis")
    .min(6, "Le mot de passe doit contenir au moins 6 caractères")
    .regex(/[A-Z]/, "Le mot de passe doit contenir au moins une majuscule")
    .regex(/[0-9]/, "Le mot de passe doit contenir au moins un chiffre"),
  confirmPassword: z.string().min(1, "La confirmation est requise"),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Les mots de passe ne correspondent pas",
  path: ["confirmPassword"],
});

export const registerStep3Schema = z.object({
  country: z.string().min(1, "Le pays est requis"),
  phone: z
    .string()
    .min(1, "Le numéro de téléphone est requis")
    .refine((val) => {
      const cleaned = val.replace(/\s+/g, "");
      // Accepte tout numéro africain E.164 (+ suivi de 7 à 14 chiffres)
      return /^\+[0-9]{7,14}$/.test(cleaned);
    }, "Format invalide. Exemple : +229 XX XX XX XX"),
});

// Schéma global pour la soumission finale (regroupe tout)
export const registerSchema = z.object({
  civility: z.enum(['m', 'mme', '']).optional(),
  firstname: z.string().min(1),
  lastname: z.string().min(1),
  dateOfBirth: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(6),
  confirmPassword: z.string().min(6),
  country: z.string().min(1),
  phone: z.string().min(8),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Les mots de passe ne correspondent pas",
  path: ["confirmPassword"],
});

export type RegisterFormData = z.infer<typeof registerSchema>;

// OTP validation
export const otpSchema = z.object({
  otp: z
    .string()
    .min(1, "Le code OTP est requis")
    .length(6, "Le code OTP doit contenir 6 chiffres")
    .regex(/^[0-9]+$/, "Le code OTP ne doit contenir que des chiffres"),
});

export type OTPFormData = z.infer<typeof otpSchema>;

// Profile validation
export const profileSchema = z.object({
  name: z
    .string()
    .min(1, "Le nom est requis")
    .min(2, "Le nom doit contenir au moins 2 caractères")
    .max(100, "Le nom ne peut pas dépasser 100 caractères"),
  phone: phoneValidation,
  email: z
    .string()
    .min(1, "L'email est requis")
    .email("Format d'email invalide"),
});

export type ProfileFormData = z.infer<typeof profileSchema>;

// Security (password change) validation
export const securitySchema = z.object({
  currentPassword: z
    .string()
    .min(1, "Le mot de passe actuel est requis"),
  newPassword: z
    .string()
    .min(1, "Le nouveau mot de passe est requis")
    .min(6, "Le mot de passe doit contenir au moins 6 caractères")
    .regex(/[A-Z]/, "Le mot de passe doit contenir au moins une majuscule")
    .regex(/[0-9]/, "Le mot de passe doit contenir au moins un chiffre"),
  confirmPassword: z.string().min(1, "La confirmation est requise"),
}).refine((data) => data.newPassword === data.confirmPassword, {
  message: "Les mots de passe ne correspondent pas",
  path: ["confirmPassword"],
});

export type SecurityFormData = z.infer<typeof securitySchema>;

// Create Plan validation with new logic
export const createPlanSchema = z.object({
  name: z
    .string()
    .min(1, "Le nom du plan est requis")
    .min(3, "Le nom doit contenir au moins 3 caractères")
    .max(100, "Le nom ne peut pas dépasser 100 caractères"),
  objective: z
    .string()
    .max(500, "L'objectif ne peut pas dépasser 500 caractères")
    .optional(),
  depositAmount: z
    .string()
    .min(1, "Le montant de cotisation est requis")
    .refine((val) => !isNaN(Number(val)) && Number(val) > 0, {
      message: "Le montant doit être un nombre positif",
    }),
  frequency: z.union([
    z.enum(["daily", "weekly", "monthly"]),
    z.literal("")
  ]).refine((val) => val !== "", {
    message: "La fréquence est requise",
  }),
  contribution_time: z.string().regex(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, {
    message: "Format d'heure invalide (HH:MM)"
  }).default("08:00"),
  contribution_day_of_week: z.number().min(1).max(7).optional(),
  contribution_day_of_month: z.number().min(1).max(31).optional(),
  alert_tolerance_minutes: z.number().min(5).max(120).default(15),
  duration_type: z.enum(["short", "standard"]).default("standard"),
  minimum_contributions_required: z.number().default(30),
  withdrawalDate: z
    .string()
    .min(1, "La date de retrait est requise")
    .refine((val) => {
      const date = new Date(val);
      const now = new Date();
      now.setHours(0, 0, 0, 0);
      date.setHours(0, 0, 0, 0);

      const sevenDaysFromNow = new Date(now);
      sevenDaysFromNow.setDate(sevenDaysFromNow.getDate() + 7);

      return date >= sevenDaysFromNow;
    }, {
      message: "La date de retrait doit être au minimum 7 jours après aujourd'hui.",
    }),
  includeSaturdays: z.boolean().default(true),
  includeSundays: z.boolean().default(true),
});

export type CreatePlanFormData = z.infer<typeof createPlanSchema>;

// Group member phone validation
export const memberPhoneSchema = z.object({
  phone: phoneValidation,
});

export type MemberPhoneFormData = z.infer<typeof memberPhoneSchema>;

// Deposit validation
export const depositSchema = z.object({
  planId: z.string().min(1, "Sélectionnez un plan"),
  amount: z
    .string()
    .min(1, "Le montant est requis")
    .refine((val) => !isNaN(Number(val)) && Number(val) > 0, {
      message: "Le montant doit être un nombre positif",
    }),
});

export type DepositFormData = z.infer<typeof depositSchema>;
