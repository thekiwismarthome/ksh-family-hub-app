import * as SQLite from 'expo-sqlite';
import type { Db, Param } from '@/core/db';

/** The phone's SQLite behind the Db interface. */
export async function openExpoDb(name = 'family-hub.db'): Promise<Db> {
  const raw = await SQLite.openDatabaseAsync(name);
  await raw.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  return {
    exec: sql => raw.execAsync(sql),
    run: async (sql, params: Param[] = []) => { await raw.runAsync(sql, params); },
    all: <T,>(sql: string, params: Param[] = []) => raw.getAllAsync<T>(sql, params),
    first: <T,>(sql: string, params: Param[] = []) => raw.getFirstAsync<T>(sql, params),
    transaction: work => raw.withTransactionAsync(work),
  };
}
