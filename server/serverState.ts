import type { Db } from './db';

export class ServerStateStore {
  constructor(private db: Db) {}

  transaction(run: () => void): void {
    this.db.transaction(run)();
  }

  get<T>(key: string): T | undefined {
    const row = this.db.prepare('SELECT value FROM server_state WHERE key = ?').get(key) as { value: string } | undefined;
    return row && JSON.parse(row.value);
  }

  set(key: string, value: unknown): void {
    this.db.prepare('INSERT OR REPLACE INTO server_state(key, value) VALUES (?, ?)').run(key, JSON.stringify(value));
  }

  listByPrefix<T>(prefix: string): { key: string; value: T }[] {
    const rows = this.db.prepare('SELECT key, value FROM server_state WHERE instr(key, ?) = 1 ORDER BY key')
      .all(prefix) as { key: string; value: string }[];
    return rows.map(row => ({ key: row.key, value: JSON.parse(row.value) }));
  }
}
