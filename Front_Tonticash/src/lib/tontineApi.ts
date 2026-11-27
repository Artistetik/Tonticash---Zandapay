import { api } from './api';

// Types
export interface TontinePreview {
    id: number;
    name: string;
    description: string;
    contribution_amount: number;
    frequency: string;
    max_members: number;
    current_members: number;
    creator: {
        name: string;
    };
    start_date: string;
}

export interface TontineMember {
    id: number;
    user_id: number | null;
    phone: string;
    status: 'invited' | 'active' | 'suspended' | 'excluded';
    role: 'admin' | 'member';
    number_of_hands: number;
    receiving_turns: number[];
    joined_at: string | null;
    invitation_token: string | null;
    user?: {
        id: number;
        name: string;
        phone: string;
    };
    contributions_count?: number;
    total_contributed?: number;
    late_count?: number;
}

export interface TontineTurn {
    id: number;
    plan_id: number;
    turn_number: number;
    receiver_id: number;
    receiver_hand_number: number;
    expected_amount: number;
    collected_amount: number;
    distributed_amount: number;
    scheduled_date: string;
    distribution_date: string | null;
    status: 'pending' | 'collecting' | 'completed' | 'failed';
    receiver?: {
        id: number;
        name: string;
        phone: string;
    };
    contributions?: TontineContribution[];
}

export interface TontineContribution {
    id: number;
    plan_id: number;
    turn_id: number;
    member_id: number;
    user_id: number;
    expected_amount: number;
    paid_amount: number;
    payment_method: string;
    expected_date: string;
    paid_date: string | null;
    is_late: boolean;
    days_late: number;
    status: 'pending' | 'completed' | 'failed';
}

export interface TontineDetails {
    id: number;
    name: string;
    objective: string;
    contribution_amount: number;
    frequency: string;
    status: string;
    start_date: string;
    max_members: number;
    current_members: number;
    total_hands: number;
    current_turn: TontineTurn | null;
    creator: {
        id: number;
        name: string;
        phone: string;
    };
}

// API calls
export const tontineApi = {
    /**
     * Inviter un membre à une tontine
     */
    invite: async (planId: number, phone: string) => {
        const response = await api.post(`/tontines/${planId}/invite`, { phone });
        return response.data;
    },

    /**
     * Obtenir un aperçu de la tontine (avant de rejoindre)
     */
    preview: async (token: string): Promise<{ success: boolean; tontine: TontinePreview }> => {
        const response = await api.get(`/tontines/preview/${token}`);
        return response.data;
    },

    /**
     * Rejoindre une tontine avec un token
     */
    join: async (token: string, numberOfHands: number) => {
        const response = await api.post(`/tontines/join/${token}`, {
            number_of_hands: numberOfHands,
        });
        return response.data;
    },

    /**
     * Démarrer une tontine
     */
    start: async (planId: number, method: 'random' | 'manual' | 'urgency' | 'auction' = 'random', customOrder?: any[]) => {
        const response = await api.post(`/tontines/${planId}/start`, {
            method,
            custom_order: customOrder,
        });
        return response.data;
    },

    /**
     * Cotiser à un tour de tontine
     */
    contribute: async (planId: number, turnId: number, amount: number, paymentMethod: string) => {
        const response = await api.post(`/tontines/${planId}/contribute`, {
            turn_id: turnId,
            amount,
            payment_method: paymentMethod,
        });
        return response.data;
    },

    /**
     * Obtenir les tours d'une tontine
     */
    getTurns: async (planId: number): Promise<{ success: boolean; turns: TontineTurn[] }> => {
        const response = await api.get(`/tontines/${planId}/turns`);
        return response.data;
    },

    /**
     * Obtenir les membres d'une tontine
     */
    getMembers: async (planId: number): Promise<{ success: boolean; members: TontineMember[] }> => {
        const response = await api.get(`/tontines/${planId}/members`);
        return response.data;
    },

    /**
     * Obtenir les détails d'une tontine
     */
    getDetails: async (planId: number): Promise<{ success: boolean; tontine: TontineDetails }> => {
        const response = await api.get(`/tontines/${planId}`);
        return response.data;
    },
};
