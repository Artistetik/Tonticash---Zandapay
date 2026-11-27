import { api } from './api';

export interface NextContribution {
    plan_id: number;
    plan_name: string;
    amount: number;
    expected_date: string;
    expected_date_formatted: string;
    days_until: number;
    is_today: boolean;
    is_overdue: boolean;
}

export interface UpcomingWithdrawal {
    plan_id: number;
    plan_name: string;
    amount_available: number;
    unlock_date: string;
    unlock_date_formatted: string;
    days_until: number;
    is_unlocked: boolean;
}

export interface LateContribution {
    schedule_id: number;  // Pour dismiss alert
    plan_id: number;
    plan_name: string;
    amount: number;
    expected_date: string;
    expected_time: string;
    expected_date_formatted: string;
    days_late: number;
    minutes_late: number;
}

export interface ActivePlan {
    id: number;
    name: string;
    type: string;
    current_amount: number;
    target_amount: number;
    contribution_amount: number;
    progress_percentage: number;
    frequency: string;
    withdrawal_date: string;
    unlock_date: string | null;
    days_remaining: number;
}

export interface DashboardData {
    statistics: {
        total_saved: number;
        active_plans: number;
    };
    next_contribution: NextContribution | null;
    upcoming_withdrawals: UpcomingWithdrawal[];
    late_contributions: LateContribution[];
    active_plans: ActivePlan[];
}

export const dashboardApi = {
    getDashboard: async (): Promise<DashboardData> => {
        const response = await api.get('/dashboard');
        return response.data.data;
    },

    dismissAllAlerts: async (): Promise<void> => {
        await api.post('/contribution-schedules/dismiss-all');
    },
};
