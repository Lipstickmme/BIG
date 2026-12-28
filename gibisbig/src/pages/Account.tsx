import { Fragment, useEffect, useRef, useState } from 'react';
import { ID_TYPES } from '../../shared/config.ts';
import { naira, ROLE_LABEL, type Role } from '../../shared/pricing.ts';
import { turnOffPush } from '../alerts.ts';
import { api, DEMO } from '../api.ts';
import { EmailCard } from '../Emails.tsx';
import { Icon } from '../icons.tsx';
import { Pin } from '../SignIn.tsx';
import { bookAgain, niceDate, PrivacyLink, readPicture, shortState, startFresh, useAction, useApp } from '../ui.tsx';
import { STATUS } from './Invoice.tsx';
import { JoinCrew } from './Jobs.tsx';

const WORK: Record<string, string> = { taken: 'You are booked', checked_in: 'Checked in', approved: 'Done, payment coming', no_show: 'Marked absent', paid: 'Paid' };

export function Account() {
  const app = useApp(); const { user } = app; const [act, busy] = useAction();
  const [work, setWork] = useState<any[] | null>(null), [orders, setOrders] = useState<any[] | null>(null);
  const [lead, setLead] = useState<('jobs' | 'orders' | 'paid')[] | null>(null);
  const load = async () => { const [w, o] = await Promise.all([api('myWork'), api('myOrders')]); setWork(w); setOrders(o);
    // What the person came for goes first. It is settled once, so nothing jumps about while they use the page.
    const set = !!user?.account_number && ['pending', 'approved'].includes(user.verification?.status ?? '');
    setLead((l) => l ?? (w.length ? (set ? ['jobs', 'paid', 'orders'] : ['paid', 'jobs', 'orders']) : o.length ? ['orders', 'jobs', 'paid'] : ['jobs', 'orders', 'paid']));
  };
  useEffect(() => { if (user) load().catch((e) => app.toast(e.message, true)); }, [user?.id]);
  if (!user) return <main className="page center"><Icon name="user" size={96} /><h1>Your GIBISBIG</h1><p>Sign in to see your campaigns, your jobs and your pay.</p><button className="btn" onClick={() => app.signedIn(() => {})}>Sign in or join</button></main>;
  const done = (op: string, body: object, msg: string) => act(async () => { await api(op, body); await load(); }, msg);
  const owed = work?.filter((w) => w.status === 'approved').reduce((a, w) => a + w.pay, 0) ?? 0, paid = work?.filter((w) => w.status === 'paid').reduce((a, w) => a + w.pay, 0) ?? 0;
  const ok = user.verification?.status === 'approved';
  const part = {
    jobs: <>
      <div className="nums"><div><strong>{naira(owed)}</strong>waiting to be paid</div><div><strong>{naira(paid)}</strong>paid to you</div><div><strong>{ok ? 'Yes' : 'Not yet'}</strong>ID verified</div></div>
      <h2>My jobs</h2>
      {work && !work.length && <p className="empty">You have not joined a job yet. <a href="#jobs">Look at the map</a>.</p>}
      <ul className="rows">{work?.map((w) => (
        <li key={w.id}>
          {w.thumb && <img src={w.thumb} alt="" />}
          <div><strong>{w.title}</strong><span>{ROLE_LABEL[w.role as Role]} · {naira(w.pay)}{w.tip > 0 && `, with a ${naira(w.tip)} tip`}</span><span>{niceDate(w.date)}, {w.start} · {w.area}, {shortState(w.state)}</span>{w.meeting && <span>Meet: {w.meeting}</span>}{w.changed && w.status === 'taken' && w.order_status === 'funded' && <span className="moved">The customer changed the time or meeting point after you joined.</span>}<em>{w.order_status === 'cancelled' ? 'This campaign was cancelled' : WORK[w.status]}</em></div>
          {w.status === 'taken' && w.order_status === 'funded' && <div className="btns">{(app.demo || w.date === app.today) && <button className="btn small" disabled={busy} onClick={() => done('checkIn', { slot: w.id }, 'Checked in. Have fun out there!')}>I am here</button>}<button className="text" disabled={busy} onClick={() => done('leaveJob', { slot: w.id }, 'You left the job.')}>Leave job</button></div>}
          {w.role !== 'exotic' && ['checked_in', 'approved'].includes(w.status) && w.order_status !== 'cancelled' && (app.demo || w.date === app.today) && <Snap id={w.order_id} />}
          {w.role === 'create' && w.order_status !== 'cancelled' && ['taken', 'checked_in', 'approved', 'paid'].includes(w.status) && <Post w={w} onSaved={load} />}
        </li>
      ))}</ul>
    </>,
    orders: <>
      <h2>My campaigns and orders</h2>
      {orders && !orders.length && <p className="empty">Nothing yet. <a href="#studio" onClick={startFresh}>Build a campaign</a> and see how it looks.</p>}
      <ul className="rows">{orders?.map((o) => (
        <li key={o.id}>{o.thumb && <img src={o.thumb} alt="" />}<div><strong>{o.title}</strong><span>GB-{o.number} · {naira(o.total)}</span>{o.type === 'campaign' && <span>{o.date ? niceDate(o.date) : 'No day picked yet'}{!o.hold && ` · ${o.filled} of ${o.slots} joined`}</span>}{o.gift && <span>A gift for {JSON.parse(o.gift).to}</span>}<em>{STATUS[o.status]}</em></div><div className="btns">{o.type === 'campaign' && o.status === 'completed' && <button className="btn small" disabled={busy} onClick={() => act(async () => app.go(bookAgain(await api('order', { id: o.id }))))}>Book again</button>}<a className="btn small ghost" href={`#invoice-${o.id}`}>Open</a></div></li>
      ))}</ul>
    </>,
    paid: <>
      <h2>Get paid</h2>
      <div className="paid"><Verify /><Bank /><EmailCard /></div>
    </>,
  };
  return (
    <main className="page account">
      <header><div><h1>Hi, {user.name.split(' ')[0]}</h1><p>{user.phone}</p></div><button className="text" onClick={() => act(async () => { await turnOffPush().catch(() => {}); await api('signOut'); app.setUser(null); })}>Sign out</button></header>
      {user.is_admin && <p><button className="btn small dark" onClick={() => app.go('team')}>Open the Team desk</button></p>}
      <JoinCrew />
      {lead ? lead.map((k) => <Fragment key={k}>{part[k]}</Fragment>) : <p className="empty">Opening your page…</p>}

      <p className="spaced"><a className="btn ghost" href="#support">Help and support</a></p>
      <ChangeCode />
    </main>
  );
}

/** Where a content creator hands in the link to their video. They are paid once it is here. */
function Post({ w, onSaved }: { w: any; onSaved: () => Promise<unknown> }) {
  const [act, busy] = useAction(); const [link, setLink] = useState(''), [edit, setEdit] = useState(false), id = `post-${w.id}`;
  if (w.post && !edit) return <p className="small post"><a href={w.post} target="_blank" rel="noreferrer">Your video</a> is shared. Keep it up for at least 30 days. {w.status !== 'paid' && <button className="text" onClick={() => setEdit(true)}>Change the link</button>}</p>;
  if (w.status === 'paid') return null;
  if (!w.post_ok) return <p className="small post">Film on the day, but do not post yet. We tell you here when the customer says yes.</p>;
  if (w.status === 'taken') return <p className="small post">The customer says you can post. Check in on the day, then share your link here.</p>;
  return (
    <form className="post" onSubmit={(e) => { e.preventDefault(); void act(async () => { await api('sharePost', { slot: w.id, link }); await onSaved(); setEdit(false); }, 'Thank you. The customer can see your video.'); }}>
      <label className="field" htmlFor={id}>Link to your TikTok video<input id={id} required inputMode="url" autoComplete="off" maxLength={500} placeholder="https://vm.tiktok.com/..." value={link} onChange={(e) => setLink(e.target.value)} /></label>
      <p className="small">Turn on TikTok’s “Branded content” label when you post. You are paid once the link is here.</p>
      <button className="btn small" disabled={busy}>Share the link</button>
    </form>
  );
}

function Verify() {
  const app = useApp(); const v = app.user!.verification; const [act, busy] = useAction();
  const types = (Object.keys(ID_TYPES) as (keyof typeof ID_TYPES)[]).filter((k) => app.settings.ids[k]);
  const [type, setType] = useState(types[0]), [number, setNumber] = useState(''), [idPhoto, setId] = useState(''), [face, setFace] = useState(''), [consent, setConsent] = useState(false), [again, setAgain] = useState(false);
  if (v?.status === 'approved' && !again) return <section className="card ok"><Icon name="shield" size={64} /><h3>You are verified</h3><p>{ID_TYPES[v.id_type as keyof typeof ID_TYPES]} ending {v.id_last4}</p>{!v.adult && app.settings.sell.exotic && <p className="small">For 18+ bookings and jobs we also check the date of birth on your ID. <button className="text" onClick={() => setAgain(true)}>Send it again</button></p>}</section>;
  if (v?.status === 'pending') return <section className="card"><Icon name="clock" size={64} /><h3>We are checking your ID</h3><p>You can keep joining jobs. We pay you once this is done.</p></section>;
  return (
    <form className="card" onSubmit={(e) => { e.preventDefault(); void act(async () => { const r = await api('verify', { idType: type, idNumber: number, idPhoto, face, consent }); app.setUser(r.user); setAgain(false); }, 'Sent. We will check it soon.'); }}>
      <Icon name="shield" size={64} /><h3>Verify your ID and face</h3>
      {DEMO && <p className="note">This is a preview. Use any number and any picture, not your real ID. Nothing leaves this browser.</p>}
      {v?.status === 'rejected' && <p className="note">Your last try was not accepted: {v.note}</p>}
      <label className="field" htmlFor="v-type">Which ID do you have?<select id="v-type" value={type} onChange={(e) => setType(e.target.value as typeof type)}>{types.map((k) => <option key={k} value={k}>{ID_TYPES[k]}</option>)}</select></label>
      <label className="field" htmlFor="v-num">ID number<input id="v-num" autoComplete="off" required value={number} onChange={(e) => setNumber(e.target.value)} /></label>
      <label className="pick">{idPhoto ? <img src={idPhoto} alt="Your ID" /> : <><Icon name="camera" size={44} />Photo of your ID</>}<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => { const f = e.target.files?.[0]; if (f) void act(async () => setId(await readPicture(f, 1200))); }} /></label>
      <FaceCapture value={face} onChange={setFace} />
      <label className="check"><input type="checkbox" required checked={consent} onChange={(e) => setConsent(e.target.checked)} />I agree that GIBISBIG may check my ID, my age and my face photo, to pay me or to let me book. My ID photo is deleted after the check.</label>
      <PrivacyLink>We keep your face photo and the last four digits.</PrivacyLink>
      <button className="btn wide" disabled={busy || !idPhoto || !face}>{busy ? 'Sending…' : 'Send for checking'}</button>
    </form>
  );
}

function FaceCapture({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { toast } = useApp();
  const video = useRef<HTMLVideoElement>(null), stream = useRef<MediaStream | null>(null);
  const [on, setOn] = useState(false), [ready, setReady] = useState(false), [blocked, setBlocked] = useState(false);
  const stop = () => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; setOn(false); };
  useEffect(() => stop, []);
  // The video only exists once `on` is drawn, so the camera is joined to it here.
  useEffect(() => { const v = video.current; if (on && v) { v.srcObject = stream.current; v.play().catch(() => {}); } }, [on]);
  const start = async () => {
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: 720 } });
      setReady(false); setOn(true); onChange('');
    } catch { setBlocked(true); toast('We could not open your camera. Allow it, or take the photo with your camera app.', true); }
  };
  const snap = () => {
    const v = video.current!; if (!v.videoWidth) return;
    const c = document.createElement('canvas'), s = Math.min(v.videoWidth, v.videoHeight); c.width = c.height = Math.min(640, s);
    c.getContext('2d')!.drawImage(v, (v.videoWidth - s) / 2, (v.videoHeight - s) / 2, s, s, 0, 0, c.width, c.height);
    onChange(c.toDataURL('image/jpeg', 0.85)); stop();
  };
  return (
    <div className="face">
      <div className="face-ring">{on ? <video ref={video} playsInline muted onLoadedData={() => setReady(true)} /> : value ? <img src={value} alt="Your face" /> : <Icon name="user" size={80} />}</div>
      {on ? <button type="button" className="btn small" disabled={!ready} onClick={snap}>{ready ? 'Take photo' : 'Camera is starting…'}</button> : <button type="button" className="btn small dark" onClick={start}>{value ? 'Take it again' : 'Open camera for face photo'}</button>}
      {on && <small>Look straight at the camera, in good light, no cap or glasses.</small>}
      {blocked && !on && <label className="text">Use my camera app<input type="file" accept="image/png,image/jpeg,image/webp" capture="user" onChange={(e) => { const f = e.target.files?.[0]; if (f) readPicture(f, 800).then(onChange, (x) => toast(x.message, true)); }} /></label>}
    </div>
  );
}

function Bank() {
  const app = useApp(); const u = app.user!; const [act, busy] = useAction();
  const [bankName, setBank] = useState(u.bank_name ?? ''), [accountName, setName] = useState(u.account_name ?? ''), [accountNumber, setNumber] = useState(u.account_number ?? ''), [pin, setPin] = useState('');
  const moved = !app.demo && !!u.account_number && u.account_number !== accountNumber;
  return (
    <form className="card" onSubmit={(e) => { e.preventDefault(); void act(async () => app.setUser((await api('saveBank', { bankName, accountName, accountNumber, pin })).user), 'Bank details saved.'); }}>
      <Icon name="wallet" size={64} /><h3>Where we send your money</h3>
      <label className="field" htmlFor="b-bank">Bank<input id="b-bank" required maxLength={60} value={bankName} onChange={(e) => setBank(e.target.value)} /></label>
      <label className="field" htmlFor="b-num">Account number<input id="b-num" required inputMode="numeric" autoComplete="off" maxLength={10} value={accountNumber} onChange={(e) => setNumber(e.target.value.replace(/\D/g, ''))} /></label>
      <label className="field" htmlFor="b-name">Account name<input id="b-name" required maxLength={80} value={accountName} onChange={(e) => setName(e.target.value)} /></label>
      {moved && <Pin id="b-pin" label="Your 5 digit code, to change the account" value={pin} onChange={setPin} />}
      <button className="btn wide" disabled={busy}>Save</button>
    </form>
  );
}

function ChangeCode() {
  const [act, busy] = useAction(); const [old, setOld] = useState(''), [pin, setPin] = useState('');
  return (
    <details className="card"><summary>Change my 5 digit code</summary>
      <form onSubmit={(e) => { e.preventDefault(); void act(async () => { await api('changePin', { old, pin }); setOld(''); setPin(''); }, 'Your code is changed. Other phones are signed out.'); }}>
        <Pin id="c-old" label="Code you use now" value={old} onChange={setOld} />
        <Pin id="c-new" label="New code" value={pin} onChange={setPin} fresh />
        <button className="btn wide" disabled={busy}>Change my code</button>
      </form>
    </details>
  );
}

/** Proof for the customer: a photo from the spot, with the time and roughly how far from the campaign area it was taken. */
function Snap({ id }: { id: string }) {
  const [act, busy] = useAction();
  const send = (f?: File) => f && act(async () => {
    const photo = await readPicture(f, 960, 200_000);
    const at = await new Promise<GeolocationPosition | null>((ok) => { if (!navigator.geolocation) return ok(null); navigator.geolocation.getCurrentPosition(ok, () => ok(null), { timeout: 6000, maximumAge: 120_000 }); });
    await api('addPhoto', { id, photo, lat: at?.coords.latitude, lng: at?.coords.longitude });
  }, 'Photo sent. The customer can see it now.');
  return <div className="snap"><label className="btn small ghost" aria-disabled={busy}><Icon name="camera" size={22} />{busy ? 'Sending…' : 'Send a photo of the crew'}<input type="file" accept="image/png,image/jpeg,image/webp" capture="environment" disabled={busy} onChange={(e) => { void send(e.target.files?.[0]); e.target.value = ''; }} /></label>
    <small>The customer sees it, and with their permission we may show it on our home page. Ask people before you photograph them.</small></div>;
}
