import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { BANNER_SIZES, CAMPAIGN_KINDS, ELECTIONS, FLAG_SIZES, lastCampaignDay, MAX_EXOTIC, POSTER_SIZES, SPECIALS, type Election, VEHICLE_NOTE, VENUES, type Venue } from '../../shared/config.ts';
import { bannerPrice, checkCampaign, earlyQuote, PICKED_LATER, holdersFor, isExpress, MAX_TIP, naira, PACKS_EACH, peopleFor, performersFor, posterPrice, quoteCampaign, rolesFor, type CampaignSpec } from '../../shared/pricing.ts';
import { blankCampaign, PACKAGES } from '../../shared/packages.ts';
import { api, DEMO } from '../api.ts';
import { AreaMap, AreaSelect } from '../AreaMap.tsx';
import type { Area } from '../areas.ts';
import { PALETTE } from '../design.ts';
import { GiftBar, useGift } from '../GiftCard.tsx';
import { gifting, keepDesign, lastDesign } from '../gifts.ts';
import { Icon, type IconName } from '../icons.tsx';
import { PLACES, snapshot, type ArtSlot, type Design, type Place } from '../scene.ts';
import { Stage } from '../Stage.tsx';
import { again, Chips, Contact, Count, dayAfter, niceDate, readPicture, Stepper, stored, useAction, useApp, useFreeCover, WhatsApp } from '../ui.tsx';

/** A part of the builder that stays folded until it is needed. The badge shows what is already in it. */
function Group({ title, note, count, id, start = false, children }: { title: string; note: string; count: number; id?: string; start?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(start);
  return <details id={id} className="group" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}><summary><span><strong>{title}</strong><small>{note}</small></span>{count > 0 && <b>{count} added</b>}</summary>{children}</details>;
}
const TIPS = [0, 500, 1000, 2000];
/** An extra amount for every worker, from the customer. Optional, and never part of the starting price. */
export function Tip({ value, workers, onChange }: { value: number; workers: number; onChange: (tip: number) => void }) {
  const [typed, setTyped] = useState(value && !TIPS.includes(value) ? String(value) : '');
  return (
    <section>
      <h2>Add a tip for your crew?</h2>
      <p>Only if you want to. Each worker gets the full amount on top of their pay, and we take no fee from it.</p>
      <Chips label="Tip for each worker" value={typed ? '' : String(value)} onChange={(v) => { setTyped(''); onChange(Number(v)); }} options={TIPS.map((n) => [String(n), n ? naira(n) : 'No tip'])} />
      <label className="field spaced" htmlFor="c-tip">Or your own amount for each worker, in naira<input id="c-tip" inputMode="numeric" autoComplete="off" placeholder="1500" value={typed} onChange={(e) => { const t = e.target.value.replace(/\D/g, '').slice(0, 6), n = Math.min(MAX_TIP, Number(t)); setTyped(t && String(n)); onChange(n); }} /></label>
      {value > 0 && workers > 0 && <p className="small">{naira(value)} × {workers} {workers === 1 ? 'worker' : 'workers'} = <strong>{naira(value * workers)}</strong>. If a place stays empty, that tip comes back to you.</p>}
    </section>
  );
}
/** Says what booking late costs, beside the date, so it is not a surprise on the bill. */
export function Express({ spec }: { spec: CampaignSpec }) {
  const { settings } = useApp(), { express } = settings;
  if (!express.on) return null;
  return isExpress(spec, settings, Date.now()) ? <p className="note">This starts in under {express.hours} hours, so a {express.percent}% express fee is added. Choose a later date to avoid it.</p>
    : <p className="small">Starting in under {express.hours} hours adds a {express.percent}% express fee.</p>;
}
const VEHICLES = [['car', 'cars', 'Car'], ['supercar', 'supercars', 'Supercar'], ['truck', 'trucks', 'Truck'], ['bus', 'buses', 'Bus']] as const;
/** Exotic dancers come without any other crew, so adding them takes the rest out. */
const ALONE: Partial<CampaignSpec> = { people: 0, banners: 0, flags: 0, posters: 0, dancers: 0, talkers: 0, mascots: 0, flyerPacks: 0, creators: 0, charity: 0, shirts: false, caps: false, bandanas: false, paint: false, from: undefined };
const POWER: [number, string][] = [[2, 'Warming up'], [5, 'Turning heads'], [10, 'Street talk'], [25, 'Traffic stopper'], [60, 'Talk of the town'], [Infinity, 'Absolutely BIG']];

const Tile = ({ icon, name, price, count, on, max = 500, children }: { max?: number; icon: IconName; name: string; price: string; count: number; on: (n: number) => void; children?: ReactNode }) => (
  <div className={`tile${count ? ' on' : ''}`}>
    <button type="button" className="tile-add" onClick={() => on(Math.min(max, count + 1))} aria-label={`Add: ${name}`}><Icon name={icon} size={52} /><strong>{name}</strong><small>{price}</small></button>
    <Stepper label={name} value={count} max={max} onChange={on} />
    {children}
  </div>
);
const Wear = ({ icon, name, price, on, toggle }: { icon: IconName; name: string; price: number; on: boolean; toggle: () => void }) => (
  <button type="button" className="wear" aria-pressed={on} onClick={toggle}><Icon name={icon} size={44} /><strong>{name}</strong><small>{naira(price)} each</small></button>
);

export function Studio() {
  const app = useApp(); const { settings, today } = app;
  const [act, busy] = useAction();
  const [spec, setSpec] = useState<CampaignSpec>(() => { const s = again.spec ? { ...blankCampaign(today), ...again.spec } : { ...blankCampaign(today), ...stored.get<Partial<CampaignSpec>>('gibisbig-spec', {}) }; return s.date > today ? s : { ...s, date: blankCampaign(today).date }; });
  const [design, setDesign] = useState<Design>(() => ({ ...lastDesign(), ...again.design }));
  const [gift, notGift] = useGift(() => setDesign(lastDesign())), theirs = gift?.how === 'theirs';
  const [place, setPlace] = useState<Place>(() => { const p = stored.get<{ place: Place }>('gibisbig-look', { place: 'junction' }).place; return PLACES[p] ? p : 'junction'; });
  // Set by "Customise more" on a package card.
  const [jump] = useState(() => stored.get<{ jump?: string }>('gibisbig-look', {}).jump);
  useEffect(() => { if (jump) setTimeout(() => document.getElementById(jump)?.scrollIntoView(), 80); }, []);
  useEffect(() => { if (!again.spec) return; again.spec = again.design = undefined; app.toast('Everything from last time is here. Check the date, then get your invoice.'); }, []);
  const [slot, setSlot] = useState<ArtSlot>('all');
  // A saved draft may hold things the team has since taken off sale.
  useEffect(() => setSpec((s) => {
    const { sell, limits } = settings, flag = s.flagSize === 'big' ? 'flagBig' : 'flagSmall';
    return {
      ...s, banners: sell.banner ? s.banners : 0, posters: sell.poster ? s.posters : 0, mascots: sell.mascot ? s.mascots : 0, flyerPacks: sell.flyer ? s.flyerPacks : 0,
      shirts: s.shirts && sell.shirt, caps: s.caps && sell.cap, bandanas: s.bandanas && sell.bandana,
      food: sell.food ? s.food : 0, djs: sell.dj ? s.djs : 0, cakes: sell.cake ? s.cakes : 0, balloons: sell.balloons ? s.balloons : 0, saxes: sell.sax ? s.saxes : 0, violins: sell.violin ? s.violins : 0, bands: sell.band ? s.bands : 0, charity: sell.charity ? s.charity : 0, bouncers: sell.bouncer ? s.bouncers : 0, creators: sell.creator ? s.creators : 0, cars: sell.car ? s.cars : 0, supercars: sell.supercar ? s.supercars : 0, trucks: sell.truck ? s.trucks : 0, buses: sell.bus ? s.buses : 0, paint: s.paint && sell.paint,
      ...Object.fromEntries(SPECIALS.map((x) => [x.field, sell[x.id] ? s[x.field] ?? 0 : 0])), exotics: sell.exotic && !gift ? s.exotics ?? 0 : 0, kind: gift && s.kind === 'political' ? 'business' : s.kind,
      flags: sell.flagBig || sell.flagSmall ? s.flags : 0, flagSize: sell[flag] ? s.flagSize : s.flagSize === 'big' ? 'small' : 'big',
      hours: Math.min(limits.maxHours, Math.max(limits.minHours, s.hours)),
    };
  }), [settings, !!gift]);
  const set = (p: Partial<CampaignSpec>) => setSpec((s) => ({ ...s, ...p }));
  const look = (p: Partial<Design>) => setDesign((d) => ({ ...d, ...p }));
  useEffect(() => stored.set('gibisbig-spec', spec), [spec]);
  useEffect(() => keepDesign(design), [design]);

  useEffect(() => stored.set('gibisbig-look', { place }), [place]);

  // Delivery is in the price from the start, so it does not jump when an area is picked.
  /** Giving out food needs hands, so the crew grows with the packs. */
  const give = (n: number) => set({ charity: n, people: Math.max(spec.people, Math.ceil(n / PACKS_EACH)) });
  const free = useFreeCover();
  const quote = useMemo(() => (free ? earlyQuote : quoteCampaign)({ ...spec, ...(theirs ? PICKED_LATER : {}), state: spec.state || 'Lagos' }, settings, Date.now()), [spec, settings, free, theirs]);
  const pack = PACKAGES.find((x) => x.id === spec.from), party = spec.kind === 'celebration', charity = spec.kind === 'charity', farther = settings.delivery.other - settings.delivery.lagos;
  const exotic = (n: number) => {
    if (n && !spec.exotics && (people || spec.shirts || spec.creators || spec.charity || spec.flyerPacks)) app.toast('Exotic dancers are booked on their own, so we took the rest of the crew out.');
    set({ exotics: n, ...(n && !spec.exotics ? ALONE : {}) });
  };
  /** Sends the picture itself where the phone allows it, and saves it where it does not. */
  const share = () => act(async () => {
    const file = new File([await (await fetch(await snapshot(spec, design, place, 1080, 760))).blob()], 'my-gibisbig-campaign.jpg', { type: 'image/jpeg' });
    const text = `See my campaign on GIBISBIG${DEMO ? '' : `: ${location.origin}/${app.user ? `?ref=${app.user.ref_code}` : ''}`}`;
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text }).catch((e) => { if (e.name !== 'AbortError') throw new Error('Your phone could not share it. Try again.'); }); return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    app.toast('Picture saved. You can now send it on WhatsApp.');
  });
  const people = peopleFor(spec), crowd = people + performersFor(spec), roles = rolesFor(spec), busyHands = people - roles.wear;
  const area: Area | null = spec.lat != null && spec.lng != null ? { area: spec.area, state: spec.state, lat: spec.lat, lng: spec.lng } : null;
  const political = spec.kind === 'political';
  const step = POWER.findIndex(([n]) => crowd <= n);
  const p = settings.prices, x = settings.extras, r = settings.rates, sell = settings.sell, { minHours, maxHours } = settings.limits;

  const submit = () => {
    const full = { ...spec, title: design.name };
    const problem = checkCampaign(theirs ? { ...full, ...PICKED_LATER } : full, today, settings);
    if (problem) { app.toast(problem, true); document.getElementById(!design.name.trim() ? 'your-name' : problem.includes('xotic') ? 'exotic' : problem.includes('Masq') || problem.includes('person') ? 'your-crew' : problem.includes('meeting') ? 'c-meet' : 'your-area')?.scrollIntoView({ behavior: 'smooth' }); return; }
    app.signedIn(() => void act(async () => {
      const thumb = await snapshot(full, design, place);
      const { id } = await api('createCampaign', { spec: full, design, thumb, gift });
      gifting.stop();
      app.go(`invoice-${id}`);
    }));
  };
  const upload = (f?: File) => f && act(async () => { const url = await readPicture(f); setDesign((d) => ({ ...d, art: { ...d.art, [slot]: url } })); }, 'Your artwork is on.');

  return (
    <main className="studio">
      <section className="studio-stage">
        <Stage spec={spec} design={design} place={place} label={`Preview: ${crowd} people, ${spec.banners} banners, ${spec.flags} flags and ${spec.posters} posters at a ${PLACES[place].label.toLowerCase()}`} />
        <div className="stage-top"><Chips label="Background" value={place} onChange={setPlace} options={(Object.keys(PLACES) as Place[]).map((k) => [k, PLACES[k].label])} /></div>
        <div className="power" aria-label={`Crew of ${crowd}: ${POWER[step][1]}`}>
          <span>{crowd} {crowd === 1 ? 'person' : 'people'}</span><i>{POWER.map((_, i) => <b key={i} className={i <= step ? 'lit' : ''} />)}</i><strong key={step}>{POWER[step][1]}</strong>
        </div>
      </section>

      <div className="studio-panel">
        {gift && <GiftBar gift={gift} stop={notGift} />}
        <h1>{pack ? pack.name : 'Build your campaign'}</h1>
        <p className="small">{pack ? 'Your package is loaded. Put your name on it, add what you like, and pick your area. ' : 'Not sure where to start? '}<a href="#packages">{pack ? 'See other packages' : 'Pick a ready-made package'}</a></p>

        <section id="your-name">
          <h2>{party || gift ? 'Their name on it' : 'Your name on it'}</h2>
          {theirs && <p>Start it off for them. They can change these words when they open your gift.</p>}
          <div className="two">
            <label className="field" htmlFor="d-name">{party ? 'Name on the banner' : charity ? 'Charity or sponsor name' : 'Business or campaign name'}<input id="d-name" maxLength={60} placeholder={party ? 'Ada' : charity ? 'Helping Hands Lagos' : 'Mama Tee Kitchen'} value={design.name} onChange={(e) => look({ name: e.target.value })} /></label>
            <label className="field" htmlFor="d-line">Short message<input id="d-line" maxLength={80} placeholder={party ? 'Happy birthday!' : charity ? 'Free food today' : 'Now open, come and chop!'} value={design.line} onChange={(e) => look({ line: e.target.value })} /></label>
            <Contact id="d-contact" value={design.contact} party={party} onChange={(contact) => look({ contact })} />
          </div>
          <div className="swatches" role="group" aria-label="Colours"><span className="swatch-tip">Tap a colour. Your crew changes into it.</span>
            {PALETTE.map(([bg, ink]) => <button type="button" key={bg} aria-label={`Colours ${bg} and ${ink}`} aria-pressed={design.bg === bg && design.ink === ink} style={{ background: bg, color: ink }} onClick={() => look({ bg, ink })}>A</button>)}
            <label className="mix">Background<input type="color" value={design.bg} onChange={(e) => look({ bg: e.target.value })} /></label>
            <label className="mix">Letters<input type="color" value={design.ink} onChange={(e) => look({ ink: e.target.value })} /></label>
          </div>
          {!theirs && <div className="upload">
            <label className="btn ghost">Upload my design<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ''; }} /></label>
            <label>for <select value={slot} onChange={(e) => setSlot(e.target.value as ArtSlot)}><option value="all">everything</option><option value="banner">banners</option><option value="flag">flags</option><option value="poster">posters</option><option value="shirt">shirts</option></select></label>
            {Object.keys(design.art).length > 0 && <button type="button" className="text" onClick={() => look({ art: {} })}>Remove uploads</button>}
          </div>}
        </section>

        <section id="your-crew">
          <h2>Tap to add. Watch them appear.</h2>
          <div className="tiles">
            <Tile icon="people" name="People" price={`${naira(r.wear)} per hour`} count={people} on={(n) => set({ people: Math.max(busyHands, n) })}><small className="hint">{roles.wear ? `${roles.wear} free to hold something` : 'Everyone has a job'}</small></Tile>
            {sell.banner && <Tile icon="banner" name="Banner" price={naira(bannerPrice(spec.bannerW, spec.bannerH, settings))} count={spec.banners} on={(n) => set({ banners: n })}><small className="hint">Needs {holdersFor(spec.bannerW, spec.bannerH)} people each</small></Tile>}
            {(sell.flagSmall || sell.flagBig) && <Tile icon="flag" name="Flag" price={naira(spec.flagSize === 'big' ? p.flagBig : p.flagSmall)} count={spec.flags} on={(n) => set({ flags: n })}><Chips label="Flag size" value={spec.flagSize} onChange={(flagSize) => set({ flagSize })} options={(['small', 'big'] as const).filter((k) => sell[k === 'big' ? 'flagBig' : 'flagSmall']).map((k) => [k, FLAG_SIZES[k].note])} /></Tile>}
            {sell.poster && <Tile icon="poster" name="Poster" price={naira(posterPrice(spec.posterSize, settings))} count={spec.posters} on={(n) => set({ posters: n })}><Chips label="Poster size" value={spec.posterSize} onChange={(posterSize) => set({ posterSize })} options={(['A2', 'A1', 'A0'] as const).map((k) => [k, POSTER_SIZES[k].label])} /></Tile>}
            <Tile icon="dance" name="Dancer" price={`${naira(r.dance)} per hour`} count={spec.dancers} on={(n) => set({ dancers: n })} />
            <Tile icon="talk" name="Talker" price={`${naira(r.talk)} per hour`} count={spec.talkers} on={(n) => set({ talkers: n })}><small className="hint">Chats to customers</small></Tile>
            {!political && sell.mascot && <Tile icon="mascot" name="Mascot" price={`${naira(r.mascot)} per hour + suit`} count={spec.mascots} on={(n) => set({ mascots: n })} />}
            {sell.flyer && <Tile icon="flyer" name="500 flyers" price={naira(p.flyerPack)} count={spec.flyerPacks} on={(n) => set({ flyerPacks: n })} />}
          </div>
          {sell.banner && spec.banners > 0 && <Group title="Banner size" note={`${spec.bannerW} × ${spec.bannerH} ft now`} count={0}>
          <div className="sizes" role="group" aria-label="Banner size">
            {BANNER_SIZES.map(([w, h]) => (
              <button type="button" key={`${w}x${h}`} aria-pressed={spec.bannerW === w && spec.bannerH === h} onClick={() => set({ bannerW: w, bannerH: h, banners: Math.max(1, spec.banners) })}>
                <i style={{ width: 8 + w * 1.9, height: 5 + h * 2.6, background: design.bg }} /><strong>{w} × {h} ft</strong><small>{holdersFor(w, h)} people</small><small>{naira(bannerPrice(w, h, settings))}</small>
              </button>
            ))}
          </div>
          <div className="custom">Your own size
            <Stepper label="Banner width in feet" value={spec.bannerW} min={3} max={60} onChange={(bannerW) => set({ bannerW })} /> ft wide
            <Stepper label="Banner height in feet" value={spec.bannerH} min={2} max={20} onChange={(bannerH) => set({ bannerH })} /> ft tall
          </div></Group>}
          <Group title="Dress the crew" note="Shirts, caps, bandanas, face paint" count={[spec.shirts, spec.caps, spec.bandanas, spec.paint].filter(Boolean).length}>
          <div className="wears">
            {sell.shirt && <Wear icon="shirt" name="Shirts" price={p.shirt} on={spec.shirts} toggle={() => set({ shirts: !spec.shirts })} />}{sell.cap && <Wear icon="cap" name="Caps" price={p.cap} on={spec.caps} toggle={() => set({ caps: !spec.caps })} />}{sell.bandana && <Wear icon="bandana" name="Bandanas" price={p.bandana} on={spec.bandanas} toggle={() => set({ bandanas: !spec.bandanas })} />}
            {sell.paint && <Wear icon="paint" name="Face paint" price={x.paint} on={spec.paint} toggle={() => set({ paint: !spec.paint })} />}
          </div>
          {spec.paint && <p className="small">We paint your two colours on faces and arms. Workers see this before they join, and only people who agree are painted.</p>}
          </Group>
          {sell.creator && !political && <Group title="Content creator" note="Films it and posts it on TikTok" count={spec.creators}>
          <div className="tiles"><Tile icon="creator" name="TikTok creator" price={`${naira(settings.creator.price)} per hour`} count={spec.creators} max={10} on={(creators) => set({ creators })}><small className="hint">1 posted video each</small></Tile></div>
          <p className="small">They come to your campaign, film it, and post one video on their own TikTok, marked as paid promotion. They post after you say yes, and you get the link. A video can do well without many followers, but nobody can promise views.</p>
          <p className="small">Adverts in Nigeria need approval from the regulator, ARCON, before they are posted. Getting it is up to you.</p></Group>}
          {(sell.dj || sell.sax || sell.violin || sell.band || sell.food || sell.charity || sell.cake || sell.balloons) && <Group title="Music, food and party" note="DJ, saxophone, violin, band, food, cake, balloons" count={[spec.djs, spec.saxes, spec.violins, spec.bands, spec.charity, spec.food, spec.cakes, spec.balloons].filter(Boolean).length}>
          <div className="tiles">
            {sell.dj && <Tile icon="dj" name="Mobile DJ" price={`${naira(x.dj)} per hour`} count={spec.djs} max={5} on={(djs) => set({ djs })}><small className="hint">Brings their own sound</small></Tile>}
            {sell.sax && <Tile icon="sax" name="Saxophonist" price={`${naira(x.sax)} per hour`} count={spec.saxes} max={10} on={(saxes) => set({ saxes })} />}
            {sell.violin && <Tile icon="violin" name="Violinist" price={`${naira(x.violin)} per hour`} count={spec.violins} max={10} on={(violins) => set({ violins })} />}
            {sell.band && <Tile icon="drum" name="Marching band" price={`${naira(x.band)} per hour`} count={spec.bands} max={5} on={(bands) => set({ bands })}><small className="hint">5 players</small></Tile>}
            {sell.charity && !political && <Tile icon="heart" name="Charity food pack" price={`${naira(x.charity)} each`} count={spec.charity} max={5000} on={give}><small className="hint">Your crew gives them out</small></Tile>}
            {sell.food && <Tile icon="food" name="Food pack" price={`${naira(x.food)} with a drink`} count={spec.food} max={2000} on={(food) => set({ food })}>{people > 0 && spec.food !== people ? <button type="button" className="text" onClick={() => set({ food: people })}>One each for my crew</button> : <small className="hint">For your crew or guests</small>}</Tile>}
            {sell.cake && <Tile icon="cake" name="Cake" price={naira(x.cake)} count={spec.cakes} max={10} on={(cakes) => set({ cakes })} />}
            {sell.balloons && <Tile icon="balloon" name="Balloon arch" price={naira(x.balloons)} count={spec.balloons} max={10} on={(balloons) => set({ balloons })} />}
          </div></Group>}
          {SPECIALS.some((k) => sell[k.id]) && <Group id="special" start={jump === 'special'} title="Special campaigns" note="Cultural dancers, party starters, limo, bikers, skaters" count={SPECIALS.filter((k) => spec[k.field]).length}>
          <div className="tiles">{SPECIALS.filter((k) => sell[k.id]).map((k) => <Tile key={k.id} icon={k.id} name={k.name} price={`${naira(settings.specials[k.id])} per hour`} count={spec[k.field] ?? 0} max={k.max} on={(n) => set({ [k.field]: n })}><small className="hint">{k.hint}</small></Tile>)}</div>
          <p className="small">You can book these on their own, or with a crew.</p>
          {!!spec.limos && <p className="small"><strong>Limo:</strong> it comes registered and insured, with a licensed driver. Everyone inside sits with a seat belt on while it moves.</p>}
          {!!spec.bikers && <p className="small"><strong>Bikers:</strong> each rider brings a licence, insurance and a helmet, on a bike of 200cc or more. No racing and no stunts on public roads. A group ride through town can need permission from the police or the state, and you arrange that.</p>}
          {!!spec.skaters && <p className="small"><strong>Skaters:</strong> they wear a helmet and pads. Choose flat ground with no traffic.</p>}
          </Group>}
          {sell.exotic && !gift && <Group id="exotic" title="Exotic dancers (18+)" note="Adults only, at a venue" count={spec.exotics ?? 0}>
          {spec.kind !== 'business' && spec.kind !== 'celebration' ? <p className="small">Only for a business event or an adult celebration. You can change who the campaign is for further down.</p> : <>
          <div className="tiles"><Tile icon="stage" name="Exotic dancer" price={`${naira(settings.specials.exotic)} per hour`} count={spec.exotics ?? 0} max={MAX_EXOTIC} on={exotic}><small className="hint">A clothed performance</small></Tile></div>
          <ul className="small rules">
            <li>You and every guest must be 18 or older. We check your ID before you can book.</li>
            <li>Only at a nightclub, an event hall or a hotel event room. Never at a home, on the street, on a campus or at an event with children.</li>
            <li>The dancers stay clothed. No touching, no photos and no videos. It is a dance show and nothing else.</li>
            <li>Only dancers who choose this job themselves are offered it, and they can stop at any time.</li>
            <li>They are booked without any other crew. You can keep music, bouncers, food and party items.</li>
          </ul>
          {!!spec.exotics && <>
            {!app.user?.verification?.adult || app.user.verification.status !== 'approved' ? <p className="note"><strong>We need your ID first.</strong> {app.user?.verification?.status === 'pending' ? 'We are checking it now. You can book once that is done.' : <>Send your ID and a photo of your face <a href="#account">under Me</a>. Your booking here is kept.</>}</p> : <p className="small">Your ID is checked, so you can book.</p>}
            <label className="field" htmlFor="c-venue">What kind of venue is it?<select id="c-venue" value={spec.venue ?? ''} onChange={(e) => set({ venue: e.target.value as Venue })}><option value="" disabled>Choose one</option>{Object.entries(VENUES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label className="check"><input type="checkbox" checked={!!spec.adultsOnly} onChange={(e) => set({ adultsOnly: e.target.checked })} /><span>Every guest will be 18 or older, the venue allows this, and I agree to the rules above.</span></label>
          </>}</>}
          </Group>}
          {VEHICLES.some(([k]) => sell[k]) && <Group title="Brand your vehicles" note="Car, supercar, truck, bus" count={spec.cars + spec.supercars + spec.trucks + spec.buses}>
          <p className="small">{VEHICLE_NOTE}. The price is for each vehicle.</p>
          <div className="tiles">{VEHICLES.filter(([k]) => sell[k]).map(([k, field, name]) => <Tile key={k} icon={k} name={name} price={naira(p[k])} count={spec[field]} max={20} on={(n) => set({ [field]: n })} />)}</div></Group>}
          {sell.bouncer && !political && <Group title="Bouncers" note="In full kit, to keep order" count={spec.bouncers}>
          <div className="tiles"><Tile icon="bouncer" name="Bouncer" price={`${naira(x.bouncer)} per hour`} count={spec.bouncers} max={50} on={(bouncers) => set({ bouncers })}><small className="hint">In full kit, unarmed</small></Tile></div></Group>}
        </section>

        <section id="your-area">
          <h2>{theirs ? 'Where is their business?' : 'Where and when'}</h2>
          <p>Tap the map to choose {gift ? 'the' : 'your'} area.{farther > 0 && ` Outside Lagos adds ${naira(farther)} for delivery.`}</p>
          <AreaMap value={area} onPick={(a) => set(a)} />
          <AreaSelect value={area} onPick={(a) => set(a)} />
          {!theirs && <><div className="two">
            <label className="field" htmlFor="c-date">Date<input id="c-date" type="date" min={dayAfter(today)} value={spec.date} onChange={(e) => set({ date: e.target.value })} /></label>
            <label className="field" htmlFor="c-start">Start time<input id="c-start" type="time" value={spec.start} onChange={(e) => set({ start: e.target.value })} /></label>
          </div>
          <Express spec={spec} /></>}
          <label className="field" htmlFor="c-hours">How long: <strong>{spec.hours} hours</strong><input id="c-hours" type="range" min={minHours} max={maxHours} value={spec.hours} onChange={(e) => set({ hours: +e.target.value })} /></label>
          {!theirs && <label className="field" htmlFor="c-meet">{spec.exotics ? 'Name and address of the venue' : 'Meeting point'} (only your crew sees this)<input id="c-meet" maxLength={200} placeholder={spec.exotics ? 'Name of the club and its address' : 'In front of the main gate'} value={spec.meeting} onChange={(e) => set({ meeting: e.target.value })} /></label>}
          <label className="field" htmlFor="c-kind">Who is it for?<select id="c-kind" value={spec.kind} onChange={(e) => set({ kind: e.target.value as CampaignSpec['kind'], ...(e.target.value === 'political' ? { mascots: 0, charity: 0, bouncers: 0, creators: 0 } : {}), ...(['business', 'celebration'].includes(e.target.value) ? {} : { exotics: 0 }) })}>{Object.entries(CAMPAIGN_KINDS).filter(([k]) => !gift || k !== 'political').map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          {political && <div className="note">
            <label className="field" htmlFor="c-elec">Which election?<select id="c-elec" value={spec.election} onChange={(e) => set({ election: e.target.value as CampaignSpec['election'] })}>{Object.entries(ELECTIONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <p>The last campaign day for this election is <strong>{niceDate(lastCampaignDay(settings.elections[(spec.election ?? 'national') as Election]))}</strong>. The law also bans masquerades at political campaigns, so mascots are off. Workers are paid to campaign, never to vote.</p>
          </div>}
          {charity && <p className="note">You pay for the whole food drive and our crew gives out the food. No party or candidate can be named on it, because giving food to voters can count as buying votes.</p>}
          {party && <p className="note">This stays a secret. On the job map workers only see “Surprise celebration” and the area. They see the name and meeting point after they join.</p>}
        </section>

        <Tip value={spec.tip ?? 0} workers={people + spec.creators} onChange={(tip) => set({ tip })} />

        <section id="your-bill">
          <h2>Your bill</h2>
          <table className="bill"><tbody>
            {quote.lines.map((l) => <tr key={l.label}><td>{l.label}{['print', 'extra', 'people', 'tip'].includes(l.group) && <small>{l.qty} × {naira(l.unit)}</small>}</td><td>{naira(l.amount)}</td></tr>)}
            <tr className="total"><td>Total</td><td>{naira(quote.total)}</td></tr>
          </tbody></table>
          <div className="btns"><button type="button" className="btn ghost" disabled={busy} onClick={share}><Icon name="camera" size={26} />Share this picture</button>
            <WhatsApp>Ask us on WhatsApp</WhatsApp></div>
        </section>
      </div>

      <div className="paybar">
        <div><small>{naira(quote.logistics)} delivery · <a href="#your-bill" onClick={(e) => { e.preventDefault(); document.getElementById('your-bill')?.scrollIntoView({ behavior: 'smooth' }); }}>see bill</a></small><strong><Count value={quote.total} format={naira} /></strong></div>
        <button className="btn" disabled={busy} onClick={submit}>{busy ? 'Making your invoice…' : 'Get my invoice'}</button>
      </div>
    </main>
  );
}
