import * as Crypto from 'expo-crypto';

import { getDatabase } from '@/database/db';
import { SettingsRepository } from '@/database/repositories/SettingsRepository';
import { DatabaseAdapter } from '@/database/types';

const KEY_PIN_ENABLED = 'pin_enabled';
const KEY_PIN_HASH = 'pin_hash';
const KEY_PIN_SALT = 'pin_salt';

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function hashPinWithSalt(pin: string, salt: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}:${pin}`);
}

export const SecurityService = {
  async isPinEnabled(dbArg?: DatabaseAdapter): Promise<boolean> {
    const db = dbArg ?? (await getDatabase());
    const enabled = await SettingsRepository.get(KEY_PIN_ENABLED, db);
    const hash = await SettingsRepository.get(KEY_PIN_HASH, db);
    const salt = await SettingsRepository.get(KEY_PIN_SALT, db);
    return enabled === '1' && Boolean(hash) && Boolean(salt);
  },

  async setPin(pin: string, dbArg?: DatabaseAdapter): Promise<void> {
    if (!/^\d{4,6}$/.test(pin)) {
      throw new Error('PIN must be 4 to 6 digits.');
    }
    const db = dbArg ?? (await getDatabase());
    const salt = bytesToHex(Crypto.getRandomBytes(16));
    const hash = await hashPinWithSalt(pin, salt);

    await db.withTransactionAsync(async () => {
      await SettingsRepository.set(KEY_PIN_SALT, salt, db);
      await SettingsRepository.set(KEY_PIN_HASH, hash, db);
      await SettingsRepository.set(KEY_PIN_ENABLED, '1', db);
    });
  },

  async verifyPin(pin: string, dbArg?: DatabaseAdapter): Promise<boolean> {
    const db = dbArg ?? (await getDatabase());
    const salt = await SettingsRepository.get(KEY_PIN_SALT, db);
    const storedHash = await SettingsRepository.get(KEY_PIN_HASH, db);
    if (!salt || !storedHash) {
      return false;
    }
    const candidateHash = await hashPinWithSalt(pin, salt);
    return candidateHash === storedHash;
  },

  async disablePin(currentPin: string, dbArg?: DatabaseAdapter): Promise<void> {
    const db = dbArg ?? (await getDatabase());
    const ok = await SecurityService.verifyPin(currentPin, db);
    if (!ok) {
      throw new Error('Incorrect current PIN.');
    }
    await db.withTransactionAsync(async () => {
      await SettingsRepository.remove(KEY_PIN_ENABLED, db);
      await SettingsRepository.remove(KEY_PIN_HASH, db);
      await SettingsRepository.remove(KEY_PIN_SALT, db);
    });
  },
};
