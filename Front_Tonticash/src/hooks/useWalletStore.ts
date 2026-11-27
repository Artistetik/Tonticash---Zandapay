// Ce fichier est le "store" (magasin de données) du portefeuille.
// Un store Zustand = une boîte qui contient des données partagées entre tous les composants.
// Quand une donnée change dans ce store, tous les composants qui l'utilisent se mettent à jour.
// Ce store gère : le solde, l'historique des transactions, les dépôts, les retraits.

import { create } from 'zustand'; // Zustand = la bibliothèque de gestion d'état (comme une tirelire globale)
import { api } from '@/lib/api'; // Notre client HTTP pour appeler le backend Laravel
import { toast } from 'sonner';  // Pour afficher des notifications en bas de l'écran

// ── Types TypeScript : on définit la forme des données ────────────────────────

// Une transaction de portefeuille (une ligne dans l'historique)
export interface WalletTransaction {
  id: number;                                              // L'identifiant unique de la transaction
  user_id: number;                                         // L'identifiant de l'utilisateur
  wallet_id: number;                                       // L'identifiant du portefeuille
  plan_id: number | null;                                  // L'identifiant du plan lié (null si aucun)
  type: 'deposit' | 'lock' | 'release' | 'withdrawal';    // Le type : dépôt, blocage, déblocage, retrait
  amount: number;                                          // Le montant en FCFA
  balance_before: number | null;                           // Le solde avant l'opération
  balance_after: number | null;                            // Le solde après l'opération
  status: 'pending' | 'completed' | 'failed';             // L'état : en attente, complété, échoué
  payment_method: string;                                  // La méthode de paiement (ex: "moov", "mtn")
  reference_id: string;                                    // Un code unique pour retrouver cette transaction
  feda_reference: string | null;                           // La référence FedaPay (null si pas encore confirmé)
  description: string | null;                              // Une description textuelle de l'opération
  created_at: string;                                      // La date de création (format ISO)
  plan?: { id: number; name: string } | null;             // Le plan lié (optionnel)
}

// Le résumé du portefeuille (les soldes actuels)
export interface WalletSummary {
  available_balance: number; // Argent disponible (peut être retiré ou utilisé)
  locked_balance: number;    // Argent bloqué (dans des plans d'épargne, non disponible)
  total_balance: number;     // Total = disponible + bloqué
}

// La forme complète du store (ce qu'il contient et ce qu'il peut faire)
interface WalletState {
  summary: WalletSummary;           // Les soldes actuels du portefeuille
  transactions: WalletTransaction[]; // La liste des transactions (historique)
  isLoading: boolean;               // true = on est en train de charger des données

  // Les actions disponibles (les fonctions qu'on peut appeler)
  fetchWallet: () => Promise<void>; // Recharger les transactions et le solde complet
  fetchSummary: () => Promise<void>; // Recharger uniquement le résumé des soldes
  deposit: (amount: number) => Promise<{ payment_url: string } | null>; // Initier un dépôt
  withdraw: (data: { amount: number; payment_method: string; phone_number: string }) => Promise<boolean>; // Initier un retrait
  fundPlan: (data: { plan_id: number; amount: number }) => Promise<boolean>; // Alimenter un plan
}

// ── Création du store ─────────────────────────────────────────────────────────
// create() de Zustand crée le store avec ses données initiales et ses actions
export const useWalletStore = create<WalletState>((set, get) => ({

  // ── Données initiales ─────────────────────────────────────────────────────
  summary: { available_balance: 0, locked_balance: 0, total_balance: 0 }, // Soldes à 0 au départ
  transactions: [],   // Pas de transactions au départ (tableau vide)
  isLoading: false,   // Pas de chargement au départ

  // ── Action : charger le portefeuille complet ──────────────────────────────
  // Appelée quand on arrive sur la page portefeuille
  fetchWallet: async () => {
    set({ isLoading: true }); // On active l'indicateur de chargement
    try {
      const response = await api.get('/wallet'); // Appel GET /wallet au backend
      set({
        summary: response.data.wallet,          // On met à jour les soldes
        transactions: response.data.transactions, // On met à jour l'historique
      });
    } catch (error) {
      console.error('Error fetching wallet:', error); // On log l'erreur (visible dans la console du navigateur)
    } finally {
      set({ isLoading: false }); // Dans tous les cas, on désactive le chargement
    }
  },

  // ── Action : charger uniquement le résumé des soldes ─────────────────────
  // Appelée pour rafraîchir les soldes sans recharger tout l'historique
  fetchSummary: async () => {
    try {
      const response = await api.get('/wallet/summary'); // Appel GET /wallet/summary
      set({ summary: response.data }); // On met à jour uniquement les soldes
    } catch (error) {
      console.error('Error fetching wallet summary:', error);
    }
  },

  // ── Action : initier un dépôt ─────────────────────────────────────────────
  // L'utilisateur veut ajouter de l'argent via FedaPay
  deposit: async (amount: number) => {
    try {
      const response = await api.post('/transactions/deposit', { amount }); // POST /transactions/deposit

      if (response.data.payment_url) {
        // Le backend a créé une transaction FedaPay et nous donne l'URL de paiement
        toast.info('Redirection vers FedaPay pour le paiement...'); // Notification bleue
        window.location.href = response.data.payment_url; // On redirige l'utilisateur vers FedaPay
        return response.data; // On retourne les données (contient payment_url)
      }
      return null; // Si pas d'URL, on retourne null
    } catch (error: any) {
      // Gestion des erreurs : on regarde si c'est un blocage anti-fraude
      const data = error.response?.data;                         // Les données de l'erreur
      const message = data?.message || 'Erreur lors du dépôt'; // Message d'erreur (ou message par défaut)

      if (data?.fraud_blocked) {
        // Si le backend a bloqué pour raison de fraude → notification orange (warning)
        // On l'affiche 7 secondes (plus longtemps que normal) car c'est important
        toast.warning(message, { duration: 7000 });
      } else {
        // Erreur technique normale → notification rouge (error)
        toast.error(message);
      }
      return null;
    }
  },

  // ── Action : initier un retrait ───────────────────────────────────────────
  // L'utilisateur veut retirer de l'argent vers son mobile money
  withdraw: async (data) => {
    try {
      const response = await api.post('/transactions/withdraw', data); // POST /transactions/withdraw
      toast.success('Demande de retrait envoyée ! Vous recevrez votre argent sous peu.'); // Notification verte
      await get().fetchWallet(); // On recharge le portefeuille pour montrer le nouveau solde
      return true; // Succès
    } catch (error: any) {
      const errData = error.response?.data;                          // Les données de l'erreur
      const message = errData?.message || 'Erreur lors du retrait'; // Message d'erreur

      if (errData?.fraud_blocked) {
        // Bloqué pour raison de fraude → notification orange longue
        toast.warning(message, { duration: 7000 });
      } else {
        // Erreur technique → notification rouge
        toast.error(message);
      }
      return false; // Échec
    }
  },

  // ── Action : alimenter un plan d'épargne ──────────────────────────────────
  // L'utilisateur transfère de l'argent depuis son portefeuille vers un plan
  fundPlan: async (data) => {
    try {
      const response = await api.post('/transactions/fund-plan', data); // POST /transactions/fund-plan
      toast.success('Plan alimenté ! Votre épargne progresse.'); // Notification verte de succès
      set({ summary: response.data.wallet }); // On met à jour les soldes (l'argent a changé de poche)
      return true; // Succès
    } catch (error: any) {
      const message = error.response?.data?.message || 'Erreur lors de l\'alimentation du plan';
      toast.error(message); // Notification rouge d'erreur
      return false; // Échec
    }
  },
}));
