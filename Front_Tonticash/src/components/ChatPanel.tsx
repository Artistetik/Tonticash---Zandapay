import { useEffect, useRef, useState } from "react";
import { Send, Loader2, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { useMessages, ChatMessage } from "@/hooks/useMessages";
import { useUserStore } from "@/hooks/useUserStore";

interface ChatPanelProps {
    tontineId: number;
    /** Seuls les membres actifs peuvent écrire */
    canWrite: boolean;
}

function getInitials(name: string) {
    return name.split(" ").map(n => n[0]).join("").toUpperCase().slice(0, 2);
}

function formatTime(isoDate: string) {
    const d = new Date(isoDate);
    const today = new Date();
    const isToday =
        d.getDate() === today.getDate() &&
        d.getMonth() === today.getMonth() &&
        d.getFullYear() === today.getFullYear();

    if (isToday) {
        return d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
    }
    return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) +
        " · " + d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

const MessageBubble = ({ msg, isOwn }: { msg: ChatMessage; isOwn: boolean }) => (
    <div className={`flex gap-2 ${isOwn ? "flex-row-reverse" : "flex-row"}`}>
        {!isOwn && (
            <Avatar className="h-7 w-7 flex-shrink-0 mt-1">
                <AvatarFallback className="text-[10px] font-semibold bg-primary/10 text-primary">
                    {getInitials(msg.user.name)}
                </AvatarFallback>
            </Avatar>
        )}
        <div className={`max-w-[75%] space-y-0.5 ${isOwn ? "items-end" : "items-start"} flex flex-col`}>
            {!isOwn && (
                <span className="text-[11px] font-medium text-muted-foreground px-1">
                    {msg.user.name}
                </span>
            )}
            <div
                className={`px-3 py-2 rounded-2xl text-sm leading-snug break-words ${
                    isOwn
                        ? "bg-primary text-primary-foreground rounded-tr-sm"
                        : "bg-muted text-foreground rounded-tl-sm"
                }`}
            >
                {msg.content}
            </div>
            <span className="text-[10px] text-muted-foreground px-1">
                {formatTime(msg.created_at)}
            </span>
        </div>
    </div>
);

export const ChatPanel = ({ tontineId, canWrite }: ChatPanelProps) => {
    const { messages, isLoading, isSending, sendMessage } = useMessages(tontineId);
    const { user } = useUserStore();
    const [draft, setDraft] = useState("");
    const bottomRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLTextAreaElement>(null);
    const prevLengthRef = useRef(0);

    // Auto-scroll uniquement si de nouveaux messages arrivent
    useEffect(() => {
        if (messages.length > prevLengthRef.current) {
            bottomRef.current?.scrollIntoView({ behavior: "smooth" });
        }
        prevLengthRef.current = messages.length;
    }, [messages.length]);

    const handleSend = async () => {
        const text = draft.trim();
        if (!text) return;
        setDraft("");
        await sendMessage(text);
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            handleSend();
        }
    };

    return (
        <div className="flex flex-col h-full">
            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-0">
                {isLoading ? (
                    <div className="flex items-center justify-center h-full">
                        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                    </div>
                ) : messages.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full gap-2 text-center py-8">
                        <MessageCircle className="h-10 w-10 text-muted-foreground/30" />
                        <p className="text-sm text-muted-foreground">Aucun message pour l'instant</p>
                        {canWrite && (
                            <p className="text-xs text-muted-foreground">Soyez le premier à écrire !</p>
                        )}
                    </div>
                ) : (
                    messages.map((msg) => (
                        <MessageBubble
                            key={msg.id}
                            msg={msg}
                            isOwn={msg.user_id === user?.id}
                        />
                    ))
                )}
                <div ref={bottomRef} />
            </div>

            {/* Input */}
            {canWrite ? (
                <div className="border-t border-border p-3 flex gap-2 items-end bg-background">
                    <textarea
                        ref={inputRef}
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder="Écrire un message… (Entrée pour envoyer)"
                        rows={1}
                        className="flex-1 resize-none rounded-xl border border-input bg-muted/40 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 placeholder:text-muted-foreground max-h-32 leading-snug"
                        style={{ height: "auto", minHeight: "38px" }}
                        onInput={(e) => {
                            const el = e.currentTarget;
                            el.style.height = "auto";
                            el.style.height = Math.min(el.scrollHeight, 128) + "px";
                        }}
                    />
                    <Button
                        size="icon"
                        onClick={handleSend}
                        disabled={!draft.trim() || isSending}
                        className="h-9 w-9 rounded-xl flex-shrink-0"
                    >
                        {isSending ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                            <Send className="h-4 w-4" />
                        )}
                    </Button>
                </div>
            ) : (
                <div className="border-t border-border p-3 text-center text-xs text-muted-foreground">
                    Seuls les membres actifs peuvent envoyer des messages.
                </div>
            )}
        </div>
    );
};
