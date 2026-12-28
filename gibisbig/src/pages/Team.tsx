import { useEffect, useState } from 'react';
import { ID_TYPES } from '../../shared/config.ts';
import { naira, ROLE_LABEL, usdcBack, usdcText, type Gift, type Role } from '../../shared/pricing.ts';
import { txLink } from '../../shared/solana.ts';
import { canPush, turnOnPush } from '../alerts.ts';
import { api, DEMO } from '../api.ts';
import { Icon } from '../icons.tsx';
import { Pin } from '../SignIn.tsx';
import { Chips, Dialog, Loading, niceDate, Photo, shortState, Stars, useAction, useApp } from '../ui.tsx';
import { STATUS } from './Invoice.tsx';
import { Chat } from './Support.tsx';
import { TeamCrew } from './TeamCrew.tsx';
import { settingNames, TeamSettings, toFix } from './TeamSettings.tsx';

type Tab = 'today' | 'support' | 'orders' | 'people' | 'crew' | 'money' | 'settings' | 'activity';
/** Opening an order and coming back returns to the same list. */
let lastTab: Tab = 'today';
type Does = (op: string, body: object, msg: string) => void;
const bank = (r: any) => (r.account_number ? `${r.bank_name} ${r.account_number}, ${r.account_name}` : 'No bank details yet');

export function Team() {
  const app = useApp(); const [act, busy] = useAction();
  const [d, setD] = useState<any>(null), [tab, setTab] = useState<Tab>(lastTab), [stop, setStop] = useState<any>(null), [why, setWhy] = useState(''), [failed, setFailed] = useState('');
  useEffect(() => { lastTab = tab; }, [tab]);
  const load = async () => setD(await api('adminOverview'));
  const open = () => { setFailed(''); load().catch((e) => setFailed(e.message)); };
  useEffect(() => { if (app.user?.is_admin) open(); }, [app.user?.id]);
  if (!app.user) return <main className="page center"><Icon name="shield" size={96} /><h1>Team login</h1><p>For the GIBISBIG team only.</p><button className="btn" onClick={() => app.signedIn(() => {})}>Sign in</button></main>;
  if (!app.user.is_admin) return <main className="page"><h1>Team desk</h1><p className="empty">This page is for the GIBISBIG team.</p></main>;
  if (!d) return <main className="page"><Loading text="Opening the desk…" error={failed} retry={open} /></main>;
  const does: Does = (op, body, msg) => act(async () => { await api(op, body); await load(); }, msg);
  const fixes = toFix(d.settings), owed = [...d.payouts.map((p: any) => p.pay), ...d.referrals.map((p: any) => p.amount)].reduce((a, b) => a + b, 0);
  return (
    <main className="page team">
      <h1>Team desk</h1>
      <Chips label="Team desk pages" value={tab} onChange={setTab} options={[['today', 'To do'], ['support', 'Support'], ['orders', 'Orders'], ['people', 'People'], ['crew', 'First crew'], ['money', 'Money'], ['settings', 'Prices and settings'], ['activity', 'Activity']]} />
      {tab === 'today' && <>
        {fixes.length > 0 && <section className="note"><h3>Before you open</h3><ul>{fixes.map((f) => <li key={f}>{f}</li>)}</ul><button className="btn small" onClick={() => setTab('settings')}>Open settings</button></section>}
        <div className="nums"><div><strong>{naira(d.totals.held)}</strong>in live orders</div><div><strong>{d.totals.live}</strong>live {d.totals.live === 1 ? 'order' : 'orders'}</div><div><strong>{naira(d.payouts.reduce((a: number, p: any) => a + p.pay, 0))}</strong>owed to workers</div></div>

        <SignUps open={() => setTab('settings')} />

        <h2>Payments and orders</h2>
        {!d.orders.length && <p className="empty">No open orders.</p>}
        <ul className="rows">{d.orders.map((o: any) => (
          <li key={o.id}><div><strong>GB-{o.number} · {o.title}</strong><span>{o.owner}, {o.phone}</span><span>{naira(o.total)}{o.pay_method === 'solana' && ` · ${usdcText(o.pay_usdc)} USDC on Solana`}{o.date && ` · ${niceDate(o.date)}`}{o.state && ` · ${shortState(o.state)}`}</span>{o.gift && <GiftNote o={o} />}{o.refund_due > 0 && !o.refunded_at && <span>Refund to: {o.pay_method === 'solana' ? o.refund_to ? <>{usdcBack(o).toFixed(2)} USDC on Solana to <span className="wallet">{o.refund_to}</span></> : `${usdcBack(o).toFixed(2)} USDC. Waiting for the customer to add their wallet` : bank(o)}</span>}{o.status === 'payment_sent' && o.pay_method === 'solana' && <PayCheck o={o} />}<em>{o.status === 'awaiting_payment' ? 'Waiting for payment' : o.status === 'payment_sent' ? 'Customer says they paid' : STATUS[o.status]}</em></div>
            <div className="btns"><a className="btn small ghost" href={`#invoice-${o.id}`}>Open</a>{o.pay_ref && o.status === 'payment_sent' && !DEMO && <button className="btn small ghost" disabled={busy} onClick={() => does('checkPayment', { id: o.id }, 'Checked again.')}>Check again</button>}{o.pay_ref && <a className="btn small ghost" href={txLink(o.pay_ref)} target="_blank" rel="noreferrer">See on Solscan</a>}
              {['awaiting_payment', 'payment_sent'].includes(o.status) && <button className="btn small" disabled={busy} onClick={() => does('adminConfirmPayment', { id: o.id }, o.gift ? 'Payment confirmed. The gift is ready for its next step.' : 'Payment confirmed. It is live.')}>Money received</button>}
              {o.status === 'funded' && !!o.hold && JSON.parse(o.gift).how === 'surprise' && <button className="btn small" disabled={busy} onClick={() => does('adminAgreeGift', { id: o.id }, 'Saved. Workers can see the job now.')}>They said yes</button>}
              {o.status === 'funded' && o.type === 'shop' && <button className="btn small" disabled={busy} onClick={() => does('adminComplete', { id: o.id }, 'Marked as delivered.')}>Delivered</button>}
              {o.refund_due > 0 && !o.refunded_at && <button className="btn small" disabled={busy || (o.pay_method === 'solana' && !o.refund_to)} onClick={() => does('adminRefund', { id: o.id }, 'Refund recorded.')}>Refunded {o.pay_method === 'solana' ? `${usdcBack(o).toFixed(2)} USDC` : naira(o.refund_due)}</button>}
              {!['completed', 'cancelled'].includes(o.status) && <button className="text" onClick={() => setStop(o)}>Cancel order</button>}</div></li>
        ))}</ul>

        <h2>ID checks</h2>
        {!d.verifications.length && <p className="empty">No one is waiting.</p>}
        {d.verifications.map((v: any) => <Check key={v.user_id} v={v} does={does} busy={busy} />)}

        <h2>Reviews customers let you show</h2>
        {!d.reviews.length && <p className="empty">None yet. Customers are asked for one when their campaign is finished.</p>}
        <ul className="rows">{d.reviews.map((r: any) => (
          <li key={r.order_id}>{r.photo && <span className="mini"><Photo id={r.photo} alt="First photo from this campaign" /></span>}<div><strong>GB-{r.number} · {r.title}</strong><Stars n={r.stars} /><span>{r.words || 'No words'}</span><em>{r.shown ? 'On the home page' : `From ${r.name}`}</em></div>
            <div className="btns">{!r.shown && <button className="btn small" disabled={busy} onClick={() => does('adminShowReview', { id: r.order_id, show: true }, 'It is on the home page.')}>Show on home page</button>}<button className="text" disabled={busy} onClick={() => does('adminShowReview', { id: r.order_id, show: false }, 'Kept private.')}>{r.shown ? 'Take it down' : 'Keep private'}</button></div></li>
        ))}</ul>

        <h2>Pay workers</h2>
        {owed > 0 && !d.settings.bank.accountNumber && d.settings.solana.nairaPerUsdc > 0 && <p className="note">Workers and partners are paid in naira. You owe {naira(owed)} now, about {Math.ceil(owed / d.settings.solana.nairaPerUsdc)} USDC at your rate. Sell that much USDC for naira first, then send each person a bank transfer.</p>}
        {!d.payouts.length && <p className="empty">No one is owed.</p>}
        <ul className="rows">{d.payouts.map((p: any) => (
          <li key={p.id}><div><strong>{p.name} · {naira(p.pay)}</strong><span>GB-{p.number} {p.title}, {ROLE_LABEL[p.role as Role]}</span><span>{bank(p)}</span>{p.post && <span><a href={p.post} target="_blank" rel="noreferrer">Watch their video</a></span>}{!!p.unposted && <em>{p.post_ok ? 'No video link yet' : 'Waiting for the customer to say yes to posting'}</em>}{p.verified !== 'approved' && <em>ID not verified yet</em>}</div><button className="btn small" disabled={busy || p.verified !== 'approved' || !p.account_number || !!p.unposted} onClick={() => does('adminPayWorker', { slot: p.id }, 'Marked as paid.')}>I have paid</button></li>
        ))}</ul>

        <h2>Pay partners</h2>
        {!d.referrals.length && <p className="empty">No partner is owed.</p>}
        <ul className="rows">{d.referrals.map((p: any) => (
          <li key={p.order_id}><div><strong>{p.name} · {naira(p.amount)}</strong><span>Brought GB-{p.number} {p.title} (profit {naira(p.profit)})</span><span>{bank(p)}</span></div><button className="btn small" disabled={busy || !p.account_number} onClick={() => does('adminPayReferral', { id: p.order_id }, 'Marked as paid.')}>I have paid</button></li>
        ))}</ul>
      </>}
      {tab === 'support' && <Tickets />}
      {tab === 'orders' && <Orders />}
      {tab === 'people' && <People />}
      {tab === 'crew' && <TeamCrew />}
      {tab === 'money' && <Money />}
      {tab === 'settings' && <TeamSettings start={d.settings} onSaved={(settings) => { app.setSettings(settings); setD({ ...d, settings }); }} />}
      {tab === 'activity' && <Activity />}
      {stop && <Dialog title={`Cancel GB-${stop.number}?`} onClose={() => setStop(null)}>
        <p>{stop.status === 'funded' ? `${naira(stop.total)} will be listed as a refund for you to send.` : 'If money has already arrived for it, tap Money received first, so the refund is recorded.'}</p>
        <label className="field" htmlFor="why">Reason, which the customer will see<input id="why" maxLength={200} value={why} onChange={(e) => setWhy(e.target.value)} /></label>
        <button className="btn wide" disabled={busy || !why.trim()} onClick={() => { void does('adminCancel', { id: stop.id, reason: why }, 'Order cancelled.'); setStop(null); setWhy(''); }}>Cancel this order</button>
      </Dialog>}
    </main>
  );
}

/** More waiting ID photos than this could fill the free database. README has the sum. */
const MAX_IDS = 450;
/** Live numbers for new sign-ups, so the team sees a rush coming. */
function SignUps({ open }: { open: () => void }) {
  const [s, setS] = useState<any>(null), [failed, setFailed] = useState('');
  useEffect(() => {
    const look = () => { if (document.visibilityState === 'visible') api('adminSignups').then((r) => { setS(r); setFailed(''); }, (e) => setFailed(e.message)); };
    look(); const t = setInterval(look, 30_000); document.addEventListener('visibilitychange', look);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', look); };
  }, []);
  if (!s) return <><h2>New sign-ups</h2><p className="empty">{failed || 'Counting…'}</p></>;
  const { on, limit, hours, paused } = s.signups, left = Math.max(0, limit - s.recent);
  const time = (x: string) => new Date(x).toLocaleString('en-NG', { weekday: 'short', hour: 'numeric', minute: '2-digit' });
  const says = paused ? 'Paused by the team. New people see your message.' : !on ? 'No limit is set.' : s.opens ? `Full. New people see your message. The next place opens ${time(s.opens)}.` : left <= limit / 5 ? `Nearly full: ${left} ${left === 1 ? 'place' : 'places'} left.` : `Open: ${left} places left.`;
  return <>
    <h2>New sign-ups</h2>
    <div className="nums"><div><strong>{s.recent}{on && ` of ${limit}`}</strong>in the last {hours === 1 ? 'hour' : `${hours} hours`}</div><div><strong>{s.day}</strong>in the last 24 hours</div><div><strong>{s.total}</strong>{s.total === 1 ? 'account' : 'accounts'} in all</div></div>
    <p className={paused || (on && left <= limit / 5) ? 'note' : undefined} role="status"><strong>{says}</strong>{s.away && ` People were turned away ${s.away.count} ${s.away.count === 1 ? 'time' : 'times'} since ${time(s.away.since)}.`}{failed && ` Could not refresh: ${failed}`}</p>
    {s.ids >= MAX_IDS / 2 && <p className="note"><strong>{s.ids} ID checks are waiting.</strong> Each holds a photo until you decide, and about {MAX_IDS} can fill the free database. Please clear them.</p>}
    <button className="btn small ghost" onClick={open}>Change the limit or message</button>
  </>;
}

/** Loads a list page by page and starts again when the search changes. */
export function useList(op: string, filter: Record<string, string>) {
  const app = useApp(); const [rows, setRows] = useState<any[] | null>(null), [more, setMore] = useState(false), [page, setPage] = useState(0), [again, setAgain] = useState(0), [failed, setFailed] = useState(''), [info, setInfo] = useState<any>(null);
  const key = JSON.stringify(filter);
  useEffect(() => {
    let live = true; setFailed('');
    const t = setTimeout(() => api(op, { ...filter, page: 0 }).then((r) => { if (live) { setInfo(r); setRows(r.rows); setMore(r.more); setPage(0); } }, (e) => live && setFailed(e.message)), 250);
    return () => { live = false; clearTimeout(t); };
  }, [key, again]);
  const next = () => api(op, { ...filter, page: page + 1 }).then((r) => { setRows((o) => [...(o ?? []), ...r.rows]); setMore(r.more); setPage(page + 1); }, (e) => app.toast(e.message, true));
  const reload = () => setAgain((n) => n + 1);
  return { rows, reload, info, foot: !rows || failed ? <Loading text="Loading…" error={failed} retry={reload} /> : more && <button className="btn ghost" onClick={next}>Show more</button> };
}

function Tickets() {
  const [q, setQ] = useState(''), [status, setStatus] = useState('open'), [open, setOpen] = useState(''); const [act, busy] = useAction();
  const { rows, foot, reload } = useList('adminTickets', { q, status });
  if (open) return <><button className="text" onClick={() => { setOpen(''); reload(); }}>All conversations</button><Chat id={open} /></>;
  return <>
    <div className="find">
      <label className="field" htmlFor="t-q">Search<input id="t-q" type="search" placeholder="Name, phone or topic" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <label className="field" htmlFor="t-s">Show<select id="t-s" value={status} onChange={(e) => setStatus(e.target.value)}><option value="open">Open</option><option value="closed">Closed</option><option value="">All</option></select></label>
      {canPush() && <button className="btn small ghost" disabled={busy} onClick={() => act(async () => { if (!(await turnOnPush())) throw new Error('Notifications are blocked. Allow them for this site in your browser settings.'); }, 'This phone will be told about new messages.')}>Notify this phone</button>}
    </div>
    {rows && !rows.length && <p className="empty">{status === 'open' ? 'Nobody is waiting. New messages appear here.' : 'No conversations match.'}</p>}
    <ul className="rows">{rows?.map((t) => <li key={t.id}><div><strong>{t.topic}</strong><span>{t.name}, {t.phone}</span><span>{t.last}</span><em>{t.for_team ? 'Waiting for you' : t.status === 'closed' ? 'Closed' : 'Answered'}</em></div><button className="btn small ghost" onClick={() => setOpen(t.id)}>Open</button></li>)}</ul>
    {foot}
  </>;
}

function Orders() {
  const [q, setQ] = useState(''), [status, setStatus] = useState(''), [type, setType] = useState('');
  const { rows, foot } = useList('adminOrders', { q, status, type });
  return <>
    <div className="find">
      <label className="field" htmlFor="o-q">Search<input id="o-q" type="search" placeholder="Name, phone or GB number" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <label className="field" htmlFor="o-s">Status<select id="o-s" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">Any</option>{Object.entries(TEAM_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <label className="field" htmlFor="o-t">Type<select id="o-t" value={type} onChange={(e) => setType(e.target.value)}><option value="">Any</option><option value="campaign">Campaigns</option><option value="shop">Print orders</option><option value="pass">Worker passes</option></select></label>
      <Download what="orders" />
    </div>
    {rows && !rows.length && <p className="empty">No orders match.</p>}
    <ul className="rows">{rows?.map((o) => (
      <li key={o.id}><div><strong>GB-{o.number} · {o.title}</strong><span>{o.owner}, {o.phone}</span><span>{naira(o.total)} · {o.type === 'shop' ? 'Print order' : o.type === 'pass' ? 'Worker pass' : `${o.date ? niceDate(o.date) : 'No day picked yet'}, ${o.filled} of ${o.slots} joined`}{o.state && ` · ${shortState(o.state)}`}</span>{o.gift && <GiftNote o={o} />}<em>{TEAM_STATUS[o.status]}{o.refund_due > 0 && ` · refund ${naira(o.refund_due)} ${o.refunded_at ? 'sent' : 'due'}`}</em></div><a className="btn small ghost" href={`#invoice-${o.id}`}>Open</a></li>
    ))}</ul>
    {foot}
  </>;
}
/** Who a gift is for, and what it is waiting on. */
function GiftNote({ o }: { o: any }) {
  const g: Gift = JSON.parse(o.gift), waiting = o.status === 'funded' && !!o.hold;
  return <span>Gift for {g.to}, from {g.from}.{waiting && (g.how === 'theirs' ? ' Waiting for them to open the card and pick a day.' : ` Call ${g.call} to agree the surprise. No worker sees it before that.`)}</span>;
}
const CHECKED = { ok: 'Looks right', look: 'Look closer', wait: 'Not seen yet', bad: 'Does not match' };
/** What Solana showed about a USDC payment. The team still confirms it by hand. */
function PayCheck({ o }: { o: any }) {
  const check: { state: keyof typeof CHECKED; says: string } | null = JSON.parse(o.pay_check ?? 'null'), to = JSON.parse(o.pay_quote ?? 'null')?.to ?? 'your wallet';
  return <>
    {check && <span><strong>{CHECKED[check.state]}:</strong> {check.says}</span>}
    <span>{o.pay_from === 'exchange' ? 'They said they pay from an exchange app.' : o.pay_from ? <>They said they pay from <span className="wallet">{o.pay_from}</span></> : 'They did not say where they pay from.'}</span>
    {check?.state !== 'ok' && <span>Open Solscan before you confirm. It must say Success, be from {niceDate(o.created_at.slice(0, 10))} or later, and show {usdcText(o.pay_usdc)} USDC going to <span className="wallet">{to}</span></span>}
  </>;
}

const TEAM_STATUS: Record<string, string> = { ...STATUS, awaiting_payment: 'Waiting for payment', payment_sent: 'Customer says they paid' };

function People() {
  const app = useApp(); const [act, busy] = useAction();
  const [q, setQ] = useState(''), [kind, setKind] = useState(''), [ask, setAsk] = useState<{ p: any; does: string; title: string; text: string } | null>(null), [pin, setPin] = useState(''), [fresh, setFresh] = useState<{ name: string; pin: string } | null>(null);
  const { rows, foot, reload } = useList('adminPeople', { q, kind });
  const go = () => act(async () => {
    const { p, does } = ask!; const r = await api('adminPerson', { user: p.id, does, pin });
    setAsk(null); setPin(''); if (r.pin) setFresh({ name: p.name, pin: r.pin }); reload();
  }, ask?.does === 'reset' ? undefined : 'Done.');
  const needsPin = !DEMO && ask && (['team', 'unteam'].includes(ask.does) || (ask.does === 'reset' && ask.p.is_admin));
  return <>
    <div className="find">
      <label className="field" htmlFor="p-q">Search<input id="p-q" type="search" placeholder="Name or phone" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <label className="field" htmlFor="p-k">Show<select id="p-k" value={kind} onChange={(e) => setKind(e.target.value)}><option value="">Everyone</option><option value="workers">Workers</option><option value="verified">Verified</option><option value="hirers">Hirers</option><option value="team">Team</option><option value="blocked">Paused</option></select></label>
      <Download what="people" />
    </div>
    {rows && !rows.length && <p className="empty">Nobody matches.</p>}
    <ul className="rows">{rows?.map((p) => (
      <li key={p.id}><div><strong>{p.name}</strong><span>{p.phone} · joined {niceDate(p.created_at.slice(0, 10))}</span><span>{p.orders} {p.orders === 1 ? 'order' : 'orders'} · {p.worked} {p.worked === 1 ? 'job' : 'jobs'} worked{p.missed > 0 && ` · ${p.missed} missed`}{p.brought > 0 && ` · brought ${p.brought}`}</span><span>{bank(p)}</span>{(p.is_admin || p.blocked || p.verified) ? <em>{[p.is_admin && 'Team', p.blocked && 'Paused', p.verified === 'approved' ? 'ID verified' : p.verified === 'pending' ? 'ID waiting' : p.verified && 'ID sent back'].filter(Boolean).join(' · ')}</em> : null}</div>
        {p.id !== app.user!.id && <div className="btns">
          <button className="btn small ghost" onClick={() => setAsk({ p, does: 'reset', title: `New code for ${p.name}?`, text: 'Their old code stops working and they are signed out. Make sure you are really talking to them: call the number on the account.' })}>New code</button>
          {p.blocked ? <button className="btn small ghost" onClick={() => setAsk({ p, does: 'unblock', title: `Let ${p.name} back in?`, text: 'They can sign in again.' })}>Unpause</button> : !p.is_admin && <button className="btn small ghost" onClick={() => setAsk({ p, does: 'block', title: `Pause ${p.name}?`, text: 'They are signed out and cannot sign in until you unpause them. Pay and refunds they are owed stay on your list.' })}>Pause</button>}
          <button className="text" onClick={() => setAsk(p.is_admin ? { p, does: 'unteam', title: `Take ${p.name} off the team?`, text: 'They lose access to this desk.' } : { p, does: 'team', title: `Add ${p.name} to the team?`, text: 'They will be able to see every order, confirm payments, view IDs and change prices.' })}>{p.is_admin ? 'Remove from team' : 'Add to team'}</button>
        </div>}</li>
    ))}</ul>
    {foot}
    {ask && <Dialog title={ask.title} onClose={() => { setAsk(null); setPin(''); }}><form onSubmit={(e) => { e.preventDefault(); void go(); }}><p>{ask.text}</p>{needsPin && <Pin id="ask-pin" label="Your own 5 digit code" value={pin} onChange={setPin} />}<button className="btn wide" disabled={busy}>Yes, go ahead</button></form></Dialog>}
    {fresh && <Dialog title={`${fresh.name}’s new code`} onClose={() => setFresh(null)}><p className="acct">{fresh.pin}</p><p>Read it to them now. It is not shown again. They can change it under Me.</p></Dialog>}
  </>;
}

function Money() {
  const [m, setM] = useState<any[] | null>(null), [failed, setFailed] = useState('');
  const load = () => { setFailed(''); api('adminMoney').then(setM, (e) => setFailed(e.message)); };
  useEffect(load, []);
  if (!m) return <Loading text="Adding it up…" error={failed} retry={load} />;
  const name = (x: string) => new Date(`${x}-15T12:00:00`).toLocaleDateString('en-NG', { month: 'short', year: 'numeric' });
  return <>
    <p>Money received is counted when you confirm it. Profit is counted when a campaign or order is finished, using the print cost you set.</p>
    {!m.length ? <p className="empty">Nothing yet. Your first confirmed payment appears here.</p> : <div className="wide-table"><table className="bill"><thead><tr>{['Month', 'Orders paid', 'Received', 'Paid to workers', 'Refunded', 'Profit', 'Partner share', 'You keep'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{m.map((r) => <tr key={r.month}><td>{name(r.month)}</td><td>{r.orders}</td>{[r.received, r.workers, r.refunds, r.profit, r.partner, r.kept].map((n, i) => <td key={i}>{naira(n)}</td>)}</tr>)}</tbody></table></div>}
    <h2>Download for your spreadsheet</h2>
    <div className="btns"><Download what="orders" /><Download what="payouts" /><Download what="people" /></div>
  </>;
}

const SHEET = { orders: 'All orders', payouts: 'Workers to pay', people: 'People', crew: 'First workers', early: 'Early businesses' };
export function Download({ what }: { what: keyof typeof SHEET }) {
  const [act, busy] = useAction();
  const save = () => act(async () => {
    const rows: Record<string, unknown>[] = await api('adminExport', { what });
    if (!rows.length) throw new Error('There is nothing to download yet.');
    // A leading = + - or @ would run as a formula in a spreadsheet, so those are kept as text.
    const cell = (v: unknown) => { const t = v == null ? '' : String(v); return `"${(/^[=+\-@\t\r]/.test(t) && !/^\+\d+$/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"`; };
    const csv = [Object.keys(rows[0]).join(','), ...rows.map((r) => Object.values(r).map(cell).join(','))].join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([`\ufeff${csv}`], { type: 'text/csv' })); a.download = `gibisbig-${what}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  });
  return DEMO ? null : <button className="btn small ghost" disabled={busy} onClick={save}>Download: {SHEET[what]}</button>;
}

const DID: Record<string, string> = {
  complete: 'finished', 'gift-agreed': 'agreed the surprise for', 'change-plan': 'changed the time or meeting point of', cancel: 'cancelled', 'confirm-payment': 'confirmed the money for', refund: 'recorded the refund for', 'pay-referral': 'paid the partner for', 'pay-worker': 'paid', verify: 'approved the ID of', reject: 'sent back the ID of', 'view-photo': 'opened an ID or face photo', 'view-id-number': 'opened the ID number of',
  settings: 'changed settings:', export: 'downloaded', 'reset-code': 'gave a new code to', 'recover-account': 'used the setup key to recover', block: 'paused', unblock: 'unpaused', 'add-to-team': 'added to the team:', 'remove-from-team': 'removed from the team:', 'show-review': 'put on the home page:', 'hide-review': 'kept private the review of', 'delete-photo': 'deleted a photo from',
  training: 'changed the training questions', 'crew-applied': 'moved back to applied:', 'crew-vetted': 'marked as vetted:', 'crew-trained': 'marked as trained:', 'crew-declined': 'turned down the application of', 'crew-photo': 'accepted the crew photo of', 'crew-no-photo': 'refused the crew photo of',
};
function Activity() {
  const { rows, foot } = useList('adminActivity', {});
  return <><p>Every step the team takes, newest first.</p>
    {rows && !rows.length && <p className="empty">Nothing yet.</p>}
    <ul className="rows plain">{rows?.map((r) => <li key={r.id}><div><strong>{r.who} {DID[r.action] ?? r.action} {r.action === 'settings' ? settingNames(r.what) : r.what}</strong><span>{new Date(r.at).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' })}</span></div></li>)}</ul>{foot}</>;
}

function Check({ v, does, busy }: { v: any; does: Does; busy: boolean }) {
  const [act] = useAction();
  const [pics, setPics] = useState<{ id: string; face: string; number: string } | null>(null), [note, setNote] = useState('');
  const show = () => act(async () => {
    const [id, face, n] = await Promise.all([api('adminMedia', { id: v.id_media }), api('adminMedia', { id: v.face_media }), api('adminIdNumber', { user: v.user_id })]);
    setPics({ id: id.data, face: face.data, number: n.number });
  });
  return (
    <section className="card check-card"><h3>{v.name}</h3><p>{v.phone} · {ID_TYPES[v.id_type as keyof typeof ID_TYPES]} ending {v.id_last4}</p>
      {!pics ? <button className="btn small ghost" onClick={show}><Icon name="shield" size={22} />Show ID and face</button> : <>
        <div className="compare"><figure><img src={pics.id} alt="ID" /><figcaption>ID: {pics.number}</figcaption></figure><figure><img src={pics.face} alt="Face" /><figcaption>Face photo</figcaption></figure></div>
        <p>Read the date of birth on the ID before you approve. Anyone under 18 must be sent back.</p>
        <div className="btns"><button className="btn small" disabled={busy} onClick={() => does('adminVerify', { user: v.user_id, approve: true, adult: true }, 'Verified. The ID photo has been deleted.')}>Same person, and 18 or older: approve</button></div>
        <label className="field" htmlFor={`n-${v.user_id}`}>Or say what is wrong<input id={`n-${v.user_id}`} value={note} onChange={(e) => setNote(e.target.value)} placeholder="The ID photo is blurry" /></label>
        <button className="btn small ghost" disabled={busy || !note.trim()} onClick={() => does('adminVerify', { user: v.user_id, approve: false, note }, 'Sent back to the worker.')}>Send back</button>
      </>}
    </section>
  );
}
