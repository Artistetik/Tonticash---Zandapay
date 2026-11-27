import { useState, useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Coins, Lock, ArrowLeft, Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";

const resetPasswordSchema = z.object({
    password: z.string().min(6, "Le mot de passe doit contenir au moins 6 caractères"),
    confirmPassword: z.string(),
}).refine((data) => data.password === data.confirmPassword, {
    message: "Les mots de passe ne correspondent pas",
    path: ["confirmPassword"],
});

type ResetPasswordFormData = z.infer<typeof resetPasswordSchema>;

const ResetPassword = () => {
    useEffect(() => {
        document.title = "Réinitialisation — Zandapay";
    }, []);

    const [isLoading, setIsLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();

    const token = searchParams.get("token");
    const email = searchParams.get("email");

    const form = useForm<ResetPasswordFormData>({
        resolver: zodResolver(resetPasswordSchema),
        defaultValues: {
            password: "",
            confirmPassword: "",
        },
    });

    const onSubmit = async (data: ResetPasswordFormData) => {
        if (!token || !email) {
            toast.error("Lien invalide ou expiré.");
            return;
        }

        setIsLoading(true);
        try {
            await api.post('/auth/reset-password', {
                token,
                email,
                password: data.password,
                password_confirmation: data.confirmPassword
            });

            toast.success("Mot de passe réinitialisé avec succès !");
            navigate("/login");
        } catch (error: any) {
            const message = error.response?.data?.message || "Une erreur est survenue.";
            // Handle Laravel validation errors specifically if needed
            if (error.response?.data?.errors?.email) {
                toast.error(error.response.data.errors.email[0]);
            } else {
                toast.error(message);
            }
        } finally {
            setIsLoading(false);
        }
    };

    if (!token || !email) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
                <Card className="w-full max-w-md text-center p-6">
                    <CardContent className="space-y-4">
                        <p className="text-destructive font-medium">Lien de réinitialisation invalide ou manquant.</p>
                        <Button asChild variant="outline">
                            <Link to="/login">Retour à la connexion</Link>
                        </Button>
                    </CardContent>
                </Card>
            </div>
        )
    }

    return (
        <div className="min-h-screen flex items-center justify-center relative overflow-hidden bg-slate-50">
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
                    <div className="inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-600 mb-4 shadow-lg shadow-emerald-200">
                        <Coins className="h-10 w-10 text-white" />
                    </div>
                    <h1 className="font-display text-4xl font-bold text-gray-900">Zandapay</h1>
                    <p className="text-muted-foreground font-medium">Nouveau mot de passe</p>
                </div>

                <Card className="shadow-2xl border-white/20 bg-white/90 backdrop-blur-md overflow-hidden">
                    <CardHeader>
                        <CardTitle>Réinitialisation</CardTitle>
                        <CardDescription>
                            Choisissez un mot de passe sécurisé pour le compte {email}
                        </CardDescription>
                    </CardHeader>
                    <form onSubmit={form.handleSubmit(onSubmit)}>
                        <CardContent className="space-y-4">
                            <div className="space-y-2">
                                <Label htmlFor="password">Nouveau mot de passe</Label>
                                <div className="relative">
                                    <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                                    <Input
                                        id="password"
                                        type={showPassword ? "text" : "password"}
                                        placeholder="••••••••"
                                        {...form.register("password")}
                                        className={`pl-10 pr-10 bg-transparent ${form.formState.errors.password ? "border-destructive" : ""}`}
                                    />
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                                        onClick={() => setShowPassword(!showPassword)}
                                    >
                                        {showPassword ? (
                                            <EyeOff className="h-4 w-4 text-muted-foreground" />
                                        ) : (
                                            <Eye className="h-4 w-4 text-muted-foreground" />
                                        )}
                                    </Button>
                                </div>
                                {form.formState.errors.password && (
                                    <p className="text-xs text-destructive">
                                        {form.formState.errors.password.message}
                                    </p>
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
                                        {...form.register("confirmPassword")}
                                        className={`pl-10 bg-transparent ${form.formState.errors.confirmPassword ? "border-destructive" : ""}`}
                                    />
                                </div>
                                {form.formState.errors.confirmPassword && (
                                    <p className="text-xs text-destructive">
                                        {form.formState.errors.confirmPassword.message}
                                    </p>
                                )}
                            </div>
                        </CardContent>
                        <CardFooter className="flex flex-col gap-4">
                            <Button type="submit" className="w-full bg-emerald-600 hover:bg-emerald-700 text-white" disabled={isLoading}>
                                {isLoading ? "Enregistrement..." : "Changer le mot de passe"}
                            </Button>
                            <Button asChild variant="ghost" className="w-full hover:bg-emerald-50 dark:hover:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400">
                                <Link to="/login">
                                    <ArrowLeft className="w-4 h-4 mr-2" /> Annuler
                                </Link>
                            </Button>
                        </CardFooter>
                    </form>
                </Card>
            </div>
        </div>
    );
};

export default ResetPassword;
