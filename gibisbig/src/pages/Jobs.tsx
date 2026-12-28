import { useEffect, useMemo, useState } from 'react';
import { VENUES, type Venue } from '../../shared/config.ts';
import { ALERT_KM, kmBetween } from '../../shared/geo.ts';
import { naira, ROLE_LABEL, type Role } from '../../shared/pricing.ts';
import { canPush, iphoneTab, turnOffPush, turnOnPush } from '../alerts.ts';
import { api } from '../api.ts';
import { AreaMap, AreaSelect, type Pin } from '../AreaMap.tsx';
import type { Area } from '../areas.ts';
import { Icon, type IconName } from '../icons.tsx';
import { Chips, Dialog, niceDate, shortState, useAction, useApp } from '../ui.tsx';

interface Job { id: string; title: string; area: string; state: string; lat: number; lng: number; date: string; start: string; hours: number; thumb: string | null; kind: string; secret: boolean; paint: boolean; food: boolean; venue?: Venue; roles: { role: Role; pay: number; tip: number; open: number }[] }
export const ROLE_ICON: Record<Role, IconName> = { banner: 'banner', flag: 'flag', poster: 'poster', dance: 'dance', talk: 'talk', mascot: 'mascot', wear: 'shirt', create: 'creator', exotic: 'stage' };
const top = (j: Job) => Math.max(...j.roles.map((r) => r.pay));

export function Jobs() {
  const app = useApp(); const [act, busy] = useAction();
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(null);
  const [open, setOpen] = useState<Job | null>(null);
  const [many, setMany] = useState<string[] | null>(null);
  const [ok, setOk] = useState(false), [film, setFilm] = useState(false), [mine, setMine] = useState(false);
  const [want, setWant] = useState<Role | 'all'>('all');
  const [failed, setFailed] = useState('');
  const load = () => api<Job[]>('jobs').then((j) => { setJobs(j); setFailed(''); }, (e) => setFailed(e.message));
  useEffect(() => { void load(); }, []);
  useEffect(() => { setOk(false); setFilm(false); setMine(false); }, [open?.id]);
  const list = useMemo(() => {
    const l = (jobs ?? []).filter((j) => want === 'all' || j.roles.some((r) => r.role === want));
    return me ? [...l].sort((a, b) => kmBetween(me, a) - kmBetween(me, b)) : l;
  }, [jobs, want, me]);
  const pins = useMemo<Pin[]>(() => list.map((j) => ({ id: j.id, lat: j.lat, lng: j.lng, label: naira(top(j)), on: open?.id === j.id })), [list, open]);
  const focus = useMemo(() => me && { ...me, zoom: 11 }, [me]);
  const locate = () => {
    if (!navigator.geolocation) return app.toast('Your browser cannot share a location. Move the map instead.', true);
    navigator.geolocation.getCurrentPosition((p) => setMe({ lat: p.coords.latitude, lng: p.coords.longitude }), () => app.toast('We could not get your location. Move the map to your area instead.', true), { timeout: 10000 });
  };
  const take = (job: Job, role: Role) => app.signedIn((u) => void act(async () => {
    await api('takeJob', { id: job.id, role, paint: ok, post: film, exotic: mine });
    setOpen(null); await load();
    app.toast(u.verification?.status === 'approved' ? 'You are in! See the meeting point under Me.' : 'You are in! Verify your ID under Me so we can pay you.');
    app.go('account');
  }));
  const row = (j: Job) => (
    <li key={j.id}><button className="job" onClick={() => { setMany(null); setOpen(j); }}>
      {j.thumb ? <img src={j.thumb} alt="" /> : <span className="job-blank"><Icon name="megaphone" size={48} /></span>}
      <span><strong>{j.title}</strong><span>{j.area}, {shortState(j.state)}{me && ` · ${kmBetween(me, j).toFixed(0)} km away`}</span><span>{niceDate(j.date)}, {j.start} · {j.hours} hours</span></span>
      <b>{naira(top(j))}</b>
    </button></li>
  );
  return (
    <main className="jobs">
      <section className="jobs-map"><AreaMap pins={pins} onPin={(id) => setOpen(list.find((j) => j.id === id) ?? null)} onPins={setMany} focus={focus} /></section>
      <section className="jobs-list">
        <h1>Jobs near you</h1>
        <Alerts onOpen={(id) => { const j = jobs?.find((x) => x.id === id); if (j) setOpen(j); }} />
        <JoinCrew />
        <Pass />
        <div className="jobs-tools">
          <button className="btn small" onClick={locate}><Icon name="pin" size={22} />Use my location</button>
          <label className="sr" htmlFor="j-role">Type of work</label>
          <select id="j-role" value={want} onChange={(e) => setWant(e.target.value as Role | 'all')}><option value="all">Any kind of work</option>{(Object.keys(ROLE_LABEL) as Role[]).filter((r) => r !== 'exotic' || jobs?.some((j) => j.venue)).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select>
        </div>
        {failed && <p className="empty">{failed} <button className="text" onClick={load}>Try again</button></p>}
        {!jobs && !failed && <p className="empty">Finding jobs…</p>}
        {jobs && !list.length && <p className="empty">No open jobs for this yet. New campaigns appear here as soon as they are paid for.</p>}
        <ul>{list.map(row)}</ul>
      </section>
      {many && <Dialog title={`${many.length} jobs in this spot`} onClose={() => setMany(null)}><ul className="jobs-here">{list.filter((j) => many.includes(j.id)).map(row)}</ul></Dialog>}
      {open && <Dialog title={open.title} onClose={() => setOpen(null)}>
        {open.thumb && <img className="job-pic" src={open.thumb} alt={`Preview of the ${open.title} campaign`} />}
        <p>{niceDate(open.date)} at {open.start}, for {open.hours} hours<br />{open.area}, {shortState(open.state)}</p>
        {open.kind === 'political' && <p className="note">This is a political campaign. You are paid to campaign, never to vote for anyone.</p>}
        {open.secret && <p className="note">This is a surprise. You see the name and meeting point once you join. Please keep it a secret.</p>}
        {open.kind === 'charity' && <p className="note">This is a charity campaign. Please treat everyone who comes with respect.</p>}
        {open.food && <p>Food is part of this campaign.</p>}
        {open.paint && <label className="check"><input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />This crew wears paint on the face and arms. I am happy to be painted and I have no skin allergy to paint.</label>}
        {open.roles.some((r) => r.role === 'create') && <div className="note"><p><strong>Content creator:</strong> you film the campaign and post one video on your own public TikTok, up for at least 30 days.</p>
          <label className="check"><input type="checkbox" checked={film} onChange={(e) => setFilm(e.target.checked)} />I will post only after the customer says yes, turn on TikTok’s “Branded content” label, and ask people before I film their faces.</label></div>}
        {open.venue && <div className="note"><p><strong>Adults only.</strong> A clothed dance show at a {VENUES[open.venue].toLowerCase()}. We checked the customer’s ID. Guests may not touch, film or photograph you, and you can stop and leave at any time.</p>
          <label className="check"><input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} />I am 18 or older and I choose this job myself. Nobody is pushing me to do it.</label></div>}
        <h3>Pick what you want to do</h3>
        <ul className="roles">{open.roles.map((r) => (
          <li key={`${r.role}${r.pay}`}><Icon name={ROLE_ICON[r.role]} size={44} /><span><strong>{ROLE_LABEL[r.role]}</strong><small>{r.open} {r.open === 1 ? 'place' : 'places'} left{r.tip > 0 && `, with a ${naira(r.tip)} tip`}</small></span><b>{naira(r.pay)}</b><button className="btn small" disabled={busy || (open.paint && !ok) || (r.role === 'create' && !film) || (r.role === 'exotic' && !mine)} onClick={() => take(open, r.role)}>Join</button></li>
        ))}</ul>
        <p className="small">Paid after the job, once your ID and face are verified.</p>
      </Dialog>}
    </main>
  );
}

/** Job alerts: what is new near the worker, and where and how far away they want to hear about. */
function Alerts({ onOpen }: { onOpen: (id: string) => void }) {
  const app = useApp(); const { user } = app; const [act, busy] = useAction();
  const [list, setList] = useState<{ id: string; km: number; seen_at: string | null; title: string; area: string; date: string }[]>([]);
  const [edit, setEdit] = useState(false), [spot, setSpot] = useState<Area | null>(null), [km, setKm] = useState<string>('25');
  const [phone, setPhone] = useState(() => canPush() && Notification.permission === 'granted');
  useEffect(() => {
    if (!user) { setList([]); return; }
    api('alerts').then((l) => { setList(l); if (l.some((a: any) => !a.seen_at)) void api('seenAlerts').then(() => dispatchEvent(new Event('gibisbig-read')), () => {}); }, () => {});
  }, [user?.id, user?.alert_km]);
  const start = () => app.signedIn((u) => {
    setSpot(u.alert_lat != null ? { area: u.alert_area!, state: '', lat: u.alert_lat, lng: u.alert_lng! } : null); setKm(String(u.alert_km ?? 25)); setEdit(true);
  });
  const here = () => navigator.geolocation?.getCurrentPosition((p) => setSpot({ area: 'My location', state: '', lat: p.coords.latitude, lng: p.coords.longitude }), () => app.toast('We could not get your location. Choose your area instead.', true), { timeout: 10000 });
  const ring = async () => { const on = await turnOnPush(); setPhone(on); return on; };
  const save = () => act(async () => {
    const r = await api('saveAlerts', { km: Number(km), area: spot!.area, lat: spot!.lat, lng: spot!.lng });
    app.setUser(r.user); setEdit(false);
    const on = await ring().catch(() => false);
    app.toast(on ? 'Done. We will notify this phone about jobs near you.' : 'Saved. New jobs near you will show here when you open GIBISBIG.');
  });
  const stop = () => act(async () => { const r = await api('saveAlerts', { km: null }); app.setUser(r.user); await turnOffPush().catch(() => {}); setPhone(false); setEdit(false); }, 'Job alerts are off.');
  const fresh = list.filter((a) => !a.seen_at);
  return (
    <section className="alerts">
      <Icon name="talk" size={44} />
      {user?.alert_km ? <div><strong>Alerts on: within {user.alert_km} km of {user.alert_area}</strong>
        {canPush() && !phone ? <button className="text" disabled={busy} onClick={() => act(async () => { if (!(await ring())) throw new Error('Notifications are blocked. Allow them for this site in your browser settings.'); }, 'This phone will now get alerts.')}>Also notify this phone</button>
          : !canPush() && iphoneTab() ? <small>To get notifications on iPhone, tap Share, then Add to Home Screen, and open GIBISBIG from there.</small> : null}
      </div> : <div><strong>Hear about jobs near you</strong><small>Choose your area and how far you can travel. We tell you when a job comes up.</small></div>}
      <button className="btn small" onClick={start}>{user?.alert_km ? 'Change' : 'Turn on alerts'}</button>
      {fresh.length > 0 && <ul>{fresh.map((a) => <li key={a.id}><button className="text" onClick={() => onOpen(a.id)}>New: {a.title}, {a.area}, {a.km < 1 ? 'less than 1' : a.km} km away</button></li>)}</ul>}
      {edit && <Dialog title="Job alerts" onClose={() => setEdit(false)}>
        <button type="button" className="btn small dark" onClick={here}><Icon name="pin" size={22} />Use my location</button>
        <p className="or">or choose your area</p>
        <AreaSelect value={spot?.state ? spot : null} onPick={setSpot} />
        {spot && <p><strong>{spot.area}</strong> is set as your area.</p>}
        <p>How far can you travel?</p>
        <Chips label="Distance" value={km} onChange={setKm} options={ALERT_KM.map((k) => [String(k), `${k} km`])} />
        <div className="btns stack"><button className="btn wide" disabled={busy || !spot} onClick={save}>{busy ? 'Saving…' : 'Save alerts'}</button>
          {user?.alert_km && <button className="text" disabled={busy} onClick={stop}>Turn alerts off</button>}</div>
      </Dialog>}
    </section>
  );
}

/** The way into the founding crew for people who are here already. */
export function JoinCrew() {
  const { user, settings: { recruit } } = useApp(); const [m, setM] = useState<any>(undefined);
  useEffect(() => { setM(undefined); if (user) api('myCrew').then((r) => setM(r.mine), () => {}); else setM(null); }, [user?.id]);
  if (m === undefined || (!m && !recruit.on)) return null;
  const says = !m ? 'Get checked and trained, so you are ready for campaigns. Applying is free.' : m.status === 'declined' ? 'We could not offer you a place this time.' : m.status === 'trained' ? 'You are vetted and trained.' : m.status === 'vetted' ? m.passed < m.questions ? 'You are vetted. Finish your online training next.' : 'You are vetted, and you finished your training.' : m.place === 'waiting' ? 'You are on the waiting list.' : 'Your application is in. See what comes next.';
  return <section className="alerts"><Icon name="people" size={44} /><div><strong>{m ? 'Your crew application' : `Join our first ${recruit.places.toLocaleString('en-NG')} workers`}</strong><small>{says}</small></div><a className="btn small" href="#join">{m ? 'Open' : 'Apply'}</a></section>;
}

/** The paid pass. Everything else about finding work stays free. */
function Pass() {
  const app = useApp(); const { user, settings } = app; const [act, busy] = useAction();
  const [p, setP] = useState<any>(null);
  useEffect(() => { setP(null); if (user) api('myPass').then((r) => setP(r.pass), () => {}); }, [user?.id]);
  if (!p && !settings.pass.on) return null;
  const buy = () => app.signedIn((u) => {
    if (!u.alert_km) { app.toast('Turn on job alerts first, so we know your area.', true); return; }
    void act(async () => { const { id } = await api('buyPass'); app.go(`invoice-${id}`); });
  });
  return (
    <section className="alerts pass">
      <Icon name="clock" size={44} />
      <div><strong>Next Job Pass{p ? '' : `: ${naira(settings.pass.price)}`}</strong>
        <small>{!p ? `We book you on the next holding, waving or wearing job near you. Money back if none comes in ${settings.pass.days} days. Joining jobs yourself is always free.`
          : p.status !== 'funded' ? 'Waiting for your payment.' : p.title ? `You are booked: ${p.title}, ${p.area}, ${niceDate(p.date)}. See it under Me.`
            : `Active until ${niceDate(p.pass_until)}. ${p.ahead ? `${p.ahead} ${p.ahead === 1 ? 'person is' : 'people are'} ahead of you.` : 'You are first in line.'}`}</small></div>
      {!p ? <button className="btn small" disabled={busy} onClick={buy}>Get the pass</button> : <a className="btn small ghost" href={p.title ? '#account' : `#invoice-${p.id}`}>Open</a>}
    </section>
  );
}
