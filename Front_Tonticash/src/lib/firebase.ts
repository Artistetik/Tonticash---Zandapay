import { initializeApp, type FirebaseApp } from "firebase/app";
import { getMessaging, type Messaging } from "firebase/messaging";

const firebaseConfig = {
  apiKey:            import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain:        import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId:         import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket:     import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId:             import.meta.env.VITE_FIREBASE_APP_ID,
};

export const VAPID_KEY: string = import.meta.env.VITE_FIREBASE_VAPID_KEY ?? "";

let app: FirebaseApp;
let messaging: Messaging;

/**
 * Initialise Firebase de façon lazy (évite l'erreur "no projectId" si
 * les variables d'env ne sont pas encore configurées).
 */
function getFirebaseMessaging(): Messaging | null {
  if (!firebaseConfig.projectId) {
    console.warn("[FCM] VITE_FIREBASE_PROJECT_ID non configuré — push désactivé");
    return null;
  }
  if (!app) app = initializeApp(firebaseConfig);
  if (!messaging) messaging = getMessaging(app);
  return messaging;
}

export { getFirebaseMessaging };
export type { Messaging };
