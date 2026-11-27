import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { registerSW } from "virtual:pwa-register";

// Enregistrement du Service Worker avec mise à jour automatique.
// Quand une nouvelle version est détectée, le SW se met à jour en arrière-plan.
registerSW({
  onNeedRefresh() {
    // Nouvelle version disponible — on recharge silencieusement
    // (l'utilisateur verra la nouvelle version au prochain chargement)
  },
  onOfflineReady() {
    console.info("Zandapay est prêt pour une utilisation hors ligne.");
  },
  onRegisteredSW(swScriptUrl, registration) {
    // Vérification périodique des mises à jour toutes les heures
    if (registration) {
      setInterval(() => {
        registration.update();
      }, 60 * 60 * 1000);
    }
  },
});

createRoot(document.getElementById("root")!).render(<App />);
