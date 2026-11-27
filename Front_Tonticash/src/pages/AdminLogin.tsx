import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { ShieldCheck, Lock, Phone, Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { loginSchema, LoginFormData } from "@/lib/validations";
import { useUserStore } from "@/hooks/useUserStore";
import { api } from "@/lib/api";

const AdminLogin = () => {
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { updateUser } = useUserStore();

  const fromForbidden = location.state?.fromForbidden;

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
        phone: data.phone,
        password: data.password
      });

      if (response.data.user.role !== 'admin') {
        toast.error("Accès refusé. Vous n'avez pas les droits d'administrateur.");
        return;
      }

      localStorage.setItem('auth_token', response.data.access_token);

      updateUser({
        name: response.data.user.name,
        phone: response.data.user.phone,
        email: response.data.user.email,
        role: response.data.user.role,
        two_factor_enabled: response.data.user.two_factor_enabled,
        profileImage: response.data.user.profile_photo_path || null
      });

      toast.success("Connexion Admin réussie !");
      navigate("/admin");
    } catch (error: any) {
      toast.error("Identifiants invalides ou erreur serveur.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-950">
      <div className="w-full max-w-md p-4 space-y-8">
        <div className="text-center space-y-2">
          <div className="inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-600 mb-4 shadow-xl shadow-amber-900/20">
            <ShieldCheck className="h-10 w-10 text-white" />
          </div>
          <h1 className="text-3xl font-bold text-white tracking-tight">Zandapay Admin</h1>
          <p className="text-slate-400">Portail de Gestion Sécurisé</p>
        </div>

        <Card className="border-slate-800 bg-slate-900/50 backdrop-blur-xl text-slate-100 shadow-2xl">
          <CardHeader>
            <CardTitle className="text-white text-xl">Connexion Administrateur</CardTitle>
            <CardDescription className="text-slate-400">
              {fromForbidden
                ? "Votre compte actuel n'a pas les droits requis. Reconnectez-vous avec un compte Admin."
                : "Réservé au personnel autorisé"}
            </CardDescription>
          </CardHeader>
          <form onSubmit={form.handleSubmit(onSubmit)}>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="phone" className="text-slate-300">Identifiant (Numéro/Email)</Label>
                <div className="relative">
                  <Phone className="absolute left-3 top-3 h-4 w-4 text-slate-500" />
                  <Input
                    id="phone"
                    placeholder="Entrez votre identifiant"
                    {...form.register("phone")}
                    className="pl-10 bg-slate-800/50 border-slate-700 text-white focus:ring-amber-500"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="password" className="text-slate-300">Mot de passe</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-500" />
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="••••••••"
                    {...form.register("password")}
                    className="pl-10 bg-slate-800/50 border-slate-700 text-white focus:ring-amber-500"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="absolute right-0 top-0 h-full px-3 text-slate-500 hover:text-white hover:bg-transparent"
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </Button>
                </div>
              </div>
            </CardContent>
            <CardFooter>
              <Button type="submit" className="w-full bg-amber-600 hover:bg-amber-700 text-white font-bold h-11" disabled={isLoading}>
                {isLoading ? "Vérification..." : "Accéder à la console"}
              </Button>
            </CardFooter>
          </form>
        </Card>
      </div>
    </div>
  );
};

export default AdminLogin;
