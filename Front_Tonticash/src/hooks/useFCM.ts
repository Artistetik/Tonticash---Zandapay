import { useEffect } from "react";
import { getToken, onMessage } from "firebase/messaging";
import { toast } from "sonner";
import { getFirebaseMessaging, VAPID_KEY } from "@/lib/firebase";
import { api } from "@/lib/api";

/**
 * Hook FCM — à appeler dans le composant racine des routes authentifiées.
 * - Demande la permission de notification au navigateur
 * - Récupère le token FCM et l'enregistre côté backend
 * - Affiche les notifications en foreground via toast
 */
export function useFCM() {
  useEffect(() => {
    const token = localStorage.getItem("auth_token");
    if (!token) return;

    const messaging = getFirebaseMessaging();
    if (!messaging) return; // Firebase non configuré — mode sans push

    let unsubscribe: (() => void) | null = null;

    const init = async () => {
      try {
        const permission = await Notification.requestPermission();
        if (permission !== "granted") return;

        const fcmToken = await getToken(messaging, { vapidKey: VAPID_KEY });
        if (!fcmToken) return;

        await api.post("/device-tokens", { fcm_token: fcmToken, platform: "web" });
      } catch (err) {
        console.warn("[FCM] Initialisation échouée :", err);
      }

      // Foreground messages
      unsubscribe = onMessage(messaging, (payload) => {
        const title = payload.notification?.title ?? "Notification";
        const body  = payload.notification?.body  ?? "";
        toast(title, { description: body });
      });
    };

    init();

    return () => {
      unsubscribe?.();
    };
  }, []); // Exécuté une seule fois après le montage (l'utilisateur est déjà auth)
}
