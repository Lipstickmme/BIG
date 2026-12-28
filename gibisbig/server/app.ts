import { DAYS, DEFAULT_SETTINGS, ID_TYPES, MAX_PEOPLE, onDay, openPlaces, PLACEHOLDERS, PUBLIC_SKILLS, SKILLS, SPECIALS, WHATSAPP_LINK, withDefaults, type IdType, type Settings } from '../shared/config.ts';
import { ANSWERS, DRAFT_QUESTIONS, MAX_QUESTIONS, WATCHED, type Question } from '../shared/training.ts';
import { findSignature, isAddress } from '../shared/solana.ts';
import { PACKAGES } from '../shared/packages.ts';
import { checkCampaign, checkGift, checkPick, earlyQuote, firstGiftDay, isExpress, isOver, MAX_GIFT_MESSAGE, NO_EXTRAS, notAGift, notForDancers, passQuote, peopleFor, PICKED_LATER, PRODUCTS, quoteCampaign, quoteCart, RUSH_HOURS, smallPackage, tiktokLink, USDC_HOLD_HOURS, usdcFor, type CampaignSpec, type CartItem, type Gift, type Quote, type UsdcQuote } from '../shared/pricing.ts';
import { hashPin, newId, randomToken, sameText, seal, sha256, unseal } from './crypto.ts';
import type { Db, Row } from './db.ts';
import type { Pusher } from './push.ts';
import type { Mailer } from './mail.ts';
import type { Chain, UsdcMove } from './chain.ts';
import { ALERT_KM, kmBetween } from '../shared/geo.ts';

export interface Ctx {
  db: Db;
  /** Protects PINs, sessions and ID photos. Losing it makes stored ID photos unreadable. */
  secret: string;
  adminPhones: string[];
  /** Needed, along with an admin phone number, to open an admin account. */
  adminKey: string;
  /** Browser demo: lets a job be checked in before its date. */
  demo?: boolean;
  secure?: boolean;
  /** Phone notifications. Left out in the demo and in tests that do not need them. */
  push?: Pusher;
  /** Email for important events. Left out until RESEND_API_KEY is set. */
  mail?: Mailer;
  /** Looks up USDC payments on Solana. Left out in the demo. */
  chain?: Chain;
  now?: () => Date;
}

class Problem extends Error { constructor(message: string, public status = 400) { super(message); } }
const need: (ok: unknown, message: string, status?: number) => asserts ok = (ok, message, status) => { if (!ok) throw new Problem(message, status); };
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const COOKIE = 'gibisbig_session';
const MAX_IMAGE = 1_600_000;
const isImage = (v: unknown, max = MAX_IMAGE): v is string =>
  typeof v === 'string' && v.length <= max && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v);

export function cleanPhone(raw: unknown): string {
  const s = str(raw, 30).replace(/[\s()-]/g, '');
  const n = /^0[789]\d{9}$/.test(s) ? `+234${s.slice(1)}` : /^234[789]\d{9}$/.test(s) ? `+${s}` : s.replace(/^\+2340/, '+234');
  need(/^\+[1-9]\d{8,14}$/.test(n) && (!n.startsWith('+234') || /^\+234[789]\d{9}$/.test(n)), 'Enter a valid phone number, such as 0803 123 4567.');
  return n;
}

interface Call { ctx: Ctx; db: Db; body: any; user: Row | null; now: string; today: string; ip: string; token: string | null; setCookie: (v: string | null) => void }
type Handler = (c: Call) => Promise<unknown>;

export async function getSettings(db: Db, today: string): Promise<Settings> {
  const [r] = await db.all(`select value from settings where key='settings'`);
  if (!r) return onDay(structuredClone(DEFAULT_SETTINGS), today);
  return onDay(withDefaults(JSON.parse(r.value)), today);
}

const audit = (actor: string, action: string, target: string, at: string): [string, unknown[]] =>
  ['insert into audit(at,actor,action,target) values(?,?,?,?)', [at, actor, action, target]];

/** Counts an attempt and refuses once the limit is passed. */
async function throttle(c: Call, key: string, limit: number, minutes: number) {
  const reset = new Date(Date.parse(c.now) + minutes * 60_000).toISOString();
  await c.db.run(
    `insert into throttle(key,count,reset_at) values(?,1,?) on conflict(key) do update set
       count = case when throttle.reset_at <= ? then 1 else throttle.count + 1 end, reset_at = case when throttle.reset_at <= ? then excluded.reset_at else throttle.reset_at end`,
    [key, reset, c.now, c.now]);
  const [t] = await c.db.all('select count from throttle where key=?', [key]);
  need(t.count <= limit, minutes >= 1440 ? 'Too many tries today. Please try again tomorrow, or contact GIBISBIG.' : `Too many tries. Please wait ${minutes} minutes and try again.`, 429);
}

/** A 5 digit code is short, so guesses are limited per quarter hour and per day. Getting it right clears both. */
async function limitGuesses(c: Call, name: string) {
  await throttle(c, name, 5, 15);
  await throttle(c, `${name}:day`, 20, 1440);
}
const clearGuesses = (name: string): [string, unknown[]] => ['delete from throttle where key in (?,?)', [name, `${name}:day`]];

const hoursBefore = (c: Call, hours: number) => new Date(Date.parse(c.now) - hours * 3600_000).toISOString();
/** The sign-up that has to grow old before the next person can join, or nothing when there is room. */
const lastPlace = async (c: Call, s: Settings['signups']): Promise<string | undefined> =>
  (await c.db.all('select created_at from users where created_at>? order by created_at desc limit 1 offset ?', [hoursBefore(c, s.hours), s.limit - 1]))[0]?.created_at;
/** Counts someone who could not join, for the Team desk, and gives the message to show them. */
async function turnAway(c: Call, s: Settings['signups']) {
  await c.db.run(
    `insert into throttle(key,count,reset_at) values('signups:away',1,?) on conflict(key) do update set
       count = case when throttle.reset_at <= ? then 1 else throttle.count + 1 end, reset_at = case when throttle.reset_at <= ? then excluded.reset_at else throttle.reset_at end`,
    [hoursBefore(c, -24), c.now, c.now]);
  return { full: s.message };
}

async function startSession(c: Call, userId: string) {
  const token = randomToken();
  const expires = new Date(Date.parse(c.now) + 30 * 86400_000).toISOString();
  await c.db.run('insert into sessions(token_hash,user_id,expires_at) values(?,?,?)', [await sha256(token), userId, expires]);
  c.setCookie(token);
  // Old sign-ins and counters, some with an internet address in them, are not kept once they have run out.
  await c.db.batch([['delete from sessions where expires_at<=?', [c.now]], ['delete from throttle where reset_at<=?', [c.now]]]);
}

async function me(c: Call, id: string) {
  const [[u], [v]] = await Promise.all([
    c.db.all('select id,phone,name,ref_code,is_admin,bank_name,account_name,account_number,alert_area,alert_lat,alert_lng,alert_km,email from users where id=?', [id]),
    c.db.all('select id_type,id_last4,status,note,adult from verifications where user_id=?', [id]),
  ]);
  return { ...u, is_admin: !!u.is_admin, verification: v ?? null };
}

const user = (c: Call) => { need(c.user, 'Please sign in first.', 401); return c.user; };
const admin = (c: Call) => { const u = user(c); need(u.is_admin, 'Only the GIBISBIG team can do that.', 403); return u; };
const orderFor = async (c: Call) => {
  const u = user(c);
  const [o] = await c.db.all('select * from orders where id=?', [str(c.body.id, 40)]);
  need(o && (o.owner_id === u.id || u.is_admin), 'We could not find that order.', 404);
  return o;
};
const goodPin = (pin: string) => {
  need(/^\d{5}$/.test(pin), 'Your code is 5 digits.');
  need(!easyPin(pin), 'That code is too easy to guess. Pick another.');
};
const easyPin = (pin: string) => /^(\d)\1{4}$/.test(pin) || ['12345', '54321', '01234'].includes(pin);
/** Asks for the code again before anything that could send money to the wrong place. */
async function confirmPin(c: Call, pin: unknown) {
  if (c.ctx.demo) return;
  const u = user(c);
  await limitGuesses(c, `confirm:${u.id}`);
  const [r] = await c.db.all('select pin_hash,pin_salt from users where id=?', [u.id]);
  need(sameText(await hashPin(str(pin, 10), r.pin_salt, c.ctx.secret), r.pin_hash), 'That is not your 5 digit code.', 403);
  await c.db.run(...clearGuesses(`confirm:${u.id}`));
}
/** Turns typed text into a safe "contains" search. */
const like = (v: unknown) => `%${str(v, 60).toLowerCase().replace(/[\\%_]/g, '\\$&')}%`;
const PAGE = 40;
const pageOf = (c: Call) => (Number.isInteger(c.body.page) && c.body.page > 0 ? Math.min(c.body.page, 10_000) : 0) * PAGE;
/** Turns a phone typed as 0803... into the +234803... it is stored as, so it can be searched. */
const phoneLike = (v: unknown) => like(str(v, 30).replace(/[\s()-]/g, '').replace(/^0(?=\d)/, '+234'));

/** Two orders made at the same moment can pick the same invoice number. The loser simply tries the next one. */
async function numberSafe<T>(make: () => Promise<T>): Promise<T> {
  for (let i = 0; ; i++) try { return await make(); } catch (e) { if (i > 5 || !/unique/i.test(String((e as Error).message))) throw e; }
}

const parse = (o: Row): Row => ({ ...o, gift: o.gift ? JSON.parse(o.gift) : null, pay_quote: o.pay_quote ? JSON.parse(o.pay_quote) : null, pay_check: o.pay_check ? JSON.parse(o.pay_check) : null, spec: JSON.parse(o.spec), quote: JSON.parse(o.quote), design: o.design ? JSON.parse(o.design) : null });

const tailed = (usdc: number, n: number) => Math.round(usdc * 10_000 + (n % 99) + 1) / 10_000;
/** Whether another invoice that is still open asks for exactly this much USDC. */
const sameAmount = async (c: Call, usdc: number, id: string) =>
  (await c.db.all(`select 1 from orders where status in ('awaiting_payment','payment_sent') and id<>? and pay_quote like ? limit 1`, [id, `{"usdc":${usdc},%`])).length > 0;

/** What Solana shows about a payment. ok: it is this customer's. look: the team should read `says` first. wait: not visible yet. bad: it cannot be theirs. */
interface PayCheck { state: 'ok' | 'look' | 'wait' | 'bad'; says: string }
async function checkUsdc(c: Call, o: Row, quote: UsdcQuote, ref: string): Promise<PayCheck | null> {
  if (!c.ctx.chain) return null;
  let tx: UsdcMove | null;
  try { tx = await c.ctx.chain(ref); } catch (e) { console.error('solana check failed', e); return { state: 'wait', says: 'Solana did not answer, so this payment is not checked yet.' }; }
  if (!tx) return { state: 'wait', says: 'Solana does not show this transaction yet. It can take a minute.' };
  const { solana } = await getSettings(c.db, c.today), ours = [quote.to, solana.address];
  const got = tx.moves.filter((m) => ours.includes(m.owner) || ours.includes(m.account)).reduce((a, m) => a + m.change, 0);
  const senders = [...tx.signers, ...tx.moves.filter((m) => m.change < 0).map((m) => m.owner)];
  const sum = `${Number(got.toFixed(4))} USDC`, exact = Math.abs(got - quote.usdc) < 0.00005, stranger = o.pay_from && o.pay_from !== 'exchange' && !senders.includes(o.pay_from);
  if (!tx.ok) return { state: 'bad', says: 'This transaction failed, so no money moved.' };
  if (got <= 0) return { state: 'bad', says: 'This transaction did not send USDC to the GIBISBIG wallet.' };
  if (tx.at && o.pay_from_at && tx.at < Date.parse(o.pay_from_at) - 120_000) return { state: 'bad', says: 'This transaction is older than this invoice’s payment details, so it belongs to an earlier payment.' };
  if (!exact && await sameAmount(c, Number(got.toFixed(4)), o.id)) return { state: 'bad', says: 'The amount in this transaction belongs to a different invoice.' };
  if (stranger) return exact ? { state: 'look', says: `The exact amount arrived, but from a different wallet than the one given on this invoice.` }
    : { state: 'bad', says: 'This payment came from a different wallet than the one given on this invoice.' };
  if (o.pay_from === 'exchange' && !exact) {
    const [known] = await c.db.all(`select 1 from orders where owner_id<>? and pay_from in (${senders.map(() => '?').join(',')}) limit 1`, [o.owner_id, ...senders]);
    return known ? { state: 'bad', says: 'This payment came from another customer’s wallet.' }
      : { state: 'look', says: `Sent from an exchange app, and ${sum} arrived instead of ${quote.usdc} USDC. Make sure it is theirs.` };
  }
  if (!o.pay_from || !tx.at) return { state: 'look', says: `${sum} arrived, but we cannot tell who sent it.` };
  if (got < quote.usdc - 0.01) return { state: 'look', says: `Only ${sum} arrived. The invoice asks for ${quote.usdc} USDC.` };
  return { state: 'ok', says: o.pay_from === 'exchange' ? `${sum} arrived from an exchange app. Only this invoice asks for that amount.` : `${sum} arrived from the wallet given on this invoice.` };
}

/** The USDC amount on an unpaid invoice. It stays the same for a day, unless the team changes its wallet. */
async function holdUsdc(c: Call, o: Row): Promise<UsdcQuote | null> {
  const old: UsdcQuote | null = o.pay_quote ? JSON.parse(o.pay_quote) : null, set = await getSettings(c.db, c.today), usdc = usdcFor(o.total, set);
  if (old && old.until > c.now && (!usdc || old.to === set.solana.address)) return usdc ? old : null;
  if (!usdc) return null;
  // A few extra ten-thousandths make every open invoice's amount its own, so a payment from an exchange can still be matched to it.
  let own = usdc;
  for (let i = 0; i < 99; i++) { own = tailed(usdc, o.number + i); if (!(await sameAmount(c, own, o.id))) break; }
  const quote: UsdcQuote = { usdc: own, rate: set.solana.nairaPerUsdc, to: set.solana.address, until: new Date(Date.parse(c.now) + USDC_HOLD_HOURS * 3600_000).toISOString() };
  // Two open pages must not promise two amounts, so only the first one is kept.
  const n = await c.db.run(`update orders set pay_quote=? where id=? and status='awaiting_payment' and coalesce(pay_quote,'')=?`, [JSON.stringify(quote), o.id, o.pay_quote ?? '']);
  if (n === 1) return quote;
  const [now] = await c.db.all('select pay_quote from orders where id=?', [o.id]);
  return now?.pay_quote ? JSON.parse(now.pay_quote) : null;
}

interface StoredQuote extends Quote { terms: { service: number; printCost: number; referral: number } }
const withTerms = (q: Quote, s: Settings): StoredQuote =>
  ({ ...q, terms: { service: s.serviceFeePercent, printCost: s.printCostPercent, referral: s.referralPercent } });

function cleanDesign(d: any) {
  if (!d || typeof d !== 'object') return null;
  const colour = (v: unknown, f: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : f);
  const out: any = { name: str(d.name, 60), line: str(d.line, 80), contact: str(d.contact, 60), bg: colour(d.bg, '#ff6a00'), ink: colour(d.ink, '#ffffff'), art: {} };
  for (const k of ['all', 'banner', 'flag', 'poster', 'shirt', 'item']) if (d.art?.[k]) {
    need(isImage(d.art[k]), 'One of your pictures is too large. Use a JPG or PNG.');
    out.art[k] = d.art[k];
  }
  const text = JSON.stringify(out);
  need(text.length < 3_500_000, 'Your pictures are too large together. Try smaller files.');
  return text;
}

/** Marks who worked, works out the refund and the partner's share. One transaction; safe to repeat. */
async function completeOrder(c: Call, o: Row, actor: string) {
  const q: StoredQuote = JSON.parse(o.quote);
  const { service, referral } = q.terms, cover = q.cover ?? 0, cut = Math.round(Number(q.creatorCut) || 0);
  const live = `(select status from orders where id=?)='funded'`;
  await c.db.batch([
    // Locks the order first, so a cancel or a late check-in cannot land halfway through.
    ['update orders set status=status where id=?', [o.id]],
    [`update slots set status='approved' where order_id=? and status='checked_in' and ${live}`, [o.id, o.id]],
    [`update slots set status='no_show' where order_id=? and status='taken' and ${live}`, [o.id, o.id]],
    [`update orders set status='completed', completed_at=?, refund_due=coalesce((select sum(pay) from slots where order_id=? and status in ('open','no_show') and covered=0 and role<>'create'),0)*(100+?)/100
          +coalesce((select sum(tip) from slots where order_id=orders.id and status in ('open','no_show') and covered=0),0)
          +coalesce((select sum(pay+${cut}) from slots where order_id=orders.id and status in ('open','no_show') and covered=0 and role='create'),0),
        margin=margin-coalesce((select sum(extra) from slots where order_id=orders.id and status='approved'),0)
          -${cut}*(select count(*) from slots where order_id=orders.id and status in ('open','no_show') and covered=0 and role='create')
      where id=? and status='funded'`, [c.now, o.id, service, o.id]],
    // The one-person package is refunded if nobody came, apart from the cover fee, which leaves the banner and delivery as a loss.
    ...(JSON.parse(o.spec).pack ? [[`update orders set refund_due=total-?, margin=margin-total+?+(select sum(pay+tip) from slots where order_id=orders.id and covered=0)
      where id=? and status='completed' and completed_at=? and not exists(select 1 from slots where order_id=orders.id and status='approved')`, [cover, cover, o.id, c.now]] as [string, unknown[]]] : []),
    [`insert into referral_earnings(order_id,partner_id,profit,amount,status,created_at)
      select id, partner, profit, profit*?/100, 'due', ? from (
        select o.id, u.referred_by partner, coalesce((select sum(pay) from slots where order_id=o.id and status='approved' and role<>'create'),0)*o.service/100 + o.margin profit
        from orders o join users u on u.id=o.owner_id where o.id=? and o.status='completed' and u.referred_by is not null) earned where profit > 0 on conflict(order_id) do nothing`,
      [referral, c.now, o.id]],
    audit(actor, 'complete', o.id, c.now),
  ]);
}

/** Someone whose ID the team accepted, after checking the date of birth on it. */
const isAdult = async (c: Call, id: string) => (await c.db.all(`select 1 from verifications where user_id=? and status='approved' and adult=1`, [id])).length > 0;
/** The only people who ever see or can take an exotic dance job: adults with a checked ID who chose it in their crew application. */
const DANCERS = `select k.user_id from crew k join verifications v on v.user_id=k.user_id where k.skills like '%,exotic,%' and k.status<>'declined' and v.status='approved' and v.adult=1`;
const mayDance = async (c: Call, id?: string) => !!id && (await c.db.all(`${DANCERS} and k.user_id=?`, [id])).length > 0;

/** Gives a worker one open place in one of the roles. Returns the place, or null when none is left. */
async function seat(c: Call, orderId: string, workerId: string, roles: string[]): Promise<string | null> {
  for (let i = 0; i < 6; i++) {
    const [free] = await c.db.all(`select s.id from slots s join orders o on o.id=s.order_id where s.order_id=? and s.status='open' and o.status='funded' and o.hold=0
      and s.role in (${roles.map(() => '?').join(',')}) and not exists(select 1 from slots x where x.order_id=s.order_id and x.worker_id=?) order by s.extra desc, random() limit 1`, [orderId, ...roles, workerId]);
    if (!free) return null;
    const n = await c.db.run(`update slots set worker_id=?, status='taken', taken_at=? where id=? and status='open' and (select status from orders where id=slots.order_id)='funded'
      and not exists(select 1 from slots x where x.order_id=slots.order_id and x.worker_id=?)`, [workerId, c.now, free.id, workerId]).catch((e) => { if (/unique/i.test(e.message)) return 0; throw e; });
    if (n === 1) return free.id;
  }
  return null;
}

/** A content creator who may not be paid yet. Pay waits for the video link, but only a week when the customer never says it can go up. */
const UNPOSTED = `s.role='create' and s.post is null and (o.post_ok is not null or o.completed_at is null or o.completed_at>?)`;
const weekBefore = (c: Call) => new Date(Date.parse(c.now) - 7 * 86400000).toISOString();

const BUSY = `select s.worker_id from slots s join orders o on o.id=s.order_id where o.date=? and s.status in ('taken','checked_in') and o.status='funded' and s.worker_id is not null`;
/** Work anyone can do without being asked first. Dancing, talking and mascots stay a choice. */
const PASS_ROLES = ['banner', 'flag', 'poster', 'wear'];

/** Books the people at the front of the pass queue onto a newly paid campaign near them. */
async function servePasses(c: Call, orderId: string): Promise<Map<string, string>> {
  const booked = new Map<string, string>();
  const [o] = await c.db.all(`select id,owner_id,title,spec,area,lat,lng,date,(select count(*) from slots where order_id=orders.id) places from orders where id=? and type='campaign' and status='funded' and hold=0 and date>=?`, [orderId, c.today]);
  // Being painted is something each worker agrees to, so a pass never books it for them.
  if (!o || JSON.parse(o.spec).paint) return booked;
  const { pass } = await getSettings(c.db, c.today);
  // Rounded up, so a one-person job can go to a pass, while bigger jobs keep places for everyone else.
  let left = Math.ceil((o.places * pass.sharePercent) / 100);
  if (left < 1) return booked;
  const busy = new Set((await c.db.all(BUSY, [o.date])).map((r) => r.worker_id));
  const queue = await c.db.all(`select p.id,p.owner_id,u.alert_lat lat,u.alert_lng lng,u.alert_km km from orders p join users u on u.id=p.owner_id
    where p.type='pass' and p.status='funded' and p.pass_slot is null and p.pass_until>=? and u.alert_km is not null and u.blocked=0 and u.id<>? order by p.pass_at, p.number`, [c.today, o.owner_id]);
  for (const p of queue) {
    if (left < 1) break;
    if (busy.has(p.owner_id) || kmBetween(p as any, o as any) > p.km) continue;
    const slot = await seat(c, o.id, p.owner_id, PASS_ROLES);
    if (!slot) break;
    await c.db.run('update orders set pass_slot=? where id=?', [slot, p.id]);
    booked.set(p.owner_id, slot); left--;
  }
  return booked;
}

/** A pass whose job fell through goes back in the queue. One that ran out without a job is listed for a refund. */
async function sweepPasses(c: Call) {
  await c.db.batch([
    [`update orders set pass_slot=null, pass_at=?, pass_until=case when pass_until<? then ? else pass_until end where type='pass' and status='funded' and pass_slot is not null and not exists(
        select 1 from slots s join orders j on j.id=s.order_id where s.id=orders.pass_slot and s.worker_id=orders.owner_id and j.status<>'cancelled')`, [c.now, c.today, c.today]],
    [`update orders set status='completed', completed_at=? where type='pass' and status='funded' and pass_slot is not null and exists(
        select 1 from slots s where s.id=orders.pass_slot and s.status in ('checked_in','approved','no_show','paid'))`, [c.now]],
    [`update orders set status='cancelled', refund_due=total, cancel_reason='No job came up near you in time.' where type='pass' and status='funded' and pass_slot is null and pass_until<?`, [c.today]],
  ]);
}

/** Tells workers who asked to hear about jobs this close to the campaign. */
async function tellWorkers(c: Call, orderId: string, booked: Map<string, string>, standby = false) {
  const [o] = await c.db.all(`select id,owner_id,title,kind,secret,area,lat,lng,(select max(pay+extra+tip) from slots where order_id=orders.id and status='open') pay, (select count(*) from slots where order_id=orders.id and role='exotic') adults, date from orders where id=? and type='campaign' and status='funded' and hold=0 and date>=?`, [orderId, c.today]);
  const open = !!o?.pay;
  if (booked.size && o) {
    await nudge(c, `u.id in (${[...booked].map(() => '?').join(',')})`, [...booked.keys()], { title: `You are booked: ${o.title}`, body: `Your pass got you a place in ${o.area} on ${o.date}. Tap to see the meeting point.`, url: '/#account' });
  }
  if (!open) return;
  const title = o.kind === 'celebration' ? SECRET : o.secret ? SECRET_GIFT : o.title;
  const near = (await c.db.all(`select id,alert_lat lat,alert_lng lng,alert_km km from users where alert_km is not null and blocked=0 and id<>? ${o.adults ? `and id in (${DANCERS})` : ''}`, [o.owner_id]))
    .map((u) => ({ ...u, away: kmBetween(u as any, o as any) }) as Row).filter((u) => u.away <= u.km && !booked.has(u.id));
  for (let i = 0; i < near.length; i += 200) await c.db.batch(near.slice(i, i + 200).map((u): [string, unknown[]] =>
    ['insert into alerts(user_id,order_id,km,created_at) values(?,?,?,?) on conflict(user_id,order_id) do update set seen_at=null', [u.id, o.id, Math.round(u.away), c.now]]));
  if (!c.ctx.push || !near.length) return;
  const ids = new Set(near.map((u) => u.id));
  const phones = (await c.db.all('select p.user_id,p.endpoint,p.p256dh,p.auth from phones p join users u on u.id=p.user_id where u.alert_km is not null')).filter((p) => ids.has(p.user_id));
  const gone = await c.ctx.push.send(phones as any, standby
    ? { title: `Needed now: ${title}`, body: `Someone did not come. ${o.area}, today. Up to ₦${o.pay.toLocaleString('en-NG')}. Tap to take the place.`, url: '/#jobs' }
    : { title: `New job near you: ${title}`, body: `${o.area}. Up to ₦${o.pay.toLocaleString('en-NG')}. Tap to pick your spot.`, url: '/#jobs' });
  if (gone.length) await c.db.batch(gone.map((e) => ['delete from phones where endpoint=?', [e]]));
}

/** Shows a paid campaign to workers. The payment or the pick is already saved: a problem telling workers must not undo it or look like a failure. */
const openToWorkers = (c: Call, id: string) =>
  servePasses(c, id).catch((e) => { console.error('passes failed', e); return new Map<string, string>(); }).then((booked) => tellWorkers(c, id, booked)).catch((e) => console.error('alerts failed', e));

const phonesOf = (db: Db, where: string, args: unknown[]) => db.all(`select p.endpoint,p.p256dh,p.auth from phones p join users u on u.id=p.user_id where ${where}`, args);
/** Sends a notification without ever holding up or failing the thing that caused it. */
async function nudge(c: Call, where: string, args: unknown[], message: { title: string; body: string; url: string }) {
  if (!c.ctx.push) return;
  try { const to = await phonesOf(c.db, where, args); if (to.length) await c.ctx.push.send(to as any, message); } catch (e) { console.error('nudge failed', e); }
}
interface News { title: string; body: string; url: string; open: string; key: string }
const stopKey = (c: Call, id: string, email: string) => sha256(`${c.ctx.secret}:stop-emails:${id}:${email}`);
/** Emails the people who added an address. Like a nudge, it never fails the thing that caused it. */
async function email(c: Call, where: string, args: unknown[], m: News) {
  if (c.ctx.mail?.state !== 'on') return;
  try {
    const to = await c.db.all(`select u.id,u.email from users u where u.email is not null and u.blocked=0 and ${where}`, args);
    if (to.length) await c.ctx.mail.send(await Promise.all(to.map(async (u) => ({ to: u.email, subject: subject(m.title), text: m.body, link: { label: m.open, url: m.url }, stop: `/#stop-${u.id}-${await stopKey(c, u.id, u.email)}` }))), m.key);
  } catch (e) { console.error('email failed', e); }
}
const subject = (s: string) => s.replace(/\s+/g, ' ').slice(0, 150);
/** The few things worth both a phone notification and an email. */
const important = (c: Call, where: string, args: unknown[], m: News) => Promise.all([nudge(c, where, args, m), email(c, where, args, m)]);
/** Something only the team can move on. Goes to team members with an address, or to the company address when none has one. */
async function tellTeam(c: Call, m: News) {
  await nudge(c, 'u.is_admin=1', [], m);
  if (!c.ctx.mail) return;
  try {
    // Keeps one busy or unfriendly customer from using up the day's emails.
    await throttle(c, 'email:team', 40, 1440);
    const own = await teamEmails(c);
    if (own.length) await c.ctx.mail.send(own.map((to) => ({ to, subject: subject(m.title), text: m.body, link: { label: m.open, url: m.url } })), m.key);
  } catch (e) { if (!(e instanceof Problem)) console.error('email failed', e); }
}
async function teamEmails(c: Call): Promise<string[]> {
  const own = (await c.db.all('select distinct email from users where is_admin=1 and blocked=0 and email is not null')).map((u) => u.email);
  const { company } = await getSettings(c.db, c.today);
  return own.length ? own : isEmail(company.email) ? [company.email] : [];
}
const isEmail = (v: string) => v.length <= 120 && /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}$/i.test(v);
const naira = (n: number) => `₦${n.toLocaleString('en-NG')}`;
const codeChanged = (c: Call, id: string) => email(c, 'u.id=?', [id], { title: 'Your GIBISBIG code was changed', body: 'The 5 digit code on your account was just changed. If this was not you, contact GIBISBIG straight away.', url: '/#support', open: 'Get help', key: `code/${id}/${c.now}` });

const ticketFor = async (c: Call) => {
  const u = user(c); const [t] = await c.db.all('select t.*,u.name,u.phone from tickets t join users u on u.id=t.user_id where t.id=?', [str(c.body.id, 40)]);
  need(t && (t.user_id === u.id || u.is_admin), 'We could not find that conversation.', 404);
  return t;
};
/** A surprise stays a surprise: workers see the name only once they have joined. */
const SECRET = 'Surprise celebration', SECRET_GIFT = 'Surprise gift';
const OPEN_TITLE = `case when o.kind='celebration' then '${SECRET}' when o.secret=1 then '${SECRET_GIFT}' else o.title end`;
/** The gift behind the link on someone's card. Whoever holds the link can open it, so it never shows a price, a phone number or the buyer's account. */
async function giftFor(c: Call): Promise<Row> {
  const key = str(c.body.key, 60);
  const [o] = key ? await c.db.all('select * from orders where gift_key=?', [key]) : [];
  need(o, 'We could not find that gift. Ask for the link again.', 404);
  need(o.status !== 'cancelled', 'This gift is no longer running. Ask the person who sent it.', 410);
  const g = parse(o);
  need(['funded', 'completed'].includes(o.status) && !(o.hold && g.gift.how === 'surprise'), 'This gift is not ready to open yet. Please come back soon.', 409);
  return g;
}
const MAX_PHOTOS = 12;
/** Amounts are stored as 32-bit whole numbers. */
const NOT_OPEN = 'This gift has not been opened to workers yet, so there is nothing to finish. It can be cancelled and refunded instead.';
const MAX_TOTAL = 1_000_000_000, TOO_BIG = 'That order is too large to book here. Contact us and we will plan it with you.';
const words = (v: unknown) => { const t = str(v, 2000); need(t, 'Write your message first.'); return t; };

/** Everyone in the running, in order. People the team has already vetted keep their place, then it is first come, first served. */
const CREW_LINE = `select user_id, row_number() over (order by case when status='applied' then 1 else 0 end, created_at, user_id) n from crew where status<>'declined'`;
const EARLY_LINE = 'select user_id, row_number() over (order by created_at, user_id) n from early';
/** The only people the public ever sees. */
const ON_SHOW = `crew k join users u on u.id=k.user_id where k.status in ('vetted','trained') and k.show=1 and k.photo is not null and k.photo_ok=1 and u.blocked=0`;
const CREW_PAGE = 12;
const place = (n: number | null, places: number) => (n == null ? null : n <= places ? 'in' : 'waiting');
const firstName = (name: string) => name.trim().split(/\s+/)[0].slice(0, 20);
const shorten = (state: string) => (state.startsWith('Abuja') ? 'FCT Abuja' : state);
/** Keeps the choices we know, in our order, stored so that one of them can be searched for. */
const picked = (v: unknown, from: object) => { const l = Array.isArray(v) ? Object.keys(from).filter((k) => v.includes(k)) : []; return l.length ? `,${l.join(',')},` : ''; };

async function questionsOf(db: Db): Promise<{ questions: Question[]; draft: boolean }> {
  const [r] = await db.all(`select value from settings where key='questions'`);
  return r ? { questions: JSON.parse(r.value), draft: false } : { questions: DRAFT_QUESTIONS, draft: true };
}
const has = (done: string, id: string) => done.includes(`,${id},`);
const passed = (done: string, questions: Question[]) => questions.filter((q) => has(done, q.id)).length;
const tick = (c: Call, id: string) => c.db.run(`update crew set done=done||? where user_id=? and done not like ?`, [`${id},`, user(c).id, `%,${id},%`]);
/** The person's place in the training. It is for people who have a place, not for the waiting list. */
async function learner(c: Call): Promise<Row> {
  const u = user(c), { recruit } = await getSettings(c.db, c.today);
  const [k] = await c.db.all(`select k.done,r.n from crew k join (${CREW_LINE}) r on r.user_id=k.user_id where k.user_id=?`, [u.id]);
  need(k, 'The training is for our crew. Apply first.', 403);
  need(k.n <= openPlaces(recruit), 'The training opens for you once you have a place.', 403);
  return k;
}

/** The counters on the public pages. All of them are real. */
async function drive(c: Call, { recruit, early }: Settings) {
  const [n] = await c.db.all(`select (select count(*) from crew where status<>'declined') crew, (select count(*) from ${ON_SHOW}) shown, (select count(*) from early) early`);
  const open = n.shown >= Math.max(1, recruit.showFrom);
  return { crewLeft: Math.max(0, openPlaces(recruit) - n.crew), earlyLeft: Math.max(0, early.places - n.early), open, shown: open ? n.shown : 0 };
}
async function earlyPlace(c: Call, id: string, { early }: Settings) {
  const [e] = await c.db.all(`select e.business,e.state,e.plan,r.n from early e join (${EARLY_LINE}) r on r.user_id=e.user_id where e.user_id=?`, [id]);
  return e ? { ...e, place: place(e.n, early.places) } as Row : null;
}
/** Whether this person's next campaign is an early business's first one, while the offer is on. */
async function freeCover(c: Call, id: string, set: Settings): Promise<boolean> {
  if (!set.early.offer || !set.cover.on || (await earlyPlace(c, id, set))?.place !== 'in') return false;
  return !(await c.db.all(`select 1 from orders where owner_id=? and type='campaign' and status<>'cancelled' limit 1`, [id])).length;
}
/** Tells people on the waiting list when a place has come up for them. */
async function offerPlaces(c: Call) {
  const { recruit } = await getSettings(c.db, c.today);
  const next = (await c.db.all(`select k.user_id id from crew k join (${CREW_LINE}) r on r.user_id=k.user_id where k.told=0 and k.status='applied' and r.n<=? order by r.n limit 500`, [openPlaces(recruit)])).map((r) => r.id);
  if (!next.length) return;
  const these = next.map(() => '?').join(',');
  await c.db.run(`update crew set told=1 where user_id in (${these})`, next);
  await nudge(c, `u.id in (${these})`, next, { title: 'You have a place in the crew', body: 'A place opened up and it is yours. Tap to see what comes next.', url: '/#join' });
}

const ops: Record<string, Handler> = {
  async boot(c) {
    const [settings, user] = await Promise.all([getSettings(c.db, c.today), c.user ? me(c, c.user.id) : null]);
    settings.recruit.reserve = 0; // Only the team hears about the reserve, in adminOverview and adminCrew.
    return { settings, user, today: c.today, demo: !!c.ctx.demo, emails: c.ctx.mail?.state ?? 'off' };
  },

  async signIn(c) {
    const phone = cleanPhone(c.body.phone);
    const pin = str(c.body.pin, 10);
    need(/^\d{5}$/.test(pin), 'Your code is 5 digits.');
    await limitGuesses(c, `pin:${phone}`);
    await throttle(c, `ip:${c.ip}`, 300, 60);
    const [u] = await c.db.all('select id,pin_hash,pin_salt,blocked from users where phone=?', [phone]);
    if (!u) {
      // Said here, before they fill in the rest. Team numbers can always join.
      const { signups } = await getSettings(c.db, c.today);
      if (!c.ctx.adminPhones.includes(phone) && (signups.paused || (signups.on && await lastPlace(c, signups)))) return { newAccount: true, ...await turnAway(c, signups) };
      return { newAccount: true };
    }
    need(sameText(await hashPin(pin, u.pin_salt, c.ctx.secret), u.pin_hash), 'That phone number and code do not match.', 401);
    need(!u.blocked, 'This account is paused. Please contact GIBISBIG.', 403);
    await c.db.run(...clearGuesses(`pin:${phone}`));
    await startSession(c, u.id);
    return { user: await me(c, u.id) };
  },

  async signUp(c) {
    const phone = cleanPhone(c.body.phone);
    const pin = str(c.body.pin, 10);
    const name = str(c.body.name, 60);
    goodPin(pin);
    need(name.length >= 2, 'Enter your name.');
    need(c.body.adult === true, 'You must be 18 or older to use GIBISBIG.');
    await throttle(c, `ip:${c.ip}`, 300, 60);
    const isAdmin = c.ctx.adminPhones.includes(phone);
    if (isAdmin) await limitGuesses(c, `key:${phone}`);
    if (isAdmin) need(c.ctx.adminKey.length > 0 && sameText(str(c.body.adminKey, 200), c.ctx.adminKey), 'This number is set aside for the team. Enter the team setup key.', 403);
    // Checked before the code is scrambled, which is the slow part, so a rush of people costs little.
    const { signups } = await getSettings(c.db, c.today), capped = signups.on && !isAdmin;
    if (!isAdmin && (signups.paused || (capped && await lastPlace(c, signups)))) return turnAway(c, signups);
    const code = str(c.body.ref, 20).toUpperCase();
    const [partner] = code ? await c.db.all('select id from users where ref_code=?', [code]) : [];
    const id = newId(); const salt = randomToken(12);
    const ref = `BIG${randomToken(4).toUpperCase().slice(0, 6)}`;
    const row = [id, phone, name, await hashPin(pin, salt, c.ctx.secret), salt, ref, partner?.id ?? null, isAdmin ? 1 : 0, c.now], columns = 'id,phone,name,pin_hash,pin_salt,ref_code,referred_by,is_admin,created_at';
    if (capped) await c.db.batch([
      // Writing this row makes people who join at the same moment wait for each other, so the last place goes to one of them.
      [`insert into throttle(key,count,reset_at) values('signups:turn',0,?) on conflict(key) do update set reset_at=excluded.reset_at`, [c.now]],
      [`insert into users(${columns}) select u.* from (select cast(? as text) id,cast(? as text) phone,cast(? as text) name,cast(? as text) h,cast(? as text) s,cast(? as text) r,cast(? as text) b,cast(? as integer) a,cast(? as text) at) u
        where (select count(*) from users where created_at>?) < ? on conflict(phone) do nothing`, [...row, hoursBefore(c, signups.hours), signups.limit]],
    ]);
    else await c.db.run(`insert into users(${columns}) values(?,?,?,?,?,?,?,?,?) on conflict(phone) do nothing`, row);
    const [there] = await c.db.all('select id from users where phone=?', [phone]);
    if (!there) return turnAway(c, signups);
    const made = there.id === id;
    if (!made && isAdmin) {
      // The setup key also lets a team number back in when its code is forgotten.
      const old = there;
      await c.db.batch([
        ['update users set pin_hash=?, pin_salt=?, is_admin=1, blocked=0 where id=?', [await hashPin(pin, salt, c.ctx.secret), salt, old.id]],
        ['delete from sessions where user_id=?', [old.id]], clearGuesses(`pin:${phone}`), clearGuesses(`key:${phone}`),
        audit(old.id, 'recover-account', old.id, c.now),
      ]);
      await codeChanged(c, old.id);
      await startSession(c, old.id);
      return { user: await me(c, old.id) };
    }
    need(made, 'That number already has an account. Sign in with your code.', 409);
    await startSession(c, id);
    return { user: await me(c, id) };
  },

  async signOut(c) {
    if (c.token) await c.db.run('delete from sessions where token_hash=?', [await sha256(c.token)]);
    c.setCookie(null);
    return {};
  },

  async changePin(c) {
    const u = user(c); const pin = str(c.body.pin, 10);
    goodPin(pin);
    await confirmPin(c, c.body.old);
    const salt = randomToken(12);
    await c.db.batch([
      ['update users set pin_hash=?, pin_salt=? where id=?', [await hashPin(pin, salt, c.ctx.secret), salt, u.id]],
      ['delete from sessions where user_id=? and token_hash<>?', [u.id, await sha256(c.token!)]],
    ]);
    await codeChanged(c, u.id);
    return {};
  },

  // ---- Hirers ----
  async createCampaign(c) {
    const u = user(c);
    const set = await getSettings(c.db, c.today);
    need(c.body.spec && typeof c.body.spec === 'object', 'Your campaign is empty.');
    const sent = { ...NO_EXTRAS, ...c.body.spec };
    const s: CampaignSpec = sent.pack === 'small' ? smallPackage(sent, set) : { ...sent, pack: undefined, paint: !!sent.paint };
    const g = c.body.gift, gift: Gift | null = g && typeof g === 'object' ? { to: str(g.to, 60), from: str(g.from, 60), message: str(g.message, MAX_GIFT_MESSAGE), how: g.how, ...(g.how === 'surprise' ? { call: str(g.call, 30) } : {}) } : null;
    const theirs = gift?.how === 'theirs';
    const problem = (gift && (checkGift(gift) ?? notAGift(s))) || checkCampaign(theirs ? { ...s, ...PICKED_LATER } : s, c.today, set);
    need(!problem, problem ?? '');
    if (gift?.call) gift.call = cleanPhone(gift.call);
    // Someone who picks their own day has no date yet, so no worker sees it and no express fee is added.
    if (theirs) Object.assign(s, { date: '', start: '', meeting: '' });
    if (s.exotics) need(await isAdult(c, u.id), 'Exotic dancers can be booked only by someone whose ID shows they are 18 or older. Send your ID and face photo under Me, then book once we have checked them.', 403);
    const q = withTerms((await freeCover(c, u.id, set) ? earlyQuote : quoteCampaign)(s, set, Date.parse(c.now)), s.pack ? { ...set, serviceFeePercent: 0 } : set);
    need(q.total <= MAX_TOTAL, TOO_BIG);
    await throttle(c, `order:${u.id}`, 40, 1440);
    const thumb = isImage(c.body.thumb, 400_000) ? c.body.thumb : null;
    const id = newId();
    const clean: CampaignSpec = {
      pack: s.pack,
      title: s.title.trim(), kind: s.kind, election: s.kind === 'political' ? s.election : undefined, people: peopleFor(s),
      banners: s.banners, bannerW: s.bannerW, bannerH: s.bannerH, flags: s.flags, flagSize: s.flagSize, posters: s.posters, posterSize: s.posterSize,
      dancers: s.dancers, talkers: s.talkers, mascots: s.mascots, shirts: !!s.shirts, caps: !!s.caps, bandanas: !!s.bandanas, flyerPacks: s.flyerPacks,
      food: s.food, djs: s.djs, cakes: s.cakes, balloons: s.balloons, saxes: s.saxes, violins: s.violins, bands: s.bands, charity: s.charity, bouncers: s.bouncers, creators: s.creators, tip: s.tip ?? 0, cars: s.cars, supercars: s.supercars, trucks: s.trucks, buses: s.buses, paint: s.paint, ...Object.fromEntries(SPECIALS.map((x) => [x.field, s[x.field] ?? 0])),
      ...(s.exotics ? { exotics: s.exotics, venue: s.venue, adultsOnly: true } : {}), from: PACKAGES.find((p) => p.id === s.from)?.id,
      hours: s.hours, date: s.date, start: s.start, area: str(s.area, 60), state: str(s.state, 60), lat: s.lat, lng: s.lng, meeting: s.meeting.trim(),
    };
    await numberSafe(() => c.db.batch([
      [`insert into orders(id,number,owner_id,type,title,spec,quote,total,status,area,state,lat,lng,date,start,hours,thumb,design,created_at,kind,meeting,margin,service,gift,gift_key,hold,secret)
        values(?,(select coalesce(max(number),1000)+1 from orders),?,'campaign',?,?,?,?,'awaiting_payment',?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [id, u.id, clean.title, JSON.stringify(clean), JSON.stringify(q), q.total, clean.area, clean.state, clean.lat, clean.lng, clean.date || null, clean.start || null, clean.hours, thumb, cleanDesign(theirs && c.body.design ? { ...c.body.design, art: {} } : c.body.design), c.now, clean.kind, clean.meeting || null, q.margin, q.terms.service,
          gift && JSON.stringify(gift), gift && randomToken(), gift ? 1 : 0, gift?.how === 'surprise' ? 1 : 0]],
      ...q.roles.flatMap((r) => Array.from({ length: r.count }, (): [string, unknown[]] =>
        [`insert into slots(id,order_id,role,pay,tip,status) values(?,?,?,?,?,'open')`, [newId(), id, r.role, r.rate * clean.hours, clean.tip]])),
    ]));
    return { id };
  },

  // ---- Gifts ----
  /** What someone sees when they open their gift card. No sign-in: the link is the key. */
  async gift(c) {
    const o = await giftFor(c), set = await getSettings(c.db, c.today), { tip, meeting, lat, lng, date, start, ...spec } = o.spec;
    const { call, ...card } = o.gift as Gift;
    return {
      ...card, title: o.title, thumb: o.thumb, area: o.area, state: o.state, hours: o.hours, spec, picked: !!o.date, done: o.status === 'completed',
      date: o.date, start: o.start, meeting: card.how === 'theirs' ? o.meeting : null, design: card.how === 'theirs' ? o.design : null, first: firstGiftDay(c.today, set, Date.parse(c.now)),
      photos: o.spec.exotics ? [] : (await c.db.all('select id from photos where order_id=? order by created_at', [o.id])).map((p) => p.id),
    };
  },

  /** The person picks their day, spot and words. That opens the campaign to workers, so it can be done once. */
  async pickGift(c) {
    const o = await giftFor(c), set = await getSettings(c.db, c.today), d = c.body;
    need(o.hold && !o.date && o.status === 'funded', 'The day for this gift is already picked. To change it, ask the person who sent it, or contact us.', 409);
    const pick = { name: str(d.name, 60), date: str(d.date, 10), start: str(d.start, 5), meeting: str(d.meeting, 200) };
    const problem = checkPick(pick, o.spec.pack === 'small', firstGiftDay(c.today, set, Date.parse(c.now)));
    need(!problem, problem ?? '');
    await throttle(c, `gift:${o.id}`, 20, 1440);
    const { date, start, meeting, name } = pick, thumb = isImage(d.thumb, 400_000) ? d.thumb : null;
    const n = await c.db.run(`update orders set title=?,date=?,start=?,meeting=?,spec=?,design=?,thumb=coalesce(?,thumb),hold=0 where id=? and status='funded' and hold=1 and date is null`,
      [name, date, start, meeting, JSON.stringify({ ...o.spec, title: name, date, start, meeting }), cleanDesign({ name, line: d.line, contact: d.contact, bg: d.bg, ink: d.ink }), thumb, o.id]);
    need(n === 1, 'The day for this gift is already picked. To change it, ask the person who sent it, or contact us.', 409);
    const to = (o.gift as Gift).to;
    await important(c, 'u.id=?', [o.owner_id], { title: `${to} opened your gift`, body: `They picked ${date} at ${start}. Workers can join it now.`, url: `/#invoice-${o.id}`, open: 'See your gift', key: `gift/${o.id}` });
    await tellTeam(c, { title: `Gift ready to print: GB-${o.number}, ${name}`, body: `${to} picked ${date} at ${start} in ${o.area}. The words to print are on the order.`, url: `/#invoice-${o.id}`, open: 'Open the order', key: `gift-team/${o.id}` });
    await openToWorkers(c, o.id);
    return {};
  },

  /** The team called and the person, or someone at their shop, said yes to the surprise. */
  async adminAgreeGift(c) {
    const a = admin(c), o = parse(await orderFor(c));
    need(o.gift?.how === 'surprise' && o.status === 'funded' && o.hold, 'This gift is not waiting for a call.', 409);
    need(o.date > c.today || (o.date === c.today && !isOver(o as any, Date.parse(c.now))), 'That day has passed. Cancel the order, so the customer gets their money back.', 409);
    const n = await c.db.run(`update orders set hold=0 where id=? and status='funded' and hold=1`, [o.id]);
    need(n === 1, 'This gift is not waiting for a call.', 409);
    await c.db.batch([audit(a.id, 'gift-agreed', o.id, c.now)]);
    await important(c, 'u.id=?', [o.owner_id], { title: `Your surprise is on: ${o.title}`, body: `We called and they said yes for ${o.date}. Workers can join it now. Your gift card is ready to send on the day.`, url: `/#invoice-${o.id}`, open: 'See your gift', key: `gift/${o.id}` });
    await openToWorkers(c, o.id);
    return {};
  },

  async createShopOrder(c) {
    const u = user(c);
    const set = await getSettings(c.db, c.today);
    need(set.open.shop, 'The print shop is closed right now. Please check back soon.');
    await throttle(c, `order:${u.id}`, 40, 1440);
    const items = (Array.isArray(c.body.items) ? c.body.items : []).slice(0, 30) as CartItem[];
    need(items.length, 'Your basket is empty.');
    for (const i of items) {
      need(i && PRODUCTS.includes(i.product) && Number.isInteger(i.qty) && i.qty >= 1 && i.qty <= 5000, 'Check the amounts in your basket.');
      need(set.sell[i.product], 'One of your prints is no longer on sale. Refresh to see what is.');
      if (i.product === 'banner') need(Number.isInteger(i.w) && Number.isInteger(i.h) && i.w! >= 3 && i.w! <= 60 && i.h! >= 2 && i.h! <= 20, 'Banners can be 3 to 60 ft wide and 2 to 20 ft tall.');
      if (i.product === 'poster') need(['A2', 'A1', 'A0'].includes(i.posterSize!), 'Choose a poster size.');
    }
    const address = str(c.body.address, 200); const state = str(c.body.state, 60);
    need(address.length > 5 && state, 'Add your delivery address and state.');
    const q = withTerms(quoteCart(items, state, set), set);
    need(q.total <= MAX_TOTAL, TOO_BIG);
    const id = newId();
    const spec = { address, items: items.map(({ product, qty, w, h, posterSize }) => ({ product, qty, w, h, posterSize })) };
    await numberSafe(() => c.db.run(
      `insert into orders(id,number,owner_id,type,title,spec,quote,total,status,state,design,created_at,margin)
       values(?,(select coalesce(max(number),1000)+1 from orders),?,'shop','Print order',?,?,?,'awaiting_payment',?,?,?,?)`,
      [id, u.id, JSON.stringify(spec), JSON.stringify(q), q.total, state, cleanDesign(c.body.design), c.now, q.margin]));
    return { id };
  },

  async myOrders(c) {
    return c.db.all(
      `select id,number,type,title,total,status,area,state,date,start,hours,thumb,created_at,refund_due,refunded_at,hold,gift,
        (select count(*) from slots where order_id=orders.id and covered=0) slots, (select count(*) from slots where order_id=orders.id and covered=0 and worker_id is not null) filled
       from orders where owner_id=? order by number desc limit 100`, [user(c).id]);
  },

  async order(c) {
    const row = await orderFor(c), o = parse(row);
    if (o.status === 'awaiting_payment' && o.owner_id === c.user!.id) o.pay_quote = await holdUsdc(c, row);
    const [owner] = await c.db.all('select name,phone from users where id=?', [o.owner_id]);
    const crew = await c.db.all(
      `select s.id,s.role,s.pay+s.extra+s.tip pay,s.tip,s.status,s.covered,s.extra,s.post,u.name,${c.user!.is_admin ? 'u.phone,' : ''} v.status verified from slots s left join users u on u.id=s.worker_id
       left join verifications v on v.user_id=u.id where s.order_id=? order by s.worker_id is null, s.role`, [o.id]);
    const photos = await c.db.all('select id,km,created_at from photos where order_id=? order by created_at', [o.id]);
    const [review] = await c.db.all('select stars,words,share,shown from reviews where order_id=?', [o.id]);
    return { ...o, owner, crew, photos, review: review ?? null };
  },

  /** The wallet a USDC customer is about to pay from, said before they pay, so that nobody else can claim their transaction later. */
  async payingFrom(c) {
    const o = await orderFor(c), from = c.body.exchange === true ? 'exchange' : str(c.body.address, 100);
    need(o.owner_id === user(c).id, 'Only the customer can say where they pay from.', 403);
    const quote = o.status === 'awaiting_payment' ? await holdUsdc(c, o) : null;
    need(quote, 'This invoice cannot be paid in USDC right now. Refresh to see it.', 409);
    need(from === 'exchange' || isAddress(from), 'That is not a Solana wallet address. Copy it again from your wallet.');
    need(from !== quote.to, 'That is our own wallet. Paste the address of yours.');
    if (from !== o.pay_from) await c.db.run(`update orders set pay_from=?, pay_from_at=? where id=? and status='awaiting_payment'`, [from, c.now, o.id]);
    return {};
  },

  async sentPayment(c) {
    const o = await orderFor(c); const solana = c.body.method === 'solana';
    // What the customer was last shown is what they sent, even when the day ran out or the team changed something meanwhile.
    const quote: UsdcQuote | null = solana ? (o.pay_quote ? JSON.parse(o.pay_quote) : await holdUsdc(c, o)) : null, ref = solana ? findSignature(str(c.body.ref, 300)) : null;
    const again = solana && o.status === 'payment_sent' && o.pay_method === 'solana';
    need(o.status === 'awaiting_payment' || again, 'This invoice has already moved on. Refresh to see it.', 409);
    let check: PayCheck | null = null;
    if (solana) {
      need(quote, 'USDC payment is not available right now. Contact us before you send anything.');
      need(ref, 'Paste the transaction signature or link from your wallet.');
      need(o.pay_from || c.user!.is_admin, 'First tell us which wallet you are paying from.');
      await throttle(c, `usdc:${o.id}`, 20, 60);
      check = await checkUsdc(c, o, quote, ref);
      // The team can still record a payment for a customer who named the wrong wallet. They see what is odd about it.
      need(check?.state !== 'bad' || c.user!.is_admin, `${check?.says} Check the link, or contact us if you are sure it is right.`);
      const [taken] = await c.db.all('select id,status,pay_check from orders where pay_ref=? and id<>?', [ref, o.id]);
      if (taken) {
        // Someone who pasted a stranger's transaction gives it up as soon as the person who really paid sends it in.
        need(check?.state === 'ok' && taken.status === 'payment_sent' && JSON.parse(taken.pay_check ?? '{}').state !== 'ok', 'That transaction was already used for another invoice. If you made this payment, contact us.', 409);
        await c.db.run(`update orders set status='awaiting_payment', sent_at=null, pay_method=null, pay_usdc=null, pay_ref=null, pay_check=null where id=? and pay_ref=? and status='payment_sent'`, [taken.id, ref]);
      }
    }
    const n = await c.db.run(`update orders set status='payment_sent', sent_at=?, pay_method=?, pay_usdc=?, pay_ref=?, pay_check=? where id=? and (status='awaiting_payment' or (status='payment_sent' and pay_method='solana' and ?=1))`,
      [c.now, solana ? 'solana' : 'bank', quote?.usdc ?? null, ref, check && JSON.stringify(check), o.id, solana ? 1 : 0]).catch((e) => { need(!/unique/i.test(e.message), 'That transaction was already used for another invoice. If you made this payment, contact us.', 409); throw e; });
    need(n === 1, 'This invoice has already moved on. Refresh to see it.', 409);
    await tellTeam(c, { title: `Payment to check: GB-${o.number}, ${naira(o.total)}`, body: `${c.user!.name} says the ${solana ? 'USDC' : 'bank transfer'} for “${o.title}” is sent. ${check ? `${check.says} ` : ''}Check that the money arrived, then confirm it.`, url: `/#invoice-${o.id}`, open: 'Open the invoice', key: `sent/${o.id}` });
    return {};
  },

  /** Looks at Solana again for a payment it did not show yet. */
  async checkPayment(c) {
    const o = await orderFor(c);
    need(o.status === 'payment_sent' && o.pay_ref && o.pay_quote, 'There is no USDC payment to check on this invoice.', 409);
    await throttle(c, `usdc:${o.id}`, 20, 60);
    const check = await checkUsdc(c, o, JSON.parse(o.pay_quote), o.pay_ref);
    if (check) await c.db.run(`update orders set pay_check=? where id=? and pay_ref=? and status='payment_sent'`, [JSON.stringify(check), o.id, o.pay_ref]);
    return { check };
  },

  /** Where a USDC customer wants their refund. Never guessed from the payment: an exchange may have sent it from a shared wallet. */
  async saveRefundWallet(c) {
    const o = await orderFor(c), to = str(c.body.address, 100);
    need(o.owner_id === user(c).id, 'Only the customer can choose where their refund goes.', 403);
    need(o.pay_method === 'solana' && o.refund_due > 0 && !o.refunded_at, 'There is no USDC refund waiting on this invoice.', 409);
    need(isAddress(to), 'That is not a Solana wallet address. Copy it again from your wallet.');
    need(to !== (o.pay_quote && JSON.parse(o.pay_quote).to) && to !== (await getSettings(c.db, c.today)).solana.address, 'That is our own wallet. Paste the address of yours.');
    await confirmPin(c, c.body.pin);
    const n = await c.db.run('update orders set refund_to=? where id=? and refund_due>0 and refunded_at is null', [to, o.id]);
    need(n === 1, 'That refund was already sent.', 409);
    return {};
  },

  async cancelOrder(c) {
    const o = await orderFor(c);
    const n = await c.db.run(`update orders set status='cancelled' where id=? and status='awaiting_payment'`, [o.id]);
    need(n === 1, 'Only unpaid invoices can be cancelled here. Contact us about this one.', 409);
    return {};
  },

  /** Moves the start time or meeting point of a booked campaign. The date and the price stay as they are. */
  async changePlan(c) {
    const o = parse(await orderFor(c)), start = str(c.body.start, 5), meeting = str(c.body.meeting, 201);
    need(o.type !== 'campaign' || o.date, `${o.gift?.to} picks the day and the meeting point when they open your gift.`, 409);
    need(o.type === 'campaign' && ['awaiting_payment', 'payment_sent', 'funded'].includes(o.status) && !isOver(o as any, Date.parse(c.now)), 'This campaign can no longer be changed.', 409);
    need(meeting, 'Add the meeting point, so your crew knows where to go.');
    need(meeting.length <= 200, 'Keep the meeting point under 200 letters.');
    need(!o.spec.exotics || !notForDancers(meeting), 'Exotic dancers are never booked for a campus, a school, a place of worship or an event with children.');
    if (start === o.start && meeting === o.meeting) return {};
    if (start !== o.start) {
      need(/^([01]\d|2[0-3]):[0-5]\d$/.test(start), 'Choose a start time.');
      need(c.today < o.date, 'The start time cannot change on the day itself. You can still change the meeting point.', 409);
      need(o.spec.pack !== 'small' || Object.hasOwn(RUSH_HOURS, start), 'This package runs in the morning or evening rush.');
      const set = await getSettings(c.db, c.today), booked = Date.parse(o.created_at), paidExpress = o.quote.lines.some((l: any) => l.group === 'express');
      need(paidExpress || !isExpress({ date: o.date, start }, set, booked) || isExpress(o.spec, set, booked), `That start is less than ${set.express.hours} hours after you booked, so it would need the express fee. Choose a later time.`);
    }
    await throttle(c, `plan:${o.id}`, 10, 1440);
    const n = await c.db.run(`update orders set start=?, meeting=?, spec=? where id=? and status=? and start=? and coalesce(meeting,'')=?`,
      [start, meeting, JSON.stringify({ ...o.spec, start, meeting, changed: c.now }), o.id, o.status, o.start, o.meeting ?? '']);
    need(n === 1, 'This campaign has just changed. Refresh to see it.', 409);
    if (o.owner_id !== c.user!.id) await c.db.batch([audit(c.user!.id, 'change-plan', o.id, c.now)]);
    await important(c, `u.id in (select worker_id from slots where order_id=? and status='taken')`, [o.id], {
      title: `${start === o.start ? 'New meeting point' : 'New time'}: ${o.title}`, body: `Your job on ${o.date} now starts at ${start}. Meet at: ${meeting}`, url: '/#account', open: 'See my jobs', key: `plan/${o.id}/${c.now}` });
    return {};
  },

  async setPresent(c) {
    const u = user(c);
    const [s] = await c.db.all('select s.id,o.owner_id,o.date from slots s join orders o on o.id=s.order_id where s.id=?', [str(c.body.slot, 40)]);
    need(s && (s.owner_id === u.id || u.is_admin), 'We could not find that worker.', 404);
    need(c.ctx.demo || s.date <= c.today, 'You can take attendance on the day of the campaign.');
    if (c.body.present) {
      // Someone marked as not coming did arrive, and no standby worker has taken the place yet.
      const [old] = await c.db.all(`select order_id,role from slots where id=? and covered=1`, [s.id]);
      if (old) {
        await c.db.batch([
          ['update orders set status=status where id=?', [old.order_id]],
          [`update slots set status='checked_in', checked_in_at=?, covered=2 where id=? and covered=1 and (select status from orders where id=slots.order_id)='funded'`, [c.now, s.id]],
          [`delete from slots where id=? and status='open' and exists(select 1 from slots x where x.id=? and x.covered=2)`, [`${s.id}s`, s.id]],
          // Still there means a standby worker got in first, so nothing changes.
          [`update slots set covered=case when exists(select 1 from slots x where x.id=?) then 1 else 0 end, status=case when exists(select 1 from slots x where x.id=?) then 'no_show' else status end where id=? and covered=2`, [`${s.id}s`, `${s.id}s`, s.id]],
        ]);
        const [now] = await c.db.all('select covered from slots where id=?', [s.id]);
        need(!now.covered, 'A standby worker has already taken this place.', 409);
        return {};
      }
    }
    const [from, to] = c.body.present ? ['taken', 'checked_in'] : ['checked_in', 'taken'];
    await c.db.run(`update slots set status=?, checked_in_at=? where id=? and status=? and (select status from orders where id=slots.order_id)='funded'`,
      [to, c.body.present ? c.now : null, s.id, from]);
    return {};
  },

  /** Records that a worker did not come and offers the place to workers nearby. The first one sent is paid the cover fee as well. */
  async sendStandby(c) {
    const u = user(c);
    const [s] = await c.db.all('select s.id,s.order_id,s.role,s.pay,s.worker_id,o.owner_id,o.date,o.start,o.hours,o.quote,o.title from slots s join orders o on o.id=s.order_id where s.id=?', [str(c.body.slot, 40)]);
    need(s && (s.owner_id === u.id || u.is_admin), 'We could not find that worker.', 404);
    const quote = JSON.parse(s.quote), cover = quote.cover || quote.gift || 0;
    need(cover > 0, 'This campaign was booked without no-show cover.');
    if (!c.ctx.demo) {
      const starts = Date.parse(`${s.date}T${s.start}:00+01:00`), now = Date.parse(c.now);
      need(now >= starts, 'You can ask for a standby worker once the campaign has started.');
      need(now < starts + s.hours * 3600_000, 'The campaign time is over. Finish it, and the empty place is refunded.');
    }
    const id = `${s.id}s`;
    need(id.length <= 40, 'We cannot replace this place again. Contact us.');
    await c.db.batch([
      ['update orders set status=status where id=?', [s.order_id]],
      [`update slots set status='no_show', covered=1 where id=? and status='taken' and (select status from orders where id=slots.order_id)='funded'`, [s.id]],
      [`insert into slots(id,order_id,role,pay,tip,status,extra) select ?,order_id,role,pay,tip,'open',case when exists(select 1 from slots x where x.order_id=slots.order_id and x.extra>0 and x.status<>'no_show') then 0 else ? end
        from slots where id=? and status='no_show' and covered=1 on conflict(id) do nothing`, [id, cover, s.id]],
    ]);
    const [made] = await c.db.all('select 1 from slots where id=?', [id]);
    need(made, 'That worker is already marked. Refresh to see.', 409);
    await nudge(c, 'u.id=?', [s.worker_id], { title: `Marked absent: ${s.title}`, body: 'Your place was offered to someone else. If you are there, tell the person in charge or contact us.', url: '/#account' });
    await tellWorkers(c, s.order_id, new Map(), true).catch((e) => console.error('alerts failed', e));
    return {};
  },

  async completeCampaign(c) {
    const u = user(c); const o = await orderFor(c);
    need(o.type === 'campaign' && o.status === 'funded', 'This campaign is not running.', 409);
    need(!o.hold, NOT_OPEN, 409);
    need(c.ctx.demo || o.date <= c.today, 'You can finish a campaign on or after its date.');
    await completeOrder(c, o, u.id);
    return {};
  },

  // ---- Proof and reviews ----
  /** A photo of the campaign as it happens, from a worker who has checked in, or from the team. */
  async addPhoto(c) {
    const u = user(c); const { lat, lng } = c.body;
    const [o] = await c.db.all(`select o.id,o.owner_id,o.title,o.date,o.status,o.lat,o.lng,(select count(*) from photos where order_id=o.id) n,(select count(*) from slots where order_id=o.id and role='exotic') adults,
      (select count(*) from slots where order_id=o.id and worker_id=? and status in ('checked_in','approved','paid')) here from orders o where o.id=? and o.type='campaign'`, [u.id, str(c.body.id, 40)]);
    need(o && (o.here || u.is_admin), 'Check in first, then you can send photos.', 404);
    need(!o.adults, 'No photos are taken or kept of exotic dancers.');
    need(['funded', 'completed'].includes(o.status) && (c.ctx.demo || u.is_admin || o.date === c.today), 'Photos are for the day of the campaign.');
    need(o.n < MAX_PHOTOS, `This campaign already has ${MAX_PHOTOS} photos.`, 409);
    need(isImage(c.body.photo, 300_000), 'That photo is too large. Try again.');
    await throttle(c, `photo:${u.id}`, 40, 1440);
    const near = typeof lat === 'number' && typeof lng === 'number' && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
    await c.db.run('insert into photos(id,order_id,user_id,data,km,created_at) values(?,?,?,?,?,?)', [newId(), o.id, u.id, c.body.photo, near ? Math.round(kmBetween({ lat, lng }, o as any)) : null, c.now]);
    await nudge(c, 'u.id=?', [o.owner_id], { title: `New photo: ${o.title}`, body: 'See your crew at work.', url: `/#invoice-${o.id}` });
    return {};
  },

  /** One photo. Anyone may see it once its review is on the home page; before that, only the customer, the team and whoever it was a gift for. */
  async photo(c) {
    const [p] = await c.db.all(`select p.data,o.owner_id,o.gift_key,(select shown from reviews where order_id=o.id) shown,(select id from photos where order_id=o.id order by created_at,id limit 1) first
      from photos p join orders o on o.id=p.order_id where p.id=?`, [str(c.body.id, 40)]);
    need(p && ((p.shown === 1 && p.first === str(c.body.id, 40)) || (c.user && (c.user.is_admin || c.user.id === p.owner_id)) || (p.gift_key && p.gift_key === str(c.body.gift, 60))), 'We could not find that photo.', 404);
    return { data: p.data };
  },

  async deletePhoto(c) {
    const a = admin(c); const id = str(c.body.id, 40);
    const [p] = await c.db.all('select order_id from photos where id=?', [id]);
    need(p, 'That photo has been deleted.', 404);
    await c.db.batch([['delete from photos where id=?', [id]], audit(a.id, 'delete-photo', p.order_id, c.now)]);
    return {};
  },

  /** The customer can change their review. Doing so takes it off the home page until the team looks again. */
  async saveReview(c) {
    const u = user(c); const o = await orderFor(c); const { stars } = c.body, text = str(c.body.words, 400);
    need(o.owner_id === u.id && o.type !== 'pass', 'Only the customer can review this.', 403);
    need(o.status === 'completed', 'You can review it once it is finished.');
    need(Number.isInteger(stars) && stars >= 1 && stars <= 5, 'Tap a star first.');
    await c.db.run(`insert into reviews(order_id,stars,words,share,created_at) values(?,?,?,?,?) on conflict(order_id) do update set
      stars=excluded.stars,words=excluded.words,share=excluded.share,shown=0,created_at=excluded.created_at`, [o.id, stars, text, c.body.share === true ? 1 : 0, c.now]);
    return {};
  },

  /** Real reviews for the home page. The score counts every review, not only the ones on show. */
  async showcase(c) {
    const [all] = await c.db.all('select count(*) n, avg(stars*1.0) average from reviews');
    const rows = await c.db.all(`select r.stars,r.words,o.title,o.area,o.date,(select id from photos where order_id=o.id order by created_at,id limit 1) photo
      from reviews r join orders o on o.id=r.order_id where r.shown=1 and r.share=1 order by r.created_at desc limit 6`);
    return { count: all.n, average: all.n ? Math.round(Number(all.average) * 10) / 10 : 0, rows, drive: await drive(c, await getSettings(c.db, c.today)) };
  },

  async adminShowReview(c) {
    const a = admin(c); const id = str(c.body.id, 40), show = c.body.show === true;
    // 2 means the team looked and kept it private, so it leaves the to-do list.
    const n = await c.db.run('update reviews set shown=? where order_id=? and share=1', [show ? 1 : 2, id]);
    need(n === 1, 'The customer has not agreed to show this one.', 409);
    await c.db.batch([audit(a.id, show ? 'show-review' : 'hide-review', id, c.now)]);
    return {};
  },

  // ---- The founding crew and the first businesses ----
  async drive(c) { return drive(c, await getSettings(c.db, c.today)); },

  async myCrew(c) {
    const u = user(c), { recruit } = await getSettings(c.db, c.today);
    const [r] = await c.db.all(`select k.state,k.area,k.skills,k.days,k.about,k.status,k.note,k.show,k.photo,k.photo_ok,k.done,r.n from crew k left join (${CREW_LINE}) r on r.user_id=k.user_id where k.user_id=?`, [u.id]);
    const { questions } = await questionsOf(c.db);
    return { mine: r ? { ...r, place: place(r.n, openPlaces(recruit)), ahead: r.n == null ? null : r.n - openPlaces(recruit), passed: passed(r.done, questions), questions: questions.length } : null };
  },

  /** Applies, or changes an application. A change keeps the person's place and stage. */
  async joinCrew(c) {
    const u = user(c), b = c.body, { recruit } = await getSettings(c.db, c.today);
    const [old] = await c.db.all('select status,photo from crew where user_id=?', [u.id]), { sell } = await getSettings(c.db, c.today);
    need(old || recruit.on, 'We are not taking applications right now. Please check back soon.');
    need(old?.status !== 'declined', 'We could not offer you a place this time. Contact us if you think that is a mistake.', 409);
    const state = str(b.state, 60), area = str(b.area, 60), skills = picked(b.skills, sell.exotic ? SKILLS : PUBLIC_SKILLS), days = picked(b.days, DAYS), show = b.show === true;
    need(state && area, 'Choose your state and area.');
    need(skills, 'Pick at least one job you are available for.');
    need(!skills.includes(',exotic,') || b.exotic === true, 'Tick the box to say that you choose exotic dancing yourself.');
    need(days, 'Pick at least one day you are free.');
    need(b.photo == null || isImage(b.photo, 60_000), 'That photo is too large. Try another one.');
    const photo: string | null = show ? b.photo ?? null : null;
    need(!show || photo, 'Add a photo, or untick the box about showing you to customers.');
    await throttle(c, `crew:${u.id}`, 20, 1440);
    // The team looks at every new photo before anyone else sees it. Taking back the permission deletes the photo.
    await c.db.run(`insert into crew(user_id,state,area,skills,days,about,status,show,photo,photo_at,created_at) values(?,?,?,?,?,?,'applied',?,?,?,?)
      on conflict(user_id) do update set state=excluded.state,area=excluded.area,skills=excluded.skills,days=excluded.days,about=excluded.about,show=excluded.show,
        photo_ok=case when crew.photo=excluded.photo then crew.photo_ok else 0 end, photo_at=case when crew.photo=excluded.photo then crew.photo_at else excluded.photo_at end, photo=excluded.photo
        where crew.status<>'declined'`, [u.id, state, area, skills, days, str(b.about, 200), show ? 1 : 0, photo, photo ? c.now : null, c.now]);
    // Whoever gets a place straight away sees it on the page, so only the waiting list is told later.
    if (!old) await c.db.run(`update crew set told=1 where user_id=? and user_id in (select user_id from (${CREW_LINE}) r where n<=?)`, [u.id, openPlaces(recruit)]);
    return ops.myCrew(c);
  },

  async training(c) {
    const k = await learner(c), { questions } = await questionsOf(c.db);
    return { watched: has(k.done, WATCHED), questions: questions.map(({ right, ...q }) => ({ ...q, done: has(k.done, q.id) })) };
  },

  /** The page calls this when the video ends. */
  async watchedTraining(c) { await learner(c); await tick(c, WATCHED); return {}; },

  async answerTraining(c) {
    const k = await learner(c), q = (await questionsOf(c.db)).questions.find((x) => x.id === c.body.id);
    need(has(k.done, WATCHED), 'Watch the video to the end first.', 409);
    need(q, 'That question has changed. Open the page again.', 404);
    await throttle(c, `training:${user(c).id}`, 200, 60);
    if (c.body.answer !== q.right) return { right: false };
    await tick(c, q.id);
    return { right: true };
  },

  async adminTraining(c) { admin(c); return questionsOf(c.db); },

  /** Questions keep their id when their words change, so nobody has to repeat one because of a corrected spelling. */
  async adminSaveTraining(c) {
    const a = admin(c), given = c.body.questions;
    need(Array.isArray(given) && given.length > 0 && given.length <= MAX_QUESTIONS, `There must be between 1 and ${MAX_QUESTIONS} questions.`);
    const questions = given.map((q: any): Question => {
      const out = { id: str(q?.id, 20), question: str(q?.question, 160), answers: Array.isArray(q?.answers) ? q.answers.map((x: unknown) => str(x, 120)) : [], right: q?.right };
      need(/^[a-z0-9]+$/.test(out.id) && out.id !== WATCHED, 'Those questions are not valid.');
      need(out.question && out.answers.length === ANSWERS && out.answers.every(Boolean), 'Give every question three answers.');
      need(Number.isInteger(out.right) && out.right >= 0 && out.right < ANSWERS, 'Mark the right answer of every question.');
      return out;
    });
    need(new Set(questions.map((q) => q.id)).size === questions.length, 'Those questions are not valid.');
    await c.db.batch([
      [`insert into settings(key,value) values('questions',?) on conflict(key) do update set value=excluded.value`, [JSON.stringify(questions)]],
      audit(a.id, 'training', '', c.now),
    ]);
    return { questions, draft: false };
  },

  /** Withdraws, and deletes everything the application held. Someone who was turned down stays on record without their photo. */
  async leaveCrew(c) {
    const u = user(c);
    await c.db.batch([[`delete from crew where user_id=? and status<>'declined'`, [u.id]], ['update crew set show=0,photo=null,photo_at=null,photo_ok=0 where user_id=?', [u.id]]]);
    await offerPlaces(c);
    return {};
  },

  /** The public list: vetted people who agreed to it, with a photo the team has seen. Never a phone number, a full name or an id. */
  async crew(c) {
    const set = await getSettings(c.db, c.today), [{ n }] = await c.db.all(`select count(*) n from ${ON_SHOW}`);
    const first = c.user && n > 0 && n < set.recruit.showFrom ? !!c.user.is_admin || (await earlyPlace(c, c.user.id, set))?.place === 'in' : false;
    if (n < Math.max(1, set.recruit.showFrom) && !first) return { open: false, first: false, rows: [], more: false, count: 0, states: [] };
    const state = str(c.body.state, 60), skill = str(c.body.skill, 20), page = Number.isInteger(c.body.page) && c.body.page > 0 ? Math.min(c.body.page, 1000) : 0;
    const rows = await c.db.all(`select u.name,k.state,k.area,k.skills,k.status,k.photo from ${ON_SHOW} and (?='' or k.state=?) and (?='' or k.skills like ?)
      order by case k.status when 'trained' then 0 else 1 end, k.moved_at, k.user_id limit ? offset ?`, [state, state, skill, `%,${Object.hasOwn(PUBLIC_SKILLS, skill) ? skill : ''},%`, CREW_PAGE + 1, page * CREW_PAGE]);
    const states = await c.db.all(`select k.state, count(*) n from ${ON_SHOW} group by k.state order by k.state`);
    return { open: true, first, count: n, states, more: rows.length > CREW_PAGE, rows: rows.slice(0, CREW_PAGE).map(({ name, status, skills, ...r }) => ({ ...r, skills: skills.replace(',exotic,', ','), name: firstName(name), trained: status === 'trained' })) };
  },

  async myEarly(c) {
    const u = user(c), set = await getSettings(c.db, c.today);
    return { mine: await earlyPlace(c, u.id, set), free: await freeCover(c, u.id, set) };
  },

  async joinEarly(c) {
    const u = user(c), set = await getSettings(c.db, c.today), business = str(c.body.business, 80), state = str(c.body.state, 60), plan = str(c.body.plan, 300);
    const [old] = await c.db.all('select 1 from early where user_id=?', [u.id]);
    need(old || set.early.on, 'This list is closed right now. You can still book a campaign.');
    need(business.length >= 2, 'Enter the name of your business.');
    need(state, 'Choose your state.');
    await throttle(c, `early:${u.id}`, 10, 1440);
    await c.db.run(`insert into early(user_id,business,state,plan,created_at) values(?,?,?,?,?) on conflict(user_id) do update set business=excluded.business,state=excluded.state,plan=excluded.plan`, [u.id, business, state, plan, c.now]);
    if (!old) await tellTeam(c, { title: `New early business: ${business}`, body: `${shorten(state)}. ${plan || 'They did not say what they need yet.'}`.slice(0, 200), url: '/team', open: 'See the list', key: `early/${u.id}/${c.now}` });
    return ops.myEarly(c);
  },

  async leaveEarly(c) { await c.db.run('delete from early where user_id=?', [user(c).id]); return {}; },

  async adminCrew(c) {
    admin(c); const { recruit } = await getSettings(c.db, c.today), { questions } = await questionsOf(c.db), q = str(c.body.q, 60), stage = str(c.body.stage, 20), N = openPlaces(recruit);
    const learned = questions.map(() => 'and k.done like ?').join(' '), each = questions.map((x) => `%,${x.id},%`);
    const only: Record<string, [string, unknown[]]> = { applied: [`and k.status='applied' and r.n<=?`, [N]], waiting: [`and k.status='applied' and r.n>?`, [N]], vetted: [`and k.status='vetted'`, []], learned: [`and k.status='vetted' ${learned}`, each], trained: [`and k.status='trained'`, []], declined: [`and k.status='declined'`, []], photo: ['and k.show=1 and k.photo_ok=0', []] };
    const [where, args] = Object.hasOwn(only, stage) ? only[stage] : ['', []], job = str(c.body.skill, 20);
    const from = `from crew k join users u on u.id=k.user_id left join (${CREW_LINE}) r on r.user_id=k.user_id left join verifications v on v.user_id=k.user_id`;
    const rows = await c.db.all(`select k.user_id id,u.name,u.phone,u.blocked,k.state,k.area,k.skills,k.days,k.about,k.status,k.note,k.show,k.photo_ok,k.done,k.created_at,r.n,v.status verified ${from}
      where (?='' or lower(u.name) like ? escape '\\' or u.phone like ? escape '\\' or lower(k.state) like ? escape '\\' or lower(k.area) like ? escape '\\') and (?='' or k.skills like ?) ${where} order by k.created_at, k.user_id limit ? offset ?`,
      [q, like(q), phoneLike(q), like(q), like(q), job, `%,${Object.hasOwn(SKILLS, job) ? job : ''},%`, ...args, PAGE + 1, pageOf(c)]);
    const [counts] = await c.db.all(`select coalesce(sum(case when k.status='applied' and r.n<=? then 1 else 0 end),0) applied, coalesce(sum(case when k.status='applied' and r.n>? then 1 else 0 end),0) waiting,
      coalesce(sum(case when k.status='vetted' then 1 else 0 end),0) vetted, coalesce(sum(case when k.status='trained' then 1 else 0 end),0) trained, coalesce(sum(case when k.show=1 and k.photo_ok=0 then 1 else 0 end),0) photos,
      (select count(*) from ${ON_SHOW}) shown from crew k left join (${CREW_LINE}) r on r.user_id=k.user_id`, [N, N]);
    return { rows: rows.slice(0, PAGE).map((r) => ({ ...r, place: place(r.n, N), passed: passed(r.done, questions), questions: questions.length })), more: rows.length > PAGE, counts: { ...counts, open: N, reserve: recruit.reserve } };
  },

  async adminCrewPhoto(c) {
    admin(c); const [k] = await c.db.all('select photo,photo_at from crew where user_id=?', [str(c.body.user, 40)]);
    need(k?.photo, 'There is no photo any more.', 404);
    return k;
  },

  /** `at` is the photo the team member was looking at, so one swapped in the meantime is not let through. */
  async adminCheckPhoto(c) {
    const a = admin(c), id = str(c.body.user, 40), ok = c.body.ok === true;
    const n = await c.db.run('update crew set photo_ok=? where user_id=? and photo is not null and photo_at=?', [ok ? 1 : 2, id, str(c.body.at, 40)]);
    need(n === 1, 'This person has changed their photo. Close this and look again.', 409);
    await c.db.batch([audit(a.id, ok ? 'crew-photo' : 'crew-no-photo', id, c.now)]);
    if (!ok) await nudge(c, 'u.id=?', [id], { title: 'Please choose another photo', body: 'We cannot show the photo on your crew application. Add a clear one of your face.', url: '/#join' });
    return {};
  },

  async adminMoveCrew(c) {
    const a = admin(c), id = str(c.body.user, 40), to = str(c.body.to, 10), note = str(c.body.note, 200), { recruit } = await getSettings(c.db, c.today);
    const [k] = await c.db.all(`select k.status,k.done,r.n,v.status verified from crew k left join (${CREW_LINE}) r on r.user_id=k.user_id left join verifications v on v.user_id=k.user_id where k.user_id=?`, [id]);
    need(k, 'This person has withdrawn.', 404);
    const from: Record<string, string[]> = { applied: ['vetted', 'declined'], vetted: ['applied', 'trained'], trained: ['vetted'], declined: ['applied', 'vetted', 'trained'] };
    need(Object.hasOwn(from, to) && from[to].includes(k.status), 'That step does not follow from where they are now. Refresh to see.', 409);
    if (to === 'vetted' && k.status === 'applied') {
      need(k.verified === 'approved', 'Approve their ID and face first, under To do. If they have not sent it, ask them to.', 409);
      need(k.n <= openPlaces(recruit), 'They are on the waiting list. A place has to open first.', 409);
    }
    if (to === 'trained') { const { questions } = await questionsOf(c.db); need(passed(k.done, questions) === questions.length, 'They have not finished the online training yet.', 409); }
    // Someone let back in joins the end of the line, so nobody who already has a place loses it.
    const again = k.status === 'declined';
    const n = await c.db.run(`update crew set status=?, note=?, moved_at=?${again ? ', created_at=?, told=0' : ''} where user_id=? and status=?`, [to, to === 'declined' ? note || null : null, c.now, ...(again ? [c.now] : []), id, k.status]);
    need(n === 1, 'Someone on the team just changed this. Refresh to see.', 409);
    await c.db.batch([audit(a.id, `crew-${to}`, id, c.now)]);
    if (to === 'vetted' && k.status === 'applied') await nudge(c, 'u.id=?', [id], { title: 'You are vetted', body: 'Welcome to the crew. Finish the online training if you have not yet. Tap to see your steps.', url: '/#join' });
    if (to === 'trained') await nudge(c, 'u.id=?', [id], { title: 'You finished training', body: 'You are ready for campaigns. Turn on job alerts so you hear about work near you.', url: '/#jobs' });
    if (to === 'declined') await nudge(c, 'u.id=?', [id], { title: 'About your crew application', body: 'There is news on your application. Tap to read it.', url: '/#join' });
    await offerPlaces(c);
    return {};
  },

  async adminEarly(c) {
    admin(c); const q = str(c.body.q, 60), { early } = await getSettings(c.db, c.today);
    const rows = await c.db.all(`select r.n,e.business,e.state,e.plan,e.created_at,u.name,u.phone,(select count(*) from orders where owner_id=e.user_id and type='campaign' and status in ('funded','completed')) booked
      from early e join users u on u.id=e.user_id join (${EARLY_LINE}) r on r.user_id=e.user_id
      where (?='' or lower(e.business) like ? escape '\\' or lower(u.name) like ? escape '\\' or u.phone like ? escape '\\' or lower(e.state) like ? escape '\\') order by r.n limit ? offset ?`, [q, like(q), like(q), phoneLike(q), like(q), PAGE + 1, pageOf(c)]);
    return { rows: rows.slice(0, PAGE).map((r) => ({ ...r, place: place(r.n, early.places) })), more: rows.length > PAGE };
  },

  // ---- Workers ----
  async jobs(c) {
    const rows = await c.db.all(
      `select o.id,${OPEN_TITLE} title,o.area,o.state,o.lat,o.lng,o.date,o.start,o.hours,case when o.kind='celebration' or o.secret=1 then null else o.thumb end thumb,o.kind,o.secret,o.spec,
        s.role, s.pay+s.extra+s.tip pay, s.tip, count(*) open from orders o join slots s on s.order_id=o.id
       where o.status='funded' and o.hold=0 and o.type='campaign' and s.status='open' and o.date>=? group by o.id,s.role,s.pay+s.extra+s.tip,s.tip order by o.date limit 600`, [c.today]);
    const jobs = new Map<string, any>(), dancer = rows.some((r) => r.role === 'exotic') && await mayDance(c, c.user?.id);
    for (const { role, pay, tip, open, spec, ...o } of rows) {
      if (isOver(o as any, Date.parse(c.now)) || (role === 'exotic' && !dancer)) continue;
      if (!jobs.has(o.id)) { const x = JSON.parse(spec); jobs.set(o.id, { ...o, secret: o.kind === 'celebration' || !!o.secret, paint: !!x.paint, food: (x.food ?? 0) > 0, venue: x.venue, roles: [] }); }
      jobs.get(o.id).roles.push({ role, pay, tip, open });
    }
    return [...jobs.values()];
  },

  /** Buys a place at the front of the queue: the next job near this worker is booked for them. */
  async buyPass(c) {
    const u = user(c); const set = await getSettings(c.db, c.today);
    need(set.pass.on && set.pass.price > 0, 'The Next Job Pass is not on sale right now.');
    const mine: Row = await me(c, u.id);
    need(mine.alert_km, 'Turn on job alerts first, so we know your area.');
    await sweepPasses(c);
    const [old] = await c.db.all(`select id from orders where owner_id=? and type='pass' and status in ('awaiting_payment','payment_sent','funded') order by number desc limit 1`, [u.id]);
    if (old) return { id: old.id };
    const q = withTerms(passQuote(set), { ...set, serviceFeePercent: 0, referralPercent: 0 }), id = newId();
    await numberSafe(() => c.db.run(
      `insert into orders(id,number,owner_id,type,title,spec,quote,total,status,created_at,margin) values(?,(select coalesce(max(number),1000)+1 from orders),?,'pass','Next Job Pass',?,?,?,'awaiting_payment',?,?)`,
      [id, u.id, JSON.stringify({ days: set.pass.days }), JSON.stringify(q), q.total, c.now, q.margin]));
    return { id };
  },

  async myPass(c) {
    const u = user(c); await sweepPasses(c);
    const [p] = await c.db.all(`select o.id,o.status,o.pass_until,j.title,j.area,j.date from orders o left join slots s on s.id=o.pass_slot left join orders j on j.id=s.order_id
      where o.owner_id=? and o.type='pass' and o.status in ('awaiting_payment','payment_sent','funded') order by o.number desc limit 1`, [u.id]);
    if (!p) return { pass: null };
    const [q] = await c.db.all(`select count(*) n from orders where type='pass' and status='funded' and pass_slot is null and pass_at<(select pass_at from orders where id=?)`, [p.id]);
    return { pass: { ...p, ahead: q.n } };
  },

  /** Saves where a worker wants to hear about jobs, or stops it when `km` is null. */
  async saveAlerts(c) {
    const u = user(c); const { km, lat, lng } = c.body;
    if (km === null) { await c.db.run('update users set alert_area=null,alert_lat=null,alert_lng=null,alert_km=null where id=?', [u.id]); return { user: await me(c, u.id) }; }
    need(ALERT_KM.includes(km), 'Choose a distance.');
    need(typeof lat === 'number' && typeof lng === 'number' && Math.abs(lat) <= 90 && Math.abs(lng) <= 180, 'Choose your area.');
    // About one kilometre is close enough for this, so the exact spot is never kept.
    const rough = (n: number) => Math.round(n * 100) / 100;
    await c.db.run('update users set alert_area=?,alert_lat=?,alert_lng=?,alert_km=? where id=?', [str(c.body.area, 60) || 'My location', rough(lat), rough(lng), km, u.id]);
    return { user: await me(c, u.id) };
  },

  async alerts(c) {
    const u = user(c);
    const rows = await c.db.all(`select a.order_id id,a.km,a.created_at,a.seen_at,${OPEN_TITLE} title,o.area,o.date,o.start,o.hours,(select count(*) from slots where order_id=o.id and role='exotic') adults from alerts a join orders o on o.id=a.order_id
      where a.user_id=? and o.status='funded' and o.date>=? and exists(select 1 from slots where order_id=o.id and status='open') order by a.created_at desc limit 30`, [u.id, c.today]);
    const dancer = rows.some((o) => o.adults) && await mayDance(c, u.id);
    return rows.filter((o) => !isOver(o as any, Date.parse(c.now)) && (!o.adults || dancer)).map(({ adults, ...o }) => o);
  },

  async seenAlerts(c) {
    await c.db.run('update alerts set seen_at=? where user_id=? and seen_at is null', [c.now, user(c).id]);
    return {};
  },

  async pushKey(c) {
    user(c); need(c.ctx.push, 'Phone notifications are not available here.');
    return { key: await c.ctx.push.publicKey() };
  },

  async savePhone(c) {
    const u = user(c); const endpoint = str(c.body.endpoint, 1000), p256dh = str(c.body.p256dh, 200), auth = str(c.body.auth, 100);
    let host = ''; try { const url = new URL(endpoint); if (url.protocol === 'https:' && !url.port) host = url.hostname; } catch { /* refused below */ }
    // The server sends to this address, so only the browser makers' own push services are accepted.
    need(/^(fcm\.googleapis\.com|(.+\.)?push\.services\.mozilla\.com|(.+\.)?push\.apple\.com|(.+\.)?notify\.windows\.com)$/.test(host) && /^[\w-]{80,100}$/.test(p256dh) && /^[\w-]{16,40}$/.test(auth), 'This browser cannot get notifications.');
    await c.db.batch([
      ['insert into phones(endpoint,user_id,p256dh,auth,created_at) values(?,?,?,?,?) on conflict(endpoint) do update set user_id=excluded.user_id,p256dh=excluded.p256dh,auth=excluded.auth', [endpoint, u.id, p256dh, auth, c.now]],
      ['delete from phones where user_id=? and endpoint not in (select endpoint from phones where user_id=? order by created_at desc limit 5)', [u.id, u.id]],
    ]);
    return {};
  },

  async forgetPhone(c) {
    await c.db.run('delete from phones where endpoint=? and user_id=?', [str(c.body.endpoint, 1000), user(c).id]);
    return {};
  },

  async takeJob(c) {
    const u = user(c);
    need((await getSettings(c.db, c.today)).open.workers, 'We are not taking new bookings right now. Please check back soon.');
    const [o] = await c.db.all(`select id,owner_id,date,start,hours,spec from orders where id=? and status='funded' and hold=0`, [str(c.body.id, 40)]);
    need(o && o.date >= c.today && !isOver(o as any, Date.parse(c.now)), 'That job is no longer open.', 404);
    need(!JSON.parse(o.spec).paint || c.body.paint === true, 'This crew wears face and arm paint. Tick the box to say you are happy with that.');
    need(c.body.role !== 'create' || c.body.post === true, 'Tick the box to agree how the video is made and posted.');
    if (c.body.role === 'exotic') {
      need(await mayDance(c, u.id), 'That job is no longer open.', 404);
      need(c.body.exotic === true, 'Tick the box to say that you choose this job yourself.');
    }
    need(o.owner_id !== u.id, 'You cannot work on your own campaign.');
    const busy = await c.db.all(`select 1 from slots s join orders o on o.id=s.order_id where s.worker_id=? and o.date=? and s.status in ('taken','checked_in') and o.status='funded'`, [u.id, o.date]);
    need(!busy.length, 'You already have a job on that day.', 409);
    const n = await seat(c, o.id, u.id, [str(c.body.role, 20)]);
    need(n, 'Someone just took the last place. Try another role or job.', 409);
    return {};
  },

  async leaveJob(c) {
    const n = await c.db.run(`update slots set worker_id=null, status='open', taken_at=null where id=? and worker_id=? and status='taken'
      and (select status from orders where id=slots.order_id)='funded'`, [str(c.body.slot, 40), user(c).id]);
    need(n === 1, 'You cannot leave this job now.', 409);
    return {};
  },

  async myWork(c) {
    const rows = await c.db.all(
      `select s.id,s.role,s.pay+s.extra+s.tip pay,s.tip,s.status,o.status order_status,o.id order_id,o.title,o.area,o.state,o.date,o.start,o.hours,o.thumb,o.meeting,o.spec,s.taken_at,s.post,o.post_ok
       from slots s join orders o on o.id=s.order_id where s.worker_id=? order by o.date desc limit 200`, [user(c).id]);
    return rows.map(({ spec, taken_at, ...w }) => ({ ...w, changed: (JSON.parse(spec).changed ?? '') > (taken_at ?? '') }));
  },

  async checkIn(c) {
    const u = user(c);
    const [s] = await c.db.all('select o.date from slots s join orders o on o.id=s.order_id where s.id=? and s.worker_id=?', [str(c.body.slot, 40), u.id]);
    need(s, 'We could not find that job.', 404);
    need(c.ctx.demo || s.date === c.today, 'You can check in on the day of the job.');
    const n = await c.db.run(`update slots set status='checked_in', checked_in_at=? where id=? and worker_id=? and status='taken'
      and (select status from orders where id=slots.order_id)='funded'`, [c.now, str(c.body.slot, 40), u.id]);
    need(n === 1, 'You are already checked in.', 409);
    return {};
  },

  /** The customer says the video may go up. Until then the creator is asked to wait. */
  async approvePost(c) {
    const o = await orderFor(c);
    const n = await c.db.run(`update orders set post_ok=? where id=? and post_ok is null and status in ('funded','completed') and exists(select 1 from slots where order_id=orders.id and role='create')`, [c.now, o.id]);
    need(n === 1, 'This is already done, or this campaign has no content creator.', 409);
    await nudge(c, `u.id in (select worker_id from slots where order_id=? and role='create' and status<>'no_show')`, [o.id], { title: `You can post: ${o.title}`, body: 'The customer is happy for your video to go up. Post it, then share the link under Me.', url: '/#account' });
    return {};
  },

  /** A content creator hands in the link to their video. It can be corrected until they are paid. */
  async sharePost(c) {
    const u = user(c), post = tiktokLink(str(c.body.link, 500));
    const [s] = await c.db.all(`select s.id,s.status,s.post,o.id order_id,o.owner_id,o.title,o.post_ok,o.status order_status from slots s join orders o on o.id=s.order_id where s.id=? and s.worker_id=? and s.role='create'`, [str(c.body.slot, 40), u.id]);
    need(s, 'We could not find that job.', 404);
    need(['checked_in', 'approved'].includes(s.status) && ['funded', 'completed'].includes(s.order_status), 'Check in at the campaign first, then share your video.', 409);
    need(s.post_ok, 'Please wait. The customer has not said the video can go up yet.', 409);
    need(post, 'Paste the link to your TikTok video. In TikTok, tap Share, then Copy link.');
    need(!(await c.db.all('select 1 from slots where post=? and id<>?', [post, s.id])).length, 'That video was already used for another job.', 409);
    await c.db.run(`update slots set post=? where id=? and status in ('checked_in','approved')`, [post, s.id]);
    if (s.post !== post) await nudge(c, 'u.id=?', [s.owner_id], { title: `Your video is up: ${s.title}`, body: 'Your content creator shared the link. Tap to watch it.', url: `/#invoice-${s.order_id}` });
    return {};
  },

  async verify(c) {
    const u = user(c); const b = c.body;
    need(Object.hasOwn(ID_TYPES, b.idType) && (await getSettings(c.db, c.today)).ids[b.idType as IdType], 'Choose your ID.');
    const number = str(b.idNumber, 30).toUpperCase().replace(/\s/g, '');
    need(/^[A-Z0-9]{6,20}$/.test(number), 'Enter the number on your ID.');
    need(isImage(b.idPhoto) && isImage(b.face), 'Add a photo of your ID and take your face photo.');
    need(b.consent === true, 'We need your permission to check your ID and face.');
    const [old] = await c.db.all('select status,adult from verifications where user_id=?', [u.id]);
    // Approved before we recorded ages: they can send it once more, for the jobs and bookings that need it.
    need(old?.status !== 'approved' || !old.adult, 'You are already verified.', 409);
    const [idm, face] = [newId(), newId()];
    const put = async (id: string, kind: string, data: string): Promise<[string, unknown[]]> =>
      ['insert into media(id,owner_id,kind,data,created_at) values(?,?,?,?,?)', [id, u.id, kind, await seal(data, c.ctx.secret), c.now]];
    await c.db.batch([
      await put(idm, 'id', b.idPhoto), await put(face, 'face', b.face),
      [`insert into verifications(user_id,id_type,id_number,id_last4,id_media,face_media,status,created_at) values(?,?,?,?,?,?,'pending',?)
        on conflict(user_id) do update set id_type=excluded.id_type,id_number=excluded.id_number,id_last4=excluded.id_last4,id_media=excluded.id_media,
        face_media=excluded.face_media,status='pending',adult=0,note=null,created_at=excluded.created_at,decided_at=null`,
        [u.id, b.idType as IdType, await seal(number, c.ctx.secret), number.slice(-4), idm, face, c.now]],
      ['delete from media where owner_id=? and id not in (?,?)', [u.id, idm, face]],
    ]);
    return { user: await me(c, u.id) };
  },

  async saveBank(c) {
    const u = user(c);
    const bank = str(c.body.bankName, 60), name = str(c.body.accountName, 80), number = str(c.body.accountNumber, 10);
    need(bank && name.length > 2 && /^\d{10}$/.test(number), 'Add your bank, account name and 10 digit account number.');
    // Someone who finds a signed-in phone must not be able to send this person's pay to another account.
    const [old] = await c.db.all('select account_number from users where id=?', [u.id]);
    if (old.account_number && old.account_number !== number) await confirmPin(c, c.body.pin);
    await c.db.run('update users set bank_name=?,account_name=?,account_number=? where id=?', [bank, name, number, u.id]);
    if (old.account_number && old.account_number !== number) await email(c, 'u.id=?', [u.id], { title: 'Your bank account was changed', body: 'Your pay will now go to a different bank account. If this was not you, contact GIBISBIG straight away.', url: '/#account', open: 'Check my account', key: `bank/${u.id}/${c.now}` });
    return { user: await me(c, u.id) };
  },

  async partner(c) {
    const u = user(c);
    const [r] = await c.db.all('select count(*) n from users where referred_by=?', [u.id]);
    const earnings = await c.db.all(
      `select e.amount,e.status,e.created_at,o.title from referral_earnings e join orders o on o.id=e.order_id where e.partner_id=? order by e.created_at desc limit 200`, [u.id]);
    return { people: r.n, earnings };
  },

  // ---- Support ----
  /** What is new for this person, for the small counters in the menu. */
  async news(c) {
    const u = user(c);
    const [n] = await c.db.all(
      `select (select count(*) from alerts a join orders o on o.id=a.order_id where a.user_id=? and a.seen_at is null and o.status='funded' and o.date>=?) jobs,
        (select count(*) from tickets where user_id=? and for_user=1) support, (select count(*) from tickets where for_team=1 and status='open') team`, [u.id, c.today, u.id]);
    return { jobs: n.jobs, support: n.support, team: u.is_admin ? n.team : 0 };
  },

  /** Saves, changes or clears the address for important emails. */
  async saveEmail(c) {
    const u = user(c), next = str(c.body.email, 200).toLowerCase();
    need(!next || isEmail(next), 'Enter an email address such as name@example.com, or leave it empty.');
    const [old] = await c.db.all('select email from users where id=?', [u.id]);
    if ((old.email ?? '') === next) return { user: await me(c, u.id) };
    await throttle(c, `email:${u.id}`, 5, 1440);
    await throttle(c, `email-ip:${c.ip}`, 60, 1440);
    // The old address hears about it first, in case someone else has this phone.
    await email(c, 'u.id=?', [u.id], { title: 'Your email address was changed', body: 'GIBISBIG will no longer send important updates to this address. If this was not you, contact us straight away.', url: '/#support', open: 'Get help', key: `email-old/${u.id}/${c.now}` });
    await c.db.run('update users set email=? where id=?', [next || null, u.id]);
    await email(c, 'u.id=?', [u.id], { title: 'Emails from GIBISBIG are on', body: 'We will only write about important things, such as payments, cancellations and changes to your account. If you did not ask for this, use the stop link below.', url: '/#account', open: 'Open my account', key: `email-new/${u.id}/${c.now}` });
    return { user: await me(c, u.id) };
  },

  /** The stop link in every email. It works without signing in, for someone whose address was typed by mistake. */
  async stopEmails(c) {
    const [id, key] = str(c.body.link, 200).split('-');
    const [u] = await c.db.all('select id,email from users where id=?', [id]);
    if (u?.email) { need(key && sameText(key, await stopKey(c, u.id, u.email)), 'That link is old. The emails it was for are already off.', 404); await c.db.run('update users set email=null where id=? and email=?', [u.id, u.email]); }
    return {};
  },

  async newTicket(c) {
    const u = user(c); const topic = str(c.body.topic, 80), body = words(c.body.body), about = str(c.body.order, 40);
    need(topic, 'Say what it is about.');
    if (about) { const [o] = await c.db.all('select owner_id from orders where id=?', [about]); need(o?.owner_id === u.id, 'We could not find that order.', 404); }
    await throttle(c, `ticket:${u.id}`, 10, 1440);
    const id = newId();
    await numberSafe(() => c.db.batch([
      [`insert into tickets(id,number,user_id,order_id,topic,status,created_at,updated_at) values(?,(select coalesce(max(number),100)+1 from tickets),?,?,?,'open',?,?)`, [id, u.id, about || null, topic, c.now, c.now]],
      ['insert into messages(id,ticket_id,user_id,from_team,body,created_at) values(?,?,?,0,?,?)', [newId(), id, u.id, body, c.now]],
    ]));
    await tellTeam(c, { title: `New support message: ${topic}`, body: body.slice(0, 120), url: '/team', open: 'Answer it', key: `ticket/${id}` });
    return { id };
  },

  async myTickets(c) {
    return c.db.all('select id,number,topic,status,updated_at,for_user from tickets where user_id=? order by updated_at desc limit 50', [user(c).id]);
  },

  async ticket(c) {
    const t = await ticketFor(c), mine = t.user_id === c.user!.id;
    const messages = await c.db.all('select m.id,m.from_team,m.body,m.created_at,u.name from messages m join users u on u.id=m.user_id where m.ticket_id=? order by m.created_at, m.id limit 500', [t.id]);
    if (mine ? t.for_user : t.for_team) await c.db.run(`update tickets set ${mine ? 'for_user' : 'for_team'}=0 where id=? and updated_at=?`, [t.id, t.updated_at]);
    // Customers see "GIBISBIG", not which member of the team wrote.
    return { id: t.id, number: t.number, topic: t.topic, status: t.status, order_id: t.order_id, mine, ...(mine ? {} : { name: t.name, phone: t.phone }), messages: messages.map((m) => ({ ...m, name: mine && m.from_team ? 'GIBISBIG' : m.name })) };
  },

  /** A new message opens a closed conversation again. */
  async reply(c) {
    const t = await ticketFor(c), body = words(c.body.body), team = t.user_id === c.user!.id ? 0 : 1;
    await throttle(c, `reply:${c.user!.id}`, 120, 60);
    await c.db.batch([
      ['insert into messages(id,ticket_id,user_id,from_team,body,created_at) values(?,?,?,?,?,?)', [newId(), t.id, c.user!.id, team, body, c.now]],
      [`update tickets set status='open', updated_at=?, for_user=?, for_team=? where id=?`, [c.now, team, team ? 0 : 1, t.id]],
    ]);
    await (team ? nudge(c, 'u.id=?', [t.user_id], { title: 'GIBISBIG replied', body: body.slice(0, 120), url: `/#support-${t.id}` })
      : nudge(c, 'u.is_admin=1', [], { title: `Support: ${t.topic}`, body: body.slice(0, 120), url: '/team' }));
    return {};
  },

  async closeTicket(c) {
    const t = await ticketFor(c);
    await c.db.run(`update tickets set status='closed', for_team=0 where id=?`, [t.id]);
    return {};
  },

  // ---- Team ----
  async adminTickets(c) {
    admin(c); const q = str(c.body.q, 60), status = str(c.body.status, 10);
    const rows = await c.db.all(
      `select t.id,t.number,t.topic,t.status,t.updated_at,t.for_team,u.name,u.phone,o.number order_number,
        (select body from messages where ticket_id=t.id order by created_at desc, id desc limit 1) last
       from tickets t join users u on u.id=t.user_id left join orders o on o.id=t.order_id
       where (?='' or t.status=?) and (?='' or lower(t.topic) like ? escape '\\' or lower(u.name) like ? escape '\\' or u.phone like ? escape '\\')
       order by t.for_team desc, t.updated_at desc limit ? offset ?`, [status, status, q, like(q), like(q), phoneLike(q), PAGE + 1, pageOf(c)]);
    return { rows: rows.slice(0, PAGE).map((r) => ({ ...r, last: String(r.last ?? '').slice(0, 140) })), more: rows.length > PAGE };
  },

  async adminOverview(c) {
    admin(c); await sweepPasses(c);
    const [t] = await c.db.all(`select
      coalesce(sum(case when status in ('funded') then total end),0) held, coalesce(sum(case when status in ('funded','completed') then total end),0) received,
      coalesce(sum(case when status='funded' then 1 else 0 end),0) live from orders`);
    return {
      settings: await getSettings(c.db, c.today),
      totals: t,
      orders: await c.db.all(`select o.id,o.number,o.type,o.title,o.total,o.status,o.date,o.state,o.hold,o.gift,o.refund_due,o.refunded_at,o.pay_method,o.pay_usdc,o.pay_ref,o.pay_quote,o.pay_from,o.pay_check,o.refund_to,o.created_at,u.name owner,u.phone,u.bank_name,u.account_name,u.account_number from orders o join users u on u.id=o.owner_id
        where o.status in ('awaiting_payment','payment_sent','funded') or (o.refund_due>0 and o.refunded_at is null)
        order by case o.status when 'payment_sent' then 0 when 'awaiting_payment' then 1 else 2 end, o.number desc limit 200`),
      verifications: await c.db.all(`select v.user_id,v.id_type,v.id_last4,v.id_media,v.face_media,v.created_at,u.name,u.phone from verifications v join users u on u.id=v.user_id where v.status='pending' order by v.created_at limit 100`),
      reviews: await c.db.all(`select r.order_id,r.stars,r.words,r.shown,o.title,o.number,o.type,u.name,(select id from photos where order_id=o.id order by created_at,id limit 1) photo
        from reviews r join orders o on o.id=r.order_id join users u on u.id=o.owner_id where r.share=1 and r.shown<2 order by r.shown, r.created_at desc limit 50`),
      payouts: await c.db.all(`select s.id,s.pay+s.extra+s.tip pay,s.tip,s.role,s.post,o.post_ok,case when ${UNPOSTED} then 1 else 0 end unposted,o.title,o.number,u.name,u.bank_name,u.account_name,u.account_number,v.status verified from slots s join orders o on o.id=s.order_id
        join users u on u.id=s.worker_id left join verifications v on v.user_id=u.id where s.status='approved' order by o.number limit 500`, [weekBefore(c)]),
      referrals: await c.db.all(`select e.order_id,e.amount,e.profit,o.title,o.number,u.name,u.bank_name,u.account_name,u.account_number from referral_earnings e join orders o on o.id=e.order_id
        join users u on u.id=e.partner_id where e.status='due' order by e.created_at limit 200`),
    };
  },

  /** How busy sign-ups are right now. The Team desk asks again every half minute. */
  async adminSignups(c) {
    admin(c);
    const { signups } = await getSettings(c.db, c.today);
    const [n] = await c.db.all(`select (select count(*) from users where created_at>?) as recent, (select count(*) from users where created_at>?) as hour, (select count(*) from users where created_at>?) as day,
      (select count(*) from users) total, (select count(*) from verifications where status='pending') ids`, [hoursBefore(c, signups.hours), hoursBefore(c, 1), hoursBefore(c, 24)]);
    const [away] = await c.db.all(`select count,reset_at from throttle where key='signups:away' and reset_at>?`, [c.now]);
    const last = signups.on ? await lastPlace(c, signups) : undefined;
    return { signups, ...n, away: away ? { count: away.count, since: new Date(Date.parse(away.reset_at) - 86400_000).toISOString() } : null,
      opens: last ? new Date(Date.parse(last) + signups.hours * 3600_000).toISOString() : null };
  },

  async adminMedia(c) {
    const a = admin(c);
    const [m] = await c.db.all('select data from media where id=?', [str(c.body.id, 40)]);
    need(m, 'That photo has been deleted.', 404);
    await c.db.batch([audit(a.id, 'view-photo', str(c.body.id, 40), c.now)]);
    return { data: await unseal(m.data, c.ctx.secret) };
  },

  async adminIdNumber(c) {
    const a = admin(c); const id = str(c.body.user, 40);
    const [v] = await c.db.all('select id_number from verifications where user_id=?', [id]);
    need(v?.id_number, 'That number has been deleted.', 404);
    await c.db.batch([audit(a.id, 'view-id-number', id, c.now)]);
    return { number: await unseal(v.id_number, c.ctx.secret) };
  },

  async adminConfirmPayment(c) {
    const a = admin(c); const id = str(c.body.id, 40);
    const { pass, bank } = await getSettings(c.db, c.today), until = new Date(Date.parse(c.today) + pass.days * 86400_000).toISOString().slice(0, 10);
    // Money the team saw before the customer said it was sent: USDC if they had named their wallet, or if there is no bank account to pay into.
    const [unpaid] = await c.db.all('select pay_quote,pay_from from orders where id=? and pay_method is null', [id]);
    const coins: UsdcQuote | null = unpaid?.pay_quote && (unpaid.pay_from || !bank.accountNumber) ? JSON.parse(unpaid.pay_quote) : null;
    const n = await c.db.run(`update orders set status='funded', funded_at=?, pay_method=coalesce(pay_method,?), pay_usdc=coalesce(pay_usdc,?), pass_at=case when type='pass' then ? end, pass_until=case when type='pass' then ? end
      where id=? and status in ('awaiting_payment','payment_sent')`, [c.now, coins ? 'solana' : 'bank', coins ? coins.usdc : null, c.now, until, id]);
    need(n === 1, 'That payment was already confirmed.', 409);
    await c.db.batch([audit(a.id, 'confirm-payment', id, c.now)]);
    const [o] = await c.db.all('select owner_id,number,title,total,type,date,hold,gift from orders where id=?', [id]);
    const gift: Gift | null = o.gift ? JSON.parse(o.gift) : null;
    await important(c, 'u.id=?', [o.owner_id], { title: `Payment received: ${o.title}`, body: `We have your ${naira(o.total)} for GB-${o.number}. ${gift ? gift.how === 'theirs' ? `Your gift card for ${gift.to} is ready to send. They pick the day when they open it.` : `We now call to agree the surprise, and tell you once they say yes.` : o.type === 'campaign' ? `Your campaign is on for ${o.date}, and workers can join it now.` : o.type === 'pass' ? 'Your pass has started.' : 'We are starting on your order.'}`, url: `/#invoice-${id}`, open: 'See your invoice', key: `paid/${id}` });
    if (!o.hold) await openToWorkers(c, id);
    return {};
  },

  async adminComplete(c) {
    const a = admin(c); const o = await orderFor(c);
    need(o.status === 'funded' && o.type !== 'pass', 'That order is not running.', 409);
    need(!o.hold, NOT_OPEN, 409);
    await completeOrder(c, o, a.id);
    return {};
  },

  async adminVerify(c) {
    const a = admin(c); const id = str(c.body.user, 40); const ok = c.body.approve === true;
    need(ok || str(c.body.note, 200), 'Say why, so the worker can fix it.');
    need(!ok || c.body.adult === true, 'Check the date of birth on the ID. Only people who are 18 or older can be approved.');
    const [waiting] = await c.db.all(`select 1 from verifications where user_id=? and status='pending'`, [id]);
    // The ID photo and number are only needed for this check, so they are deleted straight after it.
    await c.db.batch([
      [`delete from media where id=(select id_media from verifications where user_id=? and status='pending')`, [id]],
      [`update verifications set status=?, adult=?, note=?, decided_at=?, id_number=null, id_media=null where user_id=? and status='pending'`,
        [ok ? 'approved' : 'rejected', ok ? 1 : 0, ok ? null : str(c.body.note, 200), c.now, id]],
      audit(a.id, ok ? 'verify' : 'reject', id, c.now),
    ]);
    if (waiting) await important(c, 'u.id=?', [id], { title: ok ? 'Your ID is verified' : 'We could not accept your ID', body: ok ? 'You are ready to be paid for your jobs. Check that your bank details are saved.' : `${str(c.body.note, 200)} Please send it again.`, url: '/#account', open: 'Open my account', key: `id/${id}/${c.now}` });
    return {};
  },

  async adminPayWorker(c) {
    const a = admin(c); const id = str(c.body.slot, 40);
    const [wait] = await c.db.all(`select o.post_ok from slots s join orders o on o.id=s.order_id where s.id=? and ${UNPOSTED}`, [id, weekBefore(c)]);
    need(!wait, wait?.post_ok ? 'This content creator has not shared the link to their video yet.' : 'The customer has not said yes to posting yet. If they never do, you can pay the creator a week after the campaign.', 409);
    const n = await c.db.run(
      `update slots set status='paid', paid_at=? where id=? and status='approved' and exists(select 1 from users u join verifications v on v.user_id=u.id
        where u.id=slots.worker_id and v.status='approved' and u.account_number is not null)`, [c.now, id]);
    need(n === 1, 'This worker must be verified and have bank details before you can pay them.', 409);
    await c.db.batch([audit(a.id, 'pay-worker', id, c.now)]);
    const [s] = await c.db.all('select s.worker_id,s.pay+s.extra+s.tip pay,o.title from slots s join orders o on o.id=s.order_id where s.id=?', [id]);
    await important(c, 'u.id=?', [s.worker_id], { title: `You have been paid ${naira(s.pay)}`, body: `We sent your pay for “${s.title}” to your bank account.`, url: '/#account', open: 'See my jobs', key: `pay/${id}` });
    return {};
  },

  async adminPayReferral(c) {
    const a = admin(c); const id = str(c.body.id, 40);
    const n = await c.db.run(`update referral_earnings set status='paid', paid_at=? where order_id=? and status='due'
      and (select account_number from users where id=referral_earnings.partner_id) is not null`, [c.now, id]);
    need(n === 1, 'This partner has not added bank details yet.', 409);
    await c.db.batch([audit(a.id, 'pay-referral', id, c.now)]);
    return {};
  },

  async adminRefund(c) {
    const a = admin(c); const id = str(c.body.id, 40);
    need(!(await c.db.all(`select 1 from orders where id=? and pay_method='solana' and refund_to is null`, [id])).length, 'The customer has not said which wallet to refund yet. They can add it on their invoice.', 409);
    const n = await c.db.run(`update orders set refunded_at=? where id=? and refund_due>0 and refunded_at is null`, [c.now, id]);
    need(n === 1, 'That refund was already recorded.', 409);
    await c.db.batch([audit(a.id, 'refund', id, c.now)]);
    const [o] = await c.db.all('select owner_id,number,title,refund_due from orders where id=?', [id]);
    await important(c, 'u.id=?', [o.owner_id], { title: `Refund sent: ${naira(o.refund_due)}`, body: `We sent your refund for “${o.title}”, GB-${o.number}.`, url: `/#invoice-${id}`, open: 'See your invoice', key: `refund/${id}` });
    return {};
  },

  /** Saves the sections it is given and leaves the rest alone, so two people can work on different sections. */
  async adminSaveSettings(c) {
    const a = admin(c); const given = c.body.settings;
    need(given && typeof given === 'object', 'Nothing to save.');
    const now: any = await getSettings(c.db, c.today), out: any = structuredClone(now), changed: string[] = [];
    const fill = (base: any, from: any, path: string) => {
      for (const k of Object.keys(base)) {
        if (!(k in from)) continue;
        const v = from[k], at = path + k;
        if (typeof base[k] === 'object') { need(v && typeof v === 'object', 'Those settings are not valid.'); fill(base[k], v, `${at}.`); continue; }
        if (typeof base[k] === 'number') {
          const max = ['printCostPercent', 'extrasCostPercent', 'referralPercent', 'sharePercent', 'percent'].includes(k) ? 100 : 10_000_000;
          need(Number.isInteger(v) && v >= 0 && v <= max, max === 100 ? 'Percentages go from 0 to 100.' : 'Prices must be whole numbers.');
        } else if (typeof base[k] === 'boolean') need(typeof v === 'boolean', 'Those settings are not valid.');
        const next = typeof base[k] === 'string' ? str(v, at === 'recruit.training' ? 800 : ['notice', 'signups.message'].includes(at) ? 240 : 160) : v;
        if (next !== base[k]) { base[k] = next; changed.push(at); }
        if (PLACEHOLDERS.includes(at) && next !== '' && !out.confirmed.includes(at)) out.confirmed.push(at);
      }
    };
    const { confirmed: _, ...sections } = given;
    fill(out, sections, '');
    const { minHours, maxHours, maxPeople } = out.limits;
    need(!out.bank.accountNumber || /^\d{10}$/.test(out.bank.accountNumber), 'The account number should be 10 digits.');
    out.company.whatsapp = out.company.whatsapp.trim().replace(/^(https?:\/\/)?wa\.me\//i, 'https://wa.me/').replace(/\/?(\?.*)?$/, '');
    need(!out.company.whatsapp || WHATSAPP_LINK.test(out.company.whatsapp), 'Paste the short link from your WhatsApp Business app, such as https://wa.me/message/ABC123DEF456, or leave it empty.');
    need(!out.solana.address || isAddress(out.solana.address), 'That is not a Solana wallet address. Copy it again from your wallet.');
    need(!out.solana.address || out.solana.nairaPerUsdc > 0, 'Add how many naira one USDC is worth.');
    need(minHours >= 1 && maxHours <= 12 && minHours <= maxHours, 'Hours should be from 1 to 12, lowest first.');
    need(!out.pass.on || (out.pass.price > 0 && out.pass.days >= 1 && out.pass.days <= 90), 'Give the pass a price, and 1 to 90 days.');
    need(!out.small.on || (out.small.price > 0 && out.small.hours >= 1 && out.small.hours <= 8), 'Give the package a price, and 1 to 8 hours.');
    const { promo } = out;
    need(!promo.on || (promo.text && promo.text.length <= 24), 'Give the stamp some words, up to 24 letters.');
    need(/^\d{4}-\d\d-\d\d$/.test(promo.date) && !Number.isNaN(Date.parse(promo.date)), 'Choose the day the price goes up.');
    need(!promo.on || promo.date > c.today, 'Choose a later day for the price to go up, or untick the stamp.');
    need(!promo.on || promo.price > out.small.price, 'The new price must be higher than the package price, or untick the stamp.');
    need(!out.sell.creator || (out.creator.price > 0 && out.creator.pay > 0 && out.creator.pay <= out.creator.price), 'Give content creators a price, and pay that is not more than the price.');
    need(!out.express.on || (out.express.percent > 0 && out.express.hours >= 1 && out.express.hours <= 168), 'Give the express fee a percentage, and 1 to 168 hours.');
    need(!out.cover.on || out.cover.fee > 0, 'Give the no-show cover a price.');
    need(!out.cover.on || !out.small.on || out.cover.fee < out.small.price, 'The no-show cover must cost less than the small business package, because the package includes it.');
    need(out.signups.limit >= 1 && out.signups.hours >= 1 && out.signups.hours <= 168, 'Let at least 1 person join, over 1 to 168 hours. To stop everyone, tick the pause box.');
    need(out.signups.message, 'Write the message people see when sign-ups are full.');
    need(out.recruit.places >= 1 && out.recruit.places <= 5000 && out.recruit.showFrom >= 1, 'Give the crew 1 to 5,000 places, and open the list from 1 person or more.');
    need(out.recruit.reserve < out.recruit.places, 'Keep fewer places in reserve than there are in total.');
    need(out.early.places >= 1 && out.early.places <= 5000, 'Give the business list 1 to 5,000 places.');
    // Nobody who was told they have a place may lose it.
    const [held] = changed.some((k) => k.endsWith('.places') || k === 'recruit.reserve') ? await c.db.all(`select (select count(*) from crew where status<>'declined') crew, (select count(*) from early) early`) : [];
    const seated = Math.min(held?.crew ?? 0, openPlaces(now.recruit));
    need(openPlaces(out.recruit) >= seated, `${seated} people already have a place in the crew, so there must be at least that many outside the reserve.`);
    need(!held || out.early.places >= Math.min(held.early, now.early.places), `${Math.min(held?.early ?? 0, now.early.places)} businesses are already on the list, so it cannot go lower than that.`);
    need(maxPeople >= 1 && maxPeople <= MAX_PEOPLE, `One campaign can have up to ${MAX_PEOPLE} people.`);
    need(Object.values(out.elections).every((d: any) => /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d))), 'Choose both polling days.');
    need(Object.values(out.ids).some(Boolean), 'Accept at least one kind of ID.');
    // Someone who finds a signed-in phone must not be able to point customers at their own account.
    if (changed.some((k) => k.startsWith('bank.') || k === 'solana.address')) await confirmPin(c, c.body.pin);
    await c.db.batch([
      [`insert into settings(key,value) values('settings',?) on conflict(key) do update set value=excluded.value`, [JSON.stringify(out)]],
      ...(changed.length ? [audit(a.id, 'settings', changed.join(', ').slice(0, 400), c.now)] : []),
    ]);
    if (changed.includes('recruit.places') || changed.includes('recruit.reserve')) await offerPlaces(c);
    return { settings: out };
  },

  /** Shows the team whether email works, in Resend's own words when it does not. */
  async adminTestEmail(c) {
    admin(c);
    need(c.ctx.mail, 'Email is not set up yet. Add RESEND_API_KEY in Vercel, then redeploy.');
    const [to] = [...(await c.db.all('select email from users where id=? and email is not null', [c.user!.id])).map((u) => u.email), ...(await teamEmails(c))];
    need(to, 'Add your email first: under Me, or in the invoice letterhead.');
    await throttle(c, 'email:test', 10, 60);
    const wrong = await c.ctx.mail.send([{ to, subject: 'GIBISBIG emails work', text: 'This is a test from your Team desk.', link: { label: 'Open the Team desk', url: '/team' } }], `test/${c.now}`);
    need(!wrong, `Resend did not send it: ${wrong}`);
    return { to };
  },

  async adminOrders(c) {
    admin(c); const { status, type } = c.body; const q = str(c.body.q, 60);
    const rows = await c.db.all(
      `select o.id,o.number,o.type,o.title,o.total,o.status,o.date,o.state,o.hold,o.gift,o.created_at,o.refund_due,o.refunded_at,o.pay_method,u.name owner,u.phone,
        (select count(*) from slots where order_id=o.id and covered=0) slots, (select count(*) from slots where order_id=o.id and covered=0 and worker_id is not null) filled
       from orders o join users u on u.id=o.owner_id
       where (?='' or o.status=?) and (?='' or o.type=?) and (?='' or lower(o.title) like ? escape '\\' or lower(u.name) like ? escape '\\' or u.phone like ? escape '\\' or 'gb-'||o.number like ? escape '\\')
       order by o.number desc limit ? offset ?`,
      [str(status, 20), str(status, 20), str(type, 20), str(type, 20), q, like(q), like(q), phoneLike(q), like(q), PAGE + 1, pageOf(c)]);
    return { rows: rows.slice(0, PAGE), more: rows.length > PAGE };
  },

  /** Stops an order at any point before it is finished. Money already received becomes a refund to send. */
  async adminCancel(c) {
    const a = admin(c); const o = await orderFor(c); const reason = str(c.body.reason, 200);
    need(reason, 'Say why, so the customer knows.');
    const [came] = await c.db.all(`select count(*) n from slots where order_id=? and status='checked_in'`, [o.id]);
    need(!came.n, 'Workers have already checked in. Finish the campaign instead, so they are paid.', 409);
    const n = await c.db.run(
      `update orders set status='cancelled', cancel_reason=?, refund_due=case when status='funded' then total else 0 end
       where id=? and status in ('awaiting_payment','payment_sent','funded') and not exists(select 1 from slots where order_id=orders.id and status='checked_in')`, [reason, o.id]);
    need(n === 1, 'That order can no longer be cancelled.', 409);
    await c.db.batch([audit(a.id, 'cancel', o.id, c.now)]);
    await important(c, 'u.id=?', [o.owner_id], { title: `Cancelled: ${o.title}`, body: `We had to cancel GB-${o.number}. ${reason}${/[.!?]$/.test(reason) ? '' : '.'}${o.status === 'funded' ? ` ${naira(o.total)} will be refunded to you.${o.pay_method === 'solana' ? ' It goes back in USDC, so open your invoice and tell us which wallet to send it to.' : ''}` : ''}`, url: `/#invoice-${o.id}`, open: 'See your invoice', key: `cancel/${o.id}` });
    await important(c, `u.id in (select worker_id from slots where order_id=? and status='taken')`, [o.id], { title: `Job cancelled: ${o.title}`, body: `This job on ${o.date} is cancelled, so please do not go. There are other jobs on the map.`, url: '/#jobs', open: 'Find another job', key: `cancel-crew/${o.id}` });
    return {};
  },

  async adminPeople(c) {
    admin(c); const q = str(c.body.q, 60), kind = str(c.body.kind, 20);
    const only: Record<string, string> = { team: 'and u.is_admin=1', blocked: 'and u.blocked=1', verified: `and v.status='approved'`, workers: 'and exists(select 1 from slots where worker_id=u.id)', hirers: 'and exists(select 1 from orders where owner_id=u.id)' };
    const rows = await c.db.all(
      `select u.id,u.name,u.phone,u.is_admin,u.blocked,u.created_at,u.bank_name,u.account_name,u.account_number,v.status verified,
        (select count(*) from orders where owner_id=u.id) orders,
        (select count(*) from slots where worker_id=u.id and status in ('approved','paid')) worked,
        (select count(*) from slots where worker_id=u.id and status='no_show') missed,
        (select count(*) from users x where x.referred_by=u.id) brought
       from users u left join verifications v on v.user_id=u.id
       where (?='' or lower(u.name) like ? escape '\\' or u.phone like ? escape '\\') ${Object.hasOwn(only, kind) ? only[kind] : ''}
       order by u.created_at desc, u.id limit ? offset ?`, [q, like(q), phoneLike(q), PAGE + 1, pageOf(c)]);
    return { rows: rows.slice(0, PAGE), more: rows.length > PAGE };
  },

  async adminPerson(c) {
    const a = admin(c); const id = str(c.body.user, 40), does = c.body.does;
    const [p] = await c.db.all('select id,is_admin,blocked from users where id=?', [id]);
    need(p, 'We could not find that person.', 404);
    need(id !== a.id, 'You cannot do this to your own account.');
    if (does === 'reset') {
      let pin: string;
      do pin = String(crypto.getRandomValues(new Uint32Array(1))[0] % 100_000).padStart(5, '0'); while (easyPin(pin));
      if (p.is_admin) await confirmPin(c, c.body.pin);
      const salt = randomToken(12), [u] = await c.db.all('select phone from users where id=?', [id]);
      await c.db.batch([
        ['update users set pin_hash=?, pin_salt=? where id=?', [await hashPin(pin, salt, c.ctx.secret), salt, id]],
        ['delete from sessions where user_id=?', [id]], clearGuesses(`pin:${u.phone}`),
        audit(a.id, 'reset-code', id, c.now),
      ]);
      await codeChanged(c, id);
      return { pin };
    }
    if (does === 'team' || does === 'unteam') await confirmPin(c, c.body.pin);
    if (does === 'block') need(!p.is_admin, 'Take this person off the team first.');
    const set: Record<string, [string, string]> = { block: ['blocked=1', 'block'], unblock: ['blocked=0', 'unblock'], team: ['is_admin=1, blocked=0', 'add-to-team'], unteam: ['is_admin=0', 'remove-from-team'] };
    need(typeof does === 'string' && Object.hasOwn(set, does), 'Not found.', 404);
    await c.db.batch([
      [`update users set ${set[does][0]} where id=?`, [id]],
      ...(does === 'block' ? [['delete from sessions where user_id=?', [id]] as [string, unknown[]]] : []),
      audit(a.id, set[does][1], id, c.now),
    ]);
    return {};
  },

  /** Month by month. Profit counts finished orders only, worked out the same way as the partner share. */
  async adminMoney(c) {
    admin(c);
    const by = (sql: string) => c.db.all(sql);
    const [received, finished, workers, partners, refunds] = await Promise.all([
      by(`select substr(funded_at,1,7) as month, count(*) orders, sum(total) amount from orders where funded_at is not null group by 1`),
      by(`select substr(o.completed_at,1,7) as month, sum(o.margin + coalesce((select sum(pay) from slots where order_id=o.id and status in ('approved','paid') and role<>'create'),0)*o.service/100) amount
          from orders o where o.status='completed' group by 1`),
      by(`select substr(paid_at,1,7) as month, sum(pay+extra+tip) amount from slots where status='paid' group by 1`),
      by(`select substr(created_at,1,7) as month, sum(amount) amount from referral_earnings group by 1`),
      by(`select substr(refunded_at,1,7) as month, sum(refund_due) amount from orders where refunded_at is not null group by 1`),
    ]);
    const months = [...new Set([received, finished, workers, partners, refunds].flat().map((r) => r.month as string))].sort().reverse().slice(0, 24);
    const pick = (l: Row[], m: string) => l.find((r) => r.month === m)?.amount ?? 0;
    return months.map((month) => {
      const profit = pick(finished, month), partner = pick(partners, month);
      return { month, orders: received.find((r) => r.month === month)?.orders ?? 0, received: pick(received, month), workers: pick(workers, month), refunds: pick(refunds, month), profit, partner, kept: profit - partner };
    });
  },

  /** Rows for a spreadsheet. Bank details are included only where money is still to be sent. */
  async adminExport(c) {
    const a = admin(c);
    const sheets: Record<string, string> = {
      orders: `select 'GB-'||o.number invoice,o.type,o.title,u.name customer,u.phone,o.total,o.status,o.state,o.area,o.date,o.pay_method paid_by,o.pay_usdc usdc,o.pay_from paid_from,o.pay_ref transaction_id,o.created_at,o.funded_at,o.completed_at,o.refund_due,o.refunded_at from orders o join users u on u.id=o.owner_id order by o.number desc limit 5000`,
      payouts: `select 'GB-'||o.number invoice,o.title,s.role,u.name worker,u.phone,s.pay+s.extra+s.tip amount,u.bank_name bank,u.account_number,u.account_name,coalesce(v.status,'not sent') id_check from slots s join orders o on o.id=s.order_id join users u on u.id=s.worker_id left join verifications v on v.user_id=u.id where s.status='approved' order by o.number limit 5000`,
      crew: `select r.n line,u.name,u.phone,k.state,k.area,k.status stage,trim(k.skills,',') skills,trim(k.days,',') free_days,k.about,coalesce(v.status,'none') id_check,case when k.show=1 then 'yes' else 'no' end agreed_to_be_shown,k.created_at applied from crew k join users u on u.id=k.user_id left join (${CREW_LINE}) r on r.user_id=k.user_id left join verifications v on v.user_id=u.id order by k.created_at limit 5000`,
      early: `select r.n line,e.business,u.name,u.phone,e.state,e.plan,e.created_at joined from early e join users u on u.id=e.user_id join (${EARLY_LINE}) r on r.user_id=e.user_id order by r.n limit 5000`,
      people: `select u.name,u.phone,u.created_at joined,coalesce(v.status,'none') id_check,(select count(*) from orders where owner_id=u.id) orders,(select count(*) from slots where worker_id=u.id and status in ('approved','paid')) jobs_worked,(select count(*) from slots where worker_id=u.id and status='no_show') jobs_missed from users u left join verifications v on v.user_id=u.id order by u.created_at desc limit 5000`,
    };
    const what = str(c.body.what, 20);
    need(Object.hasOwn(sheets, what), 'Not found.', 404);
    await c.db.batch([audit(a.id, 'export', what, c.now)]);
    return c.db.all(sheets[what]);
  },

  async adminActivity(c) {
    admin(c);
    const rows = await c.db.all(
      `select a.id,a.at,a.action,coalesce(u.name,'Someone') who, coalesce('GB-'||o.number, w.name, case when a.action in ('settings','export') then a.target end) what
       from audit a left join users u on u.id=a.actor left join orders o on o.id=a.target left join slots s on s.id=a.target left join users w on w.id=coalesce(s.worker_id,a.target)
       order by a.id desc limit ? offset ?`, [PAGE + 1, pageOf(c)]);
    return { rows: rows.slice(0, PAGE), more: rows.length > PAGE };
  },
};

export const TOO_BUSY = 'We are very busy right now. Please try again in a few minutes.';
/** Whether the database turned us away or did not answer in time, which is what too many visitors at once looks like. */
export const overloaded = (e: unknown) => {
  const { code, message } = (e ?? {}) as { code?: string; message?: string };
  return ['QUERY_TIMEOUT', 'CONNECT_TIMEOUT', 'CONNECTION_CLOSED', 'CONNECTION_ENDED', '53300', '57014'].includes(code ?? '') || /max client/i.test(message ?? '');
};

type Io = { token: string | null; ip: string; setCookie: Call['setCookie'] };

/** Runs one operation. The HTTP handler below and the browser demo both come through here. */
export async function dispatch(op: string, body: any, ctx: Ctx, io: Io): Promise<{ status: number; data: any }> {
  try {
    need(Object.hasOwn(ops, op), 'Not found.', 404);
    need(body && typeof body === 'object' && !Array.isArray(body), 'Send a JSON object.');
    const now = ctx.now?.() ?? new Date();
    const [found] = io.token
      ? await ctx.db.all('select u.id,u.name,u.is_admin from sessions s join users u on u.id=s.user_id where s.token_hash=? and s.expires_at>? and u.blocked=0', [await sha256(io.token), now.toISOString()]) : [];
    const data = await ops[op]({
      ...io, ctx, db: ctx.db, body, user: found ?? null, now: now.toISOString(),
      // Nigeria is UTC+1 all year.
      today: new Date(now.getTime() + 3600_000).toISOString().slice(0, 10),
    });
    return { status: 200, data };
  } catch (e) {
    if (e instanceof Problem) return { status: e.status, data: { error: e.message } };
    console.error(e);
    if (overloaded(e)) return { status: 503, data: { error: TOO_BUSY } };
    return { status: 500, data: { error: 'Something went wrong on our side. Please try again.' } };
  }
}

/** POST /api/<operation> with a JSON body. Works with any runtime that speaks Request and Response. */
export async function handle(req: Request, ctx: Ctx): Promise<Response> {
  const headers = new Headers({ 'content-type': 'application/json', 'cache-control': 'no-store' });
  const reply = (status: number, data: unknown) => new Response(JSON.stringify(data), { status, headers });
  const url = new URL(req.url);
  if (req.method !== 'POST') return reply(405, { error: 'Use POST.' });
  if (!req.headers.get('content-type')?.startsWith('application/json')) return reply(415, { error: 'Send JSON.' });
  const origin = req.headers.get('origin');
  if (origin && origin.replace(/^https?:\/\//, '') !== (req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? url.host)) return reply(403, { error: 'Wrong origin.' });
  const text = await req.text();
  if (text.length > 4_300_000) return reply(413, { error: 'That is too large. Try smaller pictures.' });
  let body: unknown;
  try { body = text ? JSON.parse(text) : {}; } catch { return reply(400, { error: 'Send JSON.' }); }
  const { status, data } = await dispatch(url.pathname.replace(/^.*\/api\//, ''), body, ctx, {
    token: (req.headers.get('cookie') ?? '').match(new RegExp(`(?:^|; )${COOKIE}=([a-f0-9]+)`))?.[1] ?? null,
    ip: req.headers.get('x-real-ip') ?? 'local',
    setCookie: (v) => headers.set('set-cookie', `${COOKIE}=${v ?? ''}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${v ? 30 * 86400 : 0}${ctx.secure ? '; Secure' : ''}`),
  });
  return reply(status, data);
}
