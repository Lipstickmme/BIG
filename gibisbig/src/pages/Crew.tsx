import { useEffect, useState } from 'react';
import { listOf, PUBLIC_SKILLS, SKILLS, type Skill } from '../../shared/config.ts';
import { naira } from '../../shared/pricing.ts';
import { api } from '../api.ts';
import { AreaSelect } from '../AreaMap.tsx';
import { Icon } from '../icons.tsx';
import { Loading, places, shortState, startFresh, useAction, useApp } from '../ui.tsx';

interface Person { name: string; state: string; area: string; skills: string; photo: string; trained: boolean }
interface List { open: boolean; first: boolean; count: number; states: { state: string; n: number }[]; rows: Person[]; more: boolean }

/** For customers: the vetted people who agreed to be shown, and the list for the first businesses. */
export function Crew() {
  const { user } = useApp();
  const [d, setD] = useState<List | null>(null), [rows, setRows] = useState<Person[]>([]), [state, setState] = useState(''), [skill, setSkill] = useState(''), [page, setPage] = useState(0), [failed, setFailed] = useState(''), [again, setAgain] = useState(0);
  const [act, busy] = useAction();
  useEffect(() => {
    let live = true; setFailed('');
    api<List>('crew', { state, skill }).then((r) => { if (live) { setD(r); setRows(r.rows); setPage(0); } }, (e) => live && setFailed(e.message));
    return () => { live = false; };
  }, [state, skill, user?.id, again]);
  const more = () => act(async () => { const r = await api<List>('crew', { state, skill, page: page + 1 }); setRows([...rows, ...r.rows]); setD(r); setPage(page + 1); });
  return (
    <main className="meet">
      <section className="partner-hero">
        <Icon name="shield" size={96} />
        <h1>Meet the crew</h1>
        <p>Real people from across Nigeria. Everyone on this list has had their ID and face checked by our team, and agreed to be shown here.</p>
      </section>
      <div className="page">
        {!d || failed ? <Loading text="Finding the crew…" error={failed} retry={() => setAgain(again + 1)} /> : !d.open ? <p className="note"><strong>The crew list opens soon.</strong> We are taking applications and checking people now. Join the early list below and you see them before everyone else.</p> : <>
          {d.first && <p className="note">You are seeing the crew early. This list is not public yet.</p>}
          <h2>{d.count} {d.count === 1 ? 'person' : 'people'} ready to work</h2>
          <div className="find">
            <label className="field" htmlFor="w-state">State<select id="w-state" value={state} onChange={(e) => setState(e.target.value)}><option value="">All states</option>{d.states.map((s) => <option key={s.state} value={s.state}>{shortState(s.state)} ({s.n})</option>)}</select></label>
            <label className="field" htmlFor="w-skill">Job<select id="w-skill" value={skill} onChange={(e) => setSkill(e.target.value)}><option value="">Any job</option>{Object.entries(PUBLIC_SKILLS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          </div>
          {!rows.length && <p className="empty">Nobody matches yet. Try another state or skill.</p>}
          <ul className="faces">{rows.map((p, i) => <li key={i}><img src={p.photo} alt="" width="320" height="320" /><h3>{p.name}</h3><em>{p.trained ? 'Vetted and trained' : 'Vetted'}</em><span>{p.area}, {shortState(p.state)}</span><small>{listOf(p.skills).map((k) => SKILLS[k as Skill]).join(', ')}</small></li>)}</ul>
          {d.more && <button className="btn ghost" disabled={busy} onClick={more}>Show more</button>}
          <p className="spaced"><a className="btn" href="#studio" onClick={startFresh}>Build a campaign</a></p>
          <p className="small">Who comes on the day depends on who is free near your area.</p>
        </>}
        <Early open={!!d?.open && !d.first} />
      </div>
    </main>
  );
}

/** The first businesses join here. The offer shows only when the team has switched it on. */
function Early({ open }: { open: boolean }) {
  const app = useApp(); const { user, settings: { early, cover } } = app; const [act, busy] = useAction();
  const [r, setR] = useState<{ mine: any; free: boolean } | null>(null), [left, setLeft] = useState<number | null>(null), [edit, setEdit] = useState(false);
  const [business, setBusiness] = useState(''), [plan, setPlan] = useState(''), [state, setState] = useState('Lagos');
  const count = () => api('drive').then((d) => setLeft(d.earlyLeft), () => {});
  useEffect(() => { void count(); }, []);
  useEffect(() => { setR(null); if (!user) return; api('myEarly').then((x) => setR((now) => now ?? x), () => {}); }, [user?.id]);
  const mine = r?.mine, offer = early.offer && cover.on;
  if (!early.on && !mine) return null;
  const change = () => { setBusiness(mine.business); setPlan(mine.plan); setState(mine.state); setEdit(true); };
  return (
    <section className="card early" id="early">
      <Icon name="megaphone" size={64} />
      <h2>First {early.places} businesses</h2>
      {mine && !edit ? <>
        <p><strong>{mine.business}</strong> is {mine.place === 'in' ? `number ${mine.n} of our first ${early.places} businesses.` : `on the list, after the first ${early.places}.`}</p>
        {mine.place === 'in' && <p>{r!.free ? `Your first campaign has no no-show cover fee, which saves you ${naira(cover.fee)}. We take it off your invoice by itself.` : open ? 'Thank you for joining us early.' : 'You see vetted crew here before the list opens to everyone.'}</p>}
        <div className="btns"><a className="btn" href="#studio" onClick={startFresh}>Build a campaign</a><button className="btn ghost" onClick={change}>Change my details</button><button className="text" disabled={busy} onClick={() => act(async () => { await api('leaveEarly'); setR({ mine: null, free: false }); void count(); }, 'You are off the list.')}>Leave the list</button></div>
      </> : <form onSubmit={(e) => { e.preventDefault(); app.signedIn(() => void act(async () => { setR(await api('joinEarly', { business, plan, state })); setEdit(false); void count(); }, 'You are on the list.')); }}>
        <p>{open ? 'Tell us what you are planning, so our team knows what you need.' : 'Tell us what you are planning and see vetted crew before the list opens to everyone.'}{offer && ` Your first campaign also comes without the ${naira(cover.fee)} no-show cover fee, and you are still covered.`} Joining is free and you do not have to book.</p>
        {left != null && !mine && <p className="left"><strong>{left ? `${places(left)} left` : `The first ${early.places} places are taken`}</strong>{!left && ' You can still join the list, but these extras are for the first ones.'}</p>}
        <label className="field" htmlFor="e-name">Business name<input id="e-name" required minLength={2} maxLength={80} autoComplete="organization" placeholder="Mama Tee Kitchen" value={business} onChange={(e) => setBusiness(e.target.value)} /></label>
        <StatePick value={state} onChange={setState} />
        <label className="field" htmlFor="e-plan">What would you like people to do for you? (optional)<textarea id="e-plan" rows={2} maxLength={300} placeholder="Open my new shop with dancers and a banner in February" value={plan} onChange={(e) => setPlan(e.target.value)} /></label>
        <div className="btns"><button className="btn" disabled={busy}>{busy ? 'Saving…' : mine ? 'Save' : 'Join the early list'}</button>{edit && <button type="button" className="text" onClick={() => setEdit(false)}>Go back</button>}</div>
      </form>}
    </section>
  );
}
const StatePick = ({ value, onChange }: { value: string; onChange: (s: string) => void }) => <AreaSelect value={null} only={{ value, onChange }} onPick={() => {}} />;
