import * as Crypto from 'expo-crypto';

/**
 * Generates a UUID v4 using expo-crypto when available, with a standard
 * RFC 4122 fallback for test or non-native environments.
 */
export function generateId(): string {
  try {
    if (typeof Crypto.randomUUID === 'function') {
      const uuid = Crypto.randomUUID();
      if (typeof uuid === 'string' && uuid.length >= 32) {
        return uuid;
      }
    }
  } catch {
    // Fall through to JS fallback
  }

  if (typeof globalThis.crypto?.randomUUID === 'function') {
    const uuid = globalThis.crypto.randomUUID();
    if (typeof uuid === 'string' && uuid.length >= 32) {
      return uuid;
    }
  }

  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const r = Math.floor(Math.random() * 16);
    const v = char === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}
