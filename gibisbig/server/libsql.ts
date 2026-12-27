import { createClient } from '@libsql/client';
import { SCHEMA, type Db } from './db.ts';

export async function openLibsql(url: string, authToken?: string): Promise<Db> {
  const c = createClient({ url, authToken });
  await c.executeMultiple(SCHEMA);
  return {
    all: async (sql, args = []) => (await c.execute({ sql, args: args as any })).rows.map((r) => ({ ...r })),
    run: async (sql, args = []) => (await c.execute({ sql, args: args as any })).rowsAffected,
    batch: async (stmts) => void (await c.batch(stmts.map(([sql, args]) => ({ sql, args: args as any })), 'write')),
  };
}
