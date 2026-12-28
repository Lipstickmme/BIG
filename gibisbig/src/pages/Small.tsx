import { useEffect, useMemo, useState } from 'react';
import { CAMPAIGN_KINDS, ELECTIONS, lastCampaignDay, type Election } from '../../shared/config.ts';
import { checkCampaign, earlyQuote, PICKED_LATER, hoursText, isExpress, naira, quoteCampaign, RUSH_HOURS, rushLabel, smallPackage, type CampaignSpec } from '../../shared/pricing.ts';
import { api } from '../api.ts';
import { AreaMap, AreaSelect } from '../AreaMap.tsx';
import type { Area } from '../areas.ts';
import { PALETTE } from '../design.ts';
import { GiftBar, useGift } from '../GiftCard.tsx';
import { gifting, keepDesign, lastDesign } from '../gifts.ts';
import { Offer, Stamp } from '../Promo.tsx';
import { snapshot, type Design } from '../scene.ts';
import { Stage } from '../Stage.tsx';
import { again, Chips, Contact, dayAfter, niceDate, readPicture, shortState, startFresh, useAction, useApp, useFreeCover } from '../ui.tsx';
import { Express, Tip } from './Studio.tsx';

type Start = keyof typeof RUSH_HOURS;

/** The fixed-price package: one small banner, one person, rush hour. */
export function Small() {
  const app = useApp(); const { settings, today } = app, { small } = settings; const [act, busy] = useAction();
  const [design, setDesign] = useState<Design>(() => ({ ...lastDesign(), ...again.design }));
  const [gift, notGift] = useGift(() => setDesign(lastDesign())), theirs = gift?.how === 'theirs';
  const [area, setArea] = useState<Area | null>(() => (again.spec?.lat != null && again.spec.lng != null ? { area: again.spec.area, state: again.spec.state, lat: again.spec.lat, lng: again.spec.lng } : null)), [start, setStart] = useState<Start>((again.spec?.start as Start) ?? '07:00'), [meeting, setMeeting] = useState(again.spec?.meeting ?? '');
  const [date, setDate] = useState(() => new Date(Date.parse(today) + 4 * 86400_000).toISOString().slice(0, 10));
  const [kind, setKind] = useState<CampaignSpec['kind']>(again.spec?.kind ?? 'business'), [election, setElection] = useState<Election>(again.spec?.election ?? 'national');
  useEffect(() => { if (!again.spec) return; again.spec = again.design = undefined; app.toast('Everything from last time is here. Check the date, then get your invoice.'); }, []);
  const [tip, setTip] = useState(again.spec?.tip ?? 0);
  const spec = useMemo(() => smallPackage({ title: '', tip, kind: gift && kind === 'political' ? 'business' : kind, election, date, start, meeting, area: area?.area ?? '', state: area?.state ?? '', lat: area?.lat ?? null, lng: area?.lng ?? null } as CampaignSpec, settings), [kind, election, date, start, meeting, area, tip, settings, gift]);
  const free = useFreeCover();
  const price = (free ? earlyQuote : quoteCampaign)(theirs ? { ...spec, ...PICKED_LATER } : spec, settings, Date.now()).total, soon = !theirs && isExpress(spec, settings, Date.now());
  const look = (p: Partial<Design>) => setDesign((d) => { const n = { ...d, ...p }; keepDesign(n); return n; });
  if (!small.on) return <main className="page"><h1>Small business package</h1><p className="empty">This package is not on sale right now. <a href="#studio" onClick={startFresh}>Build your own campaign</a>.</p></main>;
  const order = () => {
    const full = { ...spec, title: design.name }, problem = checkCampaign(theirs ? { ...full, ...PICKED_LATER } : full, today, settings);
    if (problem) { app.toast(problem, true); document.getElementById(!design.name.trim() ? 'm-name' : problem.includes('meeting') ? 'm-meet' : 'm-area')?.scrollIntoView({ behavior: 'smooth' }); return; }
    app.signedIn(() => void act(async () => { const { id } = await api('createCampaign', { spec: full, design, gift, thumb: await snapshot(full, design, 'junction') }); gifting.stop(); app.go(`invoice-${id}`); }));
  };
  return (
    <main className="studio">
      <section className="studio-stage"><Stage spec={spec} design={design} place="junction" label="One person holding your banner at a busy junction" /></section>
      <div className="studio-panel">
        {gift && <GiftBar gift={gift} stop={notGift} />}
        <h1>Small business package</h1>
        <Stamp />
        <p className="price-tag">{naira(price)} <span>all in{soon && ', with the express fee'}{tip > 0 && ', with your tip'}</span></p>
        <Offer />
        <ul className="ticks"><li>One printed banner, 3 × 2 ft</li><li>One person holding it in {gift ? 'their' : 'your'} area for {hoursText(small.hours)}</li><li>Rush hour, when the street is full</li><li>Printing and delivery included</li>{settings.cover.on && <li>If your person does not come, we look for a standby</li>}</ul>
        <section>
          <h2>{gift ? 'Their name on it' : 'Your name on it'}</h2>
          {theirs && <p>Start it off for them. They can change these words when they open your gift.</p>}
          <label className="field" htmlFor="m-name">Business name<input id="m-name" maxLength={60} placeholder="Mama Tee Kitchen" value={design.name} onChange={(e) => look({ name: e.target.value })} /></label>
          <label className="field" htmlFor="m-line">Short message<input id="m-line" maxLength={80} placeholder="Now open, come and chop!" value={design.line} onChange={(e) => look({ line: e.target.value })} /></label>
          <Contact id="m-contact" value={design.contact} onChange={(contact) => look({ contact })} />
          <div className="swatches" role="group" aria-label="Colours"><span className="swatch-tip">Tap a colour. Your crew changes into it.</span>{PALETTE.map(([bg, ink]) => <button type="button" key={bg} aria-label={`Colours ${bg} and ${ink}`} aria-pressed={design.bg === bg && design.ink === ink} style={{ background: bg, color: ink }} onClick={() => look({ bg, ink })}>A</button>)}</div>
          {!theirs && <label className="btn ghost">Upload my design<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void act(async () => look({ art: { banner: await readPicture(f) } }), 'Your artwork is on.'); }} /></label>}
        </section>
        <section id="m-area">
          <h2>{theirs ? 'Where is their business?' : 'Where and when'}</h2>
          <AreaMap value={area} onPick={setArea} />
          <AreaSelect value={area} onPick={setArea} />
          {small.lagosOnly && <p className="small">This price is for Lagos for now.</p>}
          {!theirs && <><label className="field" htmlFor="m-date">Date<input id="m-date" type="date" min={dayAfter(today)} value={date} onChange={(e) => setDate(e.target.value)} /></label>
          <Express spec={spec} />
          <Chips label="Time" value={start} onChange={setStart} options={(Object.keys(RUSH_HOURS) as Start[]).map((k) => [k, rushLabel(k, small.hours)])} />
          <label className="field spaced" htmlFor="m-meet">Exact spot (only the worker sees this)<input id="m-meet" maxLength={200} placeholder="In front of my shop, 12 Allen Avenue" value={meeting} onChange={(e) => setMeeting(e.target.value)} /></label></>}
          <label className="field" htmlFor="m-kind">Who is it for?<select id="m-kind" value={spec.kind} onChange={(e) => setKind(e.target.value as typeof kind)}>{Object.entries(CAMPAIGN_KINDS).filter(([k]) => !gift || k !== 'political').map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          {spec.kind === 'political' && <div className="note"><label className="field" htmlFor="m-elec">Which election?<select id="m-elec" value={election} onChange={(e) => setElection(e.target.value as Election)}>{Object.entries(ELECTIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label><p>The last campaign day is <strong>{niceDate(lastCampaignDay(settings.elections[election]))}</strong>.</p></div>}
        </section>
        <Tip value={tip} workers={1} onChange={setTip} />
        <p>Need more people, flags or a bigger banner? <a href="#studio" onClick={gift ? undefined : startFresh}>Build your own campaign</a>.</p>
      </div>
      <div className="paybar"><div><small>{area ? `${area.area}, ${shortState(area.state)}` : 'Pick your area'}</small><strong>{naira(price)}</strong></div><button className="btn" disabled={busy} onClick={order}>{busy ? 'Making your invoice…' : 'Get my invoice'}</button></div>
    </main>
  );
}
