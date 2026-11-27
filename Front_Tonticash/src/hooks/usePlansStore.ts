import { create } from 'zustand';
import { api } from '@/lib/api';
import { toast } from 'sonner';

export interface Plan {
    id: number;
    user_id: number;
    name: string;
    objective?: string;
    contribution_amount: number;
    target_amount: number;
    current_amount: number;
    frequency: 'daily' | 'weekly' | 'monthly';
    type: 'individual' | 'group';
    status: 'pending' | 'active' | 'completed' | 'closed' | 'frozen' | 'cancelled';
    start_date: string;
    withdrawal_date: string;
    unlock_date?: string;
    release_time?: string;
    weekend_mode?: string;
    frozen_at?: string;
    frozen_reason?: string;
    missed_contributions_count?: number;
    penalty_end_date?: string;
    cancellation_requested_at?: string;
    expected_contributions?: number;
    actual_contributions?: number;
    created_at: string;
    updated_at: string;
    members?: any[];
    can_delete?: boolean;
}

interface PlansState {
    plans: Plan[];
    isLoading: boolean;
    fetchPlans: () => Promise<void>;
    createPlan: (data: any) => Promise<Plan | null>;
    createCotisation: (data: any) => Promise<Plan | null>;
    respondToFreeze: (planId: number, action: 'continue' | 'abandon') => Promise<boolean>;
    cancelCotisation: (planId: number) => Promise<boolean>;
    claimPlanFunds: (planId: number) => Promise<{ amount: number } | null>;
    deletePlan: (id: number) => Promise<boolean>;
}

export const usePlansStore = create<PlansState>((set, get) => ({
    plans: [],
    isLoading: false,

    fetchPlans: async () => {
        set({ isLoading: true });
        try {
            const response = await api.get('/plans');
            set({ plans: response.data });
        } catch (error) {
            console.error('Error fetching plans:', error);
            toast.error('Impossible de charger vos plans');
        } finally {
            set({ isLoading: false });
        }
    },

    createPlan: async (data) => {
        set({ isLoading: true });
        try {
            const response = await api.post('/plans', data);
            const newPlan = response.data.plan || response.data;

            set((state) => ({
                plans: [newPlan, ...state.plans]
            }));

            toast.success('Plan créé ! Faites votre premier dépôt pour l\'activer.');
            return newPlan;
        } catch (error: any) {
            console.error('Error creating plan:', error);
            const message = error.response?.data?.message || 'Erreur lors de la creation du plan';
            toast.error(message);
            return null;
        } finally {
            set({ isLoading: false });
        }
    },

    createCotisation: async (data) => {
        set({ isLoading: true });
        try {
            const response = await api.post('/cotisations', data);
            const newPlan = response.data.plan || response.data;

            set((state) => ({
                plans: [newPlan, ...state.plans]
            }));

            return newPlan;
        } catch (error: any) {
            console.error('Error creating cotisation:', error);
            const message = error.response?.data?.message || 'Erreur lors de la creation de la cotisation';
            // Show specific validation errors if available
            if (error.response?.data?.errors) {
                const errors = error.response.data.errors;
                const firstError = Object.values(errors).flat()[0] as string;
                toast.error(firstError || message);
            } else {
                toast.error(message);
            }
            return null;
        } finally {
            set({ isLoading: false });
        }
    },

    respondToFreeze: async (planId, action) => {
        set({ isLoading: true });
        try {
            const response = await api.post(`/cotisations/${planId}/freeze-response`, { action });

            if (action === 'continue' && response.data.payment_url) {
                // Redirection vers FedaPay pour payer les arriérés
                window.location.href = response.data.payment_url;
                return true;
            }

            await get().fetchPlans();
            toast.info(response.data.message || 'Plan abandonné. Votre épargne reste protégée.');
            return true;
        } catch (error: any) {
            console.error('Error responding to freeze:', error);
            toast.error(error.response?.data?.message || 'Une erreur est survenue. Réessayez.');
            return false;
        } finally {
            set({ isLoading: false });
        }
    },

    cancelCotisation: async (planId) => {
        set({ isLoading: true });
        try {
            const response = await api.post(`/cotisations/${planId}/cancel`);

            // Refresh plans to get updated state
            await get().fetchPlans();

            toast.info(response.data.message || 'Plan résilié. Votre argent sera libéré selon les conditions.');
            return true;
        } catch (error: any) {
            console.error('Error cancelling cotisation:', error);
            toast.error(error.response?.data?.message || 'Impossible de résilier le plan. Réessayez.');
            return false;
        } finally {
            set({ isLoading: false });
        }
    },

    claimPlanFunds: async (planId) => {
        set({ isLoading: true });
        try {
            const response = await api.post(`/cotisations/${planId}/claim`);
            set((state) => ({ plans: state.plans.filter(p => p.id !== planId) }));
            toast.success(response.data.message || 'Fonds récupérés dans votre portefeuille !');
            return { amount: response.data.amount };
        } catch (error: any) {
            toast.error(error.response?.data?.message || 'Impossible de récupérer les fonds.');
            return null;
        } finally {
            set({ isLoading: false });
        }
    },

    deletePlan: async (id) => {
        set({ isLoading: true });
        try {
            await api.delete(`/plans/${id}`);
            set((state) => ({
                plans: state.plans.filter(p => p.id !== id)
            }));
            toast.success('Plan supprimé.');
            return true;
        } catch (error) {
            console.error('Error deleting plan:', error);
            toast.error('Impossible de supprimer le plan. Réessayez.');
            return false;
        } finally {
            set({ isLoading: false });
        }
    },
}));
