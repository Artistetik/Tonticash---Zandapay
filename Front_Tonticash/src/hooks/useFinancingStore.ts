import { create } from 'zustand';
import { api } from '@/lib/api';
import { toast } from 'sonner';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface LoanEligibility {
    eligible: boolean;
    reasons: string[];
    max_amount: number;
    monthly_rate: number;
    credit_tier: string | null;
    savings_6m: number;
    cap_pct?: number;
}

export interface LoanRepayment {
    id: number;
    installment_number: number;
    amount_due: number;
    due_date: string;
    amount_paid: number;
    paid_at: string | null;
    status: 'pending' | 'paid' | 'late' | 'missed';
}

export interface MicroLoan {
    id: number;
    amount: number;
    duration_months: number;
    monthly_rate: number;
    monthly_payment: number;
    total_to_repay: number;
    amount_repaid: number;
    amount_remaining: number;
    status: 'pending' | 'active' | 'completed' | 'rejected' | 'defaulted';
    credit_tier: string | null;
    approved_at: string | null;
    starts_at: string | null;
    ends_at: string | null;
    repayments: LoanRepayment[];
}

export interface LoanSimulation {
    amount: number;
    duration_months: number;
    monthly_rate: number;
    monthly_payment: number;
    total_to_repay: number;
    total_interest: number;
    schedule: { installment_number: number; due_date: string; amount_due: number }[];
}

// ── Store ─────────────────────────────────────────────────────────────────────

interface FinancingState {
    eligibility: LoanEligibility | null;
    activeLoan: MicroLoan | null;
    loans: MicroLoan[];
    simulation: LoanSimulation | null;
    isLoading: boolean;
    isApplying: boolean;
    isRepaying: boolean;

    fetchEligibility: () => Promise<void>;
    fetchActiveLoan: () => Promise<void>;
    fetchLoans: () => Promise<void>;
    simulate: (amount: number, durationMonths: number, monthlyRate: number) => Promise<void>;
    apply: (amount: number, durationMonths: number) => Promise<boolean>;
    repay: (repaymentId: number) => Promise<boolean>;
    clearSimulation: () => void;
}

export const useFinancingStore = create<FinancingState>((set, get) => ({
    eligibility:  null,
    activeLoan:   null,
    loans:        [],
    simulation:   null,
    isLoading:    false,
    isApplying:   false,
    isRepaying:   false,

    fetchEligibility: async () => {
        set({ isLoading: true });
        try {
            const res = await api.get('/financing/eligibility');
            set({ eligibility: res.data.data });
        } catch {
            /* silencieux */
        } finally {
            set({ isLoading: false });
        }
    },

    fetchActiveLoan: async () => {
        try {
            const res = await api.get('/financing/my/active');
            set({ activeLoan: res.data.data });
        } catch {
            /* silencieux */
        }
    },

    fetchLoans: async () => {
        set({ isLoading: true });
        try {
            const res = await api.get('/financing/my');
            set({ loans: res.data.data });
        } catch {
            /* silencieux */
        } finally {
            set({ isLoading: false });
        }
    },

    simulate: async (amount, durationMonths, monthlyRate) => {
        try {
            const res = await api.post('/financing/simulate', {
                amount,
                duration_months: durationMonths,
                monthly_rate:    monthlyRate,
            });
            set({ simulation: res.data.data });
        } catch {
            /* silencieux */
        }
    },

    apply: async (amount, durationMonths) => {
        set({ isApplying: true });
        try {
            await api.post('/financing/apply', {
                amount,
                duration_months: durationMonths,
            });
            toast.success('Prêt accordé !', {
                description: `${amount.toLocaleString('fr-FR')} FCFA ajoutés à votre portefeuille.`,
            });
            await get().fetchActiveLoan();
            await get().fetchEligibility();
            set({ simulation: null });
            return true;
        } catch (err: any) {
            const msg = err?.response?.data?.message ?? 'Erreur lors de la demande.';
            toast.error('Demande refusée', { description: msg });
            return false;
        } finally {
            set({ isApplying: false });
        }
    },

    repay: async (repaymentId) => {
        set({ isRepaying: true });
        try {
            await api.post(`/financing/repay/${repaymentId}`);
            toast.success('Remboursement enregistré !');
            await get().fetchActiveLoan();
            await get().fetchLoans();
            return true;
        } catch (err: any) {
            const msg = err?.response?.data?.message ?? 'Erreur lors du remboursement.';
            toast.error('Remboursement échoué', { description: msg });
            return false;
        } finally {
            set({ isRepaying: false });
        }
    },

    clearSimulation: () => set({ simulation: null }),
}));
