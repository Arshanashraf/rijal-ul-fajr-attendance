import { getDatabase } from '@/database/db';
import { DatabaseAdapter } from '@/database/types';
import { AppSetting } from '@/types/domain';

const SENSITIVE_SETTING_KEYS = new Set(['pin_hash', 'pin_salt']);

export const SettingsRepository = {
  async get(key: string, dbArg?: DatabaseAdapter): Promise<string | null> {
    const db = dbArg ?? (await getDatabase());
    const row = await db.getFirstAsync<{ value: string }>(
      'SELECT value FROM app_settings WHERE key = ?;',
      [key]
    );
    return row?.value ?? null;
  },

  async set(key: string, value: string, dbArg?: DatabaseAdapter): Promise<void> {
    const db = dbArg ?? (await getDatabase());
    await db.runAsync(
      `INSERT INTO app_settings (key, value)
       VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value;`,
      [key, value]
    );
  },

  async remove(key: string, dbArg?: DatabaseAdapter): Promise<void> {
    const db = dbArg ?? (await getDatabase());
    await db.runAsync('DELETE FROM app_settings WHERE key = ?;', [key]);
  },

  async getAllSafeForBackup(dbArg?: DatabaseAdapter): Promise<AppSetting[]> {
    const db = dbArg ?? (await getDatabase());
    const rows = await db.getAllAsync<AppSetting>(
      'SELECT key, value FROM app_settings ORDER BY key ASC;'
    );
    return rows.filter((row) => !SENSITIVE_SETTING_KEYS.has(row.key));
  },
};
