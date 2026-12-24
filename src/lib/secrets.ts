import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { desktop } from '@/grafana/http';

// Readable after the first unlock, so background widget updates work while the phone is locked.
const options: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

/**
 * Keychain on iOS, Keystore on Android, and the OS credential store on desktop.
 * A plain browser, used only for development, keeps secrets for the session.
 */
export const secrets = {
  async get(key: string): Promise<string | null> {
    if (Platform.OS !== 'web') return SecureStore.getItemAsync(key, options);
    return desktop ? desktop.secrets.get(key) : sessionStorage.getItem(key);
  },
  async set(key: string, value: string): Promise<void> {
    if (Platform.OS !== 'web') return SecureStore.setItemAsync(key, value, options);
    if (desktop) return desktop.secrets.set(key, value);
    sessionStorage.setItem(key, value);
  },
  async remove(key: string): Promise<void> {
    if (Platform.OS !== 'web') return SecureStore.deleteItemAsync(key, options);
    if (desktop) return desktop.secrets.remove(key);
    sessionStorage.removeItem(key);
  },
};
