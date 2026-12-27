import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_SETTINGS } from '../shared/config.ts';
import { bannerPrice, checkCampaign, holdersFor, quoteCampaign, type CampaignSpec } from '../shared/pricing.ts';
import { handle, type Ctx } from '../server/app.ts';
import { openLibsql } from '../server/libsql.ts';

const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const spec: CampaignSpec = {
  title: 'Mama Put Kitchen', kind: 'business', people: 4, banners: 1, bannerW: 10, bannerH: 4, flags: 2, flagSize: 'small', posters: 0, posterSize: 'A2',
  dancers: 0, talkers: 0, mascots: 0, shirts: true, caps: false, bandanas: false, flyerPacks: 0, hours: 4, date: '2027-03-02', start: '09:00',
  area: 'Ikeja', state: 'Lagos', lat: 6.6, lng: 3.35, meeting: 'Under the bridge',
};
let clock = new Date('2027-03-01T10:00:00Z');

async function world() {
  clock = new Date('2027-03-01T10:00:00Z');
  const ctx: Ctx = { db: await openLibsql(':memory:'), secret: 'test-secret', adminPhones: ['+2348000000001'], adminKey: 'team-key', now: () => clock };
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
  assert.equal(q.total, q.print + q.labour + q.fee + q.logistics);
  assert.equal(q.referral, Math.floor(q.profit * 0.4));
});

test('bigger banners need more people and cost more', () => {
  assert.equal(holdersFor(6, 3), 2);
  assert.ok(holdersFor(20, 8) > holdersFor(10, 4));
  assert.ok(bannerPrice(20, 8, DEFAULT_SETTINGS) > bannerPrice(10, 4, DEFAULT_SETTINGS));
});

test('political campaigns stop 24 hours before polling day and have no mascots', () => {
  const p = { ...spec, kind: 'political' as const, election: 'national' as const };
  assert.equal(checkCampaign({ ...p, date: '2027-01-14' }, '2026-12-27'), null);
  assert.match(checkCampaign({ ...p, date: '2027-01-15' }, '2026-12-27')!, /24 hours/);
  assert.match(checkCampaign({ ...p, date: '2027-01-10', mascots: 1 }, '2026-12-27')!, /Masquerades/);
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
  await team.ok('adminVerify', { user: view.verifications[0].user_id, approve: true });
  assert.equal((await team.raw('adminMedia', { id: view.verifications[0].id_media })).status, 404, 'ID photo is deleted after the check');
  await team.ok('adminPayWorker', { slot: work.id });
  assert.equal((await team.raw('adminPayWorker', { slot: work.id })).status, 409, 'cannot be paid twice');

  const o = await boss.ok('order', { id });
  assert.equal(o.refund_due, 3 * 1500 * 4 * 1.2, 'three empty places are refunded with their fee');
  const { earnings, people } = await partner.ok('partner');
  const profit = 1500 * 4 * 0.2 + o.quote.print * 0.4;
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
  const { ctx, person: p2 } = await world(); void ctx;
  assert.equal((await p2().raw('signUp', { phone: '08000000001', pin: '48213', name: 'Fake', adult: true })).status, 403);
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
  assert.equal((await a.ok('order', { id: shop.id })).total, 34000);
});
