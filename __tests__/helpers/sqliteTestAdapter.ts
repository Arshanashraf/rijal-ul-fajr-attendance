import { setDatabaseForTesting } from '@/database/db';
import { runMigrations } from '@/database/migrations';
import { DatabaseAdapter, RunResult, SQLBindValue } from '@/database/types';

interface NodeSqliteStatement {
  run(...params: SQLBindValue[]): { changes: number | bigint; lastInsertRowid: number | bigint };
  get(...params: SQLBindValue[]): unknown;
  all(...params: SQLBindValue[]): unknown[];
}

interface NodeSqliteDatabase {
  exec(sql: string): void;
  prepare(sql: string): NodeSqliteStatement;
  close(): void;
}

export async function createInMemoryTestDatabase(): Promise<{
  adapter: DatabaseAdapter;
  close: () => void;
}> {
  // Node 24 built-in SQLite module (no external native addon required)
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { DatabaseSync } = require('node:sqlite') as {
    DatabaseSync: new (path: string) => NodeSqliteDatabase;
  };
  const native = new DatabaseSync(':memory:');
  native.exec('PRAGMA foreign_keys = ON;');

  const adapter: DatabaseAdapter = {
    async execAsync(source: string): Promise<void> {
      native.exec(source);
    },
    async runAsync(source: string, params: SQLBindValue[] = []): Promise<RunResult> {
      const stmt = native.prepare(source);
      const result = stmt.run(...params);
      return {
        changes: Number(result.changes),
        lastInsertRowId: Number(result.lastInsertRowid),
      };
    },
    async getFirstAsync<T>(source: string, params: SQLBindValue[] = []): Promise<T | null> {
      const stmt = native.prepare(source);
      const row = stmt.get(...params) as T | undefined;
      return row ?? null;
    },
    async getAllAsync<T>(source: string, params: SQLBindValue[] = []): Promise<T[]> {
      const stmt = native.prepare(source);
      return stmt.all(...params) as T[];
    },
    async withTransactionAsync(task: () => Promise<void>): Promise<void> {
      native.exec('BEGIN IMMEDIATE;');
      try {
        await task();
        native.exec('COMMIT;');
      } catch (err) {
        native.exec('ROLLBACK;');
        throw err;
      }
    },
  };

  await runMigrations(adapter);
  setDatabaseForTesting(adapter);

  return {
    adapter,
    close: () => {
      setDatabaseForTesting(null);
      native.close();
    },
  };
}
