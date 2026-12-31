import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { stockApi } from '../api/stockApi';
import {
  registerForPushNotificationsAsync,
  type PushPermissionStatus,
  type PushRegistrationResult,
} from '../services/notifications';
import { normalizeApiBaseUrl } from '../utils/formatters';

function getDefaultApiBaseUrl(): string {
  // Android emulator maps host localhost to 10.0.2.2; physical devices can edit LAN IP in Settings
  if (Platform.OS === 'android') {
    return 'http://10.0.2.2:5099';
  }
  return 'http://localhost:5099';
}

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'error';

interface AppStoreState {
  watchlist: string[];
  notifyNormal: boolean;
  notifyMirage: boolean;
  apiBaseUrl: string;
  expoPushToken: string | null;
  hasHydrated: boolean;

  pushStatus: PushPermissionStatus;
  pushStatusMessage: string | null;
  syncStatus: SyncStatus;
  syncError: string | null;
  lastSyncedAtUtc: string | null;

  toggleFruit: (fruitId: string) => void;
  setNotifyNormal: (enabled: boolean) => void;
  setNotifyMirage: (enabled: boolean) => void;
  setApiBaseUrl: (url: string) => void;
  setExpoPushToken: (token: string | null) => void;
  applyPushRegistration: (result: PushRegistrationResult) => void;
  refreshPushRegistration: () => Promise<PushRegistrationResult>;
  clearWatchlist: () => void;
  setHasHydrated: (hydrated: boolean) => void;
  syncSubscriptionIfReady: () => Promise<boolean>;
}

export const useAppStore = create<AppStoreState>()(
  persist(
    (set, get) => ({
      watchlist: [],
      notifyNormal: true,
      notifyMirage: true,
      apiBaseUrl: getDefaultApiBaseUrl(),
      expoPushToken: null,
      hasHydrated: false,

      pushStatus: 'idle',
      pushStatusMessage: null,
      syncStatus: 'idle',
      syncError: null,
      lastSyncedAtUtc: null,

      toggleFruit: (fruitId: string) => {
        const normalized = fruitId.trim().toLowerCase();
        if (!normalized) {
          return;
        }
        set((state) => {
          const exists = state.watchlist.includes(normalized);
          const next = exists
            ? state.watchlist.filter((id) => id !== normalized)
            : [...state.watchlist, normalized].sort();
          return { watchlist: next };
        });
        void get().syncSubscriptionIfReady();
      },

      setNotifyNormal: (enabled: boolean) => {
        set({ notifyNormal: enabled });
        void get().syncSubscriptionIfReady();
      },

      setNotifyMirage: (enabled: boolean) => {
        set({ notifyMirage: enabled });
        void get().syncSubscriptionIfReady();
      },

      setApiBaseUrl: (url: string) => {
        set({ apiBaseUrl: normalizeApiBaseUrl(url), syncError: null });
        void get().syncSubscriptionIfReady();
      },

      setExpoPushToken: (token: string | null) => {
        set({ expoPushToken: token });
        if (token) {
          void get().syncSubscriptionIfReady();
        }
      },

      applyPushRegistration: (result: PushRegistrationResult) => {
        set((state) => ({
          pushStatus: result.status,
          pushStatusMessage: result.message,
          expoPushToken: result.token ?? (result.status === 'granted' ? state.expoPushToken : null),
        }));
      },

      refreshPushRegistration: async () => {
        set({
          pushStatus: 'registering',
          pushStatusMessage: 'Đang xin quyền và lấy ExpoPushToken...',
        });

        const result = await registerForPushNotificationsAsync();
        get().applyPushRegistration(result);

        if (result.token) {
          await get().syncSubscriptionIfReady();
        }

        return result;
      },

      clearWatchlist: () => {
        set({ watchlist: [] });
        void get().syncSubscriptionIfReady();
      },

      setHasHydrated: (hydrated: boolean) => {
        set({ hasHydrated: hydrated });
      },

      syncSubscriptionIfReady: async () => {
        const { expoPushToken, apiBaseUrl, watchlist, notifyNormal, notifyMirage } = get();
        if (!expoPushToken) {
          return false;
        }

        set({ syncStatus: 'syncing', syncError: null });

        try {
          const res = await stockApi.subscribeDevice(apiBaseUrl, {
            expoPushToken,
            watchlist,
            notifyNormal,
            notifyMirage,
            isActive: true,
          });
          set({
            syncStatus: 'synced',
            syncError: null,
            lastSyncedAtUtc: res.updatedAtUtc,
          });
          return true;
        } catch (err: unknown) {
          const message =
            err instanceof Error ? err.message : 'Không thể đồng bộ thiết bị lên Backend.';
          set({
            syncStatus: 'error',
            syncError: message,
          });
          return false;
        }
      },
    }),
    {
      name: 'blox-fruit-stock-app-store-v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        watchlist: state.watchlist,
        notifyNormal: state.notifyNormal,
        notifyMirage: state.notifyMirage,
        apiBaseUrl: state.apiBaseUrl,
        expoPushToken: state.expoPushToken,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    },
  ),
);
