import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { createClient } from '@supabase/supabase-js';

/**
 * Adaptador de armazenamento seguro em blocos (SecureStore tem limite de 2048 bytes por chave).
 * Em web, usa AsyncStorage como fallback.
 */
const CHUNK_SIZE = 1800;
const CHUNK_COUNT_SUFFIX = '__chunks';

const secureOptions: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
};

function chunkKey(key: string, index: number) {
  return `${key}__chunk_${index}`;
}

async function safeGetSecure(key: string): Promise<string | null> {
  const countRaw = await SecureStore.getItemAsync(`${key}${CHUNK_COUNT_SUFFIX}`, secureOptions);
  if (countRaw) {
    const count = Number(countRaw);
    if (!Number.isInteger(count) || count <= 0) return null;
    const parts: string[] = [];
    for (let i = 0; i < count; i++) {
      const part = await SecureStore.getItemAsync(chunkKey(key, i), secureOptions);
      if (part === null) return null;
      parts.push(part);
    }
    return parts.join('');
  }
  return SecureStore.getItemAsync(key, secureOptions);
}

async function safeRemoveSecure(key: string): Promise<void> {
  const countRaw = await SecureStore.getItemAsync(`${key}${CHUNK_COUNT_SUFFIX}`, secureOptions);
  if (countRaw) {
    const count = Number(countRaw);
    if (Number.isInteger(count) && count > 0) {
      for (let i = 0; i < count; i++) {
        await SecureStore.deleteItemAsync(chunkKey(key, i), secureOptions).catch(() => {});
      }
    }
    await SecureStore.deleteItemAsync(`${key}${CHUNK_COUNT_SUFFIX}`, secureOptions).catch(() => {});
  }
  await SecureStore.deleteItemAsync(key, secureOptions).catch(() => {});
}

const secureStorageAdapter = {
  async getItem(key: string): Promise<string | null> {
    if (Platform.OS === 'web') {
      return AsyncStorage.getItem(key);
    }
    try {
      const secureVal = await safeGetSecure(key);
      if (secureVal !== null) return secureVal;
      // Migração transparente de sessões antigas salvas no AsyncStorage
      const legacy = await AsyncStorage.getItem(key);
      if (legacy !== null) {
        await secureStorageAdapter.setItem(key, legacy);
        await AsyncStorage.removeItem(key).catch(() => {});
        return legacy;
      }
      return null;
    } catch {
      return null;
    }
  },
  async setItem(key: string, value: string): Promise<void> {
    if (Platform.OS === 'web') {
      await AsyncStorage.setItem(key, value);
      return;
    }
    try {
      await safeRemoveSecure(key);
      if (value.length <= CHUNK_SIZE) {
        await SecureStore.setItemAsync(key, value, secureOptions);
      } else {
        const count = Math.ceil(value.length / CHUNK_SIZE);
        for (let i = 0; i < count; i++) {
          const slice = value.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
          await SecureStore.setItemAsync(chunkKey(key, i), slice, secureOptions);
        }
        await SecureStore.setItemAsync(`${key}${CHUNK_COUNT_SUFFIX}`, String(count), secureOptions);
      }
    } catch {
      // Não derruba o app em caso de falha transitória do keychain
    }
  },
  async removeItem(key: string): Promise<void> {
    if (Platform.OS === 'web') {
      await AsyncStorage.removeItem(key);
      return;
    }
    await safeRemoveSecure(key);
    await AsyncStorage.removeItem(key).catch(() => {});
  },
};

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = createClient(
  supabaseUrl || 'https://api.invalid',
  supabaseAnonKey || 'missing-anon-key',
  {
    auth: {
      storage: secureStorageAdapter,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  }
);
