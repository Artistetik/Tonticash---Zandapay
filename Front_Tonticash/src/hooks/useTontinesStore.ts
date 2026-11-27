import { create } from 'zustand';
import { api } from '@/lib/api';
import { toast } from 'sonner';

// ─── Types ───────────────────────────────────────────────────

export interface TontineMember {
    id: number;
    user_id: number | null;
    phone: string;
    status: 'invited' | 'active' | 'suspended' | 'excluded' | 'defaulted';
    role: 'admin' | 'member';
    number_of_hands: number;
    caution_status: 'none' | 'paid' | 'used' | 'released';
    joined_at?: string;
    user?: { id: number; name: string; phone: string };
}

export interface TontineTurn {
    id: number;
    turn_number: number;
    receiver_id: number;
    receiver_name?: string;
    expected_amount: number;
    collected_amount: number;
    status: 'pending' | 'collecting' | 'locked' | 'distributed';
    scheduled_date?: string;
    distributed_at?: string;
}

export interface Tontine {
    id: number;
    name: string;
    description?: string;
    status: 'pending' | 'active' | 'completed' | 'cancelled';
    contribution_amount: number;
    frequency: 'daily' | 'weekly';
    max_members: number;
    max_hands_per_member: number;
    grace_period_hours: number;
    payment_deadline_time: string;
    rotation_order_locked: boolean;
    rotation_order_draft?: Array<{ member_id: number; user_id: number; hand_number: number }> | null;
    total_hands: number;
    current_turn?: TontineTurn | null;
    start_date?: string;
    created_at: string;
    creator?: { id: number; name: string; phone: string };
    is_creator: boolean;
    my_member?: {
        id: number;
        status: string;
        number_of_hands: number;
        caution_status: string;
        role: string;
    } | null;
    member_count?: number;
    rotation_locked?: boolean;
    is_creator_of?: boolean;
    can_delete?: boolean;
}

export interface CreateTontinePayload {
    name: string;
    description?: string;
    contribution_amount: number;
    frequency: 'daily' | 'weekly';
    max_members: number;
    max_hands_per_member?: number;
    contribution_day_of_week?: number;
    payment_deadline_time?: string;
    grace_period_hours?: number;
    guarantee_percentage?: number;
}

// ─── Store ────────────────────────────────────────────────────

interface TontinesState {
    created: Tontine[];
    joined: Tontine[];
    currentTontine: Tontine | null;
    members: TontineMember[];
    turns: TontineTurn[];
    isLoading: boolean;

    // Actions
    fetchTontines: () => Promise<void>;
    fetchTontine: (id: number) => Promise<void>;
    fetchMembers: (id: number) => Promise<void>;
    fetchTurns: (id: number) => Promise<void>;
    createTontine: (data: CreateTontinePayload) => Promise<number | null>;
    inviteMember: (tontineId: number, phone: string, numberOfHands?: number) => Promise<{ invitation_url: string } | null>;
    setRotationOrder: (tontineId: number, order: Array<{ member_id: number; hand_number: number }>) => Promise<boolean>;
    lockRotationOrder: (tontineId: number) => Promise<boolean>;
    startTontine: (tontineId: number) => Promise<boolean>;
    deleteTontine: (tontineId: number) => Promise<boolean>;
    excludeMember: (tontineId: number, memberId: number) => Promise<boolean>;
}

export const useTontinesStore = create<TontinesState>((set, get) => ({
    created: [],
    joined: [],
    currentTontine: null,
    members: [],
    turns: [],
    isLoading: false,

    fetchTontines: async () => {
        set({ isLoading: true });
        try {
            const res = await api.get('/tontines');
            set({ created: res.data.created ?? [], joined: res.data.joined ?? [] });
        } catch (error: any) {
            console.error('fetchTontines error:', error);
            toast.error(error.response?.data?.message || 'Impossible de charger les tontines');
        } finally {
            set({ isLoading: false });
        }
    },

    fetchTontine: async (id) => {
        set({ isLoading: true });
        try {
            const res = await api.get(`/tontines/${id}`);
            set({ currentTontine: res.data.tontine });
        } catch (error: any) {
            console.error('fetchTontine error:', error);
            toast.error('Tontine introuvable');
        } finally {
            set({ isLoading: false });
        }
    },

    fetchMembers: async (id) => {
        try {
            const res = await api.get(`/tontines/${id}/members`);
            set({ members: res.data.members ?? [] });
        } catch (error: any) {
            console.error('fetchMembers error:', error);
        }
    },

    fetchTurns: async (id) => {
        try {
            const res = await api.get(`/tontines/${id}/turns`);
            set({ turns: res.data.turns ?? [] });
        } catch (error: any) {
            console.error('fetchTurns error:', error);
        }
    },

    createTontine: async (data) => {
        set({ isLoading: true });
        try {
            const res = await api.post('/tontines', data);
            if (res.data.success) {
                await get().fetchTontines();
                return res.data.tontine.id as number;
            }
            return null;
        } catch (error: any) {
            const message = error.response?.data?.message
                || error.response?.data?.errors
                || 'Erreur lors de la création de la tontine';
            toast.error(typeof message === 'string' ? message : JSON.stringify(message));
            return null;
        } finally {
            set({ isLoading: false });
        }
    },

    inviteMember: async (tontineId, phone, numberOfHands = 1) => {
        try {
            const res = await api.post(`/tontines/${tontineId}/invite`, { phone, number_of_hands: numberOfHands });
            if (res.data.success) {
                toast.success('Invitation générée !');
                return { invitation_url: res.data.invitation_url };
            }
            return null;
        } catch (error: any) {
            const message = error.response?.data?.message || "Erreur lors de l'invitation";
            toast.error(message);
            return null;
        }
    },

    setRotationOrder: async (tontineId, order) => {
        try {
            const res = await api.post(`/tontines/${tontineId}/set-order`, { order });
            if (res.data.success) {
                toast.success('Ordre enregistré');
                return true;
            }
            return false;
        } catch (error: any) {
            const message = error.response?.data?.message || "Erreur lors de l'enregistrement de l'ordre";
            toast.error(message);
            return false;
        }
    },

    lockRotationOrder: async (tontineId) => {
        try {
            const res = await api.post(`/tontines/${tontineId}/lock-order`);
            if (res.data.success) {
                toast.success('Ordre verrouillé définitivement');
                await get().fetchTontine(tontineId);
                return true;
            }
            return false;
        } catch (error: any) {
            const message = error.response?.data?.message || "Erreur lors du verrouillage";
            toast.error(message);
            return false;
        }
    },

    startTontine: async (tontineId) => {
        try {
            const res = await api.post(`/tontines/${tontineId}/start`);
            if (res.data.success) {
                toast.success('Tontine démarrée !');
                await get().fetchTontine(tontineId);
                return true;
            }
            return false;
        } catch (error: any) {
            const message = error.response?.data?.message || 'Erreur lors du démarrage';
            toast.error(message);
            return false;
        }
    },

    deleteTontine: async (tontineId) => {
        try {
            const res = await api.delete(`/tontines/${tontineId}`);
            if (res.data.success) {
                await get().fetchTontines();
                return true;
            }
            return false;
        } catch (error: any) {
            const message = error.response?.data?.message || 'Erreur lors de la suppression';
            toast.error(message);
            return false;
        }
    },

    excludeMember: async (tontineId, memberId) => {
        try {
            await api.post(`/tontines/${tontineId}/members/${memberId}/exclude`);
            await get().fetchMembers(tontineId);
            toast.success('Membre exclu avec succès.');
            return true;
        } catch (error: any) {
            const message = error.response?.data?.message || "Erreur lors de l'exclusion";
            toast.error(message);
            return false;
        }
    },
}));
