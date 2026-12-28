import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_SETTINGS } from '../shared/config.ts';
import { bannerPrice, checkCampaign, holdersFor, quoteCampaign, tiktokLink, usdcBack, quoteCart, type CampaignSpec } from '../shared/pricing.ts';
import { addsFor, addTo, PACKAGES, packagePrice, packagesOnSale, packageSpec } from '../shared/packages.ts';
import { getSettings, handle, type Ctx } from '../server/app.ts';
import { openChain, readMove, type UsdcMove } from '../server/chain.ts';
import { USDC_MINT } from '../shared/solana.ts';
import { createMailer } from '../server/mail.ts';
import { openLocal } from '../server/pglite.ts';
import { openPostgres } from '../server/postgres.ts';
import { openSqlite } from '../server/sqlite.ts';

const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const spec: CampaignSpec = {
  title: 'Mama Put Kitchen', kind: 'business', people: 4, banners: 1, bannerW: 10, bannerH: 4, flags: 2, flagSize: 'small', posters: 0, posterSize: 'A2',
  dancers: 0, talkers: 0, mascots: 0, shirts: true, caps: false, bandanas: false, flyerPacks: 0, food: 0, djs: 0, cakes: 0, balloons: 0, saxes: 0, violins: 0, bands: 0, charity: 0, bouncers: 0, creators: 0, cars: 0, supercars: 0, trucks: 0, buses: 0, paint: false, hours: 4, date: '2027-03-02', start: '09:00',
  area: 'Ikeja', state: 'Lagos', lat: 6.6, lng: 3.35, meeting: 'Under the bridge',
};
let clock = new Date('2027-03-01T10:00:00Z');

/** The server runs on Postgres and the preview on SQLite, so the same tests run on both: DB=sqlite npm test. */
const database = async () => {
  if (process.env.DB === 'sqlite') return openSqlite(null);
  if (!process.env.TEST_DATABASE_URL) return openLocal();
  const db = await openPostgres(process.env.TEST_DATABASE_URL);
  await db.run('truncate users, sessions, throttle, media, verifications, orders, slots, referral_earnings, phones, alerts, photos, reviews, audit cascade');
  await db.run(`delete from settings where key<>'schema'`);
  return db;
};

async function world(extra: Partial<Ctx> = {}) {
  clock = new Date('2027-03-01T10:00:00Z');
  const ctx: Ctx = { db: await database(), secret: 'test-secret', adminPhones: ['+2348000000001'], adminKey: 'team-key', now: () => clock, ...extra };
  // Most tests book for the next day to keep them short, so the express fee has a test of its own.
  await ctx.db.run(`insert into settings(key,value) values('settings','{"express":{"on":false}}') on conflict(key) do update set value=excluded.value`);
  const person = () => {
    let cookie = '';
    const raw = async (op: string, body: unknown = {}) => {
      const r = await handle(new Request(`http://x/api/${op}`, { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify(body) }), ctx);
      const set = r.headers.get('set-cookie'); if (set) cookie = set.split(';')[0];
      return { status: r.status, data: (await r.json()) as any };
    };
    const ok = async (op: string, body?: unknown) => { const r = await raw(op, body); assert.equal(r.status, 200, `${op}: ${r.data.error}`); return r.data; };
    const join = (phone: string, extra = {}) => ok('signUp', { phone, pin: '48213', name: `User ${phone.slice(-2)}`, adult: true, ...extra });
    return { raw, ok, join };
  };
  const team = person(); await team.join('08000000001', { adminKey: 'team-key' });
  return { ctx, person, team };
}

test('owner prices: shirt 8k, flags 13k and 14k, posters from 20k', () => {
  const q = quoteCampaign(spec, DEFAULT_SETTINGS);
  const amount = (l: string) => q.lines.find((x) => x.label === l)?.amount;
  assert.equal(amount('Small flag'), 26000);
  assert.equal(amount('Printed shirt'), 32000);
  assert.equal(DEFAULT_SETTINGS.prices.flagBig, 14000);
  assert.equal(DEFAULT_SETTINGS.prices.posterA2, 20000);
  assert.equal(q.people, 4);
  assert.equal(q.total, q.print + q.extras + q.labour + q.fee + q.logistics + q.cover);
  assert.equal(q.referral, Math.floor(q.profit * 0.4));
});

test('bigger banners need more people and cost more', () => {
  assert.equal(holdersFor(6, 3), 2);
  assert.ok(holdersFor(20, 8) > holdersFor(10, 4));
  assert.ok(bannerPrice(20, 8, DEFAULT_SETTINGS) > bannerPrice(10, 4, DEFAULT_SETTINGS));
});

test('political campaigns stop 24 hours before polling day and have no mascots', () => {
  const p = { ...spec, kind: 'political' as const, election: 'national' as const };
  assert.equal(checkCampaign({ ...p, date: '2027-01-14' }, '2026-12-27', DEFAULT_SETTINGS), null);
  assert.match(checkCampaign({ ...p, date: '2027-01-15' }, '2026-12-27', DEFAULT_SETTINGS)!, /24 hours/);
  assert.match(checkCampaign({ ...p, date: '2027-01-10', mascots: 1 }, '2026-12-27', DEFAULT_SETTINGS)!, /Masquerades/);
});

test('full journey: invoice, funding, work, verification before pay, refund and 40% referral', async () => {
  const { person, team } = await world();
  const partner = person(); const code = (await partner.join('08030000002')).user.ref_code;
  const boss = person(); await boss.join('08030000003', { ref: code });
  const { id } = await boss.ok('createCampaign', { spec, thumb: PNG });
  const worker = person(); await worker.join('08030000004');
  assert.equal((await worker.ok('jobs')).length, 0, 'unpaid campaigns are not advertised');
  assert.notEqual((await worker.raw('takeJob', { id, role: 'flag' })).status, 200);
  await boss.ok('sentPayment', { id });
  assert.equal((await boss.raw('adminConfirmPayment', { id })).status, 403, 'hirers cannot confirm their own payment');
  await team.ok('adminConfirmPayment', { id });
  assert.equal((await team.raw('adminConfirmPayment', { id })).status, 409);
  const [job] = await worker.ok('jobs');
  assert.equal(job.meeting, undefined, 'the meeting point is private until you join');
  await worker.ok('takeJob', { id, role: 'flag' });
  assert.equal((await worker.raw('takeJob', { id, role: 'banner' })).status, 409);
  const [work] = await worker.ok('myWork');
  assert.equal(work.meeting, 'Under the bridge');
  assert.notEqual((await worker.raw('checkIn', { slot: work.id })).status, 200, 'too early');
  clock = new Date('2027-03-02T09:00:00Z');
  await worker.ok('checkIn', { slot: work.id });
  await boss.ok('completeCampaign', { id });
  assert.notEqual((await boss.raw('completeCampaign', { id })).status, 200);

  assert.equal((await team.raw('adminPayWorker', { slot: work.id })).status, 409, 'no pay before verification');
  await worker.ok('verify', { idType: 'passport', idNumber: 'A12345678', idPhoto: PNG, face: PNG, consent: true });
  await worker.ok('saveBank', { bankName: 'GTBank', accountName: 'User 04', accountNumber: '0123456789' });
  const view = await team.ok('adminOverview');
  assert.equal((await team.ok('adminMedia', { id: view.verifications[0].id_media })).data, PNG);
  await team.ok('adminVerify', { user: view.verifications[0].user_id, approve: true, adult: true });
  assert.equal((await team.raw('adminMedia', { id: view.verifications[0].id_media })).status, 404, 'ID photo is deleted after the check');
  await team.ok('adminPayWorker', { slot: work.id });
  assert.equal((await team.raw('adminPayWorker', { slot: work.id })).status, 409, 'cannot be paid twice');

  const o = await boss.ok('order', { id });
  assert.equal(o.refund_due, 3 * 1500 * 4 * 1.2, 'three empty places are refunded with their fee');
  const { earnings, people } = await partner.ok('partner');
  const profit = 1500 * 4 * 0.2 + o.quote.print * 0.4 + 2000;
  assert.equal(people, 1);
  assert.equal(earnings[0].amount, Math.floor(profit * 0.4));
});

test('two workers cannot take the same last place', async () => {
  const { person, team } = await world();
  const boss = person(); await boss.join('08030000003');
  const { id } = await boss.ok('createCampaign', { spec: { ...spec, banners: 0, flags: 1, people: 1 } });
  await team.ok('adminConfirmPayment', { id });
  const a = person(), b = person(); await a.join('08030000005'); await b.join('08030000006');
  const got = await Promise.all([a.raw('takeJob', { id, role: 'flag' }), b.raw('takeJob', { id, role: 'flag' })]);
  assert.deepEqual(got.map((g) => g.status).sort(), [200, 409]);
});

test('accounts: PIN lockout, reserved team numbers, private orders', async () => {
  const { person } = await world();
  const a = person(); await a.join('0803 000 0007');
  const thief = person();
  for (let i = 0; i < 5; i++) assert.equal((await thief.raw('signIn', { phone: '+2348030000007', pin: '99999' })).status, 401);
  assert.equal((await thief.raw('signIn', { phone: '+2348030000007', pin: '48213' })).status, 429);
  assert.equal((await person().raw('signUp', { phone: '08000000001', pin: '48213', name: 'Fake', adult: true })).status, 403);
  const { id } = await a.ok('createCampaign', { spec });
  const nosy = person(); await nosy.join('08030000008');
  assert.equal((await nosy.raw('order', { id })).status, 404);
  assert.equal((await nosy.raw('adminOverview')).status, 403);
  assert.equal((await person().raw('myOrders')).status, 401);
});

test('the server prices the order itself and rejects bad input', async () => {
  const { person } = await world();
  const a = person(); await a.join('08030000009');
  const { id } = await a.ok('createCampaign', { spec: { ...spec, total: 1 } as any });
  assert.equal((await a.ok('order', { id })).total, quoteCampaign(spec, DEFAULT_SETTINGS).total);
  assert.equal((await a.raw('createCampaign', { spec: { ...spec, flags: -5 } })).status, 400);
  assert.equal((await a.raw('createShopOrder', { items: [{ product: 'shirt', qty: 0 }], address: '12 Allen Avenue', state: 'Lagos' })).status, 400);
  const shop = await a.ok('createShopOrder', { items: [{ product: 'shirt', qty: 3 }], address: '12 Allen Avenue', state: 'Lagos' });
  assert.equal((await a.ok('order', { id: shop.id })).total, 32000);
});

test('settings save section by section, need the code for payment details, and stay team only', async () => {
  const { person, team } = await world();
  const wallet = 'So11111111111111111111111111111111111111112';
  await team.ok('adminSaveSettings', { settings: { prices: { cap: 5500 } } });
  const { settings } = await team.ok('adminSaveSettings', { settings: { rates: { hold: 1800 } } });
  assert.deepEqual([settings.prices.cap, settings.rates.hold, settings.prices.shirt], [5500, 1800, 8000]);
  assert.ok(settings.confirmed.includes('prices.cap') && !settings.confirmed.includes('prices.mug'));
  assert.equal((await team.raw('adminSaveSettings', { settings: { bank: { bankName: 'X', accountName: 'Y', accountNumber: '0123456789' } } })).status, 403, 'no code');
  assert.equal((await team.raw('adminSaveSettings', { pin: '48213', settings: { solana: { address: 'not-a-wallet', nairaPerUsdc: 1500 } } })).status, 400);
  assert.equal((await team.raw('adminSaveSettings', { pin: '48213', settings: { solana: { address: wallet, nairaPerUsdc: 0 } } })).status, 400);
  await team.ok('adminSaveSettings', { pin: '48213', settings: { solana: { address: wallet, nairaPerUsdc: 1500 } } });
  const a = person(); await a.join('08030000010');
  assert.equal((await a.raw('adminSaveSettings', { settings: { prices: { shirt: 1 } } })).status, 403);
  for (const op of ['adminOrders', 'adminPeople', 'adminMoney', 'adminActivity']) assert.equal((await a.raw(op)).status, 403, op);
  await team.ok('adminSaveSettings', { settings: { sell: { shirt: false } } });
  assert.match((await a.raw('createCampaign', { spec })).data.error, /Shirts are not available/);
  await team.ok('adminSaveSettings', { settings: { open: { shop: false } } });
  assert.match((await a.raw('createShopOrder', { items: [{ product: 'mug', qty: 1 }], address: '12 Allen Avenue', state: 'Lagos' })).data.error, /closed/);
  assert.match((await team.ok('adminActivity')).rows[0].what, /open\.shop/);
});

test('USDC payment: amount from the set rate, one transaction per invoice', async () => {
  const { person, team } = await world();
  const a = person(); await a.join('08030000011');
  const sig = '5VERv8NMvzbJMEkV8xnrLkEaWRtSz9CosKDYjCJjBRnbJLgp8uirBgmQpjKhoR4tjF3ZpRzrFmBV6UjKdiSZkQUW';
  const make = async () => (await a.ok('createShopOrder', { items: [{ product: 'shirt', qty: 3 }], address: '12 Allen Avenue', state: 'Lagos' })).id;
  const [one, two] = [await make(), await make()];
  assert.match((await a.raw('sentPayment', { id: one, method: 'solana', ref: sig })).data.error, /not available/, 'off until the team adds a wallet');
  await team.ok('adminSaveSettings', { pin: '48213', settings: { solana: { address: 'So11111111111111111111111111111111111111112', nairaPerUsdc: 1500 } } });
  assert.equal((await a.raw('sentPayment', { id: one, method: 'solana', ref: 'hello' })).status, 400);
  assert.match((await a.raw('sentPayment', { id: one, method: 'solana', ref: sig })).data.error, /which wallet/);
  for (const id of [one, two]) await a.ok('payingFrom', { id, exchange: true });
  await a.ok('sentPayment', { id: one, method: 'solana', ref: `https://solscan.io/tx/${sig}` });
  assert.equal((await a.raw('sentPayment', { id: two, method: 'solana', ref: sig })).status, 409);
  const o = await a.ok('order', { id: one });
  assert.deepEqual([Math.floor(o.pay_usdc * 100) / 100, o.pay_ref, o.status], [21.34, sig, 'payment_sent']);
  await team.ok('adminConfirmPayment', { id: one });
  await team.ok('adminComplete', { id: one });
  const [m] = await team.ok('adminMoney');
  assert.deepEqual([m.received, m.profit], [32000, 9600]);
});

test('cancelling a paid campaign refunds it, unless workers already came', async () => {
  const { person, team } = await world();
  const boss = person(), w = person(); await boss.join('08030000012'); await w.join('08030000013');
  const make = async () => { const { id } = await boss.ok('createCampaign', { spec }); await team.ok('adminConfirmPayment', { id }); await w.raw('takeJob', { id, role: 'flag' }); return id; };
  const id = await make(), { total } = await boss.ok('order', { id });
  assert.equal((await boss.raw('adminCancel', { id, reason: 'x' })).status, 403);
  await team.ok('adminCancel', { id, reason: 'Heavy rain' });
  const o = await boss.ok('order', { id });
  assert.deepEqual([o.status, o.refund_due, o.cancel_reason], ['cancelled', total, 'Heavy rain']);
  assert.equal((await w.ok('myWork'))[0].order_status, 'cancelled');
  assert.equal((await w.ok('jobs')).length, 0);
  const second = await make(); clock = new Date('2027-03-02T09:00:00Z');
  const slot = (await w.ok('myWork')).find((x: any) => x.order_id === second).id;
  await w.ok('checkIn', { slot });
  assert.equal((await team.raw('adminCancel', { id: second, reason: 'x' })).status, 409);
});

test('people: search, new code, pausing, and getting a team account back', async () => {
  const { person, team } = await world();
  const a = person(); const { user } = await a.join('08030000014');
  const found = await team.ok('adminPeople', { q: '0803 000 0014' });
  assert.deepEqual(found.rows.map((r: any) => r.id), [user.id]);
  const { pin } = await team.ok('adminPerson', { user: user.id, does: 'reset' });
  assert.equal((await a.raw('myOrders')).status, 401, 'old sessions end');
  assert.equal((await a.raw('signIn', { phone: '08030000014', pin: '48213' })).status, 401);
  await a.ok('signIn', { phone: '08030000014', pin });
  await a.ok('changePin', { old: pin, pin: '60719' });
  await team.ok('adminPerson', { user: user.id, does: 'block' });
  assert.equal((await a.raw('myOrders')).status, 401);
  assert.equal((await a.raw('signIn', { phone: '08030000014', pin: '60719' })).status, 403);
  await team.ok('adminPerson', { user: user.id, does: 'unblock' });
  assert.equal((await team.raw('adminPerson', { user: user.id, does: 'team' })).status, 403, 'needs the code');
  await team.ok('adminPerson', { user: user.id, does: 'team', pin: '48213' });
  await a.ok('signIn', { phone: '08030000014', pin: '60719' }); await a.ok('adminOverview');
  const owner = person();
  assert.equal((await owner.raw('signUp', { phone: '08000000001', pin: '73915', name: 'Own', adult: true, adminKey: 'wrong' })).status, 403);
  await owner.join('08000000001', { pin: '73915', adminKey: 'team-key' }); await owner.ok('adminOverview');
  assert.equal((await team.raw('adminOverview')).status, 401, 'the old team session ends');
});

test('job alerts reach only workers within their distance, once the campaign is paid', async () => {
  const sent: { to: string[]; title: string }[] = [];
  const { person, team } = await world({ push: { publicKey: async () => 'k', send: async (to, m) => { sent.push({ to: to.map((t) => t.endpoint), title: m.title }); return []; } } });
  const phone = (n: string) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${n}`, p256dh: 'p'.repeat(87), auth: 'a'.repeat(22) });
  const near = person(), far = person(), off = person(), boss = person();
  await near.join('08030000015'); await far.join('08030000016'); await off.join('08030000017'); await boss.join('08030000018');
  assert.equal((await near.raw('savePhone', { ...phone('x'), endpoint: 'https://internal.example/x' })).status, 400);
  for (const [p, n] of [[near, 'near'], [far, 'far'], [off, 'off']] as const) await p.ok('savePhone', phone(n));
  const { user } = await near.ok('saveAlerts', { km: 10, area: 'Ikeja', lat: 6.61234, lng: 3.36 });
  assert.equal(user.alert_lat, 6.61, 'only a rough location is kept');
  await far.ok('saveAlerts', { km: 25, area: 'Ibadan', lat: 7.43, lng: 3.91 });
  await off.ok('saveAlerts', { km: 10, area: 'Ikeja', lat: 6.6, lng: 3.35 }); await off.ok('saveAlerts', { km: null });
  const { id } = await boss.ok('createCampaign', { spec });
  assert.equal((await near.ok('alerts')).length, 0, 'nothing before it is paid for');
  await team.ok('adminConfirmPayment', { id });
  assert.deepEqual(sent.map((s) => s.to), [['https://fcm.googleapis.com/fcm/send/near']]);
  assert.match(sent[0].title, /Mama Put Kitchen/);
  assert.deepEqual([(await near.ok('alerts')).length, (await far.ok('alerts')).length, (await off.ok('alerts')).length], [1, 0, 0]);
  await near.ok('seenAlerts'); assert.ok((await near.ok('alerts'))[0].seen_at);
});

test('small business package: 25,000 all in, one person, rush hour, Lagos', async () => {
  const { person, team } = await world(); await team.ok('adminSaveSettings', { settings: { small: { price: 25000 } } });
  const partner = person(); const code = (await partner.join('08030000020')).user.ref_code;
  const boss = person(); await boss.join('08030000021', { ref: code });
  const sent = { ...spec, pack: 'small', flags: 40, dancers: 9, shirts: true, hours: 8, start: '11:30' };
  assert.equal((await boss.raw('createCampaign', { spec: { ...sent, state: 'Oyo' } })).status, 400);
  const { id } = await boss.ok('createCampaign', { spec: sent });
  const o = await boss.ok('order', { id });
  assert.deepEqual([o.total, o.crew.length, o.hours, o.start, o.spec.flags, o.crew[0].pay], [25000, 1, 3, '07:00', 0, 4500]);
  await team.ok('adminConfirmPayment', { id });
  const w = person(); await w.join('08030000022'); await w.ok('takeJob', { id, role: 'banner' });
  clock = new Date('2027-03-02T06:30:00Z');
  await w.ok('checkIn', { slot: (await w.ok('myWork'))[0].id }); await boss.ok('completeCampaign', { id });
  const margin = 25000 - 4500 - 3000 - 8000;
  assert.equal((await team.ok('adminMoney'))[0].profit, margin);
  assert.equal((await partner.ok('partner')).earnings[0].amount, margin * 0.4);
  const empty = (await boss.ok('createCampaign', { spec: { ...sent, date: '2027-03-03' } })).id; await team.ok('adminConfirmPayment', { id: empty });
  clock = new Date('2027-03-03T18:00:00Z'); await boss.ok('completeCampaign', { id: empty });
  assert.equal((await boss.ok('order', { id: empty })).refund_due, 23000, 'nobody came, so all but the cover fee goes back');
  assert.equal((await team.ok('adminMoney'))[0].profit, margin + 2000 - 3000 - 8000);
});

test('next job pass: books the next nearby job in turn, comes back if the job falls through, refunds if none comes', async () => {
  const { person, team } = await world();
  const [first, second, boss] = [person(), person(), person()];
  await first.join('08030000023'); await second.join('08030000024'); await boss.join('08030000025');
  assert.equal((await first.raw('buyPass')).status, 400, 'off until the team turns it on');
  await team.ok('adminSaveSettings', { settings: { pass: { on: true, price: 1500 } } });
  assert.match((await first.raw('buyPass')).data.error, /job alerts first/);
  for (const w of [first, second]) {
    await w.ok('saveAlerts', { km: 25, area: 'Ikeja', lat: 6.6, lng: 3.35 });
    const { id } = await w.ok('buyPass'); assert.equal((await w.ok('buyPass')).id, id, 'one at a time');
    await team.ok('adminConfirmPayment', { id }); clock = new Date(clock.getTime() + 60_000);
  }
  assert.equal((await second.ok('myPass')).pass.ahead, 1);
  const job = async (extra = {}) => { const { id } = await boss.ok('createCampaign', { spec: { ...spec, banners: 0, flags: 2, people: 2, ...extra } }); await team.ok('adminConfirmPayment', { id }); return id; };
  await job({ area: 'Ibadan', state: 'Oyo', lat: 7.43, lng: 3.91 });
  assert.equal((await first.ok('myWork')).length, 0, 'too far away');
  const near = await job();
  assert.equal((await first.ok('myWork'))[0].order_id, near);
  assert.equal((await second.ok('myWork')).length, 0, 'half the places stay open to everyone');
  assert.equal((await first.ok('myPass')).pass.title, 'Mama Put Kitchen');
  await team.ok('adminCancel', { id: near, reason: 'Rain' });
  assert.equal((await first.ok('myPass')).pass.title, null, 'back in the queue');
  const again = await job({ date: '2027-03-03' });
  assert.equal((await second.ok('myWork'))[0].order_id, again, 'the other person is now ahead');
  clock = new Date('2027-03-03T09:00:00Z');
  await second.ok('checkIn', { slot: (await second.ok('myWork'))[0].id });
  assert.equal((await second.ok('myPass')).pass, null, 'used');
  clock = new Date('2027-05-01T09:00:00Z');
  await first.ok('signIn', { phone: '08030000023', pin: '48213' }); await team.ok('signIn', { phone: '08000000001', pin: '48213' });
  assert.equal((await first.ok('myPass')).pass, null);
  const due = (await team.ok('adminOverview')).orders.filter((o: any) => o.refund_due > 0 && o.type === 'pass');
  assert.deepEqual(due.map((o: any) => o.refund_due), [1500]);
});

test('many people joining at once fill every place exactly once', async () => {
  const { person, team } = await world();
  const boss = person(); await boss.join('08030000030');
  const { id } = await boss.ok('createCampaign', { spec: { ...spec, banners: 0, flags: 5, people: 5 } }); await team.ok('adminConfirmPayment', { id });
  const crowd = await Promise.all(Array.from({ length: 8 }, async (_, i) => { const p = person(); await p.join(`080300000${40 + i}`); return p; }));
  const got = await Promise.all(crowd.map((p) => p.raw('takeJob', { id, role: 'flag' })));
  assert.equal(got.filter((g) => g.status === 200).length, 5);
  const orders = await Promise.all(Array.from({ length: 6 }, () => boss.raw('createCampaign', { spec })));
  assert.ok(orders.every((o) => o.status === 200), 'invoice numbers do not clash');
});

test('support: a private conversation that both sides can answer and close', async () => {
  const sent: string[] = [];
  const { person, team } = await world({ push: { publicKey: async () => 'k', send: async (to, m) => { sent.push(`${m.title}>${to.length}`); return []; } } });
  const a = person(), nosy = person(); await a.join('08030000060'); await nosy.join('08030000061');
  await a.ok('savePhone', { endpoint: 'https://fcm.googleapis.com/fcm/send/a', p256dh: 'p'.repeat(87), auth: 'a'.repeat(22) });
  assert.equal((await a.raw('newTicket', { topic: 'Pay', body: '  ' })).status, 400);
  const { id } = await a.ok('newTicket', { topic: 'My pay', body: 'When will it come?' });
  assert.equal((await nosy.raw('ticket', { id })).status, 404); assert.equal((await nosy.raw('reply', { id, body: 'hi' })).status, 404);
  assert.equal((await nosy.raw('adminTickets')).status, 403);
  assert.equal((await team.ok('news')).team, 1); assert.equal((await a.ok('news')).team, 0);
  assert.equal((await team.ok('adminTickets', { status: 'open' })).rows[0].last, 'When will it come?');
  await team.ok('ticket', { id }); assert.equal((await team.ok('news')).team, 0);
  clock = new Date(clock.getTime() + 1000);
  await team.ok('reply', { id, body: 'Tomorrow morning.' });
  assert.deepEqual(sent, ['GIBISBIG replied>1']);
  assert.equal((await a.ok('news')).support, 1);
  const t = await a.ok('ticket', { id });
  assert.deepEqual(t.messages.map((m: any) => [m.name, m.body]), [['User 60', 'When will it come?'], ['GIBISBIG', 'Tomorrow morning.']]);
  assert.equal((await a.ok('news')).support, 0);
  await team.ok('closeTicket', { id }); await a.ok('reply', { id, body: 'It has not come' });
  assert.equal((await a.ok('ticket', { id })).status, 'open');
});

test('no-show cover: its own line, a standby worker is paid the fee, and hours nobody worked are refunded', async () => {
  const sent: string[] = [];
  const { person, team } = await world({ push: { publicKey: async () => 'k', send: async (to, m) => { sent.push(m.title); return []; } } });
  const [boss, a, b, c, near] = Array.from({ length: 5 }, person);
  for (const [i, p] of [boss, a, b, c, near].entries()) await p.join(`0803000007${i}`);
  const { id } = await boss.ok('createCampaign', { spec: { ...spec, banners: 0, flags: 3, people: 3 } });
  const o = await boss.ok('order', { id });
  assert.deepEqual(o.quote.lines.filter((l: any) => l.group === 'cover').map((l: any) => l.amount), [2000]);
  await team.ok('adminConfirmPayment', { id });
  await a.ok('takeJob', { id, role: 'flag' }); await b.ok('takeJob', { id, role: 'flag' }); await c.ok('takeJob', { id, role: 'flag' });
  await near.ok('saveAlerts', { km: 10, area: 'Ikeja', lat: 6.6, lng: 3.35 });
  await near.ok('savePhone', { endpoint: 'https://fcm.googleapis.com/fcm/send/n', p256dh: 'p'.repeat(87), auth: 'a'.repeat(22) });
  const slotOf = async (p: typeof a) => (await p.ok('myWork'))[0].id;
  const [sa, sb, sc] = [await slotOf(a), await slotOf(b), await slotOf(c)];
  clock = new Date('2027-03-02T07:30:00Z');
  assert.equal((await boss.raw('sendStandby', { slot: sb })).status, 400, 'not before the start, 9:00 in Lagos');
  clock = new Date('2027-03-02T08:20:00Z');
  await a.ok('checkIn', { slot: sa });
  assert.equal((await near.raw('sendStandby', { slot: sb })).status, 404);
  await boss.ok('sendStandby', { slot: sb });
  assert.equal((await boss.raw('sendStandby', { slot: sa })).status, 409, 'someone who is here cannot be replaced');
  assert.deepEqual(sent, ['Needed now: Mama Put Kitchen']);
  assert.equal((await b.raw('takeJob', { id, role: 'flag' })).status, 409, 'the absent worker cannot take it back');
  // They arrive late: the place goes back to them. Then it happens again with someone else.
  await boss.ok('setPresent', { slot: sb, present: true });
  assert.equal((await near.ok('jobs')).length, 0);
  await boss.ok('sendStandby', { slot: sc });
  assert.deepEqual((await near.ok('jobs'))[0].roles, [{ role: 'flag', pay: 8000, tip: 0, open: 1 }]);
  await near.ok('takeJob', { id, role: 'flag' });
  assert.equal((await boss.raw('setPresent', { slot: sc, present: true })).status, 409);
  await near.ok('checkIn', { slot: await slotOf(near) });
  await boss.ok('completeCampaign', { id });
  const done = await boss.ok('order', { id });
  assert.equal(done.refund_due, 0, 'every place was filled');
  assert.deepEqual((await team.ok('adminOverview')).payouts.map((p: any) => p.pay).sort(), [6000, 6000, 8000]);
  assert.equal((await team.ok('adminMoney'))[0].profit, o.quote.profit - 2000);

  // Nobody answers: that worker's pay and fee go back, the cover does not.
  const { id: two } = await boss.ok('createCampaign', { spec: { ...spec, banners: 0, flags: 1, people: 1, date: '2027-03-03' } });
  await team.ok('adminConfirmPayment', { id: two }); await a.ok('takeJob', { id: two, role: 'flag' });
  clock = new Date('2027-03-03T09:00:00Z');
  const slot = (await a.ok('myWork')).find((w: any) => w.order_id === two).id;
  await boss.ok('sendStandby', { slot }); await boss.ok('completeCampaign', { id: two });
  assert.equal((await boss.ok('order', { id: two })).refund_due, 6000 * 1.2, 'the place is refunded once');
  await team.ok('adminSaveSettings', { settings: { cover: { on: false } } });
  assert.equal((await boss.ok('order', { id: (await boss.ok('createCampaign', { spec: { ...spec, date: '2027-03-09' } })).id })).quote.cover, 0);
});

test('ready-made packages can all be booked, and cost what their card says', () => {
  const today = '2026-12-27', place = { title: 'Ada', area: 'Ikeja', state: 'Lagos', lat: 6.6, lng: 3.35, meeting: 'Main gate' };
  assert.equal(packagesOnSale(today, DEFAULT_SETTINGS).length, PACKAGES.length);
  for (const p of PACKAGES) {
    const s = { ...packageSpec(p, today, DEFAULT_SETTINGS), ...place };
    assert.equal(checkCampaign(s, today, DEFAULT_SETTINGS), null, p.id);
    assert.equal(quoteCampaign(s, DEFAULT_SETTINGS).total, packagePrice(p, today, DEFAULT_SETTINGS), p.id);
    assert.ok(quoteCampaign(s, DEFAULT_SETTINGS).profit > 0, `${p.id} never starts below cost`);
    for (const a of addsFor(p, DEFAULT_SETTINGS)) {
      const more = addTo(s, a, a === 'charity' ? 120 : s[a] + 1);
      assert.equal(checkCampaign(more, today, DEFAULT_SETTINGS), null, `${p.id} with more ${a}`);
      assert.ok(quoteCampaign(more, DEFAULT_SETTINGS).total > quoteCampaign(s, DEFAULT_SETTINGS).total);
    }
  }
  const rally = PACKAGES.find((p) => p.id === 'rally')!;
  assert.deepEqual([packageSpec(rally, '2027-01-12', DEFAULT_SETTINGS).date, packageSpec(rally, '2027-01-20', DEFAULT_SETTINGS).election], ['2027-01-14', 'state']);
  assert.ok(!packagesOnSale('2027-02-05', DEFAULT_SETTINGS).some((p) => p.id === 'rally'), 'gone once campaigning is over');
  const off = structuredClone(DEFAULT_SETTINGS); off.sell.dj = false; off.sell.flagBig = false; off.sell.flagSmall = false; off.packages.moment = false;
  for (const p of packagesOnSale(today, off)) assert.equal(checkCampaign({ ...packageSpec(p, today, off), ...place }, today, off), null, `${p.id} without a DJ`);
});

test('extras: priced, part of the profit, and no feeding voters', () => {
  const q = quoteCampaign({ ...spec, djs: 1, food: 10, cakes: 1, balloons: 1, paint: true }, DEFAULT_SETTINGS), plain = quoteCampaign(spec, DEFAULT_SETTINGS), x = DEFAULT_SETTINGS.extras;
  assert.equal(q.extras, x.dj * 4 + x.food * 10 + x.cake + x.balloons + x.paint * 4);
  assert.deepEqual([q.total - plain.total, q.profit - plain.profit], [q.extras + q.logistics - plain.logistics, q.extras * 0.25]);
  const p = { ...spec, kind: 'political' as const, election: 'national' as const, date: '2027-01-10' };
  assert.equal(checkCampaign({ ...p, food: 4 }, '2026-12-27', DEFAULT_SETTINGS), null);
  assert.match(checkCampaign({ ...p, food: 5 }, '2026-12-27', DEFAULT_SETTINGS)!, /bribery/);
});

test('settings saved before an update keep their prices and gain the new ones', async () => {
  const { ctx } = await world();
  await ctx.db.run(`delete from settings where key='settings'`);
  await ctx.db.run(`insert into settings(key,value) values('settings',?)`, [JSON.stringify({ prices: { shirt: 9100 }, rates: { hold: 2500 }, company: { phone: '0801' }, sell: { mug: false }, small: { price: 28000 }, confirmed: ['rates.hold'] })]);
  const s = await getSettings(ctx.db, '2027-01-01');
  assert.deepEqual([s.prices.shirt, s.prices.cap, s.prices.polo, s.rates.hold, s.company.phone, s.company.whatsapp, s.sell.mug, s.sell.dj, s.small.price, s.packages.opening], [9100, 5000, 12000, 2500, '0801', 'https://wa.me/message/NOLHVCXCW7SGH1', false, true, 28000, true]);
});

test('a surprise stays secret until you join, and a painted crew has to agree', async () => {
  const sent: string[] = [];
  const { person, team } = await world({ push: { publicKey: async () => 'k', send: async (to, m) => { sent.push(m.title + m.body); return []; } } });
  const boss = person(), w = person(); await boss.join('08030000080'); await w.join('08030000081');
  await w.ok('saveAlerts', { km: 10, area: 'Ikeja', lat: 6.6, lng: 3.35 });
  await w.ok('savePhone', { endpoint: 'https://fcm.googleapis.com/fcm/send/n', p256dh: 'p'.repeat(87), auth: 'a'.repeat(22) });
  // A page opened before the update sends no extras at all.
  const { food, djs, cakes, balloons, paint, ...old } = spec;
  assert.equal((await boss.raw('createCampaign', { spec: old })).status, 200);
  const { id } = await boss.ok('createCampaign', { spec: { ...spec, title: 'Ada is 30', kind: 'celebration', paint: true, from: 'birthday' }, thumb: PNG });
  await team.ok('adminConfirmPayment', { id });
  const [job] = await w.ok('jobs');
  assert.deepEqual([job.title, job.thumb, job.paint, job.spec], ['Surprise celebration', null, true, undefined]);
  assert.ok(!JSON.stringify([job, await w.ok('alerts'), sent]).includes('Ada'));
  assert.match((await w.raw('takeJob', { id, role: 'flag' })).data.error, /paint/);
  await w.ok('takeJob', { id, role: 'flag', paint: true });
  assert.equal((await w.ok('myWork'))[0].title, 'Ada is 30');
});

test('photos and reviews: from people who were there, public only when customer and team both agree', async () => {
  const { person, team } = await world();
  const [boss, w, nosy] = [person(), person(), person()];
  await boss.join('08030000082'); await w.join('08030000083'); await nosy.join('08030000084');
  const { id } = await boss.ok('createCampaign', { spec }); await team.ok('adminConfirmPayment', { id });
  await w.ok('takeJob', { id, role: 'flag' });
  clock = new Date('2027-03-02T09:00:00Z');
  assert.equal((await w.raw('addPhoto', { id, photo: PNG })).status, 404, 'check in first');
  await w.ok('checkIn', { slot: (await w.ok('myWork'))[0].id });
  await w.ok('addPhoto', { id, photo: PNG, lat: 6.61, lng: 3.36 });
  assert.equal((await nosy.raw('addPhoto', { id, photo: PNG })).status, 404);
  assert.equal((await w.raw('addPhoto', { id, photo: 'data:text/html;base64,AAAA' })).status, 400);
  const o = await boss.ok('order', { id }), photo = o.photos[0].id;
  assert.equal(o.photos[0].km, 2); assert.equal(o.photos[0].data, undefined);
  assert.equal((await boss.ok('photo', { id: photo })).data, PNG);
  assert.equal((await nosy.raw('photo', { id: photo })).status, 404);
  assert.equal((await boss.raw('saveReview', { id, stars: 5, words: 'x' })).status, 400, 'not finished');
  await boss.ok('completeCampaign', { id });
  assert.equal((await team.raw('saveReview', { id, stars: 5 })).status, 403, 'the team cannot write reviews');
  await boss.ok('saveReview', { id, stars: 4, words: 'They showed up!' });
  assert.equal((await team.raw('adminShowReview', { id, show: true })).status, 409, 'the customer has not agreed');
  await boss.ok('saveReview', { id, stars: 5, words: 'They showed up!', share: true });
  assert.equal((await team.ok('adminOverview')).reviews.length, 1);
  assert.equal((await person().ok('showcase')).rows.length, 0);
  assert.equal((await boss.raw('adminShowReview', { id, show: true })).status, 403);
  await team.ok('adminShowReview', { id, show: true });
  const s = await person().ok('showcase');
  assert.deepEqual([s.count, s.average, s.rows[0].words, s.rows[0].photo], [1, 5, 'They showed up!', photo]);
  assert.equal((await person().ok('photo', { id: photo })).data, PNG);
  await team.ok('adminShowReview', { id, show: false });
  assert.equal((await person().raw('photo', { id: photo })).status, 404, 'private again');
  assert.equal((await nosy.raw('deletePhoto', { id: photo })).status, 403);
  await team.ok('deletePhoto', { id: photo });
  assert.equal((await boss.ok('order', { id })).photos.length, 0);
});

test('live music and charity food carry the owner\'s prices, and food never reaches the public at a political campaign', () => {
  const set = DEFAULT_SETTINGS, x = set.extras, day = '2026-12-27';
  assert.deepEqual([x.dj, x.sax, x.violin, x.band, x.charity], [50000, 20000, 20000, 50000, 5500]);
  const plain = quoteCampaign(spec, set).extras;
  assert.equal(quoteCampaign({ ...spec, djs: 1, saxes: 1, violins: 2, bands: 1, charity: 40 }, set).extras - plain, (50000 + 20000 + 40000 + 50000) * spec.hours + 40 * 5500);
  const people = quoteCampaign(spec, set).people;
  assert.equal(checkCampaign({ ...spec, kind: 'charity', charity: people * 50 }, day, set), null);
  assert.match(checkCampaign({ ...spec, kind: 'charity', charity: people * 50 + 1 }, day, set)!, /Add more people/);
  assert.match(checkCampaign({ ...spec, kind: 'political', election: 'state', date: '2027-01-20', charity: 1 }, day, set)!, /buying votes/);
  const off = structuredClone(set); off.sell.band = false;
  assert.match(checkCampaign({ ...spec, bands: 1 }, day, off)!, /Marching bands are not available/);
});

test('vehicle branding and bouncers carry the owner\'s prices, and bouncers stay away from politics', () => {
  const set = DEFAULT_SETTINGS, day = '2026-12-27', plain = quoteCampaign(spec, set);
  const q = quoteCampaign({ ...spec, cars: 1, supercars: 1, trucks: 1, buses: 2, bouncers: 2 }, set);
  assert.equal(q.print - plain.print, 150000 + 400000 + 260000 + 600000);
  assert.equal(q.extras - plain.extras, 29000 * 2 * spec.hours);
  assert.equal(quoteCart([{ product: 'supercar', qty: 1 }], 'Lagos', set).total, 400000 + set.delivery.lagos);
  assert.match(checkCampaign({ ...spec, kind: 'political', election: 'state', date: '2027-01-20', bouncers: 1 }, day, set)!, /Bouncers cannot be booked/);
  assert.match(checkCampaign({ ...spec, buses: 21 }, day, set)!, /not valid/);
});

test('guessing a code is limited by the day as well as by the quarter hour, and so is guessing the setup key', async () => {
  const { person, team } = await world(); const phone = '08030000071';
  await person().join(phone); const thief = person(); let tries = 0;
  for (let i = 0; i < 8; i++) { for (let k = 0; k < 5; k++) if ((await thief.raw('signIn', { phone, pin: '99999' })).status === 401) tries++; clock = new Date(clock.getTime() + 16 * 60_000); }
  assert.equal(tries, 20);
  assert.match((await thief.raw('signIn', { phone, pin: '48213' })).data.error, /tomorrow/);
  clock = new Date(clock.getTime() + 86400_000); await thief.ok('signIn', { phone, pin: '48213' });
  const sign = { phone: '08000000001', pin: '60719', name: 'Thief', adult: true };
  for (let i = 0; i < 5; i++) assert.equal((await thief.raw('signUp', { ...sign, adminKey: `guess-${i}` })).status, 403);
  assert.equal((await thief.raw('signUp', { ...sign, adminKey: 'team-key' })).status, 429);
  await team.ok('adminOverview');
});

test('pay cannot be pointed at another account without the code, and impossible totals are refused', async () => {
  const { person } = await world(); const w = person(); await w.join('08030000072');
  const bank = { bankName: 'GTBank', accountName: 'User 72', accountNumber: '0123456789' };
  await w.ok('saveBank', bank); await w.ok('saveBank', { ...bank, bankName: 'Access' });
  assert.equal((await w.raw('saveBank', { ...bank, accountNumber: '9999999999' })).status, 403);
  await w.ok('saveBank', { ...bank, accountNumber: '9999999999', pin: '48213' });
  assert.match((await w.raw('createShopOrder', { items: [{ product: 'supercar', qty: 5000 }], address: '1 Allen Avenue', state: 'Lagos' })).data.error, /too large/);
});

test('a campaign that starts within 48 hours pays the express fee, on the server clock', async () => {
  const set = DEFAULT_SETTINGS, starts = Date.parse('2027-03-02T09:00:00+01:00'), hour = 3600_000, normal = quoteCampaign(spec, set);
  assert.equal(quoteCampaign(spec, set, starts - 48 * hour).total, normal.total);
  const late = quoteCampaign(spec, set, starts - 48 * hour + 1), fee = late.lines.at(-1)!;
  assert.equal(fee.amount, Math.round(((normal.total - normal.cover) * 0.25) / 100) * 100);
  assert.deepEqual([late.total, late.profit, late.lines.reduce((a, l) => a + l.amount, 0)], [normal.total + fee.amount, normal.profit + fee.amount, late.total]);
  const small = { ...spec, pack: 'small' as const, start: '07:00' };
  assert.equal(quoteCampaign(small, set, starts - 5 * hour).total, set.small.price + Math.round(((set.small.price - set.cover.fee) * 0.25) / 100) * 100);
  const { person, team } = await world(); await team.ok('adminSaveSettings', { settings: { express: { on: true, percent: 25, hours: 48 } } });
  const boss = person(); await boss.join('08030000081');
  const { id } = await boss.ok('createCampaign', { spec }), later = await boss.ok('createCampaign', { spec: { ...spec, date: '2027-03-08' } });
  assert.equal((await boss.ok('order', { id })).total, late.total);
  assert.equal((await boss.ok('order', { id: later.id })).total, normal.total);
});

test('emails: only for people who add an address, only for what matters, and a stop link that works signed out', async () => {
  const sent: { to: string; subject: string; text: string; stop?: string }[] = [];
  const { person, team } = await world({ mail: { state: 'on', send: async (m) => { sent.push(...m); return null; } } });
  const take = () => sent.splice(0).map((m) => `${m.to}: ${m.subject}`);
  const boss = person(), quiet = person(); await boss.join('08030000091'); await quiet.join('08030000092');
  assert.equal((await boss.raw('saveEmail', { email: 'not an email' })).status, 400);
  assert.equal((await boss.ok('saveEmail', { email: ' Boss@Example.com ' })).user.email, 'boss@example.com');
  assert.deepEqual(take(), ['boss@example.com: Emails from GIBISBIG are on']);
  // No team member has an address yet, so the team's emails go to the letterhead address.
  await team.ok('adminSaveSettings', { settings: { company: { email: 'office@example.com' } } });
  const { id } = await boss.ok('createCampaign', { spec }), other = await quiet.ok('createCampaign', { spec });
  assert.deepEqual(take(), []);
  await boss.ok('sentPayment', { id, method: 'bank' });
  assert.match(take().join(), /^office@example\.com: Payment to check: GB-/);
  await team.ok('adminConfirmPayment', { id }); await team.ok('adminConfirmPayment', { id: other.id });
  assert.deepEqual(take(), ['boss@example.com: Payment received: Mama Put Kitchen']);
  const w = person(); await w.join('08030000093'); await w.ok('saveEmail', { email: 'worker@example.com' }); await w.ok('takeJob', { id, role: 'flag' }); take();
  await team.ok('adminCancel', { id, reason: 'Heavy rain' });
  assert.deepEqual(take(), ['boss@example.com: Cancelled: Mama Put Kitchen', 'worker@example.com: Job cancelled: Mama Put Kitchen']);
  await team.ok('adminRefund', { id }); assert.match(take().join(), /^boss@example\.com: Refund sent: ₦/);
  await w.ok('changePin', { old: '48213', pin: '60719' });
  const stop = sent[0].stop!.replace('/#stop-', ''); assert.deepEqual(take(), ['worker@example.com: Your GIBISBIG code was changed']);
  assert.equal((await person().raw('stopEmails', { link: stop.slice(0, -1) + (stop.endsWith('0') ? '1' : '0') })).status, 404);
  await person().ok('stopEmails', { link: stop });
  await w.ok('changePin', { old: '60719', pin: '48213' }); assert.deepEqual(take(), []);
  assert.equal((await boss.raw('adminTestEmail')).status, 403);
  assert.equal((await team.ok('adminTestEmail')).to, 'office@example.com');
});

test('Resend: one private email each, text made safe, and its own words when it refuses', async () => {
  const calls: any[] = []; let status = 200;
  const post = (async (url: string, init: any) => { calls.push({ url, ...init, body: JSON.parse(init.body) }); return Response.json(status === 200 ? { data: [] } : { message: 'The domain is not verified.' }, { status }); }) as unknown as typeof fetch;
  const m = createMailer('re_x', 'GIBISBIG <hi@example.com>', 'https://big.example', post);
  const mail = { subject: 'Cancelled: <b>Shop</b>', text: 'Hi & bye', link: { label: 'Open', url: '/#account' } };
  assert.equal(await m.send([{ ...mail, to: 'a@example.com' }, { ...mail, to: 'b@example.com' }], 'cancel/1'), null);
  assert.deepEqual(calls[0].body.map((x: any) => x.to), [['a@example.com'], ['b@example.com']]);
  assert.equal(calls[0].headers['idempotency-key'], 'cancel/1/0');
  assert.ok(calls[0].body[0].html.includes('&#60;b&#62;Shop') && !calls[0].body[0].html.includes('<b>Shop'));
  assert.ok(calls[0].body[0].html.includes('https://big.example/#account'));
  status = 403; assert.equal(await m.send([{ ...mail, to: 'a@example.com' }], 'x'), 'The domain is not verified.');
  const down = createMailer('re_x', '', 'https://big.example', (async () => { throw new Error('offline'); }) as unknown as typeof fetch);
  assert.equal(down.state, 'test'); assert.match((await down.send([{ ...mail, to: 'a@example.com' }], 'x'))!, /did not answer/);
});

test('a campaign needs a meeting point, and nobody can join it once its hours are over', async () => {
  assert.match(checkCampaign({ ...spec, meeting: '  ' }, '2027-03-01', DEFAULT_SETTINGS)!, /meeting point/);
  const { person, team } = await world();
  const boss = person(), worker = person(); await boss.join('08030000091'); await worker.join('08030000092');
  const { id } = await boss.ok('createCampaign', { spec }); await team.ok('adminConfirmPayment', { id });
  clock = new Date('2027-03-02T11:59:00Z');
  assert.equal((await worker.ok('jobs')).length, 1, 'still running at 12:59 in Lagos');
  clock = new Date('2027-03-02T12:00:00Z');
  assert.deepEqual(await worker.ok('jobs'), []);
  assert.equal((await worker.raw('takeJob', { id, role: 'flag' })).status, 404);
});

test('a booked campaign can move its start time and meeting point, its crew is told, and the price stays', async () => {
  const sent: { to: string; subject: string; text: string }[] = [];
  const { person, team } = await world({ mail: { state: 'on', send: async (m) => { sent.push(...m); return null; } } }); clock = new Date('2027-02-20T10:00:00Z');
  await team.ok('adminSaveSettings', { settings: { express: { on: true, percent: 25, hours: 48 } } });
  const boss = person(), worker = person(), late = person(), other = person();
  await boss.join('08030000101'); await worker.join('08030000102'); await late.join('08030000103'); await other.join('08030000104');
  await worker.ok('saveEmail', { email: 'worker@example.com' });
  const { id } = await boss.ok('createCampaign', { spec }), total = (await boss.ok('order', { id })).total;
  await team.ok('adminConfirmPayment', { id }); await worker.ok('takeJob', { id, role: 'flag' }); sent.length = 0;
  assert.equal((await worker.ok('myWork'))[0].changed, false);
  assert.equal((await other.raw('changePlan', { id, start: '10:00', meeting: 'Gate 2' })).status, 404);
  assert.equal((await boss.raw('changePlan', { id, start: '10:00', meeting: ' ' })).status, 400);
  assert.equal((await boss.raw('changePlan', { id, start: '25:00', meeting: 'Gate 2' })).status, 400);
  clock = new Date('2027-02-20T11:00:00Z');
  await boss.ok('changePlan', { id, start: '10:30', meeting: ' Gate 2 ' });
  const o = await boss.ok('order', { id });
  assert.deepEqual([o.start, o.meeting, o.spec.start, o.spec.meeting, o.total], ['10:30', 'Gate 2', '10:30', 'Gate 2', total]);
  assert.deepEqual(sent.map((m) => [m.to, m.subject]), [['worker@example.com', 'New time: Mama Put Kitchen']]);
  const [w] = await worker.ok('myWork'); assert.deepEqual([w.start, w.meeting, w.changed, w.spec], ['10:30', 'Gate 2', true, undefined]);
  clock = new Date('2027-02-20T12:00:00Z'); await late.ok('takeJob', { id, role: 'flag' });
  assert.equal((await late.ok('myWork'))[0].changed, false, 'joined after the change, so nothing is new');
  // On the day only the spot can move, and nothing can once it is over.
  clock = new Date(`${spec.date}T08:00:00Z`);
  assert.equal((await boss.raw('changePlan', { id, start: '12:00', meeting: 'Gate 2' })).status, 409);
  await boss.ok('changePlan', { id, start: '10:30', meeting: 'Gate 3' });
  clock = new Date(`${spec.date}T20:00:00Z`);
  assert.equal((await boss.raw('changePlan', { id, start: '10:30', meeting: 'Gate 4' })).status, 409);
});

test('moving the start time cannot dodge the express fee, and the small package keeps to rush hour', async () => {
  const { person, team } = await world(); clock = new Date('2027-02-28T10:00:00Z');
  await team.ok('adminSaveSettings', { settings: { express: { on: true, percent: 25, hours: 48 } } });
  const boss = person(); await boss.join('08030000111');
  const { id } = await boss.ok('createCampaign', { spec: { ...spec, start: '14:00' } });
  assert.match((await boss.raw('changePlan', { id, start: '09:00', meeting: 'Gate 2' })).data.error, /express fee/);
  await boss.ok('changePlan', { id, start: '15:00', meeting: 'Gate 2' });
  const small = await boss.ok('createCampaign', { spec: { ...spec, pack: 'small', start: '07:00', date: '2027-03-08' } });
  assert.equal((await boss.raw('changePlan', { id: small.id, start: '12:00', meeting: 'Gate 2' })).status, 400);
  await boss.ok('changePlan', { id: small.id, start: '16:00', meeting: 'Gate 2' });
});

test('the launch price goes up by itself on its day in Lagos, and the team can change it', async () => {
  const { person, team } = await world(), save = (settings: object) => team.raw('adminSaveSettings', { settings });
  const { price } = DEFAULT_SETTINGS.small, small = { ...spec, pack: 'small', start: '07:00', date: '2027-03-20' };
  assert.equal((await team.ok('boot')).settings.small.price, DEFAULT_SETTINGS.promo.price, 'the first offer is over by March');
  assert.equal((await save({ small: { price }, promo: { on: true, date: '2027-03-01' } })).status, 400, 'today is too late');
  assert.equal((await save({ small: { price }, promo: { on: true, date: '2027-03-05', price } })).status, 400, 'must go up');
  assert.equal((await save({ small: { price }, promo: { on: true, date: 'soon' } })).status, 400);
  assert.equal((await save({ small: { price }, promo: { on: true, date: '2027-03-05', price: 35000, text: '' } })).status, 400);
  assert.equal((await save({ small: { price }, promo: { on: true, date: '2027-03-05', price: 35000 } })).status, 200);
  const boss = person(); await boss.join('08030000082');
  clock = new Date('2027-03-04T22:59:00Z');
  const before = await boss.ok('createCampaign', { spec: small });
  clock = new Date('2027-03-04T23:00:00Z');
  const after = await boss.ok('createCampaign', { spec: small }), { settings } = await boss.ok('boot');
  assert.deepEqual([(await boss.ok('order', before)).total, (await boss.ok('order', after)).total, settings.small.price, settings.promo.on], [price, 35000, 35000, false]);
  assert.equal((await save({ small: { price: 40000 } })).status, 200);
  assert.equal((await boss.ok('boot')).settings.small.price, 40000, 'a later price is not undone');
});

test('delivery starts low and goes up with people and parcels', async () => {
  const set = DEFAULT_SETTINGS, d = set.delivery, one = { ...spec, people: 1, banners: 1, bannerW: 3, bannerH: 2, flags: 0, posters: 0, dancers: 0, talkers: 0, mascots: 0, shirts: false, caps: false, bandanas: false, flyerPacks: 0, state: 'Lagos' };
  const cost = (more: object) => quoteCampaign({ ...one, ...more }, set).logistics;
  assert.ok(d.lagos < 10000); assert.equal(cost({}), d.lagos); assert.equal(cost({ state: 'Oyo' }), d.other);
  assert.equal(cost({ dancers: 2 }), d.lagos + 2 * d.person);
  assert.equal(cost({ flags: 1 }), d.lagos + d.person + d.parcel);
  assert.equal(cost({ shirts: true }), d.lagos + d.parcel);
  assert.equal(cost({ dancers: 10, shirts: true }), d.lagos + 10 * d.person + 2 * d.parcel, '11 shirts are 2 parcels');
  assert.equal(quoteCart([{ product: 'shirt', qty: 10 }], 'Lagos', set).logistics, d.lagos);
  assert.equal(quoteCart([{ product: 'shirt', qty: 11 }, { product: 'flagBig', qty: 3 }], 'Lagos', set).logistics, d.lagos + 4 * d.parcel);
  const { ctx, team } = await world();
  await ctx.db.run(`insert into settings(key,value) values('settings',?) on conflict(key) do update set value=excluded.value`, [JSON.stringify({ logistics: { lagos: 25000, other: 20000 } })]);
  const { settings } = await team.ok('boot');
  assert.deepEqual(settings.delivery, d, 'an old flat price is not taken as the starting price'); assert.equal('logistics' in settings, false);
  assert.equal((await team.ok('adminSaveSettings', { settings: { delivery: { ...d, person: 1500 } } })).settings.delivery.person, 1500);
});

test('content creators: 8,000 an hour, no service fee, no shirt, and never for politics', () => {
  const base = quoteCampaign(spec, DEFAULT_SETTINGS), q = quoteCampaign({ ...spec, creators: 2 }, DEFAULT_SETTINGS);
  assert.equal(q.extras - base.extras, 2 * 8000 * 4);
  assert.deepEqual([q.fee, q.labour, q.people, q.print], [base.fee, base.labour, base.people, base.print]);
  assert.equal(q.profit - base.profit, 2 * 2000 * 4);
  assert.deepEqual(q.roles.at(-1), { role: 'create', count: 2, rate: 6000 });
  assert.match(checkCampaign({ ...spec, kind: 'political', election: 'national', date: '2027-01-10', creators: 1 }, '2026-12-27', DEFAULT_SETTINGS)!, /TikTok/);
  assert.match(checkCampaign({ ...spec, creators: 1 }, '2027-03-01', { ...DEFAULT_SETTINGS, sell: { ...DEFAULT_SETTINGS.sell, creator: false } })!, /creator/i);
  assert.equal(tiktokLink('https://www.tiktok.com/@ada.b/video/7412345678901234567?is_from_webapp=1'), 'https://www.tiktok.com/@ada.b/video/7412345678901234567');
  assert.equal(tiktokLink('vm.tiktok.com/ZMabc123/'), 'https://vm.tiktok.com/ZMabc123');
  for (const bad of ['', 'https://tiktok.com.evil.com/@a/video/7412345678901234567', 'javascript:alert(1)', 'https://www.tiktok.com/@ada', 'https://u:p@evil.com/www.tiktok.com']) assert.equal(tiktokLink(bad), null, bad);
});

test('a content creator posts after the customer says yes, is paid once the link is in, and an empty place is refunded in full', async () => {
  const { person, team } = await world();
  const partner = person(); const code = (await partner.join('08030000200')).user.ref_code;
  const boss = person(); await boss.join('08030000201', { ref: code });
  const { id } = await boss.ok('createCampaign', { spec: { ...spec, creators: 2 }, thumb: PNG });
  await team.ok('adminConfirmPayment', { id });
  const w = person(), other = person(); await w.join('08030000202'); await other.join('08030000203');
  assert.match((await w.raw('takeJob', { id, role: 'create' })).data.error, /Tick/);
  await w.ok('takeJob', { id, role: 'create', post: true });
  const slot = (await w.ok('myWork'))[0].id, link = 'https://vm.tiktok.com/ZMabc123/';
  assert.equal((await w.ok('myWork'))[0].pay, 24000);
  assert.equal((await w.raw('sharePost', { slot, link })).status, 409, 'not before checking in');
  clock = new Date('2027-03-02T09:00:00Z');
  await w.ok('checkIn', { slot });
  assert.match((await w.raw('sharePost', { slot, link })).data.error, /customer/);
  assert.equal((await other.raw('approvePost', { id })).status, 404, 'only the customer decides');
  await boss.ok('completeCampaign', { id });
  await w.ok('verify', { idType: 'passport', idNumber: 'A12345678', idPhoto: PNG, face: PNG, consent: true });
  await w.ok('saveBank', { bankName: 'GTBank', accountName: 'User 02', accountNumber: '0123456789' });
  await team.ok('adminVerify', { user: (await team.ok('adminOverview')).verifications[0].user_id, approve: true, adult: true });
  assert.match((await team.raw('adminPayWorker', { slot })).data.error, /not said yes/);
  await boss.ok('approvePost', { id });
  assert.equal((await boss.raw('approvePost', { id })).status, 409);
  assert.match((await team.raw('adminPayWorker', { slot })).data.error, /link/);
  assert.equal((await other.raw('sharePost', { slot, link })).status, 404);
  assert.equal((await w.raw('sharePost', { slot, link: 'https://example.com/video' })).status, 400);
  await w.ok('sharePost', { slot, link });
  const o = await boss.ok('order', { id });
  assert.equal(o.crew.find((c: any) => c.role === 'create' && c.post).post, 'https://vm.tiktok.com/ZMabc123');
  // Nobody took the four crew places or the second creator place.
  assert.equal(o.refund_due, 4 * 1500 * 4 * 1.2 + 8000 * 4);
  const { earnings } = await partner.ok('partner');
  assert.equal(earnings[0].amount, Math.floor((o.quote.print * 0.4 + 2000 + 2000 * 4) * 0.4));
  await team.ok('adminPayWorker', { slot });
  assert.equal((await w.raw('sharePost', { slot, link })).status, 409, 'fixed once paid');
});

test('a content creator is still paid a week later when the customer never says yes to posting', async () => {
  const { person, team } = await world();
  const boss = person(), w = person(); await boss.join('08030000211'); await w.join('08030000212');
  const { id } = await boss.ok('createCampaign', { spec: { ...spec, creators: 1 }, thumb: PNG });
  await team.ok('adminConfirmPayment', { id });
  await w.ok('takeJob', { id, role: 'create', post: true });
  const slot = (await w.ok('myWork'))[0].id;
  clock = new Date('2027-03-02T09:00:00Z');
  await w.ok('checkIn', { slot }); await boss.ok('completeCampaign', { id });
  await w.ok('verify', { idType: 'passport', idNumber: 'A12345678', idPhoto: PNG, face: PNG, consent: true });
  await w.ok('saveBank', { bankName: 'GTBank', accountName: 'User 12', accountNumber: '0123456789' });
  await team.ok('adminVerify', { user: (await team.ok('adminOverview')).verifications[0].user_id, approve: true, adult: true });
  assert.equal((await team.ok('adminOverview')).payouts[0].unposted, 1);
  assert.equal((await team.raw('adminPayWorker', { slot })).status, 409);
  clock = new Date('2027-03-10T09:00:00Z');
  assert.equal((await team.ok('adminOverview')).payouts[0].unposted, 0);
  await team.ok('adminPayWorker', { slot });
});

test('WhatsApp is a link: an old saved number never shows again, and only a WhatsApp link can replace it', async () => {
  const { ctx, team, person } = await world(), link = DEFAULT_SETTINGS.company.whatsapp;
  await ctx.db.run(`update settings set value=? where key='settings'`, [JSON.stringify({ company: { name: 'GIBISBIG', phone: '08104942902', whatsapp: '0810 494 2902' } })]);
  const boot = await person().ok('boot');
  assert.deepEqual([boot.settings.company.phone, boot.settings.company.whatsapp], ['', link]);
  assert.ok(!JSON.stringify(boot).includes('4942902'));
  const save = (whatsapp: string) => team.raw('adminSaveSettings', { settings: { company: { whatsapp } } });
  for (const bad of ['08104942902', 'https://evil.com/message/NOLHVCXCW7SGH1', 'javascript:alert(1)']) assert.equal((await save(bad)).status, 400, bad);
  assert.equal((await save('wa.me/message/ABCD1234EFGH?src=qr')).status, 200);
  assert.equal((await person().ok('boot')).settings.company.whatsapp, 'https://wa.me/message/ABCD1234EFGH');
  assert.equal((await save('')).status, 200);
  assert.equal((await person().ok('boot')).settings.company.whatsapp, '', 'empty hides the buttons');
});

test('USDC with no bank account: the amount holds for a day, a wrong link can be corrected, and refunds go back in USDC to a wallet the customer names', async () => {
  const { person, team } = await world();
  const wallet = 'So11111111111111111111111111111111111111112', mine = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
  const one = '5VERv8NMvzbJMEkV8xnrLkEaWRtSz9CosKDYjCJjBRnbJLgp8uirBgmQpjKhoR4tjF3ZpRzrFmBV6UjKdiSZkQUW', two = one.replace('5VERv8', '5VERv9');
  const rate = (nairaPerUsdc: number) => team.ok('adminSaveSettings', { pin: '48213', settings: { solana: { address: wallet, nairaPerUsdc } } });
  await rate(1500);
  const a = person(), other = person(); await a.join('08030000221'); await other.join('08030000222');
  const make = async () => (await a.ok('createShopOrder', { items: [{ product: 'shirt', qty: 3 }], address: '12 Allen Avenue', state: 'Lagos' })).id;
  const id = await make(), total = (await a.ok('order', { id })).total, at = (n: number) => Math.ceil((total * 100) / n) / 100, cents = (n: number) => Math.floor(n * 100) / 100;
  const first = (await a.ok('order', { id })).pay_quote;
  assert.deepEqual([cents(first.usdc), first.rate, first.to], [at(1500), 1500, wallet]);
  await rate(1400);
  clock = new Date(clock.getTime() + 23 * 3600_000);
  assert.deepEqual((await a.ok('order', { id })).pay_quote, first, 'a new rate does not change an amount already promised');
  clock = new Date(clock.getTime() + 2 * 3600_000);
  assert.equal(cents((await a.ok('order', { id })).pay_quote.usdc), at(1400), 'the new rate counts once the day is over');
  await a.ok('payingFrom', { id, address: mine });
  await a.ok('sentPayment', { id, method: 'solana', ref: one });
  await a.ok('sentPayment', { id, method: 'solana', ref: `https://solscan.io/tx/${two}` });
  const sent = await a.ok('order', { id });
  assert.deepEqual([cents(sent.pay_usdc), sent.pay_ref], [at(1400), two]);
  await team.ok('adminConfirmPayment', { id });
  assert.equal((await a.raw('sentPayment', { id, method: 'solana', ref: one })).status, 409, 'fixed once confirmed');

  assert.equal((await a.raw('saveRefundWallet', { id, address: mine, pin: '48213' })).status, 409, 'nothing to refund yet');
  await rate(2000);
  await team.ok('adminCancel', { id, reason: 'Printer broke' });
  assert.match((await team.raw('adminRefund', { id })).data.error, /which wallet/);
  assert.equal((await a.raw('saveRefundWallet', { id, address: 'my wallet', pin: '48213' })).status, 400);
  assert.match((await a.raw('saveRefundWallet', { id, address: wallet, pin: '48213' })).data.error, /our own/);
  assert.equal((await a.raw('saveRefundWallet', { id, address: mine, pin: '11111' })).status, 403);
  assert.equal((await other.raw('saveRefundWallet', { id, address: mine, pin: '48213' })).status, 404);
  assert.equal((await team.raw('saveRefundWallet', { id, address: mine, pin: '48213' })).status, 403, 'not even the team');
  await a.ok('saveRefundWallet', { id, address: mine, pin: '48213' });
  const back = await a.ok('order', { id });
  assert.deepEqual([usdcBack(back), back.refund_to], [Math.round(sent.pay_usdc * 100) / 100, mine], 'the amount they sent, whatever the rate is now');
  assert.equal(usdcBack({ pay_usdc: 30, refund_due: 10000, total: 40000 }), 7.5);
  await team.ok('adminRefund', { id });
  assert.equal((await a.raw('saveRefundWallet', { id, address: mine, pin: '48213' })).status, 409);

  // The team saw the money before the customer sent the link. Without a bank account it can only be USDC.
  const early = await make(); await a.ok('order', { id: early });
  await team.ok('adminConfirmPayment', { id: early });
  const e = await a.ok('order', { id: early });
  assert.deepEqual([e.pay_method, cents(e.pay_usdc)], ['solana', at(2000)]);
  await team.ok('adminSaveSettings', { pin: '48213', settings: { bank: { bankName: 'GTBank', accountName: 'GIBISBIG', accountNumber: '0123456789' } } });
  const later = await make(); await a.ok('order', { id: later });
  await team.ok('adminConfirmPayment', { id: later });
  assert.equal((await a.ok('order', { id: later })).pay_method, 'bank');
  const abroad = await make(); await a.ok('order', { id: abroad }); await a.ok('payingFrom', { id: abroad, address: mine });
  await team.ok('adminConfirmPayment', { id: abroad });
  assert.equal((await a.ok('order', { id: abroad })).pay_method, 'solana', 'they had said which wallet the USDC comes from');
});

test('USDC payments are checked on Solana, so a transaction counts for one customer only', async () => {
  const shop = 'So11111111111111111111111111111111111111112', mine = '11111111111111111111111111111112', theirs = '11111111111111111111111111111113', hot = '11111111111111111111111111111114';
  const SIG = '5VERv8NMvzbJMEkV8xnrLkEaWRtSz9CosKDYjCJjBRnbJLgp8uirBgmQpjKhoR4tjF3ZpRzrFmBV6UjKdiSZkQUW', sig = (n: number) => SIG.replace('5VERv8', `5VERv${n}`);
  const seen = new Map<string, UsdcMove | null>(); let down = false;
  const { person, team } = await world({ chain: async (s) => { if (down) throw new Error('busy'); return seen.get(s) ?? null; } });
  const sent = (n: number, from: string, usdc: number, extra: Partial<UsdcMove> = {}) => {
    seen.set(sig(n), { ok: true, at: clock.getTime(), signers: [from], moves: [{ owner: from, account: 'x', change: -usdc }, { owner: shop, account: 'y', change: usdc }], ...extra });
    return sig(n);
  };
  await team.ok('adminSaveSettings', { pin: '48213', settings: { solana: { address: shop, nairaPerUsdc: 1500 } } });
  const a = person(), b = person(); await a.join('+447700900111'); await b.join('+447700900222');
  const make = async (who: typeof a) => { const { id } = await who.ok('createShopOrder', { items: [{ product: 'shirt', qty: 3 }], address: '12 Allen Avenue', state: 'Lagos' }); return { id, usdc: (await who.ok('order', { id })).pay_quote.usdc as number }; };
  const pay = (who: typeof a, id: string, ref: string) => who.raw('sentPayment', { id, method: 'solana', ref });
  const state = async (id: string) => { const o = await team.ok('order', { id }); return [o.status, o.pay_check?.state]; };

  const one = await make(a), two = await make(b);
  assert.notEqual(one.usdc, two.usdc, 'the same bill, but each invoice has its own amount');
  assert.ok(Math.abs(one.usdc - 21.34) < 0.01 && one.usdc > 21.34);
  assert.equal((await a.raw('payingFrom', { id: one.id, address: 'hello' })).status, 400);
  assert.match((await a.raw('payingFrom', { id: one.id, address: shop })).data.error, /our own/);
  assert.equal((await b.raw('payingFrom', { id: one.id, address: mine })).status, 404);
  assert.equal((await team.raw('payingFrom', { id: one.id, address: mine })).status, 403);

  // Paid before the customer said where from: an older transaction of someone else's.
  const old = sent(1, mine, one.usdc);
  clock = new Date(clock.getTime() + 10 * 60_000);
  await a.ok('payingFrom', { id: one.id, address: mine }); await b.ok('payingFrom', { id: two.id, address: theirs });
  assert.match((await pay(a, one.id, old)).data.error, /older/);
  assert.match((await pay(a, one.id, sent(2, mine, 30, { ok: false }))).data.error, /failed/);
  assert.match((await pay(a, one.id, sent(2, mine, 30, { moves: [] }))).data.error, /did not send USDC/);
  // a pays. b sees it on Solana and tries to use it, even after naming a's wallet.
  const paid = sent(3, mine, one.usdc);
  assert.match((await pay(b, two.id, paid)).data.error, /different invoice/);
  assert.match((await pay(b, two.id, sent(4, mine, 25))).data.error, /different wallet/);
  await b.ok('payingFrom', { id: two.id, address: mine });
  assert.match((await pay(b, two.id, paid)).data.error, /different invoice/);
  await b.ok('payingFrom', { id: two.id, exchange: true });
  assert.match((await pay(b, two.id, sent(4, mine, 25))).data.error, /another customer/);
  assert.equal((await pay(a, one.id, paid)).status, 200);
  assert.deepEqual(await state(one.id), ['payment_sent', 'ok']);
  await team.ok('adminConfirmPayment', { id: one.id });
  assert.match((await pay(b, two.id, paid)).data.error, /another customer/);

  // An exchange pays from its own wallet, so the exact amount is what ties it to the invoice.
  assert.equal((await pay(b, two.id, sent(5, hot, two.usdc - 1))).status, 200);
  assert.deepEqual(await state(two.id), ['payment_sent', 'look'], 'the exchange took a fee, so a person decides');
  assert.equal((await pay(b, two.id, sent(6, hot, two.usdc))).status, 200);
  assert.deepEqual(await state(two.id), ['payment_sent', 'ok']);

  // Solana is slow or silent: the payment is kept and looked up again.
  const three = await make(a); await a.ok('payingFrom', { id: three.id, address: mine });
  assert.equal((await pay(a, three.id, sig(7))).status, 200);
  assert.deepEqual(await state(three.id), ['payment_sent', 'wait']);
  down = true; assert.equal((await a.ok('checkPayment', { id: three.id })).check.state, 'wait'); down = false;
  sent(7, mine, three.usdc); await a.ok('checkPayment', { id: three.id });
  assert.deepEqual(await state(three.id), ['payment_sent', 'ok']);

  // b pastes a's next transaction before Solana shows it. The real sender still gets it.
  const four = await make(a), five = await make(b); await a.ok('payingFrom', { id: four.id, address: mine }); await b.ok('payingFrom', { id: five.id, address: theirs });
  assert.equal((await pay(b, five.id, sig(9))).status, 200);
  sent(9, mine, four.usdc);
  assert.equal((await pay(a, four.id, sig(9))).status, 200);
  assert.deepEqual([await state(four.id), await state(five.id)], [['payment_sent', 'ok'], ['awaiting_payment', undefined]]);
  // The team can record one for a customer who paid from the wrong wallet, and sees what is odd about it.
  const late = sent(8, hot, 20);
  assert.equal((await pay(b, five.id, late)).status, 400);
  assert.equal((await pay(team, five.id, late)).status, 200);
  assert.deepEqual(await state(five.id), ['payment_sent', 'bad']);
});

test('reading a Solana transaction', async () => {
  const bal = (accountIndex: number, owner: string, amount: string, mint = USDC_MINT) => ({ accountIndex, owner, mint, uiTokenAmount: { amount, decimals: 6 } });
  const result = {
    blockTime: 1_800_000_000, transaction: { message: { accountKeys: [{ pubkey: 'Payer', signer: true }, { pubkey: 'A', signer: false }, { pubkey: 'B', signer: false }] } },
    meta: { err: null, preTokenBalances: [bal(1, 'Payer', '50000000'), bal(2, 'Other', '9', 'fake')], postTokenBalances: [bal(1, 'Payer', '28654200'), bal(2, 'Shop', '21345800'), bal(0, 'Shop', '99000000', 'fake')] },
  };
  const want = { ok: true, at: 1_800_000_000_000, moves: [{ owner: 'Payer', account: 'A', change: -21.3458 }, { owner: 'Shop', account: 'B', change: 21.3458 }], signers: ['Payer'] };
  assert.deepEqual(readMove(result), want);
  const answers = (body: unknown, status = 200) => openChain('http://rpc', async () => new Response(JSON.stringify(body), { status }));
  assert.deepEqual(await answers({ result })('sig'), want);
  assert.equal(await answers({ result: null })('sig'), null);
  await assert.rejects(answers({}, 429)('sig')); await assert.rejects(answers({ error: { message: 'no' } })('sig'));
});

test('tips go to the workers in full, and come back for empty places', async () => {
  const plain = quoteCampaign(spec, DEFAULT_SETTINGS), tipped = quoteCampaign({ ...spec, tip: 1000 }, DEFAULT_SETTINGS);
  assert.deepEqual([tipped.total - plain.total, tipped.profit, tipped.tips], [4000, plain.profit, 4000]);
  const soon = Date.parse('2027-03-02T07:00:00Z'), rush = (tip: number) => quoteCampaign({ ...spec, tip }, DEFAULT_SETTINGS, soon).total;
  assert.equal(rush(1000) - rush(0), 4000, 'no express fee on a tip');
  assert.match(checkCampaign({ ...spec, tip: 1.5 }, '2027-03-01', DEFAULT_SETTINGS)!, /tip/);

  const { person, team } = await world();
  const hirer = person(), w1 = person(), w2 = person();
  await hirer.join('08030000331'); await w1.join('08030000332'); await w2.join('08030000333');
  const { id } = await hirer.ok('createCampaign', { spec: { ...spec, tip: 1000 } });
  await team.ok('adminConfirmPayment', { id });
  const [job] = await w1.ok('jobs'), role = job.roles.find((r: any) => r.role === 'banner');
  assert.deepEqual([role.pay, role.tip], [7000, 1000]);
  for (const w of [w1, w2]) await w.ok('takeJob', { id, role: 'banner' });
  clock = new Date('2027-03-02T09:00:00Z');
  let crew = (await hirer.ok('order', { id })).crew.filter((x: any) => x.name);
  await hirer.ok('setPresent', { slot: crew[0].id, present: true });
  await hirer.ok('sendStandby', { slot: crew[1].id });
  const stand = (await hirer.ok('order', { id })).crew.find((x: any) => x.id === `${crew[1].id}s`);
  assert.deepEqual([stand.pay, stand.tip], [9000, 1000], 'a standby worker gets the tip too, and the cover fee');
  await hirer.ok('completeCampaign', { id });
  const o = await hirer.ok('order', { id });
  assert.equal(o.refund_due, 3 * (6000 * 1.2 + 1000));
  const { payouts } = await team.ok('adminOverview');
  assert.deepEqual(payouts.map((p: any) => [p.pay, p.tip]), [[7000, 1000]]);

  // The small package is one price, and the tip is added to it.
  const small = { ...spec, pack: 'small', tip: 500, start: '07:00', date: '2027-03-09' };
  const pack = await hirer.ok('createCampaign', { spec: small }), p = await hirer.ok('order', { id: pack.id });
  assert.equal(p.total, DEFAULT_SETTINGS.promo.price + 500);
  await team.ok('adminConfirmPayment', { id: pack.id });
  clock = new Date('2027-03-09T09:00:00Z');
  await hirer.ok('completeCampaign', { id: pack.id });
  assert.equal((await hirer.ok('order', { id: pack.id })).refund_due, p.total - DEFAULT_SETTINGS.cover.fee);
  const [m] = await team.ok('adminMoney');
  assert.equal(m.received, o.total + p.total);
});

test('the newer prints can be ordered at their set price', async () => {
  const items = (['vest', 'lanyard', 'feather', 'tent', 'tablecloth', 'cards', 'pens', 'notebooks', 'calendar', 'paperbags', 'keyrings', 'cups'] as const).map((product) => ({ product, qty: 1 }));
  const { person } = await world(); const a = person(); await a.join('08030000441');
  const { id } = await a.ok('createShopOrder', { items, address: '12 Allen Avenue', state: 'Lagos' });
  const { quote } = await a.ok('order', { id });
  assert.equal(quote.print, items.reduce((n, i) => n + DEFAULT_SETTINGS.prices[i.product], 0));
});

test('new sign-ups stop at the limit, and people with an account can still sign in', async () => {
  const { person, team } = await world(), code = { pin: '48213' };
  const full = 'Come back tonight.', joins = (phone: string, who = person()) => who.raw('signUp', { phone, ...code, name: 'New Person', adult: true });
  assert.equal((await team.raw('adminSaveSettings', { settings: { signups: { limit: 0 } } })).status, 400);
  assert.equal((await team.raw('adminSaveSettings', { settings: { signups: { message: ' ' } } })).status, 400);
  // The team account made a moment ago counts too, which leaves three places.
  await team.ok('adminSaveSettings', { settings: { signups: { limit: 4, hours: 6, message: full } } });
  const first = person(); await first.join('08030000501');
  clock = new Date('2027-03-01T12:00:00Z');

  // Six people press the button together for the last two places.
  const rush = await Promise.all(['511', '512', '513', '514', '515', '516'].map((n) => joins(`08030000${n}`)));
  assert.equal(rush.filter((r) => r.data.user).length, 2);
  assert.equal(rush.filter((r) => r.data.full === full).length, 4);
  let s = await team.ok('adminSignups');
  assert.deepEqual([s.recent, s.hour, s.day, s.total, s.away.count], [4, 2, 4, 4, 4]);
  assert.equal(s.opens, '2027-03-01T16:00:00.000Z', 'the oldest one has to be 6 hours old');
  assert.equal((await first.raw('adminSignups')).status, 403);

  // They hear it before filling in the form. Old accounts and the team are not affected.
  assert.deepEqual(await person().ok('signIn', { phone: '08030000520', ...code }), { newAccount: true, full });
  assert.ok((await person().ok('signIn', { phone: '08030000501', ...code })).user);
  // The setup key signs the team's other phone out, so this one takes over.
  const desk = person();
  assert.ok((await desk.ok('signUp', { phone: '08000000001', ...code, name: 'Team', adult: true, adminKey: 'team-key' })).user);

  clock = new Date('2027-03-01T16:00:01Z');
  assert.ok((await joins('08030000520')).data.user, 'places open again by themselves');
  assert.equal((await desk.ok('adminSignups')).opens, null);

  await desk.ok('adminSaveSettings', { settings: { signups: { on: false, paused: true } } });
  assert.equal((await joins('08030000521')).data.full, full);
  await desk.ok('adminSaveSettings', { settings: { signups: { paused: false } } });
  assert.ok((await joins('08030000521')).data.user);
  assert.match((await joins('08030000521')).data.error, /already has an account/);
});

test('a database that is too busy to answer says so instead of a plain error', async () => {
  const { ctx } = await world(), ask = (e: Error) => handle(new Request('http://x/api/boot', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }), { ...ctx, db: { ...ctx.db, all: async () => { throw e; } } });
  const busy = await ask(Object.assign(new Error('slow'), { code: 'QUERY_TIMEOUT' }));
  assert.equal(busy.status, 503); assert.match(((await busy.json()) as any).error, /very busy/);
  assert.equal((await ask(new Error('Max client connections reached'))).status, 503);
  assert.equal((await ask(new Error('a mistake'))).status, 500);
});

const apply = { state: 'Lagos', area: 'Ikeja', skills: ['dance', 'talk', 'nonsense'], days: ['sat'], about: 'I speak Hausa' };
test('the crew: places, waiting list, vetting, and a public list with only people who agreed', async () => {
  const { person, team } = await world(), JPG = 'data:image/jpeg;base64,/9j/4AAQ';
  assert.equal((await team.raw('adminSaveSettings', { settings: { recruit: { places: 0 } } })).status, 400);
  await team.ok('adminSaveSettings', { settings: { recruit: { places: 5, reserve: 3, showFrom: 1, training: 'Saturday\nIkeja' } } });
  const [a, b, d] = [person(), person(), person()], ids: string[] = [];
  for (const [i, p] of [a, b, d].entries()) { clock = new Date(clock.getTime() + 60_000); ids.push((await p.join(`0803000060${i}`)).user.id); }
  assert.equal((await person().raw('joinCrew', apply)).status, 401);
  assert.equal((await a.raw('joinCrew', { ...apply, skills: ['nonsense'] })).status, 400);
  assert.equal((await a.raw('joinCrew', { ...apply, show: true })).status, 400, 'being shown needs a photo');
  let { mine } = await a.ok('joinCrew', { ...apply, show: true, photo: JPG });
  assert.deepEqual([mine.place, mine.status, mine.skills], ['in', 'applied', ',talk,dance,']);
  clock = new Date(clock.getTime() + 60_000); await b.ok('joinCrew', { ...apply, photo: JPG });
  assert.equal((await b.ok('myCrew')).mine.photo, null, 'without permission no photo is kept');
  clock = new Date(clock.getTime() + 60_000);
  assert.equal((await d.ok('joinCrew', apply)).mine.place, 'waiting');
  assert.equal((await d.ok('myCrew')).mine.ahead, 1);
  assert.equal((await person().ok('drive')).crewLeft, 0);
  assert.equal((await person().ok('boot')).settings.recruit.reserve, 0, 'the reserve is not public');
  assert.equal((await team.ok('adminOverview')).settings.recruit.reserve, 3);

  const move = (user: string, to: string) => team.raw('adminMoveCrew', { user, to });
  assert.equal((await a.raw('adminMoveCrew', { user: ids[0], to: 'vetted' })).status, 403);
  assert.equal((await move(ids[0], 'vetted')).status, 409, 'nobody is vetted without an ID check');
  assert.equal((await move(ids[0], 'trained')).status, 409, 'and nobody skips a step');
  for (const p of [a, d]) await p.ok('verify', { idType: 'passport', idNumber: 'A1234567', idPhoto: PNG, face: PNG, consent: true });
  for (const user of [ids[0], ids[2]]) await team.ok('adminVerify', { user, approve: true, adult: true });
  assert.equal((await move(ids[2], 'vetted')).status, 409, 'the waiting list waits');
  assert.equal((await move(ids[0], 'vetted')).status, 200);
  assert.equal((await person().ok('crew')).open, false, 'the team has not looked at the photo yet');
  const { photo_at } = await team.ok('adminCrewPhoto', { user: ids[0] });
  assert.equal((await team.raw('adminCheckPhoto', { user: ids[0], at: 'older', ok: true })).status, 409);
  await team.ok('adminCheckPhoto', { user: ids[0], at: photo_at, ok: true });
  const list = await person().ok('crew');
  assert.deepEqual(list.rows, [{ name: 'User', state: 'Lagos', area: 'Ikeja', skills: ',talk,dance,', photo: JPG, trained: false }], 'nothing private is sent');
  assert.equal((await person().ok('crew', { skill: 'mascot' })).rows.length, 0);
  assert.equal((await person().ok('crew', { state: 'Lagos', skill: 'dance' })).rows.length, 1);

  // A new photo has to be looked at again. Changing answers keeps the stage and the place.
  await a.ok('joinCrew', { ...apply, show: true, photo: `${JPG}AA` });
  assert.equal((await person().ok('crew')).open, false);
  assert.equal((await a.ok('myCrew')).mine.status, 'vetted');

  // Turning someone down opens their place for the next in line, and coming back means the end of the line.
  assert.equal((await team.raw('adminSaveSettings', { settings: { recruit: { reserve: 4 } } })).status, 400, 'nobody loses a place they were given');
  await team.ok('adminMoveCrew', { user: ids[1], to: 'declined', note: 'Not now' });
  assert.equal((await d.ok('myCrew')).mine.place, 'in');
  assert.equal((await b.raw('joinCrew', apply)).status, 409);
  clock = new Date(clock.getTime() + 60_000);
  await team.ok('adminMoveCrew', { user: ids[1], to: 'applied' });
  assert.equal((await b.ok('myCrew')).mine.place, 'waiting');
  const { counts, rows } = await team.ok('adminCrew', { stage: 'waiting' });
  assert.deepEqual([counts.applied, counts.waiting, counts.vetted, counts.photos, rows.length], [1, 1, 1, 1, 1]);
  assert.equal((await team.ok('adminExport', { what: 'crew' })).length, 3);

  // Someone who already applied can add a job, and the team can look for people by job.
  assert.equal((await b.ok('joinCrew', { ...apply, skills: ['sax', 'talk'] })).mine.skills, ',talk,sax,');
  const count = async (skill: string) => (await team.ok('adminCrew', { stage: '', skill })).rows.length;
  assert.deepEqual([await count('sax'), await count('violin'), await count('talk'), await count('')], [1, 0, 3, 3]);

  // The online training: only for people with a place, and nobody is trained before they finish it.
  assert.equal((await b.raw('training')).status, 403, 'the waiting list waits');
  assert.equal((await team.raw('adminSaveTraining', { questions: [{ id: 'one', question: 'Q?', answers: ['a', '', 'c'], right: 0 }] })).status, 400);
  assert.equal((await team.raw('adminSaveTraining', { questions: [] })).status, 400, 'there is always something to answer');
  await team.ok('adminSaveTraining', { questions: ['one', 'two'].map((id) => ({ id, question: 'Q?', answers: ['a', 'b', 'c'], right: 2 })) });
  const { watched, questions } = await a.ok('training');
  assert.deepEqual([watched, questions.length, questions[0].done, 'right' in questions[0]], [false, 2, false, false], 'the right answer is not given away');
  assert.equal((await a.raw('answerTraining', { id: 'one', answer: 2 })).status, 409, 'the video comes first');
  assert.equal((await b.raw('watchedTraining')).status, 403);
  await a.ok('watchedTraining'); await a.ok('watchedTraining');
  assert.equal((await a.ok('training')).watched, true);
  assert.equal((await a.ok('answerTraining', { id: 'one', answer: 0 })).right, false);
  for (const id of ['one', 'one']) assert.equal((await a.ok('answerTraining', { id, answer: 2 })).right, true);
  assert.equal((await a.ok('myCrew')).mine.passed, 1);
  assert.equal((await move(ids[0], 'trained')).status, 409);
  assert.equal((await team.ok('adminCrew', { stage: 'learned' })).rows.length, 0);
  await a.ok('answerTraining', { id: 'two', answer: 2 });
  assert.equal((await team.ok('adminCrew', { stage: 'learned' })).rows.length, 1);
  assert.equal((await move(ids[0], 'trained')).status, 200);
  await a.ok('leaveCrew');
  assert.equal((await a.ok('myCrew')).mine, null);
  assert.equal((await b.ok('myCrew')).mine.place, 'in');

  // Lowering the reserve opens places for the waiting list.
  clock = new Date(clock.getTime() + 60_000);
  assert.equal((await a.ok('joinCrew', apply)).mine.place, 'waiting');
  assert.equal((await team.raw('adminSaveSettings', { settings: { recruit: { reserve: 5 } } })).status, 400);
  await team.ok('adminSaveSettings', { settings: { recruit: { reserve: 1 } } });
  assert.equal((await a.ok('myCrew')).mine.place, 'in');
  assert.equal((await person().ok('drive')).crewLeft, 1);
});

test('the first businesses: an early look, and one campaign without the cover fee only while the offer is on', async () => {
  const { person, team } = await world(), boss = person(), late = person(), JPG = 'data:image/jpeg;base64,/9j/4AAQ';
  await boss.join('08030000701'); await late.join('08030000702');
  await team.ok('adminSaveSettings', { settings: { early: { places: 1, offer: false } } });
  assert.equal((await boss.ok('joinEarly', { business: 'Mama Put', state: 'Lagos', plan: '' })).mine.place, 'in');
  clock = new Date(clock.getTime() + 60_000);
  assert.equal((await late.ok('joinEarly', { business: 'Late Shop', state: 'Kano', plan: '' })).mine.place, 'waiting');
  const w = person(), { user } = await w.join('08030000703');
  await w.ok('joinCrew', { ...apply, show: true, photo: JPG });
  await w.ok('verify', { idType: 'passport', idNumber: 'A1234567', idPhoto: PNG, face: PNG, consent: true });
  await team.ok('adminVerify', { user: user.id, approve: true, adult: true }); await team.ok('adminMoveCrew', { user: user.id, to: 'vetted' });
  await team.ok('adminCheckPhoto', { user: user.id, at: (await team.ok('adminCrewPhoto', { user: user.id })).photo_at, ok: true });
  assert.deepEqual([(await boss.ok('crew')).first, (await late.ok('crew')).open, (await person().ok('crew')).open], [true, false, false]);

  const total = async (p: typeof boss, s = spec) => { const { id } = await p.ok('createCampaign', { spec: s, thumb: PNG }); return { id, ...(await p.ok('order', { id })) }; };
  const normal = await total(boss);
  assert.equal(normal.quote.cover, 2000, 'the offer can be off');
  await boss.ok('cancelOrder', { id: normal.id });
  await team.ok('adminSaveSettings', { settings: { early: { offer: true } } });
  assert.equal((await boss.ok('myEarly')).free, true);
  const small = await total(boss, { ...spec, pack: 'small' } as CampaignSpec);
  assert.equal(small.total, DEFAULT_SETTINGS.promo.price - 2000, 'the package price of that day');
  await boss.ok('cancelOrder', { id: small.id });
  const free = await total(boss);
  assert.deepEqual([free.total, free.quote.cover, free.quote.gift], [normal.total - 2000, 0, 2000]);
  assert.equal((await total(boss)).total, normal.total, 'only the first campaign');
  assert.equal((await total(late)).total, normal.total, 'only the first businesses');

  // The customer is still covered: the standby worker gets the fee from GIBISBIG.
  await team.ok('adminConfirmPayment', { id: free.id });
  await w.ok('takeJob', { id: free.id, role: 'flag' });
  clock = new Date('2027-03-02T09:00:00Z');
  const slot = (await boss.ok('order', { id: free.id })).crew.find((x: any) => x.name).id;
  await boss.ok('sendStandby', { slot });
  const job = (await late.ok('jobs')).find((j: any) => j.id === free.id);
  assert.ok(job.roles.some((r: any) => r.role === 'flag' && r.pay === DEFAULT_SETTINGS.rates.hold * 4 + 2000));
});

test('special campaigns: priced by the hour, bookable without a crew, and with no cover fee when nobody can stand in', async () => {
  const { person, team } = await world();
  const only = { ...spec, people: 0, banners: 0, flags: 0, shirts: false, bikers: 4, limos: 1, hours: 2 };
  assert.equal(checkCampaign(only, '2027-03-01', DEFAULT_SETTINGS), null);
  assert.match(checkCampaign({ ...only, bikers: 0, limos: 0 }, '2027-03-01', DEFAULT_SETTINGS)!, /at least one person/);
  assert.match(checkCampaign({ ...only, limos: 6 }, '2027-03-01', DEFAULT_SETTINGS)!, /not valid/);
  assert.match(checkCampaign(only, '2027-03-01', { ...DEFAULT_SETTINGS, sell: { ...DEFAULT_SETTINGS.sell, limo: false } })!, /Limos with models are not available/);
  const q = quoteCampaign(only, DEFAULT_SETTINGS);
  assert.equal(q.extras, 4 * 25000 * 2 + 150000 * 2);
  assert.equal(q.cover, 0);
  assert.equal(q.logistics, 8000, 'a limo and bikes bring their own people');
  assert.equal(quoteCampaign({ ...only, culturals: 1 }, DEFAULT_SETTINGS).logistics, 8000 + 4 * 1000);
  const boss = person(); await boss.join('08030000003');
  const { id } = await boss.ok('createCampaign', { spec: only });
  await team.ok('adminConfirmPayment', { id });
  assert.equal((await boss.ok('jobs')).length, 0);
  clock = new Date('2027-03-02T12:00:00Z');
  await boss.ok('completeCampaign', { id });
  const o = await boss.ok('order', { id });
  assert.equal(o.refund_due, 0); assert.equal(o.spec.bikers, 4); assert.equal(o.spec.limos, 1);
});

test('exotic dancers: adults with a checked ID on both sides, a venue, no other crew, and only workers who chose it', async () => {
  const { person, team, ctx } = await world();
  const show = { ...spec, title: 'Club Nova', people: 0, banners: 0, flags: 0, shirts: false, exotics: 1, venue: 'club' as const, adultsOnly: true, meeting: 'Club Nova, 4 Allen Avenue' };
  const says = (x: Partial<CampaignSpec>) => checkCampaign({ ...show, ...x }, '2027-03-01', DEFAULT_SETTINGS);
  assert.equal(says({}), null);
  assert.equal(says({ djs: 1, bouncers: 2 }), null);
  for (const kind of ['political', 'charity', 'community', 'professional'] as const) assert.match(says({ kind, election: 'state' })!, /only for a business event or an adult celebration/);
  for (const x of [{ from: 'campus' as const }, { meeting: 'UNILAG campus hall' }, { title: 'Kids party' }, { meeting: 'Beside the school' }]) assert.match(says(x)!, /never booked for a campus/);
  for (const x of [{ dancers: 1 }, { creators: 1 }, { people: 3 }, { charity: 1 }, { shirts: true }]) assert.match(says(x)!, /booked on their own/);
  assert.match(says({ venue: undefined })!, /kind of venue/); assert.match(says({ venue: 'home' as any })!, /kind of venue/);
  assert.match(says({ adultsOnly: false })!, /agree to the rules/);
  assert.match(checkCampaign(show, '2027-03-01', { ...DEFAULT_SETTINGS, sell: { ...DEFAULT_SETTINGS.sell, exotic: false } })!, /not available/);

  const check = async (p: ReturnType<typeof person>, id: string) => { await p.ok('verify', { idType: 'passport', idNumber: 'A1234567', idPhoto: PNG, face: PNG, consent: true }); await team.ok('adminVerify', { user: id, approve: true, adult: true }); };
  const boss = person(), b = (await boss.join('08030000003')).user;
  assert.equal((await boss.raw('createCampaign', { spec: show })).status, 403, 'no ID, no booking');
  await boss.ok('verify', { idType: 'passport', idNumber: 'A1234567', idPhoto: PNG, face: PNG, consent: true });
  assert.equal((await boss.raw('createCampaign', { spec: show })).status, 403, 'an ID that is waiting does not count');
  assert.notEqual((await team.raw('adminVerify', { user: b.id, approve: true })).status, 200, 'the team has to look at the date of birth');
  await team.ok('adminVerify', { user: b.id, approve: true, adult: true });
  // An ID accepted before ages were recorded is sent once more.
  await ctx.db.run('update verifications set adult=0 where user_id=?', [b.id]);
  assert.equal((await boss.raw('createCampaign', { spec: show })).status, 403);
  await check(boss, b.id);
  assert.equal((await boss.raw('verify', { idType: 'passport', idNumber: 'A1234567', idPhoto: PNG, face: PNG, consent: true })).status, 409);

  const apply = { state: 'Lagos', area: 'Ikeja', days: ['fri'], about: '', show: false };
  const near = { km: 25, area: 'Ikeja', lat: 6.6, lng: 3.35 };
  const [chose, other, unchecked] = [person(), person(), person()], ids: string[] = [];
  for (const [i, p] of [chose, other, unchecked].entries()) { ids.push((await p.join(`0803000001${i}`)).user.id); await p.ok('saveAlerts', near); }
  assert.notEqual((await chose.raw('joinCrew', { ...apply, skills: ['dance', 'exotic'] })).status, 200, 'the choice needs its own tick');
  await chose.ok('joinCrew', { ...apply, skills: ['dance', 'exotic'], exotic: true }); await check(chose, ids[0]);
  await other.ok('joinCrew', { ...apply, skills: ['dance'] }); await check(other, ids[1]);
  await unchecked.ok('joinCrew', { ...apply, skills: ['exotic'], exotic: true });

  const { id } = await boss.ok('createCampaign', { spec: show });
  await team.ok('adminConfirmPayment', { id });
  assert.equal((await chose.ok('jobs'))[0].venue, 'club');
  assert.equal((await chose.ok('alerts')).length, 1);
  for (const p of [other, unchecked, person()]) assert.equal((await p.ok('jobs')).length, 0);
  for (const p of [other, unchecked]) { assert.equal((await p.ok('alerts')).length, 0); assert.equal((await p.raw('takeJob', { id, role: 'exotic', exotic: true })).status, 404); }
  assert.notEqual((await chose.raw('takeJob', { id, role: 'exotic' })).status, 200);
  assert.notEqual((await boss.raw('changePlan', { id, start: '09:00', meeting: 'The campus hall' })).status, 200);
  await chose.ok('takeJob', { id, role: 'exotic', exotic: true });
  const [w] = await chose.ok('myWork');
  assert.equal(w.pay, 25000 * 4);
  clock = new Date('2027-03-02T09:00:00Z');
  await chose.ok('checkIn', { slot: w.id });
  assert.match((await chose.raw('addPhoto', { id, photo: PNG })).data.error, /No photos/);

  // Switched off, nobody can add it to their application.
  await team.ok('adminSaveSettings', { settings: { sell: { exotic: false } } });
  assert.notEqual((await unchecked.raw('joinCrew', { ...apply, skills: ['exotic'], exotic: true })).status, 200);
});

test('the short message and contact go with the design to the printer', async () => {
  const { person } = await world(); clock = new Date('2027-02-20T10:00:00Z');
  const boss = person(); await boss.join('08030000121');
  const { id } = await boss.ok('createCampaign', { spec, design: { name: 'Mama Put', line: 'Now open', contact: `  Call 0801 234 5678${' '.repeat(5)}`, bg: '#ff6a00', ink: '#ffffff', art: {} } });
  const { design } = await boss.ok('order', { id });
  assert.deepEqual([design.name, design.line, design.contact], ['Mama Put', 'Now open', 'Call 0801 234 5678']);
});

const card = { to: 'Mum', from: 'Ada', message: 'For all the food.', how: 'theirs' };
test('a gift: hidden from workers until the person picks their day, once, without an account', async () => {
  const { person, team } = await world();
  await team.ok('adminSaveSettings', { settings: { express: { on: true, percent: 10, hours: 48 } } });
  const boss = person(), w = person(), mum = person(); await boss.join('08030000061'); await w.join('08030000062');
  const gift = { ...spec, date: '', start: '', meeting: '' };
  for (const [bad, says] of [[{ ...card, to: ' ' }, /name of the person/], [{ ...card, message: '' }, /short message/], [{ ...card, how: 'x' }, /who picks/]] as const) assert.match((await boss.raw('createCampaign', { spec: gift, gift: bad })).data.error, says);
  assert.match((await boss.raw('createCampaign', { spec: { ...gift, kind: 'political', election: 'state' }, gift: card })).data.error, /cannot be a gift/);
  assert.equal((await boss.raw('createCampaign', { spec: gift })).status, 400, 'an ordinary campaign still needs a date');
  const { id } = await boss.ok('createCampaign', { spec: gift, gift: card, thumb: PNG, design: { name: 'Mama Put Kitchen', art: { banner: PNG } } });
  const o = await boss.ok('order', { id }), key = o.gift_key;
  assert.deepEqual([o.date, o.start, o.meeting, o.design.art, o.total], [null, null, null, {}, quoteCampaign(spec, DEFAULT_SETTINGS).total], 'no express fee and no artwork');
  assert.equal((await mum.raw('gift', { key })).status, 409, 'not before it is paid');
  assert.equal((await mum.raw('gift', { key: 'nope' })).status, 404);
  assert.equal((await mum.raw('gift', {})).status, 404);
  await team.ok('adminConfirmPayment', { id });
  assert.deepEqual(await w.ok('jobs'), []);
  assert.equal((await w.raw('takeJob', { id, role: 'flag' })).status, 404);
  for (const [p, op] of [[boss, 'completeCampaign'], [team, 'adminComplete'], [boss, 'changePlan']] as const) assert.equal((await p.raw(op, { id, start: '10:00', meeting: 'Here' })).status, 409, op);
  const seen = await mum.ok('gift', { key });
  assert.deepEqual([seen.to, seen.from, seen.picked, seen.title], ['Mum', 'Ada', false, 'Mama Put Kitchen']);
  assert.ok(!/total|phone|owner|"tip"|quote/.test(JSON.stringify(seen)), 'no price or account on the card');
  assert.equal(seen.first, '2027-03-04', 'far enough away to need no express fee');
  const pick = { key, name: 'Mama Tee', line: 'Come and chop', date: '2027-03-05', start: '10:00', meeting: 'My shop', bg: '#ffc800', ink: '#241037' };
  for (const bad of [{ date: '2027-03-03' }, { date: '2030-01-01' }, { date: 'soon' }, { start: '25:00' }, { meeting: '' }, { name: '' }]) assert.equal((await mum.raw('pickGift', { ...pick, ...bad })).status, 400, JSON.stringify(bad));
  const both = await Promise.all([mum.raw('pickGift', pick), person().raw('pickGift', { ...pick, name: 'Other' })]);
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
  const [job] = await w.ok('jobs');
  assert.deepEqual([job.date, job.start, job.secret, job.gift], ['2027-03-05', '10:00', false, undefined]);
  await w.ok('takeJob', { id, role: 'flag' });
  await boss.ok('changePlan', { id, start: '11:00', meeting: 'Next door' });
  clock = new Date('2027-03-05T10:00:00Z');
  await w.ok('checkIn', { slot: (await w.ok('myWork'))[0].id });
  await w.ok('addPhoto', { id, photo: PNG });
  await boss.ok('completeCampaign', { id });
  const after = await mum.ok('gift', { key });
  assert.equal(after.done, true);
  assert.equal((await mum.raw('photo', { id: after.photos[0] })).status, 404);
  assert.equal((await mum.ok('photo', { id: after.photos[0], gift: key })).data, PNG);
});

test('a surprise gift: the team agrees it first, and workers do not see the name', async () => {
  const { person, team } = await world();
  const boss = person(), w = person(), mum = person(); await boss.join('08030000063'); await w.join('08030000064');
  const surprise = { ...card, how: 'surprise', call: '0803 123 4567' };
  assert.match((await boss.raw('createCampaign', { spec, gift: { ...surprise, call: '' } })).data.error, /phone number/);
  assert.equal((await boss.raw('createCampaign', { spec, gift: { ...surprise, call: 'abc' } })).status, 400);
  assert.equal((await boss.raw('createCampaign', { spec: { ...spec, date: '' }, gift: surprise })).status, 400);
  const { id } = await boss.ok('createCampaign', { spec, gift: surprise, thumb: PNG }), { gift_key: key } = await boss.ok('order', { id });
  assert.equal((await team.raw('adminAgreeGift', { id })).status, 409, 'not before it is paid');
  await team.ok('adminConfirmPayment', { id });
  assert.deepEqual(await w.ok('jobs'), []);
  assert.equal((await mum.raw('gift', { key })).status, 409);
  assert.equal((await mum.raw('pickGift', { key, name: 'X', date: '2027-03-09', start: '10:00', meeting: 'Here' })).status, 409);
  assert.equal((await boss.raw('adminAgreeGift', { id })).status, 403);
  await team.ok('adminAgreeGift', { id });
  assert.equal((await team.raw('adminAgreeGift', { id })).status, 409);
  const [job] = await w.ok('jobs');
  assert.deepEqual([job.title, job.thumb, job.secret], ['Surprise gift', null, true]);
  const seen = await mum.ok('gift', { key });
  assert.deepEqual([seen.picked, seen.date, seen.meeting, seen.call], [true, '2027-03-02', null, undefined]);
  const no = await boss.ok('createCampaign', { spec, gift: surprise });
  await team.ok('adminConfirmPayment', { id: no.id }); await team.ok('adminCancel', { id: no.id, reason: 'They said no' });
  const back = await boss.ok('order', { id: no.id });
  assert.equal(back.refund_due, back.total, 'all of it comes back');
  assert.equal((await mum.raw('gift', { key: back.gift_key })).status, 410);
});

test('sign-ins and try counters that have run out are deleted when someone signs in', async () => {
  const w = await world(); const a = w.person(); await a.join('08030000071');
  const left = async () => [(await w.ctx.db.all('select 1 from sessions')).length, (await w.ctx.db.all(`select 1 from throttle where key like 'ip:%'`)).length];
  assert.deepEqual(await left(), [2, 1]);
  clock = new Date(clock.getTime() + 31 * 86400_000);
  await a.ok('signIn', { phone: '08030000071', pin: '48213' });
  // Only the new sign-in, and the counter it started itself.
  assert.equal((await left())[0], 1);
  assert.equal((await w.ctx.db.all('select 1 from throttle where reset_at<=?', [clock.toISOString()])).length, 0);
});
