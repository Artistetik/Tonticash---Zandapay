import { useState } from "react";
import { AlertTriangle, Play, X, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { usePlansStore, type Plan } from "@/hooks/usePlansStore";

interface FrozenPlanBannerProps {
  plan: Plan;
}

const PENALTY_DELAYS: Record<string, number> = {
  daily: 2,
  weekly: 5,
  monthly: 10,
};

export function FrozenPlanBanner({ plan }: FrozenPlanBannerProps) {
  const [showContinueModal, setShowContinueModal] = useState(false);
  const [showAbandonModal, setShowAbandonModal] = useState(false);
  const { respondToFreeze, isLoading } = usePlansStore();

  const missedCount = plan.missed_contributions_count || 0;
  const arrearsAmount = missedCount * plan.contribution_amount;
  const penaltyDays = PENALTY_DELAYS[plan.frequency] || 2;

  const handleContinue = async () => {
    // respondToFreeze redirige automatiquement vers FedaPay si payment_url est retourné
    await respondToFreeze(plan.id, "continue");
  };

  const handleAbandon = async () => {
    const success = await respondToFreeze(plan.id, "abandon");
    if (success) {
      setShowAbandonModal(false);
    }
  };

  return (
    <>
      <Card className="border-2 border-amber-500 bg-amber-50 dark:bg-amber-900/10">
        <CardContent className="p-4">
          <div className="flex items-start gap-3">
            <div className="bg-amber-500 p-2 rounded-full">
              <AlertTriangle className="h-5 w-5 text-white" />
            </div>
            <div className="flex-1 space-y-3">
              <div>
                <h3 className="font-bold text-amber-800 dark:text-amber-200">
                  Plan gelé — Cotisations en retard
                </h3>
                <p className="text-sm text-amber-700 dark:text-amber-300 mt-1">
                  Vous avez {missedCount} cotisation{missedCount > 1 ? "s" : ""} non payée{missedCount > 1 ? "s" : ""}.
                  Montant des arriérés : <strong>{arrearsAmount.toLocaleString("fr-FR")} FCFA</strong>
                </p>
              </div>

              <div className="flex gap-3">
                <Button
                  size="sm"
                  className="bg-emerald-600 hover:bg-emerald-700 text-white"
                  onClick={() => setShowContinueModal(true)}
                >
                  <Play className="h-4 w-4 mr-1" />
                  Payer les arriérés
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="border-amber-500 text-amber-700 hover:bg-amber-100"
                  onClick={() => setShowAbandonModal(true)}
                >
                  <X className="h-4 w-4 mr-1" />
                  Abandonner
                </Button>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Continue Modal */}
      <Dialog open={showContinueModal} onOpenChange={setShowContinueModal}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Reprendre le plan</DialogTitle>
            <DialogDescription>
              Vous allez être redirigé vers FedaPay pour payer vos arriérés en toute sécurité.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="bg-emerald-50 dark:bg-emerald-900/10 border border-emerald-200 dark:border-emerald-800 rounded-lg p-4">
              <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-200">
                Montant à payer : {arrearsAmount.toLocaleString("fr-FR")} FCFA
              </p>
              <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-1">
                {missedCount} cotisation{missedCount > 1 ? "s" : ""} × {plan.contribution_amount.toLocaleString("fr-FR")} FCFA
              </p>
            </div>
            <p className="text-xs text-muted-foreground">
              Vous choisirez votre opérateur (MTN, Moov, Celtiis) sur la page de paiement FedaPay.
              Une fois le paiement confirmé, votre plan reprendra automatiquement.
            </p>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowContinueModal(false)}>
              Annuler
            </Button>
            <Button
              onClick={handleContinue}
              disabled={isLoading}
              className="bg-emerald-600 hover:bg-emerald-700"
            >
              {isLoading ? "Chargement..." : (
                <>
                  <ExternalLink className="h-4 w-4 mr-1" />
                  Payer {arrearsAmount.toLocaleString("fr-FR")} FCFA
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Abandon Modal */}
      <Dialog open={showAbandonModal} onOpenChange={setShowAbandonModal}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Abandonner le plan</DialogTitle>
            <DialogDescription>
              Êtes-vous sûr de vouloir abandonner ce plan ?
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="bg-amber-50 dark:bg-amber-900/10 border border-amber-200 dark:border-amber-800 rounded-lg p-4 space-y-2">
              <p className="text-sm text-amber-800 dark:text-amber-200">
                Vos fonds seront débloqués après un délai de <strong>{penaltyDays} jours</strong>.
              </p>
              <p className="text-sm text-amber-800 dark:text-amber-200">
                Montant à récupérer : <strong>{plan.current_amount.toLocaleString("fr-FR")} FCFA</strong>
              </p>
              <p className="text-xs text-amber-600 dark:text-amber-400">
                Aucune pénalité financière — vous récupérez 100% de votre argent après le délai.
              </p>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAbandonModal(false)}>
              Revenir
            </Button>
            <Button
              variant="destructive"
              onClick={handleAbandon}
              disabled={isLoading}
            >
              {isLoading ? "Traitement..." : "Confirmer l'abandon"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
