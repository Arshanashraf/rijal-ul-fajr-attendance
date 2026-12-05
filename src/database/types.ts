export type SQLBindValue = string | number | null;

export interface RunResult {
  changes: number;
  lastInsertRowId: number;
}

/**
 * Minimal async database interface shared by expo-sqlite in production
 * and node:sqlite in Jest tests.
 */
export interface DatabaseAdapter {
  execAsync(source: string): Promise<void>;
  runAsync(source: string, params?: SQLBindValue[]): Promise<RunResult>;
  getFirstAsync<T>(source: string, params?: SQLBindValue[]): Promise<T | null>;
  getAllAsync<T>(source: string, params?: SQLBindValue[]): Promise<T[]>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
}
