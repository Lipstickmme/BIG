/** Development and tests only: Postgres inside Node, so nothing has to be installed. */
import { PGlite } from '@electric-sql/pglite';
import type { Db } from './db.ts';
import { numbered, POSTGRES_SCHEMA } from './postgres.ts';

export async function openLocal(folder?: string): Promise<Db> {
  const pg = await PGlite.create(folder, { parsers: { 20: Number, 1700: Number } });
  await pg.exec(POSTGRES_SCHEMA);
  return {
    all: async (q, args = []) => (await pg.query<Record<string, any>>(numbered(q), args as any[])).rows,
    run: async (q, args = []) => (await pg.query(numbered(q), args as any[])).affectedRows ?? 0,
    batch: async (stmts) => pg.transaction(async (t) => { for (const [q, args] of stmts) await t.query(numbered(q), args as any[]); }),
  };
}
