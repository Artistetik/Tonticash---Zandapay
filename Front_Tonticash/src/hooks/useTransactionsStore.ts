// Ce fichier est le "store" (magasin de données) des transactions.
// Un store Zustand = une boîte partagée entre tous les composants.
// Ce store gère l'historique des transactions et les actions de dépôt, transfert, retrait.
// Il est différent de useWalletStore : celui-ci est plus orienté "opérations financières"
// tandis que useWalletStore est orienté "solde du portefeuille".

import { create } from 'zustand'; // Zustand = bibliothèque de gestion d'état React
import { api } from '@/lib/api'; // Notre client HTTP pour appeler le backend Laravel
import { toast } from 'sonner';  // Pour afficher des notifications en bas de l'écran

// ── Type : une transaction ────────────────────────────────────────────────────
// Décrit la forme d'une transaction telle que retournée par l'API
export interface Transaction {
    id: number;                                          // Identifiant unique de la transaction
    user_id: number;                                     // Identifiant de l'utilisateur
    plan_id: number;                                     // Identifiant du plan lié (0 si aucun)
    type: 'deposit' | 'withdrawal' | 'lock' | 'release'; // Type : dépôt, retrait, blocage, déblocage
    amount: number;                                      // Montant en FCFA
    status: 'pending' | 'completed' | 'failed';         // État : en attente, complété, échoué
    payment_method: string;                              // Méthode de paiement (ex: "moov", "mtn")
    reference_id: string;                                // Code unique de la transaction
    note?: string;                                       // Note optionnelle de l'utilisateur
    created_at: string;                                  // Date de création
    updated_at: string;                                  // Date de dernière modification
    plan?: {
        name: string; // Nom du plan lié (si applicable)
    };
}

// ── Type : la forme complète du store ─────────────────────────────────────────
interface TransactionsState {
    transactions: Transaction[]; // La liste de toutes les transactions de l'utilisateur
    isLoading: boolean;          // true = on est en train de charger

    // Les actions disponibles dans ce store
    fetchHistory: () => Promise<void>;   // Charger l'historique des transactions
    makeDeposit: (data: {               // Faire un dépôt
        amount: number;          // Montant à déposer
        payment_method: string;  // Méthode de paiement
        plan_id?: number;        // Plan lié (optionnel)
        note?: string;           // Note (optionnel)
    }) => Promise<boolean>;
    makeTransfer: (data: { plan_id: number; amount: number }) => Promise<boolean>; // Transférer vers un plan
    makeWithdrawal: (data: {            // Faire un retrait
        plan_id: number;         // Plan d'où vient l'argent
        amount: number;          // Montant à retirer
        payment_method: string;  // Méthode de paiement
        phone_number: string;    // Numéro de téléphone de destination
        note?: string;           // Note (optionnel)
    }) => Promise<boolean>;
}

// ── Création du store ─────────────────────────────────────────────────────────
export const useTransactionsStore = create<TransactionsState>((set) => ({

    // ── Données initiales ─────────────────────────────────────────────────────
    transactions: [],  // Pas de transactions au départ (tableau vide)
    isLoading: false,  // Pas de chargement au départ

    // ── Action : charger l'historique ─────────────────────────────────────────
    // Appelée quand l'utilisateur ouvre la page d'historique des transactions
    fetchHistory: async () => {
        set({ isLoading: true }); // On active l'indicateur de chargement
        try {
            const response = await api.get('/transactions/history'); // GET /transactions/history
            set({ transactions: response.data }); // On met à jour la liste des transactions
        } catch (error) {
            console.error('Error fetching transactions:', error); // On log l'erreur
            // toast.error('Impossible de charger l\'historique'); // Commenté intentionnellement
        } finally {
            set({ isLoading: false }); // Dans tous les cas, on désactive le chargement
        }
    },

    // ── Action : faire un dépôt ───────────────────────────────────────────────
    // L'utilisateur veut ajouter de l'argent dans son portefeuille
    makeDeposit: async (data) => {
        set({ isLoading: true }); // On active le chargement
        try {
            // On prépare le payload (les données à envoyer au backend)
            // On n'envoie PAS payment_method car les dépôts passent toujours par FedaPay
            const payload: Record<string, unknown> = { amount: data.amount }; // Montant obligatoire
            if (data.plan_id) payload.plan_id = data.plan_id; // Plan lié (optionnel)
            if (data.note?.trim()) payload.note = data.note.trim(); // Note (optionnel, sans espaces)

            const response = await api.post('/transactions/deposit', payload); // POST /transactions/deposit

            if (response.data.payment_url) {
                // Le backend a créé la transaction et nous donne l'URL FedaPay pour payer
                toast.info('Redirection vers FedaPay pour le paiement...'); // Notification bleue
                window.location.href = response.data.payment_url; // On redirige vers FedaPay
                return true; // Succès (même si on est redirigé, c'est normal)
            }

            // Si pas d'URL de redirection (cas rare)
            toast.success('Dépôt crédité ! Votre portefeuille a été mis à jour.'); // Notification verte
            return true;

        } catch (error: any) {
            console.error('Error making deposit:', error);
            // On extrait les données de l'erreur HTTP
            const data = error.response?.data;
            const message = data?.message || 'Erreur lors du dépôt'; // Message d'erreur du backend ou message par défaut

            if (data?.fraud_blocked) {
                // Le middleware anti-fraude a bloqué cette opération
                // On affiche une notification orange (warning) plus longue pour attirer l'attention
                toast.warning(message, { duration: 7000 }); // 7 secondes d'affichage
            } else {
                // Erreur technique classique → notification rouge
                toast.error(message);
            }
            return false; // Échec
        } finally {
            set({ isLoading: false }); // Dans tous les cas, on désactive le chargement
        }
    },

    // ── Action : transférer de l'argent vers un plan ──────────────────────────
    // L'utilisateur alimente un plan d'épargne depuis son portefeuille
    makeTransfer: async (data) => {
        set({ isLoading: true }); // On active le chargement
        try {
            await api.post('/transactions/transfer', data); // POST /transactions/transfer avec plan_id + amount
            toast.success('Épargne transférée avec succès ! Votre plan avance.'); // Notification verte
            return true; // Succès
        } catch (error: any) {
            console.error('Error making transfer:', error);
            const message = error.response?.data?.message || 'Erreur lors du transfert';
            toast.error(message); // Notification rouge d'erreur
            return false; // Échec
        } finally {
            set({ isLoading: false }); // On désactive le chargement
        }
    },

    // ── Action : faire un retrait ─────────────────────────────────────────────
    // L'utilisateur veut retirer de l'argent d'un plan vers son mobile money
    makeWithdrawal: async (data) => {
        set({ isLoading: true }); // On active le chargement
        try {
            await api.post('/transactions/withdraw', {
                plan_id: data.plan_id,          // Le plan d'où on retire
                amount: data.amount,            // Le montant à retirer
                payment_method: data.payment_method, // La méthode de paiement (moov/mtn...)
                phone_number: data.phone_number, // Le numéro de téléphone de destination
                // On ajoute la note seulement si elle n'est pas vide (opérateur spread ...)
                ...(data.note?.trim() ? { note: data.note.trim() } : {}),
            });
            toast.success('Demande de retrait envoyée ! Vous serez notifié dès réception.'); // Succès
            return true;
        } catch (error: any) {
            console.error('Error making withdrawal:', error);
            // On extrait les données de l'erreur HTTP
            const data = error.response?.data;
            const message = data?.message || 'Erreur lors du retrait';

            if (data?.fraud_blocked) {
                // Le middleware anti-fraude (RiskCheck) a bloqué ce retrait
                // Notification orange longue (plus visible qu'une notification rouge normale)
                toast.warning(message, { duration: 7000 }); // 7 secondes d'affichage
            } else {
                // Erreur technique classique → notification rouge
                toast.error(message);
            }
            return false; // Échec
        } finally {
            set({ isLoading: false }); // On désactive le chargement dans tous les cas
        }
    },
}));
