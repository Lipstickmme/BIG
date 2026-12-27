import { useEffect, useState } from 'react';
import { ID_TYPES, PLACEHOLDERS, type Settings } from '../../shared/config.ts';
import { naira, ROLE_LABEL, type Role } from '../../shared/pricing.ts';
import { api } from '../api.ts';
import { Icon } from '../icons.tsx';
import { niceDate, shortState, useAction, useApp } from '../ui.tsx';
import { STATUS } from './Invoice.tsx';

const LABEL: Record<string, string> = {
  prices: 'Print prices', rates: 'Worker pay per hour', bank: 'Account customers pay into', company: 'Invoice letterhead', logistics: 'Delivery and coordination', shirt: 'Shirt', flagSmall: 'Small flag', flagBig: 'Big flag', posterA2: 'Poster A2', posterA1: 'Poster A1', posterA0: 'Poster A0',
  bannerPerSqFt: 'Banner, per square foot', bannerMinimum: 'Banner, lowest price', cap: 'Cap', bandana: 'Bandana', flyerPack: '500 flyers', mug: 'Gift mug', mascotCostume: 'Mascot costume hire', hold: 'Hold banner, flag or poster', wear: 'Wear the shirt', talk: 'Talk to customers', dance: 'Dance', mascot: 'Mascot',
  serviceFeePercent: 'Service fee, % of worker pay', printCostPercent: 'What printing costs you, % of price', referralPercent: 'Partner share, % of profit', lagos: 'Lagos', other: 'Other states', bankName: 'Bank', accountName: 'Account name', accountNumber: 'Account number', name: 'Name', address: 'Address', phone: 'Phone', email: 'Email',
};

export function Team() {
  const app = useApp(); const [act, busy] = useAction();
  const [d, setD] = useState<any>(null);
  const load = async () => setD(await api('adminOverview'));
  useEffect(() => { if (app.user?.is_admin) load().catch((e) => app.toast(e.message, true)); }, [app.user?.id]);
  if (!app.user?.is_admin) return <main className="page"><h1>Team desk</h1><p className="empty">This page is for the GIBISBIG team.</p></main>;
  if (!d) return <main className="page"><p className="empty">Opening the desk…</p></main>;
  const does = (op: string, body: object, msg: string) => act(async () => { await api(op, body); await load(); }, msg);
  const bank = (r: any) => (r.account_number ? `${r.bank_name} ${r.account_number}, ${r.account_name}` : 'No bank details yet');
  return (
    <main className="page team">
      <h1>Team desk</h1>
      <div className="nums"><div><strong>{naira(d.totals.held)}</strong>held for live orders</div><div><strong>{d.totals.live}</strong>live orders</div><div><strong>{naira(d.payouts.reduce((a: number, p: any) => a + p.pay, 0))}</strong>owed to workers</div></div>

      <h2>Payments and orders</h2>
      {!d.orders.length && <p className="empty">No open orders.</p>}
      <ul className="rows">{d.orders.map((o: any) => (
        <li key={o.id}><div><strong>GB-{o.number} · {o.title}</strong><span>{o.owner}, {o.phone}</span><span>{naira(o.total)}{o.date && ` · ${niceDate(o.date)}`}{o.state && ` · ${shortState(o.state)}`}</span><em>{o.status === 'awaiting_payment' ? 'Waiting for transfer' : o.status === 'payment_sent' ? 'Customer says they paid' : STATUS[o.status]}</em></div>
          <div className="btns"><a className="btn small ghost" href={`#invoice-${o.id}`}>Open</a>
            {['awaiting_payment', 'payment_sent'].includes(o.status) && <button className="btn small" disabled={busy} onClick={() => does('adminConfirmPayment', { id: o.id }, 'Payment confirmed. It is live.')}>Money received</button>}
            {o.status === 'funded' && o.type === 'shop' && <button className="btn small" disabled={busy} onClick={() => does('adminComplete', { id: o.id }, 'Marked as delivered.')}>Delivered</button>}
            {o.refund_due > 0 && !o.refunded_at && <button className="btn small" disabled={busy} onClick={() => does('adminRefund', { id: o.id }, 'Refund recorded.')}>Refunded {naira(o.refund_due)}</button>}</div></li>
      ))}</ul>

      <h2>ID checks</h2>
      {!d.verifications.length && <p className="empty">No one is waiting.</p>}
      {d.verifications.map((v: any) => <Check key={v.user_id} v={v} does={does} busy={busy} />)}

      <h2>Pay workers</h2>
      {!d.payouts.length && <p className="empty">No one is owed.</p>}
      <ul className="rows">{d.payouts.map((p: any) => (
        <li key={p.id}><div><strong>{p.name} · {naira(p.pay)}</strong><span>GB-{p.number} {p.title}, {ROLE_LABEL[p.role as Role]}</span><span>{bank(p)}</span>{p.verified !== 'approved' && <em>ID not verified yet</em>}</div><button className="btn small" disabled={busy || p.verified !== 'approved' || !p.account_number} onClick={() => does('adminPayWorker', { slot: p.id }, 'Marked as paid.')}>I have paid</button></li>
      ))}</ul>

      <h2>Pay partners</h2>
      {!d.referrals.length && <p className="empty">No partner is owed.</p>}
      <ul className="rows">{d.referrals.map((p: any) => (
        <li key={p.order_id}><div><strong>{p.name} · {naira(p.amount)}</strong><span>Brought GB-{p.number} {p.title} (profit {naira(p.profit)})</span><span>{bank(p)}</span></div><button className="btn small" disabled={busy || !p.account_number} onClick={() => does('adminPayReferral', { id: p.order_id }, 'Marked as paid.')}>I have paid</button></li>
      ))}</ul>

      <SettingsForm />
    </main>
  );
}

function Check({ v, does, busy }: { v: any; does: (op: string, body: object, msg: string) => void; busy: boolean }) {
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
        <div className="btns"><button className="btn small" disabled={busy} onClick={() => does('adminVerify', { user: v.user_id, approve: true }, 'Verified. The ID photo has been deleted.')}>Same person, approve</button></div>
        <label className="field" htmlFor={`n-${v.user_id}`}>Or say what is wrong<input id={`n-${v.user_id}`} value={note} onChange={(e) => setNote(e.target.value)} placeholder="The ID photo is blurry" /></label>
        <button className="btn small ghost" disabled={busy || !note.trim()} onClick={() => does('adminVerify', { user: v.user_id, approve: false, note }, 'Sent back to the worker.')}>Send back</button>
      </>}
    </section>
  );
}

function SettingsForm() {
  const app = useApp(); const [act, busy] = useAction();
  const [s, setS] = useState<any>(() => structuredClone(app.settings));
  const row = (path: string, value: string | number, put: (v: string | number) => void) => {
    const key = path.split('.').at(-1)!;
    return <label className="field" htmlFor={`set-${path}`} key={path}><span>{LABEL[key]}{PLACEHOLDERS.includes(path) && <em className="tag">confirm</em>}</span><input id={`set-${path}`} inputMode={typeof value === 'number' ? 'numeric' : undefined} value={value} onChange={(e) => put(typeof value === 'number' ? Number(e.target.value.replace(/\D/g, '')) : e.target.value)} /></label>;
  };
  const groups = Object.entries(s).filter(([, v]) => typeof v === 'object') as [string, Record<string, string | number>][];
  const singles = Object.entries(s).filter(([, v]) => typeof v === 'number') as [string, number][];
  return (
    <form className="settings" onSubmit={(e) => { e.preventDefault(); void act(async () => app.setSettings((await api('adminSaveSettings', { settings: s as Settings })).settings), 'Saved. New prices apply from the next order.'); }}>
      <h2>Prices, pay and account</h2>
      <p>Anything tagged <em className="tag">confirm</em> is a starting figure to check before launch. Orders already made keep their old prices.</p>
      {groups.map(([g, v]) => <fieldset key={g}><legend>{LABEL[g]}</legend>{Object.entries(v).map(([k, x]) => row(`${g}.${k}`, x, (n) => setS({ ...s, [g]: { ...v, [k]: n } })))}</fieldset>)}
      <fieldset><legend>Percentages</legend>{singles.map(([k, x]) => row(k, x, (n) => setS({ ...s, [k]: n })))}</fieldset>
      <button className="btn" disabled={busy}>Save changes</button>
    </form>
  );
}
