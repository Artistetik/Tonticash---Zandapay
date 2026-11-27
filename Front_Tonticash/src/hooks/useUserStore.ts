import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface UserData {
  id: number;
  name: string;
  phone: string;
  email?: string;
  role: string;
  profileImage: string | null;
  two_factor_enabled?: boolean;
  kyc_status?: string;
  civility?: string;
  country?: string;
  date_of_birth?: string;
  wallet?: {
    available_balance: number;
    locked_balance: number;
  };
}

const DEFAULT_USER: UserData = {
  id: 0,
  name: "",
  phone: "",
  email: "",
  role: "user",
  profileImage: null,
};

interface UserState {
  user: UserData;
  setUser: (user: UserData) => void;
  updateUser: (updates: Partial<UserData>) => void; // Local update
  syncUser: () => Promise<void>; // Fetch from API
  updateUserProfile: (data: Partial<UserData> & { profileImage?: string | null }) => Promise<boolean>; // Send to API
  setUserOnRegister: (name: string, phone: string, email: string) => void;
  clearUser: () => void;
  isLoggedIn: () => boolean;
  isLoading: boolean;
}

export const useUserStore = create<UserState>()(
  persist(
    (set, get) => ({
      user: DEFAULT_USER,
      isLoading: false,

      setUser: (user) => set({ user }),

      updateUser: (updates) => set((state) => ({
        user: { ...state.user, ...updates }
      })),

      syncUser: async () => {
        set({ isLoading: true });
        try {
          const response = await import('@/lib/api').then(m => m.api.get('/me'));
          const userData = response.data;
          set({
            user: {
              ...userData,
              profileImage: userData.profile_photo_path
                ? (userData.profile_photo_path.startsWith('/avatars/')
                  ? userData.profile_photo_path
                  : `${import.meta.env.VITE_API_URL || 'http://localhost:8000'}/${userData.profile_photo_path}`)
                : null
            },
            isLoading: false
          });
        } catch (error) {
          console.error('Failed to sync user:', error);
          set({ isLoading: false });
        }
      },

      updateUserProfile: async (data: Partial<UserData>) => {
        try {
          const api = (await import('@/lib/api')).api;
          const response = await api.post('/user/profile', data);
          const updatedUser = response.data.user;

          set((state) => ({
            user: {
              ...state.user,
              ...updatedUser,
              profileImage: updatedUser.profile_photo_path
                ? (updatedUser.profile_photo_path.startsWith('/avatars/')
                  ? updatedUser.profile_photo_path
                  : `${import.meta.env.VITE_API_URL || 'http://localhost:8000'}/${updatedUser.profile_photo_path}`)
                : null
            }
          }));
          return true;
        } catch (error) {
          console.error('Failed to update profile:', error);
          throw error;
        }
      },

      setUserOnRegister: (name, phone, email) => set({
        user: { id: 0, name, phone, email, role: 'user', profileImage: null }
      }),

      clearUser: () => set({ user: DEFAULT_USER }),

      isLoggedIn: () => {
        const { user } = get();
        return !!user.phone && !!user.email;
      },
    }),
    {
      name: 'zandapay_user',
    }
  )
);
