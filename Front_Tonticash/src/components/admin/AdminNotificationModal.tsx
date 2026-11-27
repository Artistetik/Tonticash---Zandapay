import { useState } from "react";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Bell, RefreshCw, Send } from "lucide-react";
import { api } from "@/lib/api";
import { toast } from "sonner";

interface Props {
  user: any | null;
  onClose: () => void;
}

export function AdminNotificationModal({ user, onClose }: Props) {
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [type, setType] = useState("info");
  const [sending, setSending] = useState(false);

  const handleClose = () => {
    setTitle("");
    setMessage("");
    setType("info");
    onClose();
  };

  const handleSend = async () => {
    if (!title.trim()) { toast.error("Le titre est requis"); return; }
    if (!message.trim()) { toast.error("Le message est requis"); return; }
    if (!user) return;

    setSending(true);
    try {
      await api.post(`/admin/users/${user.id}/notify`, { title, message, type });
      toast.success(`Notification envoyée à ${user.name}`);
      handleClose();
    } catch (error: any) {
      toast.error(error.response?.data?.message || "Erreur lors de l'envoi de la notification");
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={!!user} onOpenChange={open => { if (!open) handleClose(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-blue-500" />
            Notifier — {user?.name}
          </DialogTitle>
          <DialogDescription>
            Envoyez un message ou une alerte directement à cet utilisateur.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 pt-2">
          <div className="space-y-1.5">
            <Label htmlFor="notify-type">Type de notification</Label>
            <select
              id="notify-type"
              className="w-full h-9 px-3 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-700 dark:text-slate-300"
              value={type}
              onChange={e => setType(e.target.value)}
            >
              <option value="info">ℹ️ Information</option>
              <option value="success">✅ Succès</option>
              <option value="warning">⚠️ Avertissement</option>
              <option value="error">❌ Erreur / Alerte</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="notify-title">Titre <span className="text-red-500">*</span></Label>
            <Input
              id="notify-title"
              placeholder="Ex: Votre compte a été vérifié"
              maxLength={100}
              value={title}
              onChange={e => setTitle(e.target.value)}
            />
            <p className="text-xs text-slate-400 text-right">{title.length}/100</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="notify-msg">Message <span className="text-red-500">*</span></Label>
            <Textarea
              id="notify-msg"
              placeholder="Entrez votre message ici..."
              rows={4}
              maxLength={500}
              value={message}
              onChange={e => setMessage(e.target.value)}
            />
            <p className="text-xs text-slate-400 text-right">{message.length}/500</p>
          </div>
          <div className="flex gap-3 pt-2">
            <Button variant="ghost" className="flex-1" onClick={handleClose} disabled={sending}>
              Annuler
            </Button>
            <Button
              className="flex-1 bg-blue-600 hover:bg-blue-700 text-white"
              onClick={handleSend}
              disabled={sending || !title.trim() || !message.trim()}
            >
              {sending
                ? <><RefreshCw className="h-4 w-4 mr-2 animate-spin" /> Envoi...</>
                : <><Send className="h-4 w-4 mr-2" /> Envoyer</>
              }
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
