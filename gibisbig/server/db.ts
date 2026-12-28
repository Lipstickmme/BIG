/** The small slice of SQL access the app needs. Implemented by Postgres (server) and SQLite (browser demo). */
export type Row = Record<string, any>;
export interface Db {
  all(sql: string, args?: unknown[]): Promise<Row[]>;
  /** Returns the number of rows changed. */
  run(sql: string, args?: unknown[]): Promise<number>;
  /** All statements succeed or none do. */
  batch(stmts: [string, unknown[]][]): Promise<void>;
}

/** Change this whenever SCHEMA changes, so servers know to apply it. New columns also go in CHANGES in postgres.ts, for databases that already exist. */
export const SCHEMA_VERSION = '12';
export const SCHEMA = `
create table if not exists users(
  id text primary key, phone text not null unique, name text not null, pin_hash text not null, pin_salt text not null,
  ref_code text not null unique, referred_by text references users(id), is_admin integer not null default 0, blocked integer not null default 0,
  bank_name text, account_name text, account_number text,
  alert_area text, alert_lat double precision, alert_lng double precision, alert_km integer, created_at text not null,
  -- Optional, for the few emails that matter. Accounts are the phone number.
  email text);
create index if not exists users_created on users(created_at);
create table if not exists sessions(
  token_hash text primary key, user_id text not null references users(id), expires_at text not null);
create table if not exists throttle(key text primary key, count integer not null, reset_at text not null);
create table if not exists settings(key text primary key, value text not null);
create table if not exists media(
  id text primary key, owner_id text not null references users(id), kind text not null, data text not null, created_at text not null);
create table if not exists verifications(
  user_id text primary key references users(id), id_type text not null, id_number text, id_last4 text not null,
  id_media text, face_media text, status text not null check(status in ('pending','approved','rejected')),
  note text, created_at text not null, decided_at text,
  -- 1 when the team read the date of birth on the ID and it says 18 or older. 0 on checks made before this was recorded.
  adult integer not null default 0);
create table if not exists orders(
  id text primary key, number integer not null unique, owner_id text not null references users(id),
  type text not null check(type in ('campaign','shop','pass')), title text not null, spec text not null, quote text not null,
  total integer not null check(total > 0), status text not null check(status in ('awaiting_payment','payment_sent','funded','completed','cancelled')),
  -- kind and meeting repeat what is in spec, so lists can read them. margin is the profit apart from the service fee.
  kind text, meeting text, margin integer not null default 0, service integer not null default 0,
  -- A pass: when it runs out, its place in the queue, and the job it got.
  pass_until text, pass_at text, pass_slot text,
  area text, state text, lat double precision, lng double precision, date text, start text, hours integer, thumb text, design text,
  created_at text not null, sent_at text, funded_at text, completed_at text,
  pay_method text check(pay_method in ('bank','solana')), pay_usdc double precision, pay_ref text unique, cancel_reason text,
  refund_due integer not null default 0, refunded_at text,
  -- When the customer said the content creator may post. Adverts need approval from the regulator first.
  post_ok text,
  -- USDC only: the amount, rate and wallet promised to the customer until a set time, and where a refund goes.
  pay_quote text, refund_to text,
  -- The wallet the customer said they pay from, or 'exchange', and when they said so. pay_check is what Solana showed about their transaction.
  pay_from text, pay_from_at text, pay_check text,
  -- A campaign bought for someone else: who it is for and the message, and the secret in the link on their card.
  gift text, gift_key text,
  -- hold=1 keeps a paid gift away from workers, until the person picks a day or the team has agreed the surprise with them.
  hold integer not null default 0,
  -- secret=1 hides the name and picture from workers who have not joined.
  secret integer not null default 0);
create index if not exists orders_owner on orders(owner_id);
create index if not exists orders_status on orders(status, date);
create table if not exists slots(
  id text primary key, order_id text not null references orders(id), role text not null, pay integer not null,
  worker_id text references users(id), status text not null check(status in ('open','taken','checked_in','approved','no_show','paid')),
  -- tip is what the customer added for this worker. It is kept apart from pay, because no fee is taken from it.
  tip integer not null default 0,
  -- extra is paid on top of pay, from the no-show cover fee. covered=1 is a no-show whose place was given to a standby worker.
  extra integer not null default 0, covered integer not null default 0,
  taken_at text, checked_in_at text, paid_at text,
  -- A content creator's link to the video they posted.
  post text);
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
create table if not exists tickets(
  id text primary key, number integer not null unique, user_id text not null references users(id), order_id text references orders(id),
  topic text not null, status text not null check(status in ('open','closed')), created_at text not null, updated_at text not null,
  -- Who still has something to read.
  for_user integer not null default 0, for_team integer not null default 1);
create index if not exists tickets_user on tickets(user_id);
create index if not exists tickets_status on tickets(status, updated_at);
create table if not exists messages(
  id text primary key, ticket_id text not null references tickets(id), user_id text not null references users(id),
  from_team integer not null, body text not null, created_at text not null);
create index if not exists messages_ticket on messages(ticket_id, created_at);
create table if not exists photos(
  id text primary key, order_id text not null references orders(id), user_id text not null references users(id), data text not null,
  -- How far the phone was from the campaign, when the person shared it. The exact spot is never kept.
  km double precision, created_at text not null);
create index if not exists photos_order on photos(order_id, created_at);
create table if not exists reviews(
  order_id text primary key references orders(id), stars integer not null check(stars between 1 and 5), words text not null,
  -- share: the customer lets us show it. shown: the team put it on the home page.
  share integer not null default 0, shown integer not null default 0, created_at text not null);
create table if not exists crew(
  user_id text primary key references users(id), state text not null, area text not null, skills text not null, days text not null, about text not null,
  -- applied, then vetted, then trained. Only the team moves someone on.
  status text not null check(status in ('applied','vetted','trained','declined')), note text,
  -- show: the worker agreed to be on the public list. photo_ok: 0 the team has not looked at the photo, 1 fine to show, 2 not.
  show integer not null default 0, photo text, photo_at text, photo_ok integer not null default 0,
  -- told=0: on the waiting list, and not yet told that a place came up.
  told integer not null default 0, created_at text not null, moved_at text,
  -- What this person has done of the training: ,video, once watched to the end, then the id of each question they got right.
  done text not null default ',');
create index if not exists crew_status on crew(status, created_at);
create table if not exists early(
  user_id text primary key references users(id), business text not null, state text not null, plan text not null, created_at text not null);
create table if not exists audit(id integer primary key autoincrement, at text not null, actor text not null, action text not null, target text not null);
`;
