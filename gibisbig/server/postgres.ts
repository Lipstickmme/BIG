import postgres from 'postgres';
import { SCHEMA, SCHEMA_VERSION, type Db } from './db.ts';

/** Turns the shared `?` placeholders into Postgres's $1, $2. The app's SQL never has a question mark inside quotes. */
export const numbered = (sql: string) => { let n = 0; return sql.replace(/\?/g, () => `$${++n}`); };

/** Brings databases made by an earlier version up to date. Safe to repeat. */
const CHANGES = `alter table slots add column if not exists extra integer not null default 0;
alter table slots add column if not exists covered integer not null default 0;
alter table users add column if not exists email text;
alter table orders add column if not exists post_ok text;
alter table slots add column if not exists post text;
alter table orders add column if not exists pay_quote text;
alter table orders add column if not exists refund_to text;
alter table orders add column if not exists pay_from text;
alter table orders add column if not exists pay_from_at text;
alter table orders add column if not exists pay_check text;
alter table slots add column if not exists tip integer not null default 0;
alter table crew add column if not exists done text not null default ',';
alter table verifications add column if not exists adult integer not null default 0;
alter table orders add column if not exists gift text;
alter table orders add column if not exists gift_key text;
alter table orders add column if not exists hold integer not null default 0;
alter table orders add column if not exists secret integer not null default 0;
create unique index if not exists orders_gift on orders(gift_key);`;

/**
 * The same tables for Postgres. Supabase can publish tables in `public` to anyone holding its public key, so every
 * table is locked with row level security and no policies. The app itself connects as the owner, which is not affected.
 */
export const POSTGRES_SCHEMA = `${SCHEMA.replace('integer primary key autoincrement', 'bigint generated always as identity primary key')}
${CHANGES}
${[...SCHEMA.matchAll(/create table if not exists (\w+)/g)].map(([, t]) => `alter table ${t} enable row level security;`).join('\n')}
do $$ declare r text; t text; begin
  foreach r in array array['anon','authenticated'] loop
    if exists(select 1 from pg_roles where rolname = r) then
      foreach t in array array[${[...SCHEMA.matchAll(/create table if not exists (\w+)/g)].map(([, t]) => `'${t}'`).join(',')}] loop
        execute format('revoke all on table %I from %I', t, r);
      end loop;
    end if;
  end loop;
end $$;
insert into settings(key,value) values('schema','${SCHEMA_VERSION}') on conflict(key) do update set value=excluded.value;`;

const number = { from: [20, 1700], to: 1700, serialize: String, parse: Number };

export async function openPostgres(address: string): Promise<Db> {
  const url = new URL(address);
  const local = ['localhost', '127.0.0.1'].includes(url.hostname);
  // Extras such as ?sslmode or ?supa are for other tools. This driver would pass them on to the database.
  url.search = '';
  const sql = postgres(url.href, {
    // Supabase's transaction pooler does not keep prepared statements between queries.
    prepare: false, max: 5, idle_timeout: 20,
    // The pooler (Supavisor before 2.10) never answers when a second query is sent on a connection before the first one is done,
    // and every later query then waits behind it. One at a time each, and give up on a silent database instead of hanging.
    max_pipeline: 1, query_timeout: 15,
    connect_timeout: 10, ssl: local ? false : 'require', types: { number }, onnotice: () => {},
  });
  const ready = await sql.unsafe(`select to_regclass('public.settings') is not null as there`);
  const version = ready[0].there ? (await sql.unsafe(`select value from settings where key='schema'`))[0]?.value : null;
  // The lock keeps two servers that start together from creating the tables twice.
  if (version !== SCHEMA_VERSION) await sql.begin(async (t) => { await t.unsafe('select pg_advisory_xact_lock(4102027)'); await t.unsafe(POSTGRES_SCHEMA); });
  return {
    all: async (q, args = []) => (await sql.unsafe(numbered(q), args as any[])).map((r) => ({ ...r })),
    run: async (q, args = []) => (await sql.unsafe(numbered(q), args as any[])).count,
    batch: async (stmts) => void (await sql.begin(async (t) => { for (const [q, args] of stmts) await t.unsafe(numbered(q), args as any[]); })),
  };
}
