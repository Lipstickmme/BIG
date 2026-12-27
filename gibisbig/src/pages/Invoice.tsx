import { useEffect, useState } from 'react';
import { naira, ROLE_LABEL, type Line, type Role } from '../../shared/pricing.ts';
import { api, DEMO } from '../api.ts';
import { Icon } from '../icons.tsx';
import { copy, niceDate, shortState, useAction, useApp } from '../ui.tsx';

export const STATUS: Record<string, string> = { awaiting_payment: 'Waiting for your transfer', payment_sent: 'Checking your transfer', funded: 'Paid', completed: 'Completed', cancelled: 'Cancelled' };
const SLOT: Record<string, string> = { open: 'Place open', taken: 'Joined', checked_in: 'Present', approved: 'Worked', no_show: 'Did not come', paid: 'Worked and paid' };

export function Invoice({ id }: { id: string }) {
  const app = useApp(); const [act, busy] = useAction(); const { settings } = app;
  const [o, setO] = useState<any>(null), [error, setError] = useState('');
  const load = () => api('order', { id }).then(setO, (e) => setError(e.message));
  useEffect(() => { setError(''); if (app.user) void load(); }, [app.user?.id]);
  if (!app.user) return <main className="page"><h1>Your invoice</h1><button className="btn" onClick={() => app.signedIn(() => {})}>Sign in to see it</button></main>;
  if (!o) return <main className="page"><p className="empty">{error || 'Opening your invoice…'}</p></main>;
  const { bank, company } = settings, ready = bank.accountNumber && bank.bankName && bank.accountName;
  const ref = `GB-${o.number}`, due = ['awaiting_payment', 'payment_sent'].includes(o.status), camp = o.type === 'campaign';
  const joined = o.crew.filter((c: any) => c.name);
  const canFinish = camp && o.status === 'funded' && (app.demo || o.date <= app.today);
  const does = (op: string, body: object, done?: string) => act(async () => { await api(op, body); await load(); }, done);
  return (
    <main className="invoice-page">
      <article className="invoice">
        <header>
          <div className="logo"><Icon name="flag" size={44} />GIBISBIG</div>
          <address>{[company.address, company.phone, company.email].filter(Boolean).map((l) => <span key={l}>{l}</span>)}</address>
        </header>
        <div className="invoice-title"><h1>Invoice</h1><span className={`status ${o.status}`}>{STATUS[o.status]}</span></div>
        <dl>
          <div><dt>Invoice number</dt><dd>{ref}</dd></div><div><dt>Date</dt><dd>{niceDate(o.created_at.slice(0, 10))}</dd></div>
          <div><dt>Billed to</dt><dd>{o.owner.name}<br />{o.owner.phone}</dd></div>
          {camp ? <div><dt>Campaign</dt><dd>{o.title}<br />{niceDate(o.date)}, {o.start}, {o.hours} hours<br />{o.area}, {shortState(o.state)}</dd></div> : <div><dt>Deliver to</dt><dd>{o.spec.address}<br />{shortState(o.state)}</dd></div>}
        </dl>
        {o.thumb && <img src={o.thumb} alt="How the campaign will look" />}
        <table className="bill"><thead><tr><th>Item</th><th>Amount</th></tr></thead><tbody>
          {(o.quote.lines as Line[]).map((l) => <tr key={l.label}><td>{l.label}{['print', 'people'].includes(l.group) && <small>{l.qty} × {naira(l.unit)}</small>}</td><td>{naira(l.amount)}</td></tr>)}
          <tr className="total"><td>Total to pay</td><td>{naira(o.total)}</td></tr>
        </tbody></table>
        {due && (ready ? (
          <section className="payto">
            <h2>Pay by bank transfer</h2>
            <p className="acct">{bank.accountNumber}<button className="btn small dark" onClick={() => act(() => copy(bank.accountNumber), 'Account number copied.')}>Copy</button></p>
            <p><strong>{bank.accountName}</strong><br />{bank.bankName}</p>
            <p>Use <strong>{ref}</strong> as the transfer description so we can match it.</p>
            {DEMO && <p className="note">This is a preview. Do not send real money.</p>}
          </section>
        ) : <p className="note">Our account details are not ready yet. Please do not send money. Your invoice is saved under Me.</p>)}
        <footer>Worker pay and refunds follow the <a href="#rules">GIBISBIG rules</a>.</footer>
      </article>
      <div className="actions">
        {o.status === 'awaiting_payment' && ready && <button className="btn wide" disabled={busy} onClick={() => does('sentPayment', { id }, 'Thank you. We will confirm once the money lands.')}>I have sent the transfer</button>}
        {o.status === 'payment_sent' && <p className="note">Thank you! Your campaign goes live as soon as the team sees your transfer.</p>}
        {!DEMO && <button className="btn ghost wide" onClick={() => print()}>Print or save as PDF</button>}
        {o.status === 'awaiting_payment' && <button className="text" disabled={busy} onClick={() => does('cancelOrder', { id }, 'Invoice cancelled.')}>Cancel this invoice</button>}
      </div>
      {app.user.is_admin && o.design && <section className="crew">
        <h2>For the printer</h2>
        <p><strong>{o.design.name || 'No name given'}</strong>{o.design.line && <><br />{o.design.line}</>}</p>
        <p className="inks"><i style={{ background: o.design.bg }} />Background {o.design.bg} <i style={{ background: o.design.ink }} />Letters {o.design.ink}</p>
        <div className="compare">{Object.entries(o.design.art as Record<string, string>).map(([k, src]) => <figure key={k}><img src={src} alt={`Customer artwork for ${k}`} /><figcaption>{k === 'all' ? 'For everything' : `For ${k}`} {!DEMO && <a href={src} download={`${ref}-${k}`}>Download</a>}</figcaption></figure>)}</div>
      </section>}
      {camp && ['funded', 'completed'].includes(o.status) && <section className="crew">
        <h2>Your crew: {joined.length} of {o.crew.length} joined</h2>
        {!joined.length && <p className="empty">Your campaign is on the job map now. Names appear here as workers join.</p>}
        <ul>{joined.map((c: any) => (
          <li key={c.id}><span><strong>{c.name}</strong><small>{ROLE_LABEL[c.role as Role]}{c.verified === 'approved' && ' · verified'}</small></span><span>{SLOT[c.status]}</span>
            {canFinish && <button className="btn small ghost" disabled={busy} onClick={() => does('setPresent', { slot: c.id, present: c.status === 'taken' })}>{c.status === 'taken' ? 'Mark present' : 'Mark absent'}</button>}</li>
        ))}</ul>
        {canFinish && <button className="btn wide" disabled={busy} onClick={() => does('completeCampaign', { id }, 'Campaign finished. Your crew will be paid.')}>Finish the campaign and pay the crew</button>}
        {o.status === 'funded' && !canFinish && <p className="small">On campaign day you can mark who came, then finish here.</p>}
        {o.status === 'completed' && o.refund_due > 0 && <p className="note">{naira(o.refund_due)} for empty places {o.refunded_at ? 'has been refunded to you.' : 'will be refunded to you.'}</p>}
      </section>}
    </main>
  );
}
