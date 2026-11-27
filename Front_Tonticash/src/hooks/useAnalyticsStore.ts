import { create } from 'zustand';
import { api } from '@/lib/api';

export interface MonthlySaving {
    month: string;
    month_short: string;
    year: number;
    month_num: number;
    total: number;
}

export interface ScoreHistoryEntry {
    month: string;
    month_short: string;
    score: number | null; // null = aucune cotisation ce mois-là
}

export interface ContributionByType {
    type: 'lock' | 'deposit' | 'withdrawal';
    count: number;
    total: number;
}

export interface AnalyticsBadge {
    id: string;
    label: string;
    description: string;
    icon: string;   // emoji
    earned: boolean;
}

export type CreditTierLabel = 'Bronze' | 'Argent' | 'Or' | 'Platine' | 'Diamant';

export interface UserMetrics {
    // Scores de base (0-100)
    punctuality_score: number;
    reliability_rate: number;
    tontine_score: number;
    global_score: number;
    global_label: 'Excellent' | 'Bon' | 'Moyen' | 'À améliorer';
    global_color: 'success' | 'info' | 'warning' | 'error';

    // Credit score 0-850 (style FICO)
    credit_score: number;
    credit_score_saved: number;           // score persisté en DB (mis à jour la nuit)
    credit_score_updated_at: string | null; // ISO 8601
    micro_credit_unlocked: boolean;       // true si score >= 600
    credit_tier: CreditTierLabel;
    credit_tier_color: string;
    credit_tier_min: number;
    credit_tier_max: number;
    credit_next_tier: { label: CreditTierLabel; min: number; max: number; color: string } | null;

    // Tendance vs mois dernier (peut être négatif)
    score_trend: number;

    // Historique des scores mensuels (6 mois)
    score_history: ScoreHistoryEntry[];

    // Flags d'activité réelle (conditionnent les badges et le credit score)
    has_cotisation_activity: boolean;
    has_tontine_activity: boolean;

    // Détail cotisations
    total_due: number;
    on_time_contributions: number;
    late_contributions: number;
    missed_contributions: number;
    current_streak: number;

    // Plans
    active_plans_count: number;
    completed_plans_count: number;
    total_saved: number;

    // Graphiques
    monthly_savings: MonthlySaving[];
    savings_projection: number;
    by_type: ContributionByType[];

    // Badges
    badges: AnalyticsBadge[];
}

export interface TontineMemberReliability {
    member_id: number;
    user_id: number;
    name: string;
    number_of_hands: number;
    total_contributions: number;
    on_time: number;
    late: number;
    caution_used: boolean;
    penalty_rate: number;
    payout_on_hold: boolean;
    punctuality_score: number;
    score_label: string;
    score_color: string;
}

interface AnalyticsState {
    metrics: UserMetrics | null;
    tontineReliability: TontineMemberReliability[];
    isLoading: boolean;
    fetchMetrics: () => Promise<void>;
    fetchTontineReliability: (tontineId: number) => Promise<void>;
}

export const useAnalyticsStore = create<AnalyticsState>((set) => ({
    metrics: null,
    tontineReliability: [],
    isLoading: false,

    fetchMetrics: async () => {
        set({ isLoading: true });
        try {
            const response = await api.get('/analytics/me');
            set({ metrics: response.data.data });
        } catch (error) {
            console.error('Error fetching analytics:', error);
        } finally {
            set({ isLoading: false });
        }
    },

    fetchTontineReliability: async (tontineId: number) => {
        set({ isLoading: true });
        try {
            const response = await api.get(`/analytics/tontines/${tontineId}/members`);
            set({ tontineReliability: response.data.data });
        } catch (error) {
            console.error('Error fetching tontine reliability:', error);
        } finally {
            set({ isLoading: false });
        }
    },
}));
