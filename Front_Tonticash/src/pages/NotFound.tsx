import { useLocation, Link } from "react-router-dom";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Home, ArrowLeft } from "lucide-react";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    document.title = "Page introuvable — Zandapay";
  }, [location.pathname]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-background px-4">
      <div className="text-center max-w-md">
        {/* Logo Zandapay */}
        <div className="mb-8 flex justify-center">
          <img
            src="/Logo.png"
            alt="Zandapay"
            className="h-20 w-auto object-contain drop-shadow-md"
          />
        </div>

        {/* 404 number */}
        <p className="text-8xl font-black text-emerald-600/20 dark:text-emerald-400/20 leading-none mb-2 select-none">
          404
        </p>

        {/* Title */}
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 mb-3">
          Cette page s'est égarée
        </h1>

        {/* Description */}
        <p className="text-muted-foreground mb-8 leading-relaxed">
          Comme un fonds de tontine introuvable, cette page n'existe pas ou a été déplacée.
          Retournez à l'accueil pour retrouver votre chemin.
        </p>

        {/* Actions */}
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Button asChild className="bg-emerald-600 hover:bg-emerald-700 text-white">
            <Link to="/">
              <Home className="h-4 w-4 mr-2" />
              Retour à l'accueil
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link to={-1 as any}>
              <ArrowLeft className="h-4 w-4 mr-2" />
              Page précédente
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
};

export default NotFound;
