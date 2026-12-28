import { useState } from 'react';
import { DAYS, listOf, SKILLS, type Day, type Skill } from '../../shared/config.ts';
import { api } from '../api.ts';
import { Chips, Dialog, niceDate, shortState, useAction, useApp } from '../ui.tsx';
import { Download, useList } from './Team.tsx';

const STAGE: Record<string, string> = { applied: 'Applied', vetted: 'Vetted', trained: 'Trained', declined: 'Turned down' };
const ID: Record<string, string> = { approved: 'ID accepted', pending: 'ID waiting for you, under To do', rejected: 'ID sent back' };

/** The team moves workers from applied to vetted to trained, and sees which businesses joined early. */
export function TeamCrew() {
  const [side, setSide] = useState<'workers' | 'firms'>('workers');
  return <><Chips label="Which list" value={side} onChange={setSide} options={[['workers', 'Workers'], ['firms', 'Early businesses']]} />{side === 'workers' ? <Workers /> : <Firms />}</>;
}

function Workers() {
  const { settings: { recruit } } = useApp();
  const [q, setQ] = useState(''), [stage, setStage] = useState('applied'), [skill, setSkill] = useState(''), [open, setOpen] = useState<any>(null);
  const { rows, foot, reload, info } = useList('adminCrew', { q, stage, skill }), n = info?.counts;
  return <>
    {n && <div className="nums spaced"><div><strong>{n.applied + n.vetted + n.trained} of {n.open}</strong>open places taken</div><div><strong>{n.reserve}</strong>kept in reserve, only the team sees this</div><div><strong>{n.vetted + n.trained}</strong>vetted, {n.trained} of them trained</div><div><strong>{n.waiting}</strong>on the waiting list</div></div>}
    {n && <p>{n.shown} vetted {n.shown === 1 ? 'person is' : 'people are'} ready for the public list. {n.shown >= recruit.showFrom ? 'It is open to everyone.' : `It opens to everyone at ${recruit.showFrom}.`}{n.photos > 0 && ` ${n.photos} ${n.photos === 1 ? 'photo is' : 'photos are'} waiting for you to look at.`} Places, the reserve, the training questions and the opening number are in Prices and settings.</p>}
    <div className="find">
      <label className="field" htmlFor="k-q">Search<input id="k-q" type="search" placeholder="Name, phone or state" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <label className="field" htmlFor="k-s">Show<select id="k-s" value={stage} onChange={(e) => setStage(e.target.value)}><option value="applied">Applied, to be vetted</option><option value="photo">Photos to look at</option><option value="vetted">Vetted, to be trained</option><option value="learned">Finished the training, to be marked as trained</option><option value="trained">Trained</option><option value="waiting">Waiting list</option><option value="declined">Turned down</option><option value="">Everyone</option></select></label>
      <label className="field" htmlFor="k-j">Available for<select id="k-j" value={skill} onChange={(e) => setSkill(e.target.value)}><option value="">Any job</option>{Object.entries(SKILLS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <Download what="crew" />
    </div>
    {rows && !rows.length && <p className="empty">Nobody here.</p>}
    <ul className="rows">{rows?.map((p) => <li key={p.id}><div><strong>{p.name}</strong><span>{p.phone} · {p.area}, {shortState(p.state)}</span><span>{ID[p.verified] ?? 'ID not sent yet'}{p.show ? p.photo_ok === 1 ? ' · photo is fine' : p.photo_ok === 2 ? ' · photo refused' : ' · photo to look at' : ' · does not want to be shown'}</span><span>{p.passed} of {p.questions} training questions passed</span><em>{p.place === 'waiting' ? `Waiting list, number ${p.n - n.open}` : STAGE[p.status]}</em></div><button className="btn small ghost" onClick={() => setOpen(p)}>Open</button></li>)}</ul>
    {foot}
    {open && <Person p={open} onClose={() => setOpen(null)} onDone={() => { setOpen(null); reload(); }} />}
  </>;
}

function Person({ p, onClose, onDone }: { p: any; onClose: () => void; onDone: () => void }) {
  const [act, busy] = useAction(); const [pic, setPic] = useState<{ photo: string; photo_at: string } | null>(null), [note, setNote] = useState(''), [no, setNo] = useState(false), [ok, setOk] = useState<number>(p.photo_ok);
  const move = (to: string, msg: string) => act(async () => { await api('adminMoveCrew', { user: p.id, to, note }); onDone(); }, msg);
  const judge = (fine: boolean) => act(async () => { await api('adminCheckPhoto', { user: p.id, at: pic!.photo_at, ok: fine }); setOk(fine ? 1 : 2); }, fine ? 'The photo is fine to show.' : 'We asked them for another photo.');
  const vet = p.verified === 'approved' && p.place === 'in';
  return (
    <Dialog title={p.name} onClose={onDone}>
      <p>{p.phone}<br />{p.area}, {shortState(p.state)}<br />Applied {niceDate(p.created_at.slice(0, 10))}</p>
      <p><strong>Available for:</strong> {listOf(p.skills).map((k) => SKILLS[k as Skill]).join(', ')}<br /><strong>Free on:</strong> {listOf(p.days).map((k) => DAYS[k as Day]).join(', ')}</p>
      {p.about && <p>“{p.about}”</p>}
      <p><strong>{ID[p.verified] ?? 'ID not sent yet'}</strong></p>
      <p><strong>Online training:</strong> {p.passed} of {p.questions} training questions passed</p>
      {!!p.show && (!pic ? <button className="btn small ghost" disabled={busy} onClick={() => act(async () => setPic(await api('adminCrewPhoto', { user: p.id })))}>Show their photo</button> : <div className="card"><img className="crew-photo" src={pic.photo} alt={`Photo ${p.name} chose for the crew list`} />
        {ok ? <p>{ok === 1 ? 'Fine to show.' : 'Refused.'}</p> : <p>Is this a clear, decent photo of one person?</p>}
        <div className="btns">{ok !== 1 && <button className="btn small" disabled={busy} onClick={() => judge(true)}>Fine to show</button>}{ok !== 2 && <button className="btn small ghost" disabled={busy} onClick={() => judge(false)}>Do not show</button>}</div></div>)}
      <h3>{p.place === 'waiting' ? 'On the waiting list' : STAGE[p.status]}</h3>
      {p.status === 'applied' && !vet && <p className="note">{p.place === 'waiting' ? 'A place has to open before you can vet them.' : 'Approve their ID and face under To do before you mark them as vetted.'}</p>}
      {p.status === 'vetted' && p.passed < p.questions && <p className="note">You can mark them as trained once they finish the training in the app.</p>}
      <div className="btns">
        {p.status === 'applied' && <button className="btn" disabled={busy || !vet} onClick={() => move('vetted', `${p.name} is vetted.`)}>Mark as vetted</button>}
        {p.status === 'vetted' && <button className="btn" disabled={busy || p.passed < p.questions} onClick={() => move('trained', `${p.name} is trained.`)}>Mark as trained</button>}
        {p.status === 'vetted' && <button className="btn small ghost" disabled={busy} onClick={() => move('applied', 'Moved back to applied.')}>Back to applied</button>}
        {p.status === 'trained' && <button className="btn small ghost" disabled={busy} onClick={() => move('vetted', 'Moved back to vetted.')}>Back to vetted</button>}
        {p.status === 'declined' ? <button className="btn" disabled={busy} onClick={() => move('applied', 'They are back at the end of the line.')}>Let them back in</button> : !no && <button className="text" onClick={() => setNo(true)}>Turn down</button>}
      </div>
      {no && <><label className="field spaced" htmlFor="k-note">Reason, which they will see (optional)<input id="k-note" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} /></label><button className="btn small ghost" disabled={busy} onClick={() => move('declined', 'Turned down. Their place is open again.')}>Turn down and free the place</button></>}
      <p><button className="text" onClick={onClose}>Close</button></p>
    </Dialog>
  );
}

function Firms() {
  const { settings: { early } } = useApp(); const [q, setQ] = useState(''); const { rows, foot } = useList('adminEarly', { q });
  return <>
    <p className="spaced">{early.offer ? 'The offer is on: the first campaign of each of these businesses has no no-show cover fee.' : 'The offer is off: these businesses pay the normal price. You can switch it on in Prices and settings, First businesses.'}</p>
    <div className="find"><label className="field" htmlFor="f-q">Search<input id="f-q" type="search" placeholder="Business, name, phone or state" value={q} onChange={(e) => setQ(e.target.value)} /></label><Download what="early" /></div>
    {rows && !rows.length && <p className="empty">No businesses yet.</p>}
    <ul className="rows">{rows?.map((e) => <li key={e.n}><div><strong>{e.n}. {e.business}</strong><span>{e.name}, <a href={`tel:${e.phone}`}>{e.phone}</a> · {shortState(e.state)}</span>{e.plan && <span>{e.plan}</span>}<em>{e.booked ? `${e.booked} paid ${e.booked === 1 ? 'campaign' : 'campaigns'}` : e.place === 'in' ? 'Has not booked yet' : `After the first ${early.places}`}</em></div></li>)}</ul>
    {foot}
  </>;
}
