import { useState, useEffect, useCallback } from 'react';
import { api } from '@/lib/api';

export interface Notification {
    id: number;
    type: 'info' | 'success' | 'warning' | 'error';
    title: string;
    message: string;
    is_read: boolean;
    data?: any;
    created_at: string;
}

export function useNotifications() {
    const [notifications, setNotifications] = useState<Notification[]>([]);
    const [loading, setLoading] = useState(true);
    const [unreadCount, setUnreadCount] = useState(0);

    const fetchNotifications = useCallback(async () => {
        try {
            const response = await api.get('/notifications?per_page=20');
            // L'API retourne maintenant un objet paginé avec { data: [...], current_page, total, etc. }
            const notificationsData = Array.isArray(response.data)
                ? response.data
                : response.data.data || [];

            setNotifications(notificationsData);
            setUnreadCount(notificationsData.filter((n: Notification) => !n.is_read).length);
        } catch (error) {
            console.error('Failed to fetch notifications:', error);
        } finally {
            setLoading(false);
        }
    }, []);

    const markAsRead = async (id: number) => {
        try {
            await api.post(`/notifications/${id}/read`);
            setNotifications(prev =>
                prev.map(n => n.id === id ? { ...n, is_read: true } : n)
            );
            setUnreadCount(prev => Math.max(0, prev - 1));
        } catch (error) {
            console.error('Failed to mark notification as read:', error);
        }
    };

    const markAllAsRead = async () => {
        try {
            await api.post('/notifications/read-all');
            setNotifications(prev =>
                prev.map(n => ({ ...n, is_read: true }))
            );
            setUnreadCount(0);
        } catch (error) {
            console.error('Failed to mark all as read:', error);
        }
    };

    useEffect(() => {
        fetchNotifications();

        let interval: ReturnType<typeof setInterval> | null = null;

        const start = () => { interval = setInterval(fetchNotifications, 60000); };
        const stop  = () => { if (interval) { clearInterval(interval); interval = null; } };

        // Pause le polling quand l'onglet est caché, reprend à la visibilité
        const onVisibility = () => document.hidden ? stop() : (fetchNotifications(), start());
        document.addEventListener('visibilitychange', onVisibility);

        start();

        return () => {
            stop();
            document.removeEventListener('visibilitychange', onVisibility);
        };
    }, [fetchNotifications]);

    return {
        notifications,
        loading,
        unreadCount,
        markAsRead,
        markAllAsRead,
        fetchNotifications
    };
}
