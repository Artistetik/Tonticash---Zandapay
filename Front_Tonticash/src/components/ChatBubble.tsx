import { useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ChatPanel } from "@/components/ChatPanel";
import { useMessages } from "@/hooks/useMessages";

interface ChatBubbleProps {
    tontineId: number;
    canWrite: boolean;
}

/**
 * Bulle de chat flottante (coin bas-droite).
 * - Badge rouge avec le nombre de messages non lus
 * - S'ouvre en panneau fixe au-dessus de la bulle
 * - Persistance via localStorage pour compter les "non lus" entre sessions
 */
export const ChatBubble = ({ tontineId, canWrite }: ChatBubbleProps) => {
    const [open, setOpen] = useState(false);
    const { messages } = useMessages(tontineId);

    const storageKey = `chat_seen_${tontineId}`;
    const [seenCount, setSeenCount] = useState<number>(() =>
        parseInt(localStorage.getItem(storageKey) ?? "0", 10)
    );

    const unread = Math.max(0, messages.length - seenCount);

    const markSeen = (count: number) => {
        setSeenCount(count);
        localStorage.setItem(storageKey, String(count));
    };

    const handleOpen = () => {
        setOpen(true);
        markSeen(messages.length);
    };

    const handleClose = () => {
        setOpen(false);
        markSeen(messages.length);
    };

    return (
        <>
            {/* ── Panneau de chat ──────────────────────────────── */}
            {open && (
                <div
                    className="fixed bottom-[5.5rem] right-4 md:right-6 z-50 flex flex-col overflow-hidden rounded-3xl border border-border bg-card shadow-2xl shadow-black/20"
                    style={{ width: "min(90vw, 380px)", height: "min(65vh, 520px)" }}
                >
                    {/* Header */}
                    <div className="flex items-center justify-between gap-2 border-b border-border bg-card/95 px-4 py-3 backdrop-blur-sm">
                        <div className="flex items-center gap-2">
                            <span className="text-lg leading-none">💬</span>
                            <span className="text-sm font-semibold">Chat du groupe</span>
                            {messages.length > 0 && (
                                <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
                                    {messages.length} msg
                                </span>
                            )}
                        </div>
                        <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 rounded-full"
                            onClick={handleClose}
                            aria-label="Fermer le chat"
                        >
                            <X className="h-4 w-4" />
                        </Button>
                    </div>

                    {/* Corps du chat */}
                    <div className="min-h-0 flex-1 overflow-hidden">
                        <ChatPanel tontineId={tontineId} canWrite={canWrite} />
                    </div>
                </div>
            )}

            {/* ── Bulle flottante ──────────────────────────────── */}
            <button
                onClick={open ? handleClose : handleOpen}
                aria-label={open ? "Fermer le chat" : "Ouvrir le chat du groupe"}
                className="fixed bottom-6 right-4 md:right-6 z-50 flex h-14 w-14 select-none items-center justify-center rounded-full bg-primary text-white shadow-xl shadow-primary/40 transition-all duration-200 hover:scale-110 active:scale-95"
            >
                <span
                    className="text-2xl leading-none transition-transform duration-200"
                    style={{ transform: open ? "rotate(90deg)" : "rotate(0deg)" }}
                >
                    {open ? "✕" : "💬"}
                </span>

                {/* Badge non-lus */}
                {!open && unread > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-[10px] font-black text-white shadow-sm">
                        {unread > 9 ? "9+" : unread}
                    </span>
                )}
            </button>
        </>
    );
};
