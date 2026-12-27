/** The small slice of SQL access the app needs. Implemented by libSQL (server) and sql.js (browser demo). */
export type Row = Record<string, any>;
export interface Db {
  all(sql: string, args?: unknown[]): Promise<Row[]>;
  /** Returns the number of rows changed. */
  run(sql: string, args?: unknown[]): Promise<number>;
  /** All statements succeed or none do. */
  batch(stmts: [string, unknown[]][]): Promise<void>;
}

export const SCHEMA = `
create table if not exists users(
  id text primary key, phone text not null unique, name text not null, pin_hash text not null, pin_salt text not null,
  ref_code text not null unique, referred_by text references users(id), is_admin integer not null default 0, blocked integer not null default 0,
  bank_name text, account_name text, account_number text,
  alert_area text, alert_lat real, alert_lng real, alert_km integer, created_at text not null);
create table if not exists sessions(
  token_hash text primary key, user_id text not null references users(id), expires_at text not null);
create table if not exists throttle(key text primary key, count integer not null, reset_at text not null);
create table if not exists settings(key text primary key, value text not null);
create table if not exists media(
  id text primary key, owner_id text not null references users(id), kind text not null, data text not null, created_at text not null);
create table if not exists verifications(
  user_id text primary key references users(id), id_type text not null, id_number text, id_last4 text not null,
  id_media text, face_media text, status text not null check(status in ('pending','approved','rejected')),
  note text, created_at text not null, decided_at text);
create table if not exists orders(
  id text primary key, number integer not null unique, owner_id text not null references users(id),
  type text not null check(type in ('campaign','shop')), title text not null, spec text not null, quote text not null,
  total integer not null check(total > 0), status text not null check(status in ('awaiting_payment','payment_sent','funded','completed','cancelled')),
  area text, state text, lat real, lng real, date text, start text, hours integer, thumb text, design text,
  created_at text not null, sent_at text, funded_at text, completed_at text,
  pay_method text check(pay_method in ('bank','solana')), pay_usdc real, pay_ref text unique, cancel_reason text,
  refund_due integer not null default 0, refunded_at text);
create index if not exists orders_owner on orders(owner_id);
create index if not exists orders_status on orders(status, date);
create table if not exists slots(
  id text primary key, order_id text not null references orders(id), role text not null, pay integer not null,
  worker_id text references users(id), status text not null check(status in ('open','taken','checked_in','approved','no_show','paid')),
  taken_at text, checked_in_at text, paid_at text);
create index if not exists slots_order on slots(order_id, status);
create unique index if not exists slots_one_per_worker on slots(order_id, worker_id) where worker_id is not null;
create table if not exists referral_earnings(
  order_id text primary key references orders(id), partner_id text not null references users(id),
  profit integer not null, amount integer not null, status text not null check(status in ('due','paid')), created_at text not null, paid_at text);
create table if not exists phones(
  endpoint text primary key, user_id text not null references users(id), p256dh text not null, auth text not null, created_at text not null);
create index if not exists phones_user on phones(user_id);
create table if not exists alerts(
  user_id text not null references users(id), order_id text not null references orders(id), km integer not null,
  created_at text not null, seen_at text, primary key(user_id, order_id));
create table if not exists audit(id integer primary key autoincrement, at text not null, actor text not null, action text not null, target text not null);
`;
