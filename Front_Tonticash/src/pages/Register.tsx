import { useNavigate, Link, useSearchParams } from "react-router-dom";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Phone, Lock, User, Calendar, ArrowRight, ArrowLeft, Mail, ChevronsUpDown, Check, CheckCircle2, XCircle, AlertTriangle } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem } from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  registerSchema,
  RegisterFormData,
  otpSchema,
  OTPFormData,
  registerStep1Schema,
  registerStep2Schema,
  registerStep3Schema
} from "@/lib/validations";
import { useUserStore } from "@/hooks/useUserStore";
import { api } from "@/lib/api";

// Extended list of African countries
const COUNTRIES = [
  { code: "BJ", name: "Bénin", dial: "+229", flag: "🇧🇯" },
  { code: "BF", name: "Burkina Faso", dial: "+226", flag: "🇧🇫" },
  { code: "CM", name: "Cameroun", dial: "+237", flag: "🇨🇲" },
  { code: "CV", name: "Cap-Vert", dial: "+238", flag: "🇨🇻" },
  { code: "CF", name: "Centrafrique", dial: "+236", flag: "🇨🇫" },
  { code: "CG", name: "Congo", dial: "+242", flag: "🇨🇬" },
  { code: "CD", name: "RDC", dial: "+243", flag: "🇨🇩" },
  { code: "CI", name: "Côte d'Ivoire", dial: "+225", flag: "🇨🇮" },
  { code: "GA", name: "Gabon", dial: "+241", flag: "🇬🇦" },
  { code: "GM", name: "Gambie", dial: "+220", flag: "🇬🇲" },
  { code: "GH", name: "Ghana", dial: "+233", flag: "🇬🇭" },
  { code: "GN", name: "Guinée", dial: "+224", flag: "🇬🇳" },
  { code: "GW", name: "Guinée-Bissau", dial: "+245", flag: "🇬🇼" },
  { code: "GQ", name: "Guinée Équatoriale", dial: "+240", flag: "🇬🇶" },
  { code: "LR", name: "Liberia", dial: "+231", flag: "🇱🇷" },
  { code: "ML", name: "Mali", dial: "+223", flag: "🇲🇱" },
  { code: "MR", name: "Mauritanie", dial: "+222", flag: "🇲🇷" },
  { code: "NE", name: "Niger", dial: "+227", flag: "🇳🇪" },
  { code: "NG", name: "Nigeria", dial: "+234", flag: "🇳🇬" },
  { code: "SN", name: "Sénégal", dial: "+221", flag: "🇸🇳" },
  { code: "SL", name: "Sierra Leone", dial: "+232", flag: "🇸🇱" },
  { code: "TD", name: "Tchad", dial: "+235", flag: "🇹🇩" },
  { code: "TG", name: "Togo", dial: "+228", flag: "🇹🇬" },
  { code: "MA", name: "Maroc", dial: "+212", flag: "🇲🇦" },
  { code: "DZ", name: "Algérie", dial: "+213", flag: "🇩🇿" },
  { code: "TN", name: "Tunisie", dial: "+216", flag: "🇹🇳" },
  { code: "KE", name: "Kenya", dial: "+254", flag: "🇰🇪" },
  { code: "RW", name: "Rwanda", dial: "+250", flag: "🇷🇼" },
  { code: "ZA", name: "Afrique du Sud", dial: "+27", flag: "🇿🇦" },
];

const Register = () => {
  useEffect(() => {
    document.title = "Inscription — Zandapay";
  }, []);

  const [step, setStep] = useState(1);
  const [isLoading, setIsLoading] = useState(false);
  const [showOTP, setShowOTP] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [countryOpen, setCountryOpen] = useState(false);
  // Store password temporarily for the final submit
  const [registrationData, setRegistrationData] = useState<RegisterFormData | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);
  const navigate = useNavigate();
  const { updateUser } = useUserStore();
  const [searchParams] = useSearchParams();
  const invitedPhone = searchParams.get("phone");

  const registerForm = useForm<RegisterFormData>({
    mode: "onChange",
    defaultValues: {
      civility: "" as "" | "m" | "mme",
      firstname: "",
      lastname: "",
      email: "",
      dateOfBirth: "",
      password: "",
      confirmPassword: "",
      country: "",
      phone: invitedPhone ? `+${invitedPhone}` : "",
    },
  });

  const { watch, trigger, setValue, getValues, formState: { errors } } = registerForm;
  const selectedCountry = watch("country");
  const watchPassword = watch("password");
  const watchConfirmPassword = watch("confirmPassword");
  const watchDateOfBirth = watch("dateOfBirth");
  const watchCivility = watch("civility");

  /** Calcule l'âge à partir d'une date ISO yyyy-mm-dd */
  const calculateAge = (dob: string): number => {
    const birth = new Date(dob);
    const today = new Date();
    let age = today.getFullYear() - birth.getFullYear();
    const m = today.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
    return age;
  };

  /** Retourne score (0-5) + label + couleur CSS pour la force du mot de passe */
  const getPasswordStrength = (password: string) => {
    if (!password) return { score: 0, label: "", color: "" };
    let score = 0;
    if (password.length >= 6) score++;
    if (password.length >= 10) score++;
    if (/[A-Z]/.test(password)) score++;
    if (/[0-9]/.test(password)) score++;
    if (/[^A-Za-z0-9]/.test(password)) score++;
    if (score <= 2) return { score, label: "Faible", color: "bg-red-500", textColor: "text-red-500" };
    if (score <= 3) return { score, label: "Moyen", color: "bg-amber-500", textColor: "text-amber-500" };
    return { score, label: "Fort", color: "bg-emerald-500", textColor: "text-emerald-500" };
  };
  const passwordStrength = getPasswordStrength(watchPassword);

  // Effect to handle dynamic changes in URL if needed
  useEffect(() => {
    if (invitedPhone) {
      registerForm.setValue("phone", `+${invitedPhone}`);
    }
  }, [invitedPhone, registerForm]);

  // Update phone prefix when country changes
  useEffect(() => {
    const country = COUNTRIES.find(c => c.code === selectedCountry);
    if (country) {
      // Always set the prefix when country changes, preserving existing number if possible or resetting
      // UX Decision based on user request: "automatically puts it in the space"
      const currentPhone = getValues("phone");
      // Si le champ est vide ou ne contient que des espaces, on met le préfixe
      if (!currentPhone.trim()) {
        setValue("phone", country.dial + " ");
      } 
      // Sinon on ne touche à rien pour ne pas frustrer l'utilisateur qui a peut-être déjà saisi son numéro
    }
  }, [selectedCountry, setValue, getValues]);

  const otpForm = useForm<OTPFormData>({
    resolver: zodResolver(otpSchema),
    defaultValues: {
      otp: "",
    },
  });

  const handleNextStep = async () => {
    let currentSchema;
    let fieldsToValidate: any[] = [];
    
    if (step === 1) {
      currentSchema = registerStep1Schema;
      fieldsToValidate = ['firstname', 'lastname', 'email', 'dateOfBirth'];
    } else if (step === 2) {
      currentSchema = registerStep2Schema;
      fieldsToValidate = ['password', 'confirmPassword'];
    }

    if (currentSchema) {
      const stepData = registerForm.getValues();

      const result = currentSchema.safeParse(stepData);

      if (!result.success) {
        
        // Clear previous errors for these fields
        fieldsToValidate.forEach(field => registerForm.clearErrors(field as any));
        
        // Apply Zod errors to the form state manually
        result.error.errors.forEach((error) => {
          const field = error.path[0] as keyof RegisterFormData;
          if (field) {
            registerForm.setError(field, {
              type: "manual",
              message: error.message
            });
          }
        });

        // Find specifically which required field in current step is blocking
        const firstError = result.error.errors[0];
        if (firstError) {
            toast.error(firstError.message || "Veuillez remplir correctement les champs.");
        } else {
            toast.error("Veuillez remplir correctement les champs.");
        }
        return;
      }
      
    }

    setStep(prev => prev + 1);
  };

  const onRegisterSubmit = async () => {
    // Validate final step before submitting
    const stepData = registerForm.getValues();
    const result = registerStep3Schema.safeParse(stepData);
    if (!result.success) {
        result.error.errors.forEach((error) => {
            const field = error.path[0] as keyof RegisterFormData;
            if (field) {
                registerForm.setError(field, { type: "manual", message: error.message });
            }
        });
        toast.error("Veuillez remplir correctement les champs de cette étape.");
        return;
    }

    setIsLoading(true);
    const data = registerForm.getValues();

    try {
      // Composition du numéro international E.164
      // On retire tous les espaces et on s'assure qu'il y a un seul '+' au début
      let fullPhone = data.phone.replace(/\s+/g, "");
      if (!fullPhone.startsWith("+")) {
          fullPhone = "+" + fullPhone;
      }

      // Call backend to register and get OTP
      const response = await api.post('/auth/register', {
        firstname: data.firstname,
        lastname: data.lastname,
        phone: fullPhone,
        email: data.email,
        password: data.password,
        password_confirmation: data.confirmPassword,
        date_of_birth: data.dateOfBirth,
        country: data.country,
        civility: data.civility || null,
      });

      // Save temp data for next step
      setRegistrationData(data);
      setShowOTP(true);

      // In production, OTP is sent via Email.
      toast.success("Code OTP envoyé !");

    } catch (error: any) {
      const status = error.response?.status;
      const errors = error.response?.data?.errors;
      const message = error.response?.data?.message || "";

      if (errors?.phone || errors?.phone_hash) {
        const phoneMsg = errors?.phone?.[0] || errors?.phone_hash?.[0] || 'Ce numéro est déjà associé à un compte actif.';
        registerForm.setError('phone', { type: 'manual', message: phoneMsg });
        toast.error(phoneMsg);
        setStep(3);
      } else if (errors?.email) {
        const emailMsg = errors.email[0];
        registerForm.setError('email', { type: 'manual', message: emailMsg });
        toast.error(emailMsg);
        setStep(1);
      } else if (errors?.password) {
        const pwMsg = errors.password[0];
        registerForm.setError('password', { type: 'manual', message: pwMsg });
        toast.error(pwMsg);
        setStep(2);
      } else if (message.toLowerCase().includes('numéro') || message.toLowerCase().includes('phone')) {
        const phoneMsg = 'Ce numéro de téléphone est déjà associé à un compte actif.';
        registerForm.setError('phone', { type: 'manual', message: phoneMsg });
        toast.error(phoneMsg);
        setStep(3);
      } else if (message.toLowerCase().includes('email')) {
        const emailMsg = 'Cette adresse email est déjà associée à un compte actif.';
        registerForm.setError('email', { type: 'manual', message: emailMsg });
        toast.error(emailMsg);
        setStep(1);
      } else if (status === 429) {
        toast.error("Trop de tentatives. Attendez quelques minutes avant de réessayer.");
      } else if (!error.response) {
        toast.error("Impossible de contacter le serveur. Vérifiez votre connexion internet.");
      } else {
        toast.error(message || "Une erreur s'est produite lors de l'inscription. Vérifiez vos informations et réessayez.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (!registrationData || resendCooldown > 0) return;
    setIsLoading(true);
    try {
      let fullPhone = registrationData.phone.replace(/\s+/g, "");
      if (!fullPhone.startsWith("+")) fullPhone = "+" + fullPhone;
      await api.post('/auth/register', {
        firstname: registrationData.firstname,
        lastname: registrationData.lastname,
        phone: fullPhone,
        email: registrationData.email,
        password: registrationData.password,
        password_confirmation: registrationData.confirmPassword,
        date_of_birth: registrationData.dateOfBirth,
        country: registrationData.country,
        civility: registrationData.civility || null,
      });
      toast.success("Nouveau code envoyé à " + registrationData.email);
      setResendCooldown(60);
      const timer = setInterval(() => {
        setResendCooldown(prev => {
          if (prev <= 1) { clearInterval(timer); return 0; }
          return prev - 1;
        });
      }, 1000);
    } catch {
      toast.error("Impossible de renvoyer le code.");
    } finally {
      setIsLoading(false);
    }
  };

  const onOTPSubmit = async (otpData: OTPFormData) => {
    if (!registrationData) return;
    setIsLoading(true);

    try {
      // Verify OTP with backend
      const response = await api.post('/auth/verify-otp', {
        email: registrationData.email,
        otp_code: otpData.otp
      });

      // Save token and user
      localStorage.setItem('auth_token', response.data.access_token);

      const userData = {
        name: response.data.user.name,
        phone: response.data.user.phone,
        email: response.data.user.email,
        profileImage: response.data.user.profile_image || null
      };

      updateUser(userData);

      toast.success("Inscription réussie !");
      navigate("/");
    } catch (error: any) {
      const status = error.response?.status;
      const message = error.response?.data?.message || "";

      if (status === 422 || message.includes("invalide") || message.includes("expiré")) {
        otpForm.setError('otp', { type: 'manual', message: "Code incorrect ou expiré. Vérifiez le mail et réessayez." });
        toast.error("Code OTP incorrect ou expiré.");
      } else if (!error.response) {
        toast.error("Impossible de contacter le serveur. Vérifiez votre connexion.");
      } else {
        toast.error(message || "Vérification du code échouée. Réessayez ou demandez un nouveau code.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  if (showOTP) {
    return (
      <div className="min-h-screen flex items-center justify-center relative overflow-hidden bg-slate-50 dark:bg-background">
        {/* Background Pattern */}
        <div
          className="absolute inset-0 opacity-5 pointer-events-none"
          style={{
            backgroundImage: `url('/pattern.jpg')`,
            backgroundSize: '400px',
            backgroundRepeat: 'repeat'
          }}
        />

        <div className="w-full max-w-md relative z-10 p-4">
          <Card className="shadow-2xl border-white/20 dark:border-border bg-white/95 dark:bg-card backdrop-blur-md overflow-hidden">
            <CardContent className="pt-10 pb-8 px-8 space-y-6 text-center">
              {/* Icon */}
              <div className="mx-auto w-20 h-20 bg-emerald-50 dark:bg-emerald-900/30 rounded-full flex items-center justify-center border-2 border-emerald-100 dark:border-emerald-800">
                <Mail className="w-9 h-9 text-emerald-600 dark:text-emerald-400" />
              </div>

              {/* Title & Email */}
              <div className="space-y-3">
                <h2 className="text-2xl font-bold text-gray-900 dark:text-foreground">Vérifiez votre e-mail</h2>
                <p className="text-muted-foreground text-sm">
                  Nous avons envoyé un code de vérification à
                </p>
                <span className="inline-block font-semibold text-gray-900 dark:text-foreground text-sm bg-slate-100 dark:bg-muted rounded-lg py-2 px-4">
                  {registrationData?.email}
                </span>
              </div>

              {/* OTP Form */}
              <form onSubmit={otpForm.handleSubmit(onOTPSubmit)} className="space-y-4">
                <div className="space-y-2">
                  <Input
                    id="otp"
                    type="text"
                    placeholder="000000"
                    {...otpForm.register("otp")}
                    className={`text-center text-3xl tracking-[0.5em] font-mono h-14 bg-slate-50 dark:bg-muted/50 border-2 ${otpForm.formState.errors.otp ? "border-destructive" : "border-slate-200 dark:border-border"}`}
                    maxLength={6}
                    aria-invalid={otpForm.formState.errors.otp ? "true" : "false"}
                  />
                  {otpForm.formState.errors.otp && (
                    <p className="text-sm text-destructive text-center" role="alert">
                      {otpForm.formState.errors.otp.message}
                    </p>
                  )}
                </div>
                <Button type="submit" className="w-full bg-emerald-600 hover:bg-emerald-700 text-white h-11 text-base font-semibold" disabled={isLoading}>
                  {isLoading ? "Vérification..." : "Confirmer le code"}
                </Button>
              </form>

              {/* Resend */}
              <div className="pt-2 border-t border-slate-100 dark:border-border space-y-1">
                <p className="text-sm text-muted-foreground">Vous n'avez pas reçu le code ?</p>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={handleResendOtp}
                  disabled={isLoading || resendCooldown > 0}
                  className="text-emerald-600 dark:text-emerald-400 font-medium hover:text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 h-auto py-1 px-3"
                >
                  {resendCooldown > 0 ? `Renvoyer dans ${resendCooldown}s` : "Renvoyer l'e-mail"}
                </Button>
              </div>
            </CardContent>
            <CardFooter className="justify-center pb-6 border-t border-slate-100 dark:border-border">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setShowOTP(false)}
                className="text-muted-foreground hover:text-foreground text-sm"
              >
                <ArrowLeft className="w-4 h-4 mr-1" /> Modifier l'adresse e-mail
              </Button>
            </CardFooter>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center relative overflow-hidden bg-background">
      {/* Background Pattern */}
      <div
        className="absolute inset-0 opacity-5 pointer-events-none"
        style={{
          backgroundImage: `url('/pattern.jpg')`,
          backgroundSize: '400px',
          backgroundRepeat: 'repeat'
        }}
      />

      <div className="w-full max-w-md space-y-8 relative z-10 p-4">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center mb-4 transition-transform hover:scale-105 mix-blend-multiply dark:mix-blend-normal">
            <img src="/Logo.png" alt="Zandapay" className="h-32 w-32 object-contain drop-shadow-lg" />
          </div>
          <h1 className="font-display text-4xl font-black text-foreground" style={{ letterSpacing: '-0.03em' }}>Zandapay</h1>
          <p className="text-muted-foreground font-medium text-sm">Rejoignez-nous dès aujourd'hui</p>
        </div>

        <Card className="shadow-2xl border-border bg-card/90 backdrop-blur-md overflow-hidden">
          <CardHeader>
            <div className="flex justify-between items-center mb-4">
              <div className={`h-2 flex-1 rounded-full mr-2 transition-all duration-300 ${step >= 1 ? 'bg-emerald-600' : 'bg-gray-200'}`}></div>
              <div className={`h-2 flex-1 rounded-full mr-2 transition-all duration-300 ${step >= 2 ? 'bg-emerald-600' : 'bg-gray-200'}`}></div>
              <div className={`h-2 flex-1 rounded-full transition-all duration-300 ${step >= 3 ? 'bg-emerald-600' : 'bg-gray-200'}`}></div>
            </div>
            <CardTitle>
              {step === 1 ? <span key="title-1">Informations personnelles</span> : step === 2 ? <span key="title-2">Sécurité du compte</span> : <span key="title-3">Vérification du numéro</span>}
            </CardTitle>
            <CardDescription>
              {step === 1 ? <span key="desc-1">Entrez vos informations légales</span> : step === 2 ? <span key="desc-2">Sécurisez votre compte avec un mot de passe</span> : <span key="desc-3">Nous allons vérifier votre numéro</span>}
            </CardDescription>
          </CardHeader>

          <div className="space-y-4">
            <CardContent className="space-y-4">

              {/* Step 1: Personal Info */}
              {step === 1 && (
                <div key="step-1" className="space-y-4">

                  {/* Civilité */}
                  <div className="space-y-2">
                    <Label>Civilité <span className="text-muted-foreground text-xs">(optionnel)</span></Label>
                    <div className="flex gap-3">
                      {(['m', 'mme'] as const).map((val) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setValue("civility", watchCivility === val ? "" : val)}
                          className={`flex-1 py-2.5 rounded-lg border-2 font-semibold text-sm transition-all ${
                            watchCivility === val
                              ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400"
                              : "border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-600"
                          }`}
                        >
                          {val === 'm' ? 'M.' : 'Mme'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="firstname">Prénom</Label>
                      <div className="relative">
                        <User className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                        <Input
                          id="firstname"
                          placeholder="Jean"
                          {...registerForm.register("firstname")}
                          className={`pl-10 bg-transparent ${errors.firstname ? "border-destructive" : ""}`}
                        />
                      </div>
                      {errors.firstname && <p className="text-xs text-destructive">{errors.firstname.message}</p>}
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="lastname">Nom</Label>
                      <div className="relative">
                        <User className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                        <Input
                          id="lastname"
                          placeholder="Dupont"
                          {...registerForm.register("lastname")}
                          className={`pl-10 bg-transparent ${errors.lastname ? "border-destructive" : ""}`}
                        />
                      </div>
                      {errors.lastname && <p className="text-xs text-destructive">{errors.lastname.message}</p>}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="email">Email</Label>
                    <div className="relative">
                      <User className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="email"
                        type="email"
                        placeholder="jean.dupont@example.com"
                        {...registerForm.register("email")}
                        className={`pl-10 bg-transparent ${errors.email ? "border-destructive" : ""}`}
                      />
                    </div>
                    {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="dateOfBirth">Date de naissance</Label>
                    <div className="relative">
                      <Calendar className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="dateOfBirth"
                        type="date"
                        {...registerForm.register("dateOfBirth")}
                        className={`pl-10 bg-transparent ${errors.dateOfBirth ? "border-destructive" : ""}`}
                      />
                    </div>
                    {errors.dateOfBirth && <p className="text-xs text-destructive">{errors.dateOfBirth.message}</p>}
                    {watchDateOfBirth && !errors.dateOfBirth && (() => {
                      const age = calculateAge(watchDateOfBirth);
                      return age >= 18
                        ? <p className="text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-1"><CheckCircle2 size={12} /> {age} ans — éligible</p>
                        : <p className="text-xs text-red-500 flex items-center gap-1"><XCircle size={12} /> {age >= 0 ? `${age} ans — ` : ""}Vous devez avoir au moins 18 ans</p>;
                    })()}
                  </div>
                </div>
              )}

              {/* Step 2: Security */}
              {step === 2 && (
                <div key="step-2" className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="password">Mot de passe</Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="password"
                        type="password"
                        placeholder="••••••••"
                        {...registerForm.register("password")}
                        className={`pl-10 bg-transparent ${errors.password ? "border-destructive" : ""}`}
                      />
                    </div>
                    {errors.password && <p className="text-xs text-destructive">{errors.password.message}</p>}
                    {/* Barre de force du mot de passe */}
                    {watchPassword && (
                      <div className="space-y-1.5 pt-0.5">
                        <div className="flex gap-1">
                          {[1, 2, 3, 4, 5].map(i => (
                            <div
                              key={i}
                              className={`h-1.5 flex-1 rounded-full transition-all duration-300 ${i <= passwordStrength.score ? passwordStrength.color : "bg-muted"}`}
                            />
                          ))}
                        </div>
                        {passwordStrength.label && (
                          <p className={`text-xs font-medium ${passwordStrength.textColor}`}>{passwordStrength.label}</p>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="confirmPassword">Confirmer le mot de passe</Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="confirmPassword"
                        type="password"
                        placeholder="••••••••"
                        {...registerForm.register("confirmPassword")}
                        className={`pl-10 bg-transparent ${errors.confirmPassword ? "border-destructive" : ""}`}
                      />
                    </div>
                    {/* Indicateur de correspondance temps réel */}
                    {watchConfirmPassword ? (
                      watchPassword === watchConfirmPassword ? (
                        <p className="text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                          <CheckCircle2 size={12} /> Les mots de passe correspondent
                        </p>
                      ) : (
                        <p className="text-xs text-red-500 flex items-center gap-1.5">
                          <XCircle size={12} /> Les mots de passe ne correspondent pas
                        </p>
                      )
                    ) : (
                      errors.confirmPassword && <p className="text-xs text-destructive">{errors.confirmPassword.message}</p>
                    )}
                  </div>
                </div>
              )}

              {/* Step 3: Phone & Country */}
              {step === 3 && (
                <div key="step-3" className="space-y-4">
                  <div className="space-y-2">
                    <Label>Pays</Label>
                    <Popover open={countryOpen} onOpenChange={setCountryOpen}>
                      <PopoverTrigger asChild>
                        <Button
                          variant="outline"
                          role="combobox"
                          aria-expanded={countryOpen}
                          className={cn(
                            "w-full justify-between h-10 font-normal bg-transparent",
                            errors.country ? "border-destructive" : "border-input",
                            !selectedCountry && "text-muted-foreground"
                          )}
                        >
                          {selectedCountry ? (
                            <span className="flex items-center gap-2">
                              <img
                                src={`https://flagcdn.com/w20/${selectedCountry.toLowerCase()}.png`}
                                alt=""
                                className="w-5 h-3.5 object-cover rounded-sm"
                              />
                              {COUNTRIES.find(c => c.code === selectedCountry)?.name}{" "}
                              ({COUNTRIES.find(c => c.code === selectedCountry)?.dial})
                            </span>
                          ) : (
                            "Sélectionnez votre pays"
                          )}
                          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                        <Command>
                          <CommandInput placeholder="Rechercher un pays..." />
                          <CommandEmpty>Aucun pays trouvé.</CommandEmpty>
                          <CommandGroup className="max-h-60 overflow-y-auto">
                            {COUNTRIES.map((country) => (
                              <CommandItem
                                key={country.code}
                                value={`${country.name} ${country.dial}`}
                                onSelect={() => {
                                  registerForm.setValue("country", country.code, { shouldValidate: true });
                                  setCountryOpen(false);
                                }}
                              >
                                <img
                                  src={`https://flagcdn.com/w20/${country.code.toLowerCase()}.png`}
                                  alt=""
                                  className="w-5 h-3.5 object-cover rounded-sm mr-2 flex-shrink-0"
                                />
                                {country.name} ({country.dial})
                                <Check className={cn("ml-auto h-4 w-4", selectedCountry === country.code ? "opacity-100" : "opacity-0")} />
                              </CommandItem>
                            ))}
                          </CommandGroup>
                        </Command>
                      </PopoverContent>
                    </Popover>
                    {errors.country && <p className="text-xs text-destructive">{errors.country.message}</p>}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="phone">Numéro de téléphone</Label>
                    <div className="relative">
                      <Phone className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="phone"
                        type="tel"
                        placeholder="+229 XX XX XX XX"
                        {...registerForm.register("phone")}
                        className={`pl-10 bg-transparent ${errors.phone ? "border-destructive" : ""}`}
                      />
                    </div>
                    {errors.phone && <p className="text-xs text-destructive">{errors.phone.message}</p>}
                  </div>
                </div>
              )}

            </CardContent>
            <CardFooter className="flex flex-col gap-4">
              <div className="flex gap-4 w-full">
                {step > 1 && (
                  <Button
                    type="button"
                    variant="outline"
                    className="flex-1 border-emerald-600/20 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400"
                    onClick={() => setStep(prev => prev - 1)}
                  >
                    <ArrowLeft className="w-4 h-4 mr-2" /> <span key="btn-back">Retour</span>
                  </Button>
                )}

                {step < 3 ? (
                  <Button
                    type="button"
                    className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                    onClick={handleNextStep}
                  >
                    <span key="btn-next">Suivant</span> <ArrowRight className="w-4 h-4 ml-2" />
                  </Button>
                ) : (
                  <Button
                    type="button"
                    className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                    disabled={isLoading}
                    onClick={() => {
                      const result = registerStep3Schema.safeParse(registerForm.getValues());
                      if (!result.success) {
                        result.error.errors.forEach((e) => {
                          const field = e.path[0] as keyof RegisterFormData;
                          if (field) registerForm.setError(field, { type: "manual", message: e.message });
                        });
                        toast.error("Veuillez remplir correctement les champs.");
                        return;
                      }
                      setShowConfirmModal(true);
                    }}
                  >
                    <span key="btn-submit">S'inscrire</span>
                  </Button>
                )}
              </div>

              <p className="text-sm text-center text-muted-foreground">
                Vous avez déjà un compte ?{" "}
                <Link to="/login" className="text-emerald-600 hover:underline font-medium">
                  Se connecter
                </Link>
              </p>
            </CardFooter>
          </div>
        </Card>
      </div>

      {/* Modal de confirmation KYC */}
      <Dialog open={showConfirmModal} onOpenChange={setShowConfirmModal}>
        <DialogContent className="max-w-lg w-full">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              Vérifiez vos informations
            </DialogTitle>
            <DialogDescription asChild>
              <div className="space-y-3 pt-2 text-sm text-slate-700 dark:text-slate-300">
                <p>
                  Pour finaliser votre inscription, les informations suivantes doivent correspondre{" "}
                  <strong>exactement</strong> à votre <strong>carte nationale d'identité</strong> :
                </p>
                <ul className="space-y-2 pl-1">
                  {["Nom et prénom", "Date de naissance", "Adresse email"].map((item) => (
                    <li key={item} className="flex items-center gap-2.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                      {item}
                    </li>
                  ))}
                </ul>
                <p>
                  Votre <strong>numéro de téléphone</strong> doit être le numéro enregistré à votre nom
                  lors de l'achat de votre carte SIM.
                </p>
                <div className="rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-3.5 text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
                  Toute incohérence peut bloquer votre vérification d'identité (KYC) et retarder
                  l'accès à vos fonds.
                </div>
              </div>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:gap-3 pt-2">
            <Button
              variant="outline"
              className="flex-1 h-11"
              onClick={() => setShowConfirmModal(false)}
            >
              Modifier mes informations
            </Button>
            <Button
              className="flex-1 h-11 bg-emerald-600 hover:bg-emerald-700 text-white"
              disabled={isLoading}
              onClick={() => { setShowConfirmModal(false); onRegisterSubmit(); }}
            >
              {isLoading ? "Inscription..." : "Tout est correct, s'inscrire"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </div>
  );
};

export default Register;
