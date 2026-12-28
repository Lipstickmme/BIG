import qrcode from 'qrcode-generator';
import { useEffect, useMemo, useState } from 'react';
import { payLink, txLink } from '../../shared/solana.ts';
import { isOver, naira, ROLE_LABEL, RUSH_HOURS, rushLabel, usdcBack, usdcText, type Gift, type Line, type Role, type UsdcQuote } from '../../shared/pricing.ts';
import { api, DEMO } from '../api.ts';
import { EmailCard } from '../Emails.tsx';
import { GiftCard } from '../GiftCard.tsx';
import { giftLink, giftOnWhatsApp } from '../gifts.ts';
import { Icon, Logo } from '../icons.tsx';
import { Pin } from '../SignIn.tsx';
import { NewTicket } from './Support.tsx';
import { bookAgain, Chips, copy, niceDate, Photo, shortState, Stars, useAction, useApp, WhatsApp } from '../ui.tsx';

export const STATUS: Record<string, string> = { awaiting_payment: 'Waiting for your payment', payment_sent: 'Checking your payment', funded: 'Paid', completed: 'Completed', cancelled: 'Cancelled' };
const SLOT: Record<string, string> = { open: 'Place open', taken: 'Joined', checked_in: 'Present', approved: 'Worked', no_show: 'Did not come', paid: 'Worked and paid' };

export function Invoice({ id }: { id: string }) {
  const app = useApp(); const [act, busy] = useAction(); const { settings } = app;
  const [o, setO] = useState<any>(null), [error, setError] = useState('');
  const [way, setWay] = useState<'bank' | 'solana' | ''>(''), [from, setFrom] = useState(false), [tx, setTx] = useState(''), [looks, setLooks] = useState(0), [ask, setAsk] = useState(false);
  const load = () => api('order', { id }).then(setO, (e) => setError(e.message));
  useEffect(() => { setError(''); if (app.user) void load(); }, [app.user?.id]);
  // Shows the new amount as soon as the old one runs out.
  useEffect(() => {
    if (o?.status !== 'awaiting_payment' || !o.pay_quote) return;
    const t = setTimeout(() => void load(), Math.max(5000, Date.parse(o.pay_quote.until) - Date.now() + 2000));
    return () => clearTimeout(t);
  }, [o]);
  // Solana can take a minute to show a payment, so look again a few times while the page is open.
  useEffect(() => {
    if (o?.status !== 'payment_sent' || o.pay_check?.state !== 'wait' || looks > 4) return;
    const t = setTimeout(() => { setLooks(looks + 1); void api('checkPayment', { id }).then(load, () => {}); }, 15_000);
    return () => clearTimeout(t);
  }, [o, looks]);
  if (!app.user) return <main className="page"><h1>Your invoice</h1><button className="btn" onClick={() => app.signedIn(() => {})}>Sign in to see it</button></main>;
  if (!o) return <main className="page"><p className="empty">{error || 'Opening your invoice…'}</p></main>;
  const { bank, company } = settings, quote: UsdcQuote | null = o.pay_quote, bankReady = !!(bank.accountNumber && bank.bankName && bank.accountName);
  // People in Nigeria pay by bank transfer and people abroad in USDC. The phone number is the first guess, and a tap corrects it.
  const ready = bankReady || !!quote, guess = o.pay_from || !o.owner.phone.startsWith('+234') ? 'solana' : 'bank', method = quote && (!bankReady || (way || guess) === 'solana') ? 'solana' : 'bank';
  const named = method === 'solana' && !!o.pay_from && !from;
  const ref = `GB-${o.number}`, due = ['awaiting_payment', 'payment_sent'].includes(o.status), camp = o.type === 'campaign';
  const joined = o.crew.filter((c: any) => c.name), places = o.crew.filter((c: any) => !c.covered);
  const looking = o.crew.filter((c: any) => c.status === 'open' && o.crew.some((x: any) => c.id === `${x.id}s`)).length;
  const canFinish = camp && o.status === 'funded' && !o.hold && (app.demo || o.date <= app.today);
  const does = (op: string, body: object, done?: string) => act(async () => { await api(op, body); await load(); }, done);
  return (
    <main className="invoice-page">
      <article className="invoice">
        <header>
          <div className="logo"><Logo size={42} />GIBISBIG</div>
          <address>{[company.name !== 'GIBISBIG' && company.name, company.address, company.phone, company.email].filter((l): l is string => !!l).map((l) => <span key={l}>{l}</span>)}</address>
        </header>
        <div className="invoice-title"><h1>Invoice</h1><span className={`status ${o.status}`}>{STATUS[o.status]}</span></div>
        <dl>
          <div><dt>Invoice number</dt><dd>{ref}</dd></div><div><dt>Date</dt><dd>{niceDate(o.created_at.slice(0, 10))}</dd></div>
          <div><dt>Billed to</dt><dd>{o.owner.name}<br />{o.owner.phone}</dd></div>
          {camp ? <div><dt>Campaign</dt><dd>{o.title}<br />{o.date ? `${niceDate(o.date)}, ${o.start}` : `${o.gift.to} picks the day`}, {o.hours} hours<br />{o.area}, {shortState(o.state)}</dd></div> : o.type === 'pass' ? <div><dt>For</dt><dd>{o.title}, {o.spec.days} days</dd></div> : <div><dt>Deliver to</dt><dd>{o.spec.address}<br />{shortState(o.state)}</dd></div>}
        </dl>
        {o.thumb && <img src={o.thumb} alt="How the campaign will look" />}
        <table className="bill"><thead><tr><th>Item</th><th>Amount</th></tr></thead><tbody>
          {(o.quote.lines as Line[]).map((l) => <tr key={l.label}><td>{l.label}{['print', 'extra', 'people', 'tip'].includes(l.group) && <small>{l.qty} × {naira(l.unit)}</small>}</td><td>{naira(l.amount)}</td></tr>)}
          <tr className="total"><td>{due ? 'Total to pay' : ['funded', 'completed'].includes(o.status) ? 'Total paid' : 'Total'}</td><td>{naira(o.total)}</td></tr>
        </tbody></table>
        {o.status === 'cancelled' && o.cancel_reason && <p className="note">This order was cancelled: {o.cancel_reason}{o.refund_due > 0 && ` ${naira(o.refund_due)} ${o.refunded_at ? 'has been refunded to you.' : 'will be refunded to you.'}`}</p>}
        {o.pay_ref && <p>{o.status === 'payment_sent' ? 'You sent' : 'Paid with'} {usd(o.pay_usdc)} USDC on Solana. <a href={txLink(o.pay_ref)} target="_blank" rel="noreferrer">See the transaction</a></p>}
        {o.status === 'awaiting_payment' && bankReady && quote && <div className="where"><h2>Where are you paying from?</h2><Chips label="Where are you paying from?" value={method} onChange={setWay} options={[['bank', 'Nigeria, bank transfer'], ['solana', 'Outside Nigeria, USDC']]} /></div>}
        {due && !(o.status === 'payment_sent' && o.pay_method === 'solana') && (ready ? method === 'solana' ? named ? <PaySolana quote={quote!} memo={ref} from={o.pay_from} onChange={() => setFrom(true)} /> : o.owner_id === app.user.id ? <PayFrom o={o} onSaved={async () => { await load(); setFrom(false); }} /> : <p className="note">The customer has not said which wallet they pay from yet.</p> : (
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
        {o.status === 'awaiting_payment' && (named || (method === 'solana' && app.user.is_admin)) && <Proof tx={tx} setTx={setTx} />}
        {o.status === 'awaiting_payment' && ready && (method === 'bank' || named || app.user.is_admin) && <button className="btn wide" disabled={busy || (method === 'solana' && !tx.trim())} onClick={() => does('sentPayment', { id, method, ref: tx }, 'Thank you. We will confirm once the money lands.')}>{method === 'solana' ? 'I have sent the USDC' : 'I have sent the transfer'}</button>}
        {o.status === 'payment_sent' && <p className="note">Thank you! Your {o.gift ? 'gift is ready' : camp ? 'campaign goes live' : o.type === 'pass' ? 'pass starts' : 'order starts'} as soon as the team {o.pay_check?.state === 'ok' ? 'confirms your payment' : 'sees your payment'}.</p>}
        {o.status === 'payment_sent' && o.pay_check && <p className={o.pay_check.state === 'ok' ? 'small' : 'note'}>{o.pay_check.says}</p>}
        {o.status === 'payment_sent' && o.pay_method === 'solana' && o.owner_id === app.user.id && <details><summary>Sent us the wrong link?</summary><Proof tx={tx} setTx={setTx} /><button className="btn small" disabled={busy || !tx.trim()} onClick={() => does('sentPayment', { id, method: 'solana', ref: tx }, 'Thank you. We will check this one instead.')}>Use this link instead</button></details>}
        {o.pay_method === 'solana' && o.refund_due > 0 && !o.refunded_at && o.owner_id === app.user.id && <RefundWallet o={o} onSaved={load} />}
        {camp && o.status === 'completed' && o.owner_id === app.user.id && <button className="btn wide" onClick={() => app.go(bookAgain(o))}>Book this again</button>}
        {!DEMO && <button className="btn ghost wide" onClick={() => print()}>Print or save as PDF</button>}
        {o.status === 'awaiting_payment' && <button className="text" disabled={busy} onClick={() => does('cancelOrder', { id }, 'Invoice cancelled.')}>Cancel this invoice</button>}
        {o.owner_id === app.user.id && <div className="btns"><WhatsApp className="btn small ghost">WhatsApp us about {ref}</WhatsApp><button className="text" onClick={() => setAsk(true)}>Write to us here</button></div>}
      </div>
      {o.gift && <GiftPart o={o} busy={busy} agreed={() => does('adminAgreeGift', { id }, 'Saved. Workers can see the job now.')} />}
      {camp && o.date && (due || o.status === 'funded') && !isOver(o, Date.now()) && <Plan key={`${o.start}${o.meeting}`} o={o} onSaved={load} />}
      {o.owner_id === app.user.id && due && !app.user.email && <div className="actions"><EmailCard /></div>}
      {ask && <NewTicket order={id} about={`${ref}, ${o.title}`} onClose={() => setAsk(false)} />}
      {app.user.is_admin && o.design && <section className="crew">
        <h2>For the printer</h2>
        <p><strong>{o.design.name || 'No name given'}</strong>{o.design.line && <><br />{o.design.line}</>}{o.design.contact && <><br />{o.design.contact}</>}</p>
        <p className="inks"><i style={{ background: o.design.bg }} />Background {o.design.bg} <i style={{ background: o.design.ink }} />Letters {o.design.ink}</p>
        <div className="compare">{Object.entries(o.design.art as Record<string, string>).map(([k, src]) => <figure key={k}><img src={src} alt={`Customer artwork for ${k}`} /><figcaption>{k === 'all' ? 'For everything' : `For ${k}`} {!DEMO && <a href={src} download={`${ref}-${k}`}>Download</a>}</figcaption></figure>)}</div>
      </section>}
      {camp && ['funded', 'completed'].includes(o.status) && o.crew.some((c: any) => c.role === 'create') && <Videos o={o} busy={busy} approve={() => does('approvePost', { id }, 'Thank you. We have told your content creator.')} />}
      {camp && !o.hold && !o.spec.exotics && (o.crew.length > 0 || o.photos.length > 0) && ['funded', 'completed'].includes(o.status) && <section className="crew">
        <h2>Photos from the street</h2>
        {!o.photos.length && <p className="empty">{o.status === 'completed' ? 'No photos were sent for this campaign.' : 'On the day, your crew sends photos here as they work.'}</p>}
        <ul className="shots">{o.photos.map((p: any) => <li key={p.id}><Photo id={p.id} alt="Your crew at work" /><small>{new Date(p.created_at).toLocaleString('en-NG', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}{p.km != null && (p.km <= 15 ? `, in or near ${o.area}` : `, about ${p.km} km from ${o.area}`)}</small>
          {app.user!.is_admin && <button className="text" disabled={busy} onClick={() => does('deletePhoto', { id: p.id }, 'Photo deleted.')}>Delete</button>}</li>)}</ul>
      </section>}
      {o.status === 'completed' && o.type !== 'pass' && (o.owner_id === app.user.id ? <Review id={id} old={o.review} photos={o.photos.length > 0} onSaved={load} /> : o.review && <section className="crew"><h2>Their review</h2><Stars n={o.review.stars} /><p>{o.review.words}</p></section>)}
      {camp && !o.hold && ['funded', 'completed'].includes(o.status) && <section className="crew">
        <h2>{places.length ? <>Your crew: {places.filter((c: any) => c.name).length} of {places.length} joined</> : 'Your performers'}</h2>
        {!places.length && <p>{o.status === 'completed' ? 'This campaign is finished.' : 'Our team books your performers and contacts you before the day.'}</p>}
        {!!places.length && !joined.length && <p className="empty">Your campaign is on the job map now. Names appear here as workers join.</p>}
        <ul>{joined.map((c: any) => (
          <li key={c.id}><span><strong>{c.name}</strong><small>{ROLE_LABEL[c.role as Role]}{c.phone && ` · ${c.phone}`}{c.verified === 'approved' && ' · verified'}</small></span><span>{c.covered ? 'Did not come, place offered' : SLOT[c.status]}</span>
            {canFinish && <button className="btn small ghost" disabled={busy} onClick={() => does('setPresent', { slot: c.id, present: c.status !== 'checked_in' })}>{c.covered ? 'They came after all' : c.status === 'taken' ? 'Mark present' : 'Mark absent'}</button>}
            {canFinish && c.status === 'taken' && (o.quote.cover > 0 || o.quote.gift > 0) && <button className="text" disabled={busy} onClick={() => does('sendStandby', { slot: c.id }, 'We are telling workers nearby that this place is free.')}>Did not come, find a standby</button>}</li>
        ))}</ul>
        {looking > 0 && o.status === 'funded' && <p className="note">Looking for {looking === 1 ? 'a standby worker' : `${looking} standby workers`} nearby. If nobody comes, that pay is refunded to you when you finish.</p>}
        {canFinish && <button className="btn wide" disabled={busy} onClick={() => does('completeCampaign', { id }, 'Campaign finished. Thank you.')}>{places.length ? 'Finish the campaign and pay the crew' : 'Finish the campaign'}</button>}
        {o.status === 'funded' && !canFinish && <p className="small">On campaign day you can mark who came, then finish here.</p>}
        {o.status === 'completed' && o.refund_due > 0 && <p className="note">{naira(o.refund_due)} for empty places {o.refunded_at ? 'has been refunded to you.' : 'will be refunded to you.'}</p>}
      </section>}
    </main>
  );
}

/** The card and where the gift has got to. The team sees it too, with the number to call before a surprise. */
function GiftPart({ o, busy, agreed }: { o: any; busy: boolean; agreed: () => void }) {
  const { user } = useApp(), [act] = useAction(), g: Gift = o.gift, mine = o.owner_id === user!.id, theirs = g.how === 'theirs';
  if (o.status === 'cancelled') return null;
  const paid = ['funded', 'completed'].includes(o.status), ready = paid && (theirs || !o.hold);
  return (
    <section className="crew">
      <h2>Your gift for {g.to}</h2>
      {!paid && <p>Your card is below. You can send it once we confirm your payment.</p>}
      {paid && theirs && (o.date ? o.status === 'funded' && <p>{g.to} picked <strong>{niceDate(o.date)} at {o.start}</strong>.</p> : <p>Send the card now. {g.to} opens it and picks the day, the spot and the words. We tell you when they have.</p>)}
      {paid && !theirs && (o.hold ? <p>We are calling to agree the surprise. No worker sees the job before that. If they say no, you get all your money back.</p> : o.status === 'funded' && <p>They said yes, so the surprise is on. Send the card on the day, not before.</p>)}
      {o.status === 'completed' && <p>Send the card again, so {g.to} can see the photos too.</p>}
      {user!.is_admin && !theirs && o.status === 'funded' && !!o.hold && <div className="note"><p><strong>Team: call {g.call}.</strong> Ask if {niceDate(o.date)} at {o.start} is welcome at: {o.meeting}. If they say no, cancel the order from the Team desk and it is refunded.</p><button className="btn small" disabled={busy} onClick={agreed}>They said yes</button></div>}
      <GiftCard {...g} thumb={o.thumb} title={o.title} />
      {ready && mine && <div className="btns">
        {!DEMO && <a className="btn" href={giftOnWhatsApp(g, o.title, o.gift_key)} target="_blank" rel="noreferrer"><Icon name="whatsapp" size={26} />Send on WhatsApp</a>}
        {!DEMO && <button className="btn ghost" onClick={() => act(() => copy(giftLink(o.gift_key)), 'Link copied.')}>Copy the link</button>}
        <a className="btn ghost" href={`#gift-${o.gift_key}`}>See what they see</a></div>}
      {ready && mine && theirs && !o.date && <p className="small">Anyone with the link can pick the day, so send it only to {g.to}.</p>}
    </section>
  );
}

/** The content creator's video: the customer says when it may go up, then sees the link here. */
function Videos({ o, busy, approve }: { o: any; busy: boolean; approve: () => void }) {
  const [ok, setOk] = useState(false), posts = o.crew.filter((c: any) => c.role === 'create' && c.post);
  return (
    <section className="crew"><h2>Your TikTok {o.spec.creators === 1 ? 'video' : 'videos'}</h2>
      {posts.length > 0 && <ul>{posts.map((c: any) => <li key={c.id}><span><strong>Posted by {c.name}</strong></span><a className="btn small" href={c.post} target="_blank" rel="noreferrer">Watch on TikTok</a></li>)}</ul>}
      {o.post_ok ? !posts.length && <p>You said yes to posting. The link shows here once the video is up.</p> : <>
        <p>Your content creator waits for your yes before posting. Adverts in Nigeria need approval from the regulator, ARCON, first.</p>
        <label className="check"><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />I have the approval this advert needs, and I am happy for it to be posted.</label>
        <button className="btn small" disabled={busy || !ok} onClick={approve}>Yes, they can post</button></>}
    </section>
  );
}

/** Where and when the crew meets. The customer can still move it after booking, without changing the price. */
function Plan({ o, onSaved }: { o: any; onSaved: () => Promise<unknown> }) {
  const app = useApp(); const [act, busy] = useAction();
  const [edit, setEdit] = useState(false), [start, setStart] = useState<string>(o.start), [meeting, setMeeting] = useState<string>(o.meeting ?? '');
  const crew = o.crew.some((c: any) => c.status === 'taken');
  if (!edit) return <section className="crew plan"><h2>Where your crew meets</h2><p><strong>{o.meeting || 'No meeting point yet'}</strong><br />{niceDate(o.date)} at {o.start}</p><button className="btn small ghost" onClick={() => setEdit(true)}>Change the time or meeting point</button></section>;
  return (
    <section className="crew plan"><h2>Where your crew meets</h2>
      <form onSubmit={(e) => { e.preventDefault(); void act(async () => { await api('changePlan', { id: o.id, start, meeting }); await onSaved(); setEdit(false); }, crew ? 'Saved. Your crew has been told.' : 'Saved.'); }}>
        <label className="field" htmlFor="pl-meet">Meeting point (only your crew sees this)<input id="pl-meet" required maxLength={200} placeholder="In front of the main gate" value={meeting} onChange={(e) => setMeeting(e.target.value)} /></label>
        {o.date <= app.today ? <p className="small">Your campaign is today, so the start time stays at {o.start}.</p>
          : o.spec.pack === 'small' ? <Chips label="Time" value={start as keyof typeof RUSH_HOURS} onChange={setStart} options={(Object.keys(RUSH_HOURS) as (keyof typeof RUSH_HOURS)[]).map((k) => [k, rushLabel(k, o.hours)])} />
            : <label className="field" htmlFor="pl-start">Start time<input id="pl-start" type="time" required value={start} onChange={(e) => setStart(e.target.value)} /></label>}
        <p className="small">The date and price stay the same. To move the date, write to us.</p>
        <div className="btns"><button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button><button type="button" className="text" onClick={() => { setEdit(false); setStart(o.start); setMeeting(o.meeting ?? ''); }}>Keep it as it was</button></div>
      </form>
    </section>
  );
}

const usd = usdcText;
/** Asked before the payment details show. It ties the payment to this customer, so nobody else can send in their transaction. */
function PayFrom({ o, onSaved }: { o: any; onSaved: () => Promise<unknown> }) {
  const [act, busy] = useAction();
  const [kind, setKind] = useState<'wallet' | 'exchange'>(o.pay_from === 'exchange' ? 'exchange' : 'wallet'), [address, setAddress] = useState(o.pay_from && o.pay_from !== 'exchange' ? o.pay_from : '');
  return (
    <form className="payto" onSubmit={(e) => { e.preventDefault(); void act(async () => { await api('payingFrom', { id: o.id, ...(kind === 'exchange' ? { exchange: true } : { address }) }); await onSaved(); }); }}>
      <h2>First, where will you send it from?</h2>
      <p>Tell us before you pay. We match it to your payment, so nobody else can use your transaction.</p>
      <Chips label="Where the USDC comes from" value={kind} onChange={setKind} options={[['wallet', 'My own wallet'], ['exchange', 'An exchange app']]} />
      {kind === 'wallet' ? <label className="field spaced" htmlFor="pay-from">Your Solana wallet address<input id="pay-from" required autoComplete="off" maxLength={100} value={address} onChange={(e) => setAddress(e.target.value)} />
        <small>The public address in Phantom, Solflare or another wallet you control. Never your secret phrase.</small></label>
        : <p className="spaced">Apps such as Binance or Bybit send from their own shared address, so there is no address to give. We match your payment by its exact amount instead.</p>}
      <button className="btn dark" disabled={busy}>Show me how to pay</button>
    </form>
  );
}

const Proof = ({ tx, setTx }: { tx: string; setTx: (v: string) => void }) => (
  <label className="field" htmlFor="tx">Transaction link or ID<input id="tx" autoComplete="off" placeholder="Paste it here after you send" value={tx} onChange={(e) => setTx(e.target.value)} />
    <small>Open the payment in your wallet or exchange app and copy its link, signature or TxID.</small></label>
);

/** A USDC refund goes to a wallet the customer names, because an exchange may have sent the payment from a shared one. */
function RefundWallet({ o, onSaved }: { o: any; onSaved: () => Promise<unknown> }) {
  const { demo } = useApp(); const [act, busy] = useAction(); const [edit, setEdit] = useState(false), [address, setAddress] = useState(''), [pin, setPin] = useState('');
  const back = `${usd(usdcBack(o))} USDC`;
  if (o.refund_to && !edit) return <p className="note">Your refund of {back} will go to <span className="wallet">{o.refund_to}</span>. <button className="text" onClick={() => setEdit(true)}>Change the wallet</button></p>;
  return (
    <form className="note" onSubmit={(e) => { e.preventDefault(); void act(async () => { await api('saveRefundWallet', { id: o.id, address, pin }); await onSaved(); setEdit(false); setPin(''); }, 'Saved. We will send your refund there.'); }}>
      <h3>Where should we send your {back}?</h3>
      <label className="field" htmlFor="refund-to">Your Solana wallet address<input id="refund-to" required autoComplete="off" maxLength={100} value={address} onChange={(e) => setAddress(e.target.value)} />
        <small>It must accept USDC on the Solana network. We cannot get money back from a wrong address.</small></label>
      {!demo && <Pin id="refund-pin" label="Your 5 digit code" value={pin} onChange={setPin} />}
      <button className="btn small" disabled={busy}>Send my refund here</button>
    </form>
  );
}

function PaySolana({ quote: { usdc, rate, to: address, until }, memo, from, onChange }: { quote: UsdcQuote; memo: string; from: string; onChange: () => void }) {
  const [act] = useAction(); const link = payLink(address, usdc, memo);
  const code = useMemo(() => { const q = qrcode(0, 'M'); q.addData(link); q.make(); return q.createDataURL(5, 12); }, [link]);
  return (
    <section className="payto solana">
      <div>
        <h2>Pay with USDC on Solana</h2>
        <p className="acct">{usd(usdc)} USDC<button className="btn small dark" onClick={() => act(() => copy(usd(usdc)), 'Amount copied.')}>Copy</button></p>
        <p className="wallet">{address}</p>
        <div className="btns"><button className="btn small dark" onClick={() => act(() => copy(address), 'Wallet address copied.')}>Copy address</button>{!DEMO && <a className="btn small ghost" href={link}>Open my wallet</a>}</div>
        {from === 'exchange' ? <p><strong>Send exactly {usd(usdc)} USDC, with every decimal.</strong> No other invoice has this amount, so it is how we know the payment is yours. <button className="text" onClick={onChange}>Paying from my own wallet</button></p>
          : <p>Pay from <span className="wallet">{from}</span>. A payment from another address cannot be matched to you. <button className="text" onClick={onChange}>Change it before you pay</button></p>}
        <p><strong>Send USDC on the Solana network only.</strong> Other coins or networks can be lost for good. If your app takes a fee, make sure {usd(usdc)} USDC still arrives.</p>
        <p>This amount stands until {new Date(until).toLocaleString('en-NG', { timeZone: 'Africa/Lagos', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}, Lagos time. After that it follows the new rate. Rate: {naira(rate)} for 1 USDC.</p>
        {DEMO && <p className="note">This is a preview. Do not send real money.</p>}
      </div>
      {!DEMO && <img src={code} alt="Scan with a Solana wallet to pay" />}
    </section>
  );
}

function Review({ id, old, photos, onSaved }: { id: string; old: { stars: number; words: string; share: number; shown: number } | null; photos: boolean; onSaved: () => Promise<unknown> }) {
  const [act, busy] = useAction();
  const [stars, setStars] = useState(old?.stars ?? 0), [text, setText] = useState(old?.words ?? ''), [share, setShare] = useState(!!old?.share), [edit, setEdit] = useState(!old);
  if (!edit) return <section className="crew"><h2>Your review</h2><Stars n={stars} /><p>{text}</p><p className="small">{old?.shown === 1 ? 'It is on our home page. Thank you!' : share ? 'Thank you! We may show it on our home page.' : 'Thank you! Only you and our team can see it.'} <button className="text" onClick={() => setEdit(true)}>Change it</button></p></section>;
  return (
    <section className="crew"><h2>How did we do?</h2>
      <form onSubmit={(e) => { e.preventDefault(); void act(async () => { await api('saveReview', { id, stars, words: text, share }); await onSaved(); setEdit(false); }, 'Thank you for your review!'); }}>
        <div className="rate" role="group" aria-label="Stars">{[1, 2, 3, 4, 5].map((n) => <button type="button" key={n} className={n <= stars ? 'lit' : ''} aria-label={`${n} ${n === 1 ? 'star' : 'stars'}`} aria-pressed={n === stars} onClick={() => setStars(n)}>★</button>)}</div>
        <label className="field" htmlFor="r-words">Tell others how it went<textarea id="r-words" rows={3} maxLength={400} value={text} onChange={(e) => setText(e.target.value)} /></label>
        <label className="check"><input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} />GIBISBIG can show this review{photos && ', a photo'} and the campaign name on its home page</label>
        <button className="btn" disabled={busy || !stars}>Send my review</button>
      </form>
    </section>
  );
}
