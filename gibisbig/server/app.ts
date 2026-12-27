import { DEFAULT_SETTINGS, ID_TYPES, type IdType, type Settings } from '../shared/config.ts';
import { checkCampaign, peopleFor, PRODUCTS, quoteCampaign, quoteCart, type CampaignSpec, type CartItem, type Quote } from '../shared/pricing.ts';
import { hashPin, newId, randomToken, sameText, seal, sha256, unseal } from './crypto.ts';
import type { Db, Row } from './db.ts';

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

export async function getSettings(db: Db): Promise<Settings> {
  const [r] = await db.all(`select value from settings where key='settings'`);
  if (!r) return structuredClone(DEFAULT_SETTINGS);
  const saved = JSON.parse(r.value);
  const out: any = structuredClone(DEFAULT_SETTINGS);
  for (const k of Object.keys(out)) if (k in saved) out[k] = typeof out[k] === 'object' ? { ...out[k], ...saved[k] } : saved[k];
  return out;
}

const audit = (actor: string, action: string, target: string, at: string): [string, unknown[]] =>
  ['insert into audit(at,actor,action,target) values(?,?,?,?)', [at, actor, action, target]];

/** Counts an attempt and refuses once the limit is passed. */
async function throttle(c: Call, key: string, limit: number, minutes: number) {
  const reset = new Date(Date.parse(c.now) + minutes * 60_000).toISOString();
  await c.db.run(
    `insert into throttle(key,count,reset_at) values(?,1,?) on conflict(key) do update set
       count = case when reset_at <= ? then 1 else count + 1 end, reset_at = case when reset_at <= ? then excluded.reset_at else reset_at end`,
    [key, reset, c.now, c.now]);
  const [t] = await c.db.all('select count from throttle where key=?', [key]);
  need(t.count <= limit, `Too many tries. Please wait ${minutes} minutes and try again.`, 429);
}

async function startSession(c: Call, userId: string) {
  const token = randomToken();
  const expires = new Date(Date.parse(c.now) + 30 * 86400_000).toISOString();
  await c.db.run('insert into sessions(token_hash,user_id,expires_at) values(?,?,?)', [await sha256(token), userId, expires]);
  c.setCookie(token);
}

async function me(c: Call, id: string) {
  const [u] = await c.db.all('select id,phone,name,ref_code,is_admin,bank_name,account_name,account_number from users where id=?', [id]);
  const [v] = await c.db.all('select id_type,id_last4,status,note from verifications where user_id=?', [id]);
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
const parse = (o: Row): Row => ({ ...o, spec: JSON.parse(o.spec), quote: JSON.parse(o.quote), design: o.design ? JSON.parse(o.design) : null });

interface StoredQuote extends Quote { terms: { service: number; printCost: number; referral: number } }
const withTerms = (q: Quote, s: Settings): StoredQuote =>
  ({ ...q, terms: { service: s.serviceFeePercent, printCost: s.printCostPercent, referral: s.referralPercent } });

function cleanDesign(d: any) {
  if (!d || typeof d !== 'object') return null;
  const colour = (v: unknown, f: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : f);
  const out: any = { name: str(d.name, 60), line: str(d.line, 80), bg: colour(d.bg, '#ff6a00'), ink: colour(d.ink, '#ffffff'), art: {} };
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
  const { service, printCost, referral } = q.terms;
  const live = `(select status from orders where id=?)='funded'`;
  await c.db.batch([
    [`update slots set status='approved' where order_id=? and status='checked_in' and ${live}`, [o.id, o.id]],
    [`update slots set status='no_show' where order_id=? and status='taken' and ${live}`, [o.id, o.id]],
    [`update orders set status='completed', completed_at=?, refund_due=coalesce((select sum(pay) from slots where order_id=? and status in ('open','no_show')),0)*(100+?)/100
      where id=? and status='funded'`, [c.now, o.id, service, o.id]],
    [`insert or ignore into referral_earnings(order_id,partner_id,profit,amount,status,created_at)
      select id, partner, profit, profit*?/100, 'due', ? from (
        select o.id, u.referred_by partner, coalesce((select sum(pay) from slots where order_id=o.id and status='approved'),0)*?/100 + ?*(100-?)/100 profit
        from orders o join users u on u.id=o.owner_id where o.id=? and o.status='completed' and u.referred_by is not null) where profit > 0`,
      [referral, c.now, service, q.print, printCost, o.id]],
    audit(actor, 'complete', o.id, c.now),
  ]);
}

const ops: Record<string, Handler> = {
  async boot(c) {
    return { settings: await getSettings(c.db), user: c.user ? await me(c, c.user.id) : null, today: c.today, demo: !!c.ctx.demo };
  },

  async signIn(c) {
    const phone = cleanPhone(c.body.phone);
    const pin = str(c.body.pin, 10);
    need(/^\d{5}$/.test(pin), 'Your code is 5 digits.');
    await throttle(c, `pin:${phone}`, 5, 15);
    await throttle(c, `ip:${c.ip}`, 300, 60);
    const [u] = await c.db.all('select id,pin_hash,pin_salt from users where phone=?', [phone]);
    if (!u) return { newAccount: true };
    need(sameText(await hashPin(pin, u.pin_salt, c.ctx.secret), u.pin_hash), 'That phone number and code do not match.', 401);
    await c.db.run('delete from throttle where key=?', [`pin:${phone}`]);
    await startSession(c, u.id);
    return { user: await me(c, u.id) };
  },

  async signUp(c) {
    const phone = cleanPhone(c.body.phone);
    const pin = str(c.body.pin, 10);
    const name = str(c.body.name, 60);
    need(/^\d{5}$/.test(pin), 'Your code is 5 digits.');
    need(!/^(\d)\1{4}$/.test(pin) && !['12345', '54321', '01234'].includes(pin), 'That code is too easy to guess. Pick another.');
    need(name.length >= 2, 'Enter your name.');
    need(c.body.adult === true, 'You must be 18 or older to use GIBISBIG.');
    await throttle(c, `ip:${c.ip}`, 300, 60);
    const isAdmin = c.ctx.adminPhones.includes(phone);
    if (isAdmin) need(c.ctx.adminKey.length > 0 && sameText(str(c.body.adminKey, 200), c.ctx.adminKey), 'This number is set aside for the team. Enter the team setup key.', 403);
    const code = str(c.body.ref, 20).toUpperCase();
    const [partner] = code ? await c.db.all('select id from users where ref_code=?', [code]) : [];
    const id = newId(); const salt = randomToken(12);
    const ref = `BIG${randomToken(4).toUpperCase().slice(0, 6)}`;
    const made = await c.db.run(
      `insert into users(id,phone,name,pin_hash,pin_salt,ref_code,referred_by,is_admin,created_at) values(?,?,?,?,?,?,?,?,?) on conflict(phone) do nothing`,
      [id, phone, name, await hashPin(pin, salt, c.ctx.secret), salt, ref, partner?.id ?? null, isAdmin ? 1 : 0, c.now]);
    need(made === 1, 'That number already has an account. Sign in with your code.', 409);
    await startSession(c, id);
    return { user: await me(c, id) };
  },

  async signOut(c) {
    if (c.token) await c.db.run('delete from sessions where token_hash=?', [await sha256(c.token)]);
    c.setCookie(null);
    return {};
  },

  // ---- Hirers ----
  async createCampaign(c) {
    const u = user(c);
    const s = c.body.spec as CampaignSpec;
    need(s && typeof s === 'object', 'Your campaign is empty.');
    const problem = checkCampaign(s, c.today);
    need(!problem, problem ?? '');
    const set = await getSettings(c.db);
    const q = withTerms(quoteCampaign(s, set), set);
    const thumb = isImage(c.body.thumb, 400_000) ? c.body.thumb : null;
    const id = newId();
    const clean: CampaignSpec = {
      title: s.title.trim(), kind: s.kind, election: s.kind === 'political' ? s.election : undefined, people: peopleFor(s),
      banners: s.banners, bannerW: s.bannerW, bannerH: s.bannerH, flags: s.flags, flagSize: s.flagSize, posters: s.posters, posterSize: s.posterSize,
      dancers: s.dancers, talkers: s.talkers, mascots: s.mascots, shirts: !!s.shirts, caps: !!s.caps, bandanas: !!s.bandanas, flyerPacks: s.flyerPacks,
      hours: s.hours, date: s.date, start: s.start, area: str(s.area, 60), state: str(s.state, 60), lat: s.lat, lng: s.lng, meeting: s.meeting.trim(),
    };
    await c.db.batch([
      [`insert into orders(id,number,owner_id,type,title,spec,quote,total,status,area,state,lat,lng,date,start,hours,thumb,design,created_at)
        values(?,(select coalesce(max(number),1000)+1 from orders),?,'campaign',?,?,?,?,'awaiting_payment',?,?,?,?,?,?,?,?,?,?)`,
        [id, u.id, clean.title, JSON.stringify(clean), JSON.stringify(q), q.total, clean.area, clean.state, clean.lat, clean.lng, clean.date, clean.start, clean.hours, thumb, cleanDesign(c.body.design), c.now]],
      ...q.roles.flatMap((r) => Array.from({ length: r.count }, (): [string, unknown[]] =>
        [`insert into slots(id,order_id,role,pay,status) values(?,?,?,?,'open')`, [newId(), id, r.role, r.rate * clean.hours]])),
    ]);
    return { id };
  },

  async createShopOrder(c) {
    const u = user(c);
    const items = (Array.isArray(c.body.items) ? c.body.items : []).slice(0, 30) as CartItem[];
    need(items.length, 'Your basket is empty.');
    for (const i of items) {
      need(PRODUCTS.includes(i.product) && Number.isInteger(i.qty) && i.qty >= 1 && i.qty <= 5000, 'Check the amounts in your basket.');
      if (i.product === 'banner') need(Number.isInteger(i.w) && Number.isInteger(i.h) && i.w! >= 3 && i.w! <= 60 && i.h! >= 2 && i.h! <= 20, 'Banners can be 3 to 60 ft wide and 2 to 20 ft tall.');
      if (i.product === 'poster') need(['A2', 'A1', 'A0'].includes(i.posterSize!), 'Choose a poster size.');
    }
    const address = str(c.body.address, 200); const state = str(c.body.state, 60);
    need(address.length > 5 && state, 'Add your delivery address and state.');
    const set = await getSettings(c.db);
    const q = withTerms(quoteCart(items, state, set), set);
    const id = newId();
    const spec = { address, items: items.map(({ product, qty, w, h, posterSize }) => ({ product, qty, w, h, posterSize })) };
    await c.db.run(
      `insert into orders(id,number,owner_id,type,title,spec,quote,total,status,state,design,created_at)
       values(?,(select coalesce(max(number),1000)+1 from orders),?,'shop','Print order',?,?,?,'awaiting_payment',?,?,?)`,
      [id, u.id, JSON.stringify(spec), JSON.stringify(q), q.total, state, cleanDesign(c.body.design), c.now]);
    return { id };
  },

  async myOrders(c) {
    return c.db.all(
      `select id,number,type,title,total,status,area,state,date,start,hours,thumb,created_at,refund_due,refunded_at,
        (select count(*) from slots where order_id=orders.id) slots, (select count(*) from slots where order_id=orders.id and worker_id is not null) filled
       from orders where owner_id=? order by number desc limit 100`, [user(c).id]);
  },

  async order(c) {
    const o = parse(await orderFor(c));
    const [owner] = await c.db.all('select name,phone from users where id=?', [o.owner_id]);
    const crew = await c.db.all(
      `select s.id,s.role,s.pay,s.status,u.name, v.status verified from slots s left join users u on u.id=s.worker_id
       left join verifications v on v.user_id=u.id where s.order_id=? order by s.worker_id is null, s.role`, [o.id]);
    return { ...o, owner, crew };
  },

  async sentPayment(c) {
    const o = await orderFor(c);
    const n = await c.db.run(`update orders set status='payment_sent', sent_at=? where id=? and status='awaiting_payment'`, [c.now, o.id]);
    need(n === 1, 'This invoice has already moved on. Refresh to see it.', 409);
    return {};
  },

  async cancelOrder(c) {
    const o = await orderFor(c);
    const n = await c.db.run(`update orders set status='cancelled' where id=? and status='awaiting_payment'`, [o.id]);
    need(n === 1, 'Only unpaid invoices can be cancelled here. Contact us about this one.', 409);
    return {};
  },

  async setPresent(c) {
    const u = user(c);
    const [s] = await c.db.all('select s.id,o.owner_id,o.date from slots s join orders o on o.id=s.order_id where s.id=?', [str(c.body.slot, 40)]);
    need(s && (s.owner_id === u.id || u.is_admin), 'We could not find that worker.', 404);
    need(c.ctx.demo || s.date <= c.today, 'You can take attendance on the day of the campaign.');
    const [from, to] = c.body.present ? ['taken', 'checked_in'] : ['checked_in', 'taken'];
    await c.db.run(`update slots set status=?, checked_in_at=? where id=? and status=? and (select status from orders where id=slots.order_id)='funded'`,
      [to, c.body.present ? c.now : null, s.id, from]);
    return {};
  },

  async completeCampaign(c) {
    const u = user(c); const o = await orderFor(c);
    need(o.type === 'campaign' && o.status === 'funded', 'This campaign is not running.', 409);
    need(c.ctx.demo || o.date <= c.today, 'You can finish a campaign on or after its date.');
    await completeOrder(c, o, u.id);
    return {};
  },

  // ---- Workers ----
  async jobs(c) {
    const rows = await c.db.all(
      `select o.id,o.title,o.area,o.state,o.lat,o.lng,o.date,o.start,o.hours,o.thumb,json_extract(o.spec,'$.kind') kind,
        s.role, s.pay, count(*) open from orders o join slots s on s.order_id=o.id
       where o.status='funded' and o.type='campaign' and s.status='open' and o.date>=? group by o.id,s.role,s.pay order by o.date limit 600`, [c.today]);
    const jobs = new Map<string, any>();
    for (const { role, pay, open, ...o } of rows) {
      if (!jobs.has(o.id)) jobs.set(o.id, { ...o, roles: [] });
      jobs.get(o.id).roles.push({ role, pay, open });
    }
    return [...jobs.values()];
  },

  async takeJob(c) {
    const u = user(c);
    const [o] = await c.db.all(`select id,owner_id,date from orders where id=? and status='funded'`, [str(c.body.id, 40)]);
    need(o && o.date >= c.today, 'That job is no longer open.', 404);
    need(o.owner_id !== u.id, 'You cannot work on your own campaign.');
    const busy = await c.db.all(`select 1 from slots s join orders o on o.id=s.order_id where s.worker_id=? and o.date=? and s.status in ('taken','checked_in') and o.status='funded'`, [u.id, o.date]);
    need(!busy.length, 'You already have a job on that day.', 409);
    const n = await c.db.run(
      `update slots set worker_id=?, status='taken', taken_at=? where status='open' and id=(select s.id from slots s join orders o on o.id=s.order_id
        where s.order_id=? and s.role=? and s.status='open' and o.status='funded'
        and not exists(select 1 from slots x where x.order_id=s.order_id and x.worker_id=?) limit 1)`,
      [u.id, c.now, o.id, str(c.body.role, 20), u.id]);
    need(n === 1, 'Someone just took the last place. Try another role or job.', 409);
    return {};
  },

  async leaveJob(c) {
    const n = await c.db.run(`update slots set worker_id=null, status='open', taken_at=null where id=? and worker_id=? and status='taken'
      and (select status from orders where id=slots.order_id)='funded'`, [str(c.body.slot, 40), user(c).id]);
    need(n === 1, 'You cannot leave this job now.', 409);
    return {};
  },

  async myWork(c) {
    return c.db.all(
      `select s.id,s.role,s.pay,s.status,o.id order_id,o.title,o.area,o.state,o.date,o.start,o.hours,o.thumb,json_extract(o.spec,'$.meeting') meeting
       from slots s join orders o on o.id=s.order_id where s.worker_id=? order by o.date desc limit 200`, [user(c).id]);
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

  async verify(c) {
    const u = user(c); const b = c.body;
    need(Object.hasOwn(ID_TYPES, b.idType), 'Choose your ID.');
    const number = str(b.idNumber, 30).toUpperCase().replace(/\s/g, '');
    need(/^[A-Z0-9]{6,20}$/.test(number), 'Enter the number on your ID.');
    need(isImage(b.idPhoto) && isImage(b.face), 'Add a photo of your ID and take your face photo.');
    need(b.consent === true, 'We need your permission to check your ID and face.');
    const [old] = await c.db.all('select status,id_media,face_media from verifications where user_id=?', [u.id]);
    need(old?.status !== 'approved', 'You are already verified.', 409);
    const [idm, face] = [newId(), newId()];
    const put = async (id: string, kind: string, data: string): Promise<[string, unknown[]]> =>
      ['insert into media(id,owner_id,kind,data,created_at) values(?,?,?,?,?)', [id, u.id, kind, await seal(data, c.ctx.secret), c.now]];
    await c.db.batch([
      await put(idm, 'id', b.idPhoto), await put(face, 'face', b.face),
      [`insert into verifications(user_id,id_type,id_number,id_last4,id_media,face_media,status,created_at) values(?,?,?,?,?,?,'pending',?)
        on conflict(user_id) do update set id_type=excluded.id_type,id_number=excluded.id_number,id_last4=excluded.id_last4,id_media=excluded.id_media,
        face_media=excluded.face_media,status='pending',note=null,created_at=excluded.created_at,decided_at=null`,
        [u.id, b.idType as IdType, await seal(number, c.ctx.secret), number.slice(-4), idm, face, c.now]],
      ['delete from media where owner_id=? and id not in (?,?)', [u.id, idm, face]],
    ]);
    return { user: await me(c, u.id) };
  },

  async saveBank(c) {
    const u = user(c);
    const bank = str(c.body.bankName, 60), name = str(c.body.accountName, 80), number = str(c.body.accountNumber, 10);
    need(bank && name.length > 2 && /^\d{10}$/.test(number), 'Add your bank, account name and 10 digit account number.');
    await c.db.run('update users set bank_name=?,account_name=?,account_number=? where id=?', [bank, name, number, u.id]);
    return { user: await me(c, u.id) };
  },

  async partner(c) {
    const u = user(c);
    const [r] = await c.db.all('select count(*) n from users where referred_by=?', [u.id]);
    const earnings = await c.db.all(
      `select e.amount,e.status,e.created_at,o.title from referral_earnings e join orders o on o.id=e.order_id where e.partner_id=? order by e.created_at desc limit 200`, [u.id]);
    return { people: r.n, earnings };
  },

  // ---- Team ----
  async adminOverview(c) {
    admin(c);
    const [t] = await c.db.all(`select
      coalesce(sum(case when status in ('funded') then total end),0) held, coalesce(sum(case when status in ('funded','completed') then total end),0) received,
      coalesce(sum(case when status='funded' then 1 else 0 end),0) live from orders`);
    return {
      totals: t,
      orders: await c.db.all(`select o.id,o.number,o.type,o.title,o.total,o.status,o.date,o.state,o.refund_due,o.refunded_at,u.name owner,u.phone from orders o join users u on u.id=o.owner_id
        where o.status in ('awaiting_payment','payment_sent','funded') or (o.refund_due>0 and o.refunded_at is null)
        order by case o.status when 'payment_sent' then 0 when 'awaiting_payment' then 1 else 2 end, o.number desc limit 200`),
      verifications: await c.db.all(`select v.user_id,v.id_type,v.id_last4,v.id_media,v.face_media,v.created_at,u.name,u.phone from verifications v join users u on u.id=v.user_id where v.status='pending' order by v.created_at limit 100`),
      payouts: await c.db.all(`select s.id,s.pay,s.role,o.title,o.number,u.name,u.bank_name,u.account_name,u.account_number,v.status verified from slots s join orders o on o.id=s.order_id
        join users u on u.id=s.worker_id left join verifications v on v.user_id=u.id where s.status='approved' order by o.number limit 500`),
      referrals: await c.db.all(`select e.order_id,e.amount,e.profit,o.title,o.number,u.name,u.bank_name,u.account_name,u.account_number from referral_earnings e join orders o on o.id=e.order_id
        join users u on u.id=e.partner_id where e.status='due' order by e.created_at limit 200`),
    };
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
    const n = await c.db.run(`update orders set status='funded', funded_at=? where id=? and status in ('awaiting_payment','payment_sent')`, [c.now, id]);
    need(n === 1, 'That payment was already confirmed.', 409);
    await c.db.batch([audit(a.id, 'confirm-payment', id, c.now)]);
    return {};
  },

  async adminComplete(c) {
    const a = admin(c); const o = await orderFor(c);
    need(o.status === 'funded', 'That order is not running.', 409);
    await completeOrder(c, o, a.id);
    return {};
  },

  async adminVerify(c) {
    const a = admin(c); const id = str(c.body.user, 40); const ok = c.body.approve === true;
    need(ok || str(c.body.note, 200), 'Say why, so the worker can fix it.');
    // The ID photo and number are only needed for this check, so they are deleted straight after it.
    await c.db.batch([
      [`delete from media where id=(select id_media from verifications where user_id=? and status='pending')`, [id]],
      [`update verifications set status=?, note=?, decided_at=?, id_number=null, id_media=null where user_id=? and status='pending'`,
        [ok ? 'approved' : 'rejected', ok ? null : str(c.body.note, 200), c.now, id]],
      audit(a.id, ok ? 'verify' : 'reject', id, c.now),
    ]);
    return {};
  },

  async adminPayWorker(c) {
    const a = admin(c); const id = str(c.body.slot, 40);
    const n = await c.db.run(
      `update slots set status='paid', paid_at=? where id=? and status='approved' and exists(select 1 from users u join verifications v on v.user_id=u.id
        where u.id=slots.worker_id and v.status='approved' and u.account_number is not null)`, [c.now, id]);
    need(n === 1, 'This worker must be verified and have bank details before you can pay them.', 409);
    await c.db.batch([audit(a.id, 'pay-worker', id, c.now)]);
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
    const n = await c.db.run(`update orders set refunded_at=? where id=? and refund_due>0 and refunded_at is null`, [c.now, id]);
    need(n === 1, 'That refund was already recorded.', 409);
    await c.db.batch([audit(a.id, 'refund', id, c.now)]);
    return {};
  },

  async adminSaveSettings(c) {
    const a = admin(c); const out: any = structuredClone(DEFAULT_SETTINGS);
    const fill = (base: any, given: any) => {
      for (const k of Object.keys(base)) {
        if (typeof base[k] === 'object') fill(base[k], given?.[k] ?? {});
        else if (typeof base[k] === 'number') {
          const v = given?.[k], percent = /Percent$/.test(k) && k !== 'serviceFeePercent';
          need(Number.isInteger(v) && v >= 0 && v <= (percent ? 100 : 10_000_000), 'Prices must be whole numbers.');
          base[k] = v;
        } else base[k] = str(given?.[k], 160);
      }
    };
    fill(out, c.body.settings);
    need(!out.bank.accountNumber || /^\d{10}$/.test(out.bank.accountNumber), 'The account number should be 10 digits.');
    await c.db.batch([
      [`insert into settings(key,value) values('settings',?) on conflict(key) do update set value=excluded.value`, [JSON.stringify(out)]],
      audit(a.id, 'settings', 'settings', c.now),
    ]);
    return { settings: out };
  },
};

type Io = { token: string | null; ip: string; setCookie: Call['setCookie'] };

/** Runs one operation. The HTTP handler below and the browser demo both come through here. */
export async function dispatch(op: string, body: any, ctx: Ctx, io: Io): Promise<{ status: number; data: any }> {
  try {
    need(Object.hasOwn(ops, op), 'Not found.', 404);
    need(body && typeof body === 'object' && !Array.isArray(body), 'Send a JSON object.');
    const now = ctx.now?.() ?? new Date();
    const [found] = io.token
      ? await ctx.db.all('select u.id,u.name,u.is_admin from sessions s join users u on u.id=s.user_id where s.token_hash=? and s.expires_at>?', [await sha256(io.token), now.toISOString()]) : [];
    const data = await ops[op]({
      ...io, ctx, db: ctx.db, body, user: found ?? null, now: now.toISOString(),
      // Nigeria is UTC+1 all year.
      today: new Date(now.getTime() + 3600_000).toISOString().slice(0, 10),
    });
    return { status: 200, data };
  } catch (e) {
    if (e instanceof Problem) return { status: e.status, data: { error: e.message } };
    console.error(e);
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
