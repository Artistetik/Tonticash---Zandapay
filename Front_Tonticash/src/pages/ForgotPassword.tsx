import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Mail, ArrowLeft, Eye, EyeOff, CheckCircle, CheckCircle2, X } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";

/* ─── Schémas de validation ─────────────────────────────────────────────── */

const emailSchema = z.object({
    email: z.string().email({ message: "Adresse email invalide" }),
});

const passwordSchema = z.object({
    password: z.string()
        .min(8, { message: "Minimum 8 caractères" })
        .regex(/[A-Z]/, { message: "Au moins une majuscule requise" })
        .regex(/[0-9]/, { message: "Au moins un chiffre requis" }),
    password_confirmation: z.string(),
}).refine(d => d.password === d.password_confirmation, {
    message: "Les mots de passe ne correspondent pas",
    path: ["password_confirmation"],
});

type EmailFormData    = z.infer<typeof emailSchema>;
type PasswordFormData = z.infer<typeof passwordSchema>;
type Step = "email" | "otp" | "password" | "done";

/* ─── Fond commun ────────────────────────────────────────────────────────── */

const BG = (
    <div
        className="absolute inset-0 opacity-5 pointer-events-none"
        style={{ backgroundImage: `url('/pattern.jpg')`, backgroundSize: "400px", backgroundRepeat: "repeat" }}
    />
);

/* ═══════════════════════════════════════════════════════════════════════════ */

const ForgotPassword = () => {
    const navigate = useNavigate();

    useEffect(() => {
        document.title = "Mot de passe oublié — Zandapay";
    }, []);

    const [step, setStep]                   = useState<Step>("email");
    const [submittedEmail, setSubmittedEmail] = useState("");
    const [otpValue, setOtpValue]           = useState("");       // saisi dans step "otp"
    const [confirmedOtp, setConfirmedOtp]   = useState("");       // transmis au step "password"
    const [isLoading, setIsLoading]         = useState(false);
    const [resendCooldown, setResendCooldown] = useState(0);
    const [showPassword, setShowPassword]   = useState(false);
    const [showConfirm, setShowConfirm]     = useState(false);
    const [otpError, setOtpError]           = useState("");

    /* ── Formulaire email ── */
    const emailForm = useForm<EmailFormData>({
        resolver: zodResolver(emailSchema),
        defaultValues: { email: "" },
    });

    /* ── Formulaire nouveau mot de passe ── */
    const passwordForm = useForm<PasswordFormData>({
        resolver: zodResolver(passwordSchema),
        defaultValues: { password: "", password_confirmation: "" },
    });

    const watchPassword        = passwordForm.watch("password") ?? "";
    const watchConfirmPassword = passwordForm.watch("password_confirmation") ?? "";

    const getPasswordStrength = (pwd: string) => {
        if (!pwd) return { score: 0, label: "", color: "", textColor: "" };
        let score = 0;
        if (pwd.length >= 6)             score++;
        if (pwd.length >= 10)            score++;
        if (/[A-Z]/.test(pwd))          score++;
        if (/[0-9]/.test(pwd))          score++;
        if (/[^A-Za-z0-9]/.test(pwd))   score++;
        if (score <= 2) return { score, label: "Faible",  color: "bg-red-500",     textColor: "text-red-500" };
        if (score <= 3) return { score, label: "Moyen",   color: "bg-amber-500",   textColor: "text-amber-500" };
        return              { score, label: "Fort",    color: "bg-emerald-500", textColor: "text-emerald-500" };
    };
    const passwordStrength = getPasswordStrength(watchPassword);

    /* ── Envoi email ── */
    const onEmailSubmit = async (data: EmailFormData) => {
        setIsLoading(true);
        try {
            await api.post("/auth/forgot-password", data);
            setSubmittedEmail(data.email);
            setOtpValue("");
            setOtpError("");
            setStep("otp");
            toast.success("Code envoyé ! Vérifiez votre boîte mail.");
        } catch (error: any) {
            toast.error(error.response?.data?.message || "Une erreur est survenue.");
        } finally {
            setIsLoading(false);
        }
    };

    /* ── Renvoi du code ── */
    const handleResend = async () => {
        if (resendCooldown > 0) return;
        setIsLoading(true);
        try {
            await api.post("/auth/forgot-password", { email: submittedEmail });
            toast.success("Code renvoyé !");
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

    /* ── Validation du code OTP (client-side format, puis passage étape 3) ── */
    const handleOtpNext = () => {
        const clean = otpValue.replace(/\D/g, "");
        if (clean.length !== 6) {
            setOtpError("Le code doit comporter exactement 6 chiffres.");
            return;
        }
        setOtpError("");
        setConfirmedOtp(clean);
        passwordForm.reset({ password: "", password_confirmation: "" });
        setStep("password");
    };

    /* ── Soumission finale (OTP + nouveau mdp → backend) ── */
    const onPasswordSubmit = async (data: PasswordFormData) => {
        setIsLoading(true);
        try {
            await api.post("/auth/reset-password", {
                email:                 submittedEmail,
                otp_code:              confirmedOtp,
                password:              data.password,
                password_confirmation: data.password_confirmation,
            });
            setStep("done");
            toast.success("Mot de passe modifié avec succès !");
        } catch (error: any) {
            const msg = error.response?.data?.message || "Code invalide ou expiré.";
            toast.error(msg);
            // Si le code est mauvais on renvoie l'utilisateur saisir un nouveau code
            setOtpError("Code invalide ou expiré. Vérifiez votre email ou renvoyez un nouveau code.");
            setOtpValue("");
            setStep("otp");
        } finally {
            setIsLoading(false);
        }
    };

    /* ═══════════════════════════════════════════════════════════════════════
       RENDU — étape "done"
    ═══════════════════════════════════════════════════════════════════════ */
    if (step === "done") {
        return (
            <div className="min-h-screen flex items-center justify-center relative overflow-hidden bg-slate-50 dark:bg-background">
                {BG}
                <div className="w-full max-w-md relative z-10 p-4">
                    <Card className="shadow-2xl border-white/20 dark:border-border bg-white/95 dark:bg-card backdrop-blur-md overflow-hidden">
                        <CardContent className="pt-10 pb-8 px-8 space-y-6 text-center">
                            <div className="mx-auto w-20 h-20 bg-emerald-50 dark:bg-emerald-900/30 rounded-full flex items-center justify-center border-2 border-emerald-100 dark:border-emerald-800">
                                <CheckCircle className="w-9 h-9 text-emerald-600 dark:text-emerald-400" />
                            </div>
                            <div className="space-y-2">
                                <h2 className="text-2xl font-bold text-gray-900 dark:text-foreground">Mot de passe modifié !</h2>
                                <p className="text-muted-foreground text-sm">
                                    Vous pouvez maintenant vous connecter avec votre nouveau mot de passe.
                                </p>
                            </div>
                            <Button
                                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white h-11 text-base font-semibold"
                                onClick={() => navigate("/login")}
                            >
                                Se connecter
                            </Button>
                        </CardContent>
                    </Card>
                </div>
            </div>
        );
    }

    /* ═══════════════════════════════════════════════════════════════════════
       RENDU — étape "otp"  (ancienne interface "Vérifiez votre e-mail"
                             + champ de saisie du code)
    ═══════════════════════════════════════════════════════════════════════ */
    if (step === "otp") {
        return (
            <div className="min-h-screen flex items-center justify-center relative overflow-hidden bg-slate-50 dark:bg-background">
                {BG}
                <div className="w-full max-w-md relative z-10 p-4">
                    <Card className="shadow-2xl border-white/20 dark:border-border bg-white/95 dark:bg-card backdrop-blur-md overflow-hidden">
                        <CardContent className="pt-10 pb-8 px-8 space-y-6">
                            {/* Icône */}
                            <div className="mx-auto w-20 h-20 bg-emerald-50 dark:bg-emerald-900/30 rounded-full flex items-center justify-center border-2 border-emerald-100 dark:border-emerald-800">
                                <Mail className="w-9 h-9 text-emerald-600 dark:text-emerald-400" />
                            </div>

                            {/* Titre & email */}
                            <div className="space-y-2 text-center">
                                <h2 className="text-2xl font-bold text-gray-900 dark:text-foreground">Vérifiez votre e-mail</h2>
                                <p className="text-muted-foreground text-sm">Nous avons envoyé un code à 6 chiffres à</p>
                                <span className="inline-block font-semibold text-gray-900 dark:text-foreground text-sm bg-slate-100 dark:bg-muted rounded-lg py-2 px-4">
                                    {submittedEmail}
                                </span>
                                <p className="text-muted-foreground text-sm pt-1">
                                    Saisissez le code reçu pour continuer.
                                </p>
                            </div>

                            {/* Saisie du code OTP */}
                            <div className="space-y-2">
                                <Label htmlFor="otp_code" className="sr-only">Code de vérification</Label>
                                <Input
                                    id="otp_code"
                                    type="text"
                                    inputMode="numeric"
                                    maxLength={6}
                                    placeholder="_ _ _ _ _ _"
                                    autoComplete="one-time-code"
                                    value={otpValue}
                                    onChange={e => {
                                        setOtpValue(e.target.value.replace(/\D/g, "").slice(0, 6));
                                        setOtpError("");
                                    }}
                                    className={`tracking-[0.6em] text-center font-mono text-xl h-14 bg-transparent dark:bg-muted/50 ${otpError ? "border-destructive" : ""}`}
                                />
                                {otpError && (
                                    <p className="text-xs text-destructive text-center">{otpError}</p>
                                )}
                            </div>

                            {/* Bouton Vérifier */}
                            <Button
                                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white h-11 text-base font-semibold"
                                onClick={handleOtpNext}
                                disabled={otpValue.length < 6 || isLoading}
                            >
                                Vérifier le code
                            </Button>

                            {/* Renvoyer */}
                            <div className="pt-2 border-t border-slate-100 dark:border-border space-y-1 text-center">
                                <p className="text-sm text-muted-foreground">Vous n'avez pas reçu le code ?</p>
                                <button
                                    type="button"
                                    onClick={handleResend}
                                    disabled={isLoading || resendCooldown > 0}
                                    className="text-sm text-emerald-600 dark:text-emerald-400 font-medium hover:underline disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    {resendCooldown > 0 ? `Renvoyer dans ${resendCooldown}s` : "Renvoyer le code"}
                                </button>
                            </div>
                        </CardContent>
                        <CardFooter className="justify-center pb-6 border-t border-slate-100 dark:border-border">
                            <Button
                                variant="ghost"
                                className="text-muted-foreground hover:text-foreground text-sm"
                                onClick={() => setStep("email")}
                            >
                                <ArrowLeft className="w-4 h-4 mr-1" /> Modifier l'adresse e-mail
                            </Button>
                        </CardFooter>
                    </Card>
                </div>
            </div>
        );
    }

    /* ═══════════════════════════════════════════════════════════════════════
       RENDU — étape "password"  (définition du nouveau mot de passe)
    ═══════════════════════════════════════════════════════════════════════ */
    if (step === "password") {
        return (
            <div className="min-h-screen flex items-center justify-center relative overflow-hidden bg-slate-50 dark:bg-background">
                {BG}
                <div className="w-full max-w-md space-y-8 relative z-10 p-4">
                    <div className="text-center space-y-2">
                        <div className="inline-flex items-center justify-center mb-4 transition-transform hover:scale-105 mix-blend-multiply dark:mix-blend-normal">
                            <img src="/Logo.png" alt="Zandapay" className="h-24 w-24 object-contain drop-shadow-lg" />
                        </div>
                        <h1 className="font-display text-4xl font-black text-gray-900 dark:text-foreground" style={{ letterSpacing: "-0.03em" }}>Zandapay</h1>
                        <p className="text-muted-foreground font-medium text-sm">Réinitialisation du mot de passe</p>
                    </div>

                    <Card className="shadow-2xl border-white/20 dark:border-border bg-white/90 dark:bg-card backdrop-blur-md overflow-hidden">
                        <CardHeader>
                            <CardTitle>Nouveau mot de passe</CardTitle>
                            <CardDescription>
                                Choisissez un mot de passe sécurisé pour votre compte
                            </CardDescription>
                        </CardHeader>
                        <form onSubmit={passwordForm.handleSubmit(onPasswordSubmit)}>
                            <CardContent className="space-y-4">

                                {/* Nouveau mot de passe */}
                                <div className="space-y-2">
                                    <Label htmlFor="password">Nouveau mot de passe</Label>
                                    <div className="relative">
                                        <Input
                                            id="password"
                                            type={showPassword ? "text" : "password"}
                                            placeholder="Minimum 8 caractères"
                                            autoComplete="new-password"
                                            {...passwordForm.register("password")}
                                            className={`pr-10 bg-transparent dark:bg-muted/50 ${passwordForm.formState.errors.password ? "border-destructive" : ""}`}
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowPassword(p => !p)}
                                            className="absolute right-3 top-3 text-muted-foreground hover:text-foreground"
                                        >
                                            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                        </button>
                                    </div>
                                    {/* Barre de force */}
                                    {watchPassword && (
                                        <div className="space-y-1.5 pt-0.5">
                                            <div className="flex gap-1">
                                                {[1, 2, 3, 4, 5].map(i => (
                                                    <div key={i} className={`h-1.5 flex-1 rounded-full transition-all duration-300 ${i <= passwordStrength.score ? passwordStrength.color : "bg-muted"}`} />
                                                ))}
                                            </div>
                                            {passwordStrength.label && (
                                                <p className={`text-xs font-medium ${passwordStrength.textColor}`}>{passwordStrength.label}</p>
                                            )}
                                        </div>
                                    )}

                                    {/* Checklist des exigences */}
                                    {watchPassword && (
                                        <div className="space-y-0.5 pt-0.5">
                                            {[
                                                { ok: watchPassword.length >= 8,        label: "Minimum 8 caractères" },
                                                { ok: /[A-Z]/.test(watchPassword),      label: "Au moins une majuscule" },
                                                { ok: /[0-9]/.test(watchPassword),      label: "Au moins un chiffre" },
                                            ].map(({ ok, label }) => (
                                                <p key={label} className={`text-xs flex items-center gap-1.5 ${ok ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"}`}>
                                                    {ok
                                                        ? <CheckCircle2 size={11} />
                                                        : <span className="w-2.5 h-2.5 rounded-full border border-current inline-flex shrink-0" />}
                                                    {label}
                                                </p>
                                            ))}
                                        </div>
                                    )}

                                    {!watchPassword && passwordForm.formState.errors.password && (
                                        <p className="text-xs text-destructive">{passwordForm.formState.errors.password.message}</p>
                                    )}
                                </div>

                                {/* Confirmation */}
                                <div className="space-y-2">
                                    <Label htmlFor="password_confirmation">Confirmer le mot de passe</Label>
                                    <div className="relative">
                                        <Input
                                            id="password_confirmation"
                                            type={showConfirm ? "text" : "password"}
                                            placeholder="Répétez le mot de passe"
                                            autoComplete="new-password"
                                            {...passwordForm.register("password_confirmation")}
                                            className={`pr-10 bg-transparent dark:bg-muted/50 ${
                                                watchConfirmPassword && watchPassword !== watchConfirmPassword ? "border-destructive" : ""
                                            }`}
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowConfirm(p => !p)}
                                            className="absolute right-3 top-3 text-muted-foreground hover:text-foreground"
                                        >
                                            {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                        </button>
                                    </div>
                                    {/* Indicateur de correspondance temps réel */}
                                    {watchConfirmPassword ? (
                                        watchPassword === watchConfirmPassword ? (
                                            <p className="text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                                                <CheckCircle2 size={11} /> Les mots de passe correspondent
                                            </p>
                                        ) : (
                                            <p className="text-xs text-red-500 flex items-center gap-1.5">
                                                <X size={11} /> Les mots de passe ne correspondent pas
                                            </p>
                                        )
                                    ) : (
                                        passwordForm.formState.errors.password_confirmation && (
                                            <p className="text-xs text-destructive">{passwordForm.formState.errors.password_confirmation.message}</p>
                                        )
                                    )}
                                </div>

                            </CardContent>
                            <CardFooter className="flex flex-col gap-3">
                                <Button
                                    type="submit"
                                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white"
                                    disabled={isLoading}
                                >
                                    {isLoading ? "Enregistrement..." : "Réinitialiser le mot de passe"}
                                </Button>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    className="w-full text-muted-foreground hover:text-foreground text-sm"
                                    onClick={() => setStep("otp")}
                                >
                                    <ArrowLeft className="w-4 h-4 mr-1" /> Retour au code
                                </Button>
                            </CardFooter>
                        </form>
                    </Card>
                </div>
            </div>
        );
    }

    /* ═══════════════════════════════════════════════════════════════════════
       RENDU — étape "email"  (formulaire initial, inchangé)
    ═══════════════════════════════════════════════════════════════════════ */
    return (
        <div className="min-h-screen flex items-center justify-center relative overflow-hidden bg-slate-50 dark:bg-background">
            {BG}
            <div className="w-full max-w-md space-y-8 relative z-10 p-4">
                <div className="text-center space-y-2">
                    <div className="inline-flex items-center justify-center mb-4 transition-transform hover:scale-105 mix-blend-multiply dark:mix-blend-normal">
                        <img src="/Logo.png" alt="Zandapay" className="h-24 w-24 object-contain drop-shadow-lg" />
                    </div>
                    <h1 className="font-display text-4xl font-black text-gray-900 dark:text-foreground" style={{ letterSpacing: "-0.03em" }}>Zandapay</h1>
                    <p className="text-muted-foreground font-medium text-sm">Récupération de compte</p>
                </div>

                <Card className="shadow-2xl border-white/20 dark:border-border bg-white/90 dark:bg-card backdrop-blur-md overflow-hidden">
                    <CardHeader>
                        <CardTitle>Mot de passe oublié</CardTitle>
                        <CardDescription>
                            Entrez votre email pour recevoir un code de réinitialisation
                        </CardDescription>
                    </CardHeader>
                    <form onSubmit={emailForm.handleSubmit(onEmailSubmit)}>
                        <CardContent className="space-y-4">
                            <div className="space-y-2">
                                <Label htmlFor="email">Email</Label>
                                <div className="relative">
                                    <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                                    <Input
                                        id="email"
                                        type="email"
                                        placeholder="michel@exemple.com"
                                        {...emailForm.register("email")}
                                        className={`pl-10 bg-transparent dark:bg-muted/50 ${emailForm.formState.errors.email ? "border-destructive" : ""}`}
                                    />
                                </div>
                                {emailForm.formState.errors.email && (
                                    <p className="text-xs text-destructive">{emailForm.formState.errors.email.message}</p>
                                )}
                            </div>
                        </CardContent>
                        <CardFooter className="flex flex-col gap-4">
                            <Button
                                type="submit"
                                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white"
                                disabled={isLoading}
                            >
                                {isLoading ? "Envoi..." : "Envoyer le code"}
                            </Button>
                            <Button asChild variant="ghost" className="w-full hover:bg-emerald-50 dark:hover:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400">
                                <Link to="/login">
                                    <ArrowLeft className="w-4 h-4 mr-2" /> Retour à la connexion
                                </Link>
                            </Button>
                        </CardFooter>
                    </form>
                </Card>
            </div>
        </div>
    );
};

export default ForgotPassword;
