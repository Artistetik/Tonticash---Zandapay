import { useState, useEffect, useCallback, useRef } from 'react';
import { api } from '@/lib/api';

export interface ChatMessage {
    id: number;
    plan_id: number;
    user_id: number;
    content: string;
    created_at: string;
    user: {
        id: number;
        name: string;
    };
}

const POLL_INTERVAL = 60000; // 60 secondes (FCM gère le temps-réel)

export function useMessages(tontineId: number) {
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isSending, setIsSending] = useState(false);
    const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

    const fetchMessages = useCallback(async () => {
        if (!tontineId) return;
        try {
            const response = await api.get(`/tontines/${tontineId}/messages`);
            setMessages(response.data);
        } catch {
            // Silencieux : ne pas afficher d'erreur à chaque poll
        } finally {
            setIsLoading(false);
        }
    }, [tontineId]);

    const sendMessage = async (content: string): Promise<boolean> => {
        if (!content.trim() || isSending) return false;
        setIsSending(true);
        try {
            const response = await api.post(`/tontines/${tontineId}/messages`, { content });
            // Ajouter immédiatement le message localement (optimistic update)
            setMessages(prev => [...prev, response.data]);
            return true;
        } catch {
            return false;
        } finally {
            setIsSending(false);
        }
    };

    useEffect(() => {
        if (!tontineId) return;

        fetchMessages();

        const start = () => {
            intervalRef.current = setInterval(fetchMessages, POLL_INTERVAL);
        };
        const stop = () => {
            if (intervalRef.current) { clearInterval(intervalRef.current); intervalRef.current = null; }
        };

        // Pause le polling quand l'onglet est caché, reprend quand il redevient visible
        const onVisibility = () => document.hidden ? stop() : (fetchMessages(), start());
        document.addEventListener('visibilitychange', onVisibility);

        start();

        return () => {
            stop();
            document.removeEventListener('visibilitychange', onVisibility);
        };
    }, [fetchMessages, tontineId]);

    return { messages, isLoading, isSending, sendMessage };
}
