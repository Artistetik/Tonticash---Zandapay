import { Component, type ErrorInfo, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

/**
 * Capture les erreurs JS non catchées dans l'arbre de composants.
 * Affiche une page de secours plutôt que de crasher l'app entière.
 */
export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[ErrorBoundary] Erreur non catchée :", error, info.componentStack);
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleGoHome = () => {
    window.location.href = "/";
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-8 text-center gap-6 bg-background">
        {/* Icône */}
        <div className="h-20 w-20 rounded-3xl bg-red-100 dark:bg-red-950/40 flex items-center justify-center shadow-lg">
          <span className="text-4xl" role="img" aria-label="Erreur">⚠️</span>
        </div>

        {/* Message */}
        <div className="space-y-3 max-w-md">
          <h1 className="text-2xl font-black tracking-tight">
            Quelque chose s'est mal passé
          </h1>
          <p className="text-muted-foreground leading-relaxed">
            Une erreur inattendue s'est produite. Vos données sont en sécurité —
            rechargez la page pour continuer.
          </p>

          {/* Détail technique (dev seulement) */}
          {this.state.error && import.meta.env.DEV && (
            <p className="text-xs text-red-500 font-mono bg-red-50 dark:bg-red-950/30 px-3 py-2 rounded-lg border border-red-200 dark:border-red-800 text-left break-all">
              {this.state.error.message}
            </p>
          )}
        </div>

        {/* Actions */}
        <div className="flex gap-3">
          <Button variant="outline" onClick={this.handleGoHome}>
            Accueil
          </Button>
          <Button onClick={this.handleReload}>
            Recharger la page
          </Button>
        </div>
      </div>
    );
  }
}
