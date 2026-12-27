/** The browser preview's database. The app's SQL is kept to what Postgres and SQLite both understand. */
import initSqlJs from 'sql.js/dist/sql-asm.js';
import { SCHEMA, type Db } from './db.ts';

export async function openSqlite(saved: Uint8Array | null, onChange: (save: () => Uint8Array) => void = () => {}): Promise<Db> {
  const raw = new (await initSqlJs()).Database(saved ?? undefined);
  raw.exec(SCHEMA);
  const run = (sql: string, args: unknown[] = []) => { raw.run(sql, args as any); return raw.getRowsModified(); };
  const changed = () => onChange(() => raw.export());
  return {
    async all(sql, args = []) { const st = raw.prepare(sql); try { st.bind(args as any); const out = []; while (st.step()) out.push(st.getAsObject()); return out; } finally { st.free(); } },
    async run(sql, args) { const n = run(sql, args); changed(); return n; },
    async batch(list) { raw.exec('begin'); try { for (const [sql, args] of list) run(sql, args); raw.exec('commit'); } catch (e) { raw.exec('rollback'); throw e; } changed(); },
  };
}
