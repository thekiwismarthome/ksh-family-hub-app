import * as SecureStore from 'expo-secure-store';
import type { SecretStore } from '@/core/sync-service';

/** Keeps secrets (the Home Assistant access token) in the phone's protected storage rather than the ordinary database. */
export const phoneSecrets: SecretStore = {
  get: async key => (await SecureStore.getItemAsync(`ksh_${key}`)) ?? null,
  set: async (key, value) => { await SecureStore.setItemAsync(`ksh_${key}`, value); },
  delete: async key => { await SecureStore.deleteItemAsync(`ksh_${key}`); },
};
