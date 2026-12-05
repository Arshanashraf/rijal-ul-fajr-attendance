import * as SQLite from 'expo-sqlite';

import { runMigrations } from '@/database/migrations';
import { DatabaseAdapter, RunResult, SQLBindValue } from '@/database/types';

const DATABASE_NAME = 'rijal_ul_fajr.db';

function wrapExpoDatabase(sqliteDb: SQLite.SQLiteDatabase): DatabaseAdapter {
  return {
    execAsync: (source: string) => sqliteDb.execAsync(source),
    runAsync: async (source: string, params: SQLBindValue[] = []): Promise<RunResult> => {
      const result = await sqliteDb.runAsync(source, params);
      return {
        changes: result.changes,
        lastInsertRowId: result.lastInsertRowId,
      };
    },
    getFirstAsync: <T>(source: string, params: SQLBindValue[] = []): Promise<T | null> =>
      sqliteDb.getFirstAsync<T>(source, params),
    getAllAsync: <T>(source: string, params: SQLBindValue[] = []): Promise<T[]> =>
      sqliteDb.getAllAsync<T>(source, params),
    withTransactionAsync: (task: () => Promise<void>) => sqliteDb.withExclusiveTransactionAsync(task),
  };
}

let dbInstance: DatabaseAdapter | null = null;
let dbInitPromise: Promise<DatabaseAdapter> | null = null;

export async function getDatabase(): Promise<DatabaseAdapter> {
  if (dbInstance) {
    return dbInstance;
  }

  if (!dbInitPromise) {
    dbInitPromise = (async () => {
      const nativeDb = await SQLite.openDatabaseAsync(DATABASE_NAME);
      const adapter = wrapExpoDatabase(nativeDb);
      await adapter.execAsync('PRAGMA journal_mode = WAL;');
      await adapter.execAsync('PRAGMA foreign_keys = ON;');
      await runMigrations(adapter);
      dbInstance = adapter;
      return adapter;
    })();
  }

  return dbInitPromise;
}

/**
 * Allows injecting an in-memory SQLite adapter in automated tests.
 */
export function setDatabaseForTesting(adapter: DatabaseAdapter | null): void {
  dbInstance = adapter;
  dbInitPromise = null;
}
