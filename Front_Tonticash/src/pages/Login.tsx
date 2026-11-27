import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Coins, Phone, Lock, Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { loginSchema, LoginFormData } from "@/lib/validations";
import { useUserStore } from "@/hooks/useUserStore";
import { api } from "@/lib/api";

const Login = () => {
  useEffect(() => {
    document.title = "Connexion — Zandapay";
  }, []);

  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();
  const { updateUser } = useUserStore();

  const form = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      phone: "",
      password: "",
    },
  });

  const onSubmit = async (data: LoginFormData) => {
    setIsLoading(true);
    try {
      const response = await api.post('/auth/login', {
        phone: data.phone.replace(/\s/g, ''),
        password: data.password
      });

      localStorage.setItem('auth_token', response.data.access_token);

      // Construire l'URL photo identique à syncUser() (champ correct : profile_photo_path)
      const rawPath: string | null = response.data.user.profile_photo_path || null;
      const profileImage = rawPath
        ? rawPath.startsWith('/avatars/')
          ? rawPath
          : `${import.meta.env.VITE_API_URL || 'http://localhost:8000'}/${rawPath}`
        : null;

      const userData = {
        id: response.data.user.id,
        name: response.data.user.name,
        phone: response.data.user.phone,
        email: response.data.user.email,
        role: response.data.user.role,
        two_factor_enabled: response.data.user.two_factor_enabled,
        profileImage,
      };

      updateUser(userData);

      toast.success("Connexion réussie !");
      navigate("/");
    } catch (error: any) {
      const status = error.response?.status;
      const backendMessage = error.response?.data?.message || "";
      const errors = error.response?.data?.errors;

      if (errors?.phone) {
        form.setError('phone', { type: 'manual', message: errors.phone[0] });
      } else if (errors?.password) {
        form.setError('password', { type: 'manual', message: errors.password[0] });
      } else if (status === 401 || backendMessage.includes("identifiants")) {
        // Mauvais identifiant ou mot de passe
        form.setError('phone', { type: 'manual', message: " " }); // marque le champ en rouge
        form.setError('password', {
          type: 'manual',
          message: "Identifiant ou mot de passe incorrect. Vérifiez vos informations."
        });
      } else if (status === 403 || backendMessage.includes("non activé")) {
        // Compte existant mais pas encore vérifié
        toast.error("Compte non activé. Vérifiez votre boîte mail et entrez le code de vérification reçu lors de l'inscription.");
      } else if (status === 422) {
        toast.error(backendMessage || "Données invalides. Vérifiez les champs et réessayez.");
      } else if (status === 429) {
        toast.error("Trop de tentatives consécutives. Attendez quelques minutes avant de réessayer.");
      } else if (status === 503 || status === 502) {
        toast.error("Le service est momentanément indisponible. Réessayez dans quelques instants.");
      } else if (!error.response) {
        toast.error("Impossible de contacter le serveur. Vérifiez votre connexion internet.");
      } else {
        toast.error(backendMessage || "Une erreur inattendue s'est produite. Réessayez.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center relative overflow-hidden bg-background">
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
          <p className="text-muted-foreground font-medium text-sm">Bon retour parmi nous</p>
        </div>

        <Card className="shadow-2xl border-border bg-card/90 backdrop-blur-md overflow-hidden">
          <CardHeader>
            <CardTitle>Connexion</CardTitle>
            <CardDescription>
              Entrez vos identifiants pour accéder à votre compte
            </CardDescription>
          </CardHeader>
          <form onSubmit={form.handleSubmit(onSubmit)}>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="phone">Numéro de téléphone ou Email</Label>
                <div className="relative">
                  <Phone className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="phone"
                    placeholder="Entrez votre identifiant"
                    {...form.register("phone")}
                    className={`pl-10 pr-10 bg-transparent ${form.formState.errors.phone ? "border-destructive" : ""}`}
                  />
                </div>
                {form.formState.errors.phone && (
                  <p className="form-error" role="alert">
                    {form.formState.errors.phone.message}
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password">Mot de passe</Label>
                  <Link
                    to="/forgot-password"
                    className="text-sm font-medium text-emerald-600 hover:underline"
                  >
                    Mot de passe oublié ?
                  </Link>
                </div>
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
                  <p className="form-error" role="alert">
                    {form.formState.errors.password.message}
                  </p>
                )}
              </div>
            </CardContent>
            <CardFooter className="flex flex-col gap-4">
              <Button type="submit" className="w-full bg-emerald-600 hover:bg-emerald-700 text-white" disabled={isLoading}>
                {isLoading ? "Connexion..." : "Se connecter"}
              </Button>
              <p className="text-sm text-center text-muted-foreground">
                Pas encore de compte ?{" "}
                <Link to="/register" className="text-emerald-600 hover:underline font-medium">
                  S'inscrire
                </Link>
              </p>
            </CardFooter>
          </form>
        </Card>
      </div>
    </div>
  );
};

export default Login;
