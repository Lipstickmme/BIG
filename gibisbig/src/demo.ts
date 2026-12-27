/** Preview build only: runs the real server code against an in-page SQLite database, with sample people and jobs. */
import initSqlJs from 'sql.js/dist/sql-asm.js';
import { dispatch, type Ctx } from '../server/app.ts';
import { SCHEMA, type Db } from '../server/db.ts';
import type { CampaignSpec } from '../shared/pricing.ts';
import { snapshot, type Design, type Place } from './scene.ts';

export const DEMO_PEOPLE = [
  { key: 'hirer', label: 'Hirer', phone: '08030000001', name: 'Sample Hirer' },
  { key: 'worker', label: 'Worker', phone: '08030000002', name: 'Sample Worker' },
  { key: 'team', label: 'Team', phone: '08030000009', name: 'Sample Team' },
];
const PIN = '20271';
let ctx: Promise<Ctx> | undefined;
const TOKEN = 'gibisbig-demo-token';
let token: string | null = null;
const io = { ip: 'demo', setCookie: (v: string | null) => { token = v; try { v ? localStorage.setItem(TOKEN, v) : localStorage.removeItem(TOKEN); } catch { /* storage is optional */ } } };

const store = async (mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest) => new Promise<any>((ok) => {
  try {
    const open = indexedDB.open('gibisbig-demo', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('db');
    open.onerror = () => ok(null);
    open.onsuccess = () => { const r = run(open.result.transaction('db', mode).objectStore('db')); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); };
  } catch { ok(null); }
});
const SAVE = 'v2';

async function open(): Promise<Ctx> {
  const SQL = await initSqlJs();
  const saved = await store('readonly', (s) => s.get(SAVE));
  const raw = new SQL.Database(saved ?? undefined);
  raw.exec(SCHEMA);
  let timer = 0;
  const changed = () => { clearTimeout(timer); timer = window.setTimeout(() => void store('readwrite', (s) => s.put(raw.export(), SAVE)), 400); };
  const run = (sql: string, args: unknown[] = []) => { raw.run(sql, args as any); return raw.getRowsModified(); };
  const db: Db = {
    async all(sql, args = []) { const st = raw.prepare(sql); try { st.bind(args as any); const out = []; while (st.step()) out.push(st.getAsObject()); return out; } finally { st.free(); } },
    async run(sql, args) { const n = run(sql, args); changed(); return n; },
    async batch(list) { raw.exec('begin'); try { for (const [sql, args] of list) run(sql, args); raw.exec('commit'); } catch (e) { raw.exec('rollback'); throw e; } changed(); },
  };
  const c: Ctx = { db, secret: 'demo-only', adminPhones: ['+2348030000009'], adminKey: 'demo', demo: true };
  if (!saved) await seed(c);
  else try { token = localStorage.getItem(TOKEN); } catch { /* start signed out */ }
  return c;
}

async function seed(c: Ctx) {
  const as = (phoneToken: { t: string | null }) => async (op: string, body: unknown) => {
    const r = await dispatch(op, body, c, { ip: 'seed', token: phoneToken.t, setCookie: (v) => { phoneToken.t = v; } });
    if (r.status !== 200) throw new Error(`${op}: ${r.data.error}`);
    return r.data;
  };
  const [hirer, worker, team] = [as({ t: null }), as({ t: null }), as({ t: null })];
  for (const [i, call] of [hirer, worker, team].entries()) await call('signUp', { phone: DEMO_PEOPLE[i].phone, name: DEMO_PEOPLE[i].name, pin: PIN, adult: true, adminKey: 'demo' });
  await team('adminSaveSettings', { settings: { bank: { bankName: 'Sample Bank', accountName: 'GIBISBIG (SAMPLE)', accountNumber: '0000000000' } } });
  await worker('saveAlerts', { km: 25, area: 'Ikeja', lat: 6.6, lng: 3.35 });
  const day = (n: number) => new Date(Date.now() + 3600_000 + n * 86400_000).toISOString().slice(0, 10);
  const base: CampaignSpec = {
    title: '', kind: 'business', people: 0, banners: 0, bannerW: 10, bannerH: 4, flags: 0, flagSize: 'big', posters: 0, posterSize: 'A2', dancers: 0, talkers: 0, mascots: 0,
    shirts: true, caps: false, bandanas: false, flyerPacks: 0, hours: 4, date: day(3), start: '09:00', area: '', state: 'Lagos', lat: 0, lng: 0, meeting: 'Meet the supervisor at the main gate.',
  };
  const jobs: [Partial<CampaignSpec>, Partial<Design>, Place][] = [
    [{ title: 'Suya Express', banners: 1, dancers: 2, flags: 2, area: 'Ikeja', lat: 6.605, lng: 3.35, date: day(3) }, { line: 'Now open in Ikeja', bg: '#ff2e7e', ink: '#ffffff' }, 'junction'],
    [{ title: 'FreshWash Laundry', posters: 4, talkers: 2, caps: true, area: 'Surulere', lat: 6.497, lng: 3.35, date: day(4), hours: 5 }, { line: 'First wash free', bg: '#00a99d', ink: '#ffffff' }, 'market'],
    [{ title: 'Campus Data Plug', flags: 6, mascots: 1, area: 'Lagos Mainland', lat: 6.516, lng: 3.388, date: day(6) }, { line: 'Student data deals', bg: '#6b3df5', ink: '#ffc800' }, 'campus'],
    [{ title: 'Builders Guild', kind: 'professional', banners: 1, bannerW: 20, bannerH: 8, flags: 4, area: 'Eti Osa', lat: 6.445, lng: 3.51, date: day(8), hours: 6 }, { line: 'Annual convention', bg: '#ffc800', ink: '#241037' }, 'rally'],
    [{ title: 'Jollof Republic', dancers: 3, posters: 3, area: 'Municipal Area Council', state: 'Abuja Federal Capital Territory', lat: 9.05, lng: 7.48, date: day(5) }, { line: 'Taste it today', bg: '#ff6a00', ink: '#ffffff' }, 'market'],
    [{ title: 'Read More Books', posters: 5, talkers: 1, area: 'Ibadan North', state: 'Oyo', lat: 7.43, lng: 3.91, date: day(7) }, { line: 'Book fair', bg: '#1769ff', ink: '#ffffff' }, 'campus'],
  ];
  for (const [spec, look, place] of jobs) {
    const s = { ...base, ...spec }, d: Design = { name: s.title, line: '', bg: '#ff6a00', ink: '#ffffff', art: {}, ...look };
    const { id } = await hirer('createCampaign', { spec: s, design: d, thumb: await snapshot(s, d, place) });
    await team('adminConfirmPayment', { id });
  }
}

const ready = () => (ctx ??= open());
export async function demoCall(op: string, body: unknown) {
  const c = await ready();
  // Same copy-by-value behaviour as a real network call.
  const r = await dispatch(op, JSON.parse(JSON.stringify(body)), c, { ...io, token });
  if (r.status !== 200) throw new Error(r.data.error);
  return JSON.parse(JSON.stringify(r.data));
}
export const demoSignIn = (phone: string) => demoCall('signIn', { phone, pin: PIN });
