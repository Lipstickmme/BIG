import { useEffect, useMemo, useState } from 'react';
import { naira, ROLE_LABEL, type Role } from '../../shared/pricing.ts';
import { api } from '../api.ts';
import { AreaMap, type Pin } from '../AreaMap.tsx';
import { Icon, type IconName } from '../icons.tsx';
import { Dialog, niceDate, shortState, useAction, useApp } from '../ui.tsx';

interface Job { id: string; title: string; area: string; state: string; lat: number; lng: number; date: string; start: string; hours: number; thumb: string | null; kind: string; roles: { role: Role; pay: number; open: number }[] }
export const ROLE_ICON: Record<Role, IconName> = { banner: 'banner', flag: 'flag', poster: 'poster', dance: 'dance', talk: 'talk', mascot: 'mascot', wear: 'shirt' };
const top = (j: Job) => Math.max(...j.roles.map((r) => r.pay));
const km = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const r = Math.PI / 180, h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};

export function Jobs() {
  const app = useApp(); const [act, busy] = useAction();
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(null);
  const [open, setOpen] = useState<Job | null>(null);
  const [want, setWant] = useState<Role | 'all'>('all');
  const [failed, setFailed] = useState('');
  const load = () => api<Job[]>('jobs').then((j) => { setJobs(j); setFailed(''); }, (e) => setFailed(e.message));
  useEffect(() => { void load(); }, []);
  const list = useMemo(() => {
    const l = (jobs ?? []).filter((j) => want === 'all' || j.roles.some((r) => r.role === want));
    return me ? [...l].sort((a, b) => km(me, a) - km(me, b)) : l;
  }, [jobs, want, me]);
  const pins = useMemo<Pin[]>(() => list.map((j) => ({ id: j.id, lat: j.lat, lng: j.lng, label: naira(top(j)), on: open?.id === j.id })), [list, open]);
  const focus = useMemo(() => me && { ...me, zoom: 11 }, [me]);
  const locate = () => {
    if (!navigator.geolocation) return app.toast('Your browser cannot share a location. Move the map instead.', true);
    navigator.geolocation.getCurrentPosition((p) => setMe({ lat: p.coords.latitude, lng: p.coords.longitude }), () => app.toast('We could not get your location. Move the map to your area instead.', true), { timeout: 10000 });
  };
  const take = (job: Job, role: Role) => app.signedIn((u) => void act(async () => {
    await api('takeJob', { id: job.id, role });
    setOpen(null); await load();
    app.toast(u.verification?.status === 'approved' ? 'You are in! See the meeting point under Me.' : 'You are in! Verify your ID under Me so we can pay you.');
    app.go('account');
  }));
  return (
    <main className="jobs">
      <section className="jobs-map"><AreaMap pins={pins} onPin={(id) => setOpen(list.find((j) => j.id === id) ?? null)} focus={focus} /></section>
      <section className="jobs-list">
        <h1>Jobs near you</h1>
        <div className="jobs-tools">
          <button className="btn small" onClick={locate}><Icon name="pin" size={22} />Use my location</button>
          <label className="sr" htmlFor="j-role">Type of work</label>
          <select id="j-role" value={want} onChange={(e) => setWant(e.target.value as Role | 'all')}><option value="all">Any kind of work</option>{(Object.keys(ROLE_LABEL) as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select>
        </div>
        {failed && <p className="empty">{failed} <button className="text" onClick={load}>Try again</button></p>}
        {!jobs && !failed && <p className="empty">Finding jobs…</p>}
        {jobs && !list.length && <p className="empty">No open jobs for this yet. New campaigns appear here as soon as they are paid for.</p>}
        <ul>{list.map((j) => (
          <li key={j.id}><button className="job" onClick={() => setOpen(j)}>
            {j.thumb ? <img src={j.thumb} alt="" /> : <span className="job-blank"><Icon name="megaphone" size={48} /></span>}
            <span><strong>{j.title}</strong><span>{j.area}, {shortState(j.state)}{me && ` · ${km(me, j).toFixed(0)} km away`}</span><span>{niceDate(j.date)}, {j.start} · {j.hours} hours</span></span>
            <b>{naira(top(j))}</b>
          </button></li>
        ))}</ul>
      </section>
      {open && <Dialog title={open.title} onClose={() => setOpen(null)}>
        {open.thumb && <img className="job-pic" src={open.thumb} alt={`Preview of the ${open.title} campaign`} />}
        <p>{niceDate(open.date)} at {open.start}, for {open.hours} hours<br />{open.area}, {shortState(open.state)}</p>
        {open.kind === 'political' && <p className="note">This is a political campaign. You are paid to campaign, never to vote for anyone.</p>}
        <h3>Pick what you want to do</h3>
        <ul className="roles">{open.roles.map((r) => (
          <li key={r.role}><Icon name={ROLE_ICON[r.role]} size={44} /><span><strong>{ROLE_LABEL[r.role]}</strong><small>{r.open} {r.open === 1 ? 'place' : 'places'} left</small></span><b>{naira(r.pay)}</b><button className="btn small" disabled={busy} onClick={() => take(open, r.role)}>Join</button></li>
        ))}</ul>
        <p className="small">Paid after the job, once your ID and face are verified.</p>
      </Dialog>}
    </main>
  );
}
