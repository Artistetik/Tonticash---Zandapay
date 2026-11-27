import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { dashboardApi } from '@/lib/dashboard';

/**
 * Hook de notifications contextuelles basé sur les données du dashboard.
 * Affiche des toasts au chargement et vérifie périodiquement (toutes les 5 min).
 * Séparé de useNotifications.ts qui gère les notifications DB.
 */
export function useDashboardNotifications() {
    const hasChecked = useRef(false);

    useEffect(() => {
        // Éviter les doubles notifications en mode strict
        if (hasChecked.current) return;
        hasChecked.current = true;

        const checkNotifications = async () => {
            try {
                const data = await dashboardApi.getDashboard();

                // Notification pour cotisations en retard
                if (data.late_contributions && data.late_contributions.length > 0) {
                    toast.error(
                        `⚠️ ${data.late_contributions.length} cotisation(s) en retard !`,
                        {
                            duration: 12000,
                            description: 'Rendez-vous sur le tableau de bord pour régulariser.',
                        }
                    );
                }

                // Notification pour cotisation aujourd'hui
                if (data.next_contribution?.is_today) {
                    toast.info(
                        `📅 Cotisation aujourd'hui : ${data.next_contribution.amount.toLocaleString()} F`,
                        {
                            duration: 10000,
                            description: `Pour "${data.next_contribution.plan_name}"`,
                        }
                    );
                }

                // Notification pour retraits disponibles
                const unlockedWithdrawals = (data.upcoming_withdrawals || []).filter(w => w.is_unlocked);
                if (unlockedWithdrawals.length > 0) {
                    toast.success(
                        `🎉 ${unlockedWithdrawals.length} plan(s) disponible(s) pour retrait !`,
                        {
                            duration: 10000,
                        }
                    );
                }
            } catch (error) {
                // Silently fail – don't spam user with notification errors
                console.error('Dashboard notifications check failed:', error);
            }
        };

        // Petit délai pour éviter les toasts au tout début du chargement
        const initialTimeout = setTimeout(checkNotifications, 3000);

        // Vérifier toutes les 5 minutes
        const interval = setInterval(checkNotifications, 5 * 60 * 1000);

        return () => {
            clearTimeout(initialTimeout);
            clearInterval(interval);
        };
    }, []);
}
