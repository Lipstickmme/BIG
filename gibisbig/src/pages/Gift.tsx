import { useEffect, useMemo, useState } from 'react';
import { inside } from '../../shared/packages.ts';
import { checkGift, checkPick, hoursText, MAX_GIFT_MESSAGE, naira, RUSH_HOURS, rushLabel, type CampaignSpec, type Gift } from '../../shared/pricing.ts';
import { api } from '../api.ts';
import { DEFAULT_DESIGN, PALETTE } from '../design.ts';
import { GiftCard } from '../GiftCard.tsx';
import { gifting, keepDesign, lastDesign, type GiftDraft } from '../gifts.ts';
import { snapshot, type Design } from '../scene.ts';
import { Stage } from '../Stage.tsx';
import { Chips, Contact, Loading, niceDate, Photo, shortState, startFresh, useAction, useApp } from '../ui.tsx';

/** Where a gift starts: who it is for and what the card says. The builder does the rest. */
export function GiftStart() {
  const app = useApp(), { small } = app.settings;
  const [g, setG] = useState<GiftDraft>(() => gifting.get() ?? { to: '', business: '', from: app.user?.name.split(' ')[0] ?? '', message: '', how: 'theirs' });
  const set = (p: Partial<GiftDraft>) => setG({ ...g, ...p });
  const start = (page: 'small' | 'packages' | 'studio') => {
    const problem = checkGift(g) ?? (g.business.trim() ? null : 'Add the name of their business.');
    if (problem) { app.toast(problem, true); document.getElementById('gift-form')?.scrollIntoView({ behavior: 'smooth' }); return; }
    const old = gifting.get();
    if (page === 'studio' && !old) startFresh();
    gifting.set(g);
    // Coming back to change the card keeps the colours and message already chosen.
    keepDesign(old ? { ...lastDesign(), name: g.business } : { ...DEFAULT_DESIGN, name: g.business });
    app.go(page);
  };
  return (
    <main className="page gift">
      <h1>Gift a campaign</h1>
      <p className="lead">Don’t just say you support their business. Send them a crowd.</p>
      <div className="gift-two">
        <form id="gift-form" onSubmit={(e) => e.preventDefault()}>
          <h2>Who is it for?</h2>
          <label className="field" htmlFor="g-to">Their name<input id="g-to" maxLength={60} placeholder="Mum" value={g.to} onChange={(e) => set({ to: e.target.value })} /></label>
          <label className="field" htmlFor="g-biz">Their business<input id="g-biz" maxLength={60} placeholder="Mama Tee Kitchen" value={g.business} onChange={(e) => set({ business: e.target.value })} /></label>
          <label className="field" htmlFor="g-msg">Your message to them<textarea id="g-msg" rows={3} maxLength={MAX_GIFT_MESSAGE} placeholder="You fed the whole street for years. Now the street is coming to you." value={g.message} onChange={(e) => set({ message: e.target.value })} /></label>
          <label className="field" htmlFor="g-from">From<input id="g-from" maxLength={60} placeholder="Ada" value={g.from} onChange={(e) => set({ from: e.target.value })} /></label>
          <h2>Who picks the day?</h2>
          <Chips label="Who picks the day" value={g.how} onChange={(how) => set({ how })} options={[['theirs', 'They pick'], ['surprise', 'Full surprise']]} />
          {g.how === 'theirs' ? <p className="spaced">You pay, then send them the card on WhatsApp. They open it and pick the day, the spot and the words on the prints.</p> : <>
            <p className="spaced">You pick everything. Before any worker sees the job, we call to make sure it is welcome. If they say no, you get all your money back.</p>
            <label className="field" htmlFor="g-call">Who should we call to agree it?<input id="g-call" type="tel" maxLength={30} placeholder="0803 123 4567" value={g.call ?? ''} onChange={(e) => set({ call: e.target.value })} />
              <small>Someone at the shop who can keep a secret. We use this number only to arrange the gift.</small></label></>}
        </form>
        <div className="gift-see"><GiftCard to={g.to} from={g.from} message={g.message} /></div>
      </div>
      <h2>Now choose the campaign</h2>
      <div className="gift-go">
        {small.on && <button className="btn" onClick={() => start('small')}>Small business package, {naira(small.price)}{small.lagosOnly && ', Lagos'}</button>}
        <button className="btn dark" onClick={() => start('packages')}>See bigger packages</button>
        <button className="btn ghost" onClick={() => start('studio')}>Build it myself</button>
      </div>
    </main>
  );
}

interface Opened extends Gift {
  title: string; thumb: string | null; area: string; state: string; hours: number; spec: CampaignSpec; picked: boolean; done: boolean;
  date: string | null; start: string | null; meeting: string | null; design: Design | null; first: string; photos: string[];
}
/** The page behind the link on the card. No account is needed. */
export function GiftOpen({ id }: { id: string }) {
  const [g, setG] = useState<Opened | null>(null), [error, setError] = useState('');
  const load = () => { setError(''); return api<Opened>('gift', { key: id }).then(setG, (e) => setError(e.message)); };
  useEffect(() => { void load(); }, [id]);
  if (!g) return <main className="page gift"><Loading text="Opening your gift…" error={error} retry={load} /></main>;
  return (
    <main className="page gift opened">
      <GiftCard {...g} />
      {g.done ? <section><h2>What a day!</h2><p>{g.photos.length ? 'Here are the photos your crew sent.' : 'Your campaign is finished.'}</p></section>
        : g.picked ? <section><h2>{g.how === 'theirs' ? 'You are all set' : 'Your surprise'}</h2><p className="gift-when"><strong>{niceDate(g.date!)}, {g.start}</strong><br />{hoursText(g.hours)} in {g.area}, {shortState(g.state)}</p>
          {g.meeting && <p>Your crew meets at: {g.meeting}. To change anything, ask {g.from}.</p>}</section>
          : <section><h2>{g.from} got you a crew</h2><p>Real people will be out in {g.area}, {shortState(g.state)}, for {g.title}. It is all paid for.</p></section>}
      <ul className="ticks">{g.spec.people > 0 && <li>{g.spec.people === 1 ? '1 person' : `${g.spec.people} people`} to show your name</li>}{inside(g.spec).map((x) => <li key={x}>{x}</li>)}</ul>
      {g.photos.length > 0 && <ul className="shots">{g.photos.map((p) => <li key={p}><Photo id={p} gift={id} alt={`The crew at work for ${g.title}`} /></li>)}</ul>}
      {!g.picked && <Pick id={id} g={g} onSaved={load} />}
    </main>
  );
}

function Pick({ id, g, onSaved }: { id: string; g: Opened; onSaved: () => Promise<unknown> }) {
  const app = useApp(), [act, busy] = useAction(), small = g.spec.pack === 'small';
  const [d, setD] = useState<Design>(() => ({ ...DEFAULT_DESIGN, name: g.title, ...g.design, art: {} })), look = (p: Partial<Design>) => setD((x) => ({ ...x, ...p }));
  const [date, setDate] = useState(''), [start, setStart] = useState(small ? '07:00' : '09:00'), [meeting, setMeeting] = useState('');
  const spec = useMemo(() => g.spec, [g]);
  const save = () => {
    const problem = checkPick({ name: d.name, date, start, meeting }, small, g.first);
    if (problem) { app.toast(problem, true); document.getElementById(!d.name.trim() ? 'gp-name' : !meeting.trim() && date ? 'gp-meet' : 'gp-date')?.focus(); return; }
    void act(async () => {
      const { name, line, contact, bg, ink } = d;
      await api('pickGift', { key: id, name, line, contact, bg, ink, date, start, meeting, thumb: await snapshot(spec, d, 'junction') });
      await onSaved(); scrollTo(0, 0);
    }, 'Done! We are getting your crew ready.');
  };
  return (
    <form className="gift-pick" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <h2>What should it say?</h2>
      <div className="gift-stage"><Stage spec={spec} design={d} place="junction" label={`Your crew holding the name ${d.name}`} /></div>
      <label className="field" htmlFor="gp-name">Name to print<input id="gp-name" maxLength={60} value={d.name} onChange={(e) => look({ name: e.target.value })} /></label>
      <label className="field" htmlFor="gp-line">Short message<input id="gp-line" maxLength={80} placeholder="Now open, come and chop!" value={d.line} onChange={(e) => look({ line: e.target.value })} /></label>
      <Contact id="gp-contact" value={d.contact} onChange={(contact) => look({ contact })} />
      <div className="swatches" role="group" aria-label="Colours">{PALETTE.map(([bg, ink]) => <button type="button" key={bg} aria-label={`Colours ${bg} and ${ink}`} aria-pressed={d.bg === bg && d.ink === ink} style={{ background: bg, color: ink }} onClick={() => look({ bg, ink })}>A</button>)}</div>
      <h2>When and where?</h2>
      <div className="two">
        <label className="field" htmlFor="gp-date">Day<input id="gp-date" type="date" min={g.first} value={date} onChange={(e) => setDate(e.target.value)} /><small>From {niceDate(g.first)}, so we have time to print.</small></label>
        {!small && <label className="field" htmlFor="gp-start">Start time<input id="gp-start" type="time" value={start} onChange={(e) => setStart(e.target.value)} /></label>}
      </div>
      {small && <Chips label="Time" value={start as keyof typeof RUSH_HOURS} onChange={setStart} options={(Object.keys(RUSH_HOURS) as (keyof typeof RUSH_HOURS)[]).map((k) => [k, rushLabel(k, g.hours)])} />}
      <label className="field spaced" htmlFor="gp-meet">Where in {g.area}? (only your crew sees this)<input id="gp-meet" maxLength={200} placeholder="In front of my shop, 12 Allen Avenue" value={meeting} onChange={(e) => setMeeting(e.target.value)} /></label>
      <p className="small">Check it before you send. You pick once, and then we start printing.</p>
      <button className="btn wide" disabled={busy}>{busy ? 'Saving…' : 'This is my day'}</button>
    </form>
  );
}
