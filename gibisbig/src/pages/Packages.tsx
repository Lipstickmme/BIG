import { useEffect, useRef, useState } from 'react';
import type { Settings } from '../../shared/config.ts';
import { addsFor, addTo, inside, PACKAGES, packageSpec, packagesOnSale, type Add, type Package } from '../../shared/packages.ts';
import { bannerPrice, naira, quoteCampaign, type CampaignSpec } from '../../shared/pricing.ts';
import { Icon, type IconName } from '../icons.tsx';
import { snapshot, type Design } from '../scene.ts';
import { Count, Stepper, stored, useApp } from '../ui.tsx';
import { DEFAULT_DESIGN } from './Studio.tsx';

const art = (n: string) => `${import.meta.env.BASE_URL}art/${n}.webp`;
const LINES = PACKAGES.map((p) => p.line);
const savedDesign = (): Design => ({ ...DEFAULT_DESIGN, ...stored.get<Partial<Design>>('gibisbig-design', {}), art: {} });
/** Their own message stays. A line that came from another package is swapped for this one's. */
const lineFor = (d: Design, p: Package) => (!d.line || LINES.includes(d.line) ? p.line : d.line);
/** Pictures are drawn one at a time, so a phone is not asked for seven at once. */
let queue: Promise<unknown> = Promise.resolve();

const each = (n: number) => `${naira(n)} each`, hourly = (n: number) => `${naira(n)} an hour`;
const ADD: Record<Add, { icon: IconName; name: string; price: (s: Settings, c: CampaignSpec) => string; step?: number; max?: number }> = {
  dancers: { icon: 'dance', name: 'Dancers', price: (s) => hourly(s.rates.dance) },
  talkers: { icon: 'talk', name: 'People to talk', price: (s) => hourly(s.rates.talk) },
  flags: { icon: 'flag', name: 'Flags', price: (s, c) => `${naira(c.flagSize === 'big' ? s.prices.flagBig : s.prices.flagSmall)} + a person` },
  banners: { icon: 'banner', name: 'Banners', price: (s, c) => `${naira(bannerPrice(c.bannerW, c.bannerH, s))} + people` },
  mascots: { icon: 'mascot', name: 'Mascots', price: (s) => `${hourly(s.rates.mascot)} + suit` },
  flyerPacks: { icon: 'flyer', name: '500 flyers', price: (s) => each(s.prices.flyerPack) },
  djs: { icon: 'dj', name: 'Mobile DJ', price: (s) => hourly(s.extras.dj), max: 5 },
  saxes: { icon: 'sax', name: 'Saxophonist', price: (s) => hourly(s.extras.sax), max: 10 },
  violins: { icon: 'violin', name: 'Violinist', price: (s) => hourly(s.extras.violin), max: 10 },
  cakes: { icon: 'cake', name: 'Cake', price: (s) => each(s.extras.cake), max: 10 },
  balloons: { icon: 'balloon', name: 'Balloon arch', price: (s) => each(s.extras.balloons), max: 10 },
  charity: { icon: 'heart', name: 'Food packs', price: (s) => each(s.extras.charity), step: 10, max: 5000 },
};

/** One package: its picture, its price, and the few things people add most. The price and picture follow every tap. */
function Card({ p }: { p: Package }) {
  const { settings, today, go } = useApp();
  const [base] = useState(() => packageSpec(p, today, settings)), [spec, setSpec] = useState(base);
  const [pic, setPic] = useState(''), [more, setMore] = useState(false), touched = useRef(false);
  const total = quoteCampaign({ ...spec, state: 'Lagos' }, settings).total, changed = JSON.stringify(spec) !== JSON.stringify(base);
  useEffect(() => {
    const d = savedDesign(), named = !!d.name.trim();
    if (!named && !touched.current) return;
    const [name, bg, ink] = p.sample; let live = true;
    const wait = setTimeout(() => { queue = queue.then(async () => {
      if (!live) return;
      const got = await snapshot(spec, { ...d, ...(named ? {} : { name, bg, ink }), line: lineFor(d, p) }, p.place, 640, 400).catch(() => '');
      if (live && got) setPic(got);
    }); }, touched.current ? 250 : 0);
    return () => { live = false; clearTimeout(wait); };
  }, [spec]);
  const change = (next: CampaignSpec) => { touched.current = true; setSpec(next); };
  const open = (jump?: string) => {
    const d = savedDesign();
    stored.set('gibisbig-spec', spec);
    stored.set('gibisbig-design', { ...d, line: lineFor(d, p), art: {} });
    stored.set('gibisbig-look', { place: p.place, jump });
    go('studio');
  };
  const row = (a: Add) => {
    const { icon, name, price, step = 1, max = 100 } = ADD[a];
    return <li key={a}><Icon name={icon} size={30} /><span>{name}<small>{price(settings, spec)}</small></span>
      <Stepper label={`${name}, ${p.name}`} value={spec[a]} min={base[a]} max={max} onChange={(n) => change(addTo(spec, a, step === 1 || Math.abs(n - spec[a]) !== 1 ? n : Math.max(base[a], Math.min(max, spec[a] + (n - spec[a]) * step))))} /></li>;
  };
  const adds = addsFor(p, settings), { maxHours, minHours } = settings.limits;
  return (
    <li><article>
      <img src={pic || art(`pack_${p.id}`)} alt="" width="640" height="400" loading="lazy" />
      <div className="pack-in"><h3 className="pack-name">{p.name}</h3><p>{p.text}</p>
        <small>{inside(spec).join(', ')}</small>
        <p className="pack-price">{!changed && 'From '}<b><Count value={total} format={naira} /></b> all in, in Lagos</p>
        <ul className="adds">
          {adds.slice(0, 2).map(row)}
          <li><Icon name="clock" size={30} /><span>Hours<small>For the whole crew</small></span><Stepper label={`Hours, ${p.name}`} value={spec.hours} min={minHours} max={maxHours} onChange={(hours) => change({ ...spec, hours })} /></li>
          {more && adds.slice(2).map(row)}
          {more && settings.sell.shirt && !base.shirts && <li><Icon name="shirt" size={30} /><label htmlFor={`sh-${p.id}`}>Shirts for the crew<small>{each(settings.prices.shirt)}</small></label><input id={`sh-${p.id}`} type="checkbox" checked={spec.shirts} onChange={(e) => change({ ...spec, shirts: e.target.checked })} /></li>}
        </ul>
        {!more && <button className="text" onClick={() => setMore(true)}>Add more items</button>}
        <div className="pack-go"><button className="btn" onClick={() => open()}>Book this</button><button className="btn ghost" onClick={() => open('your-crew')}>Customise more</button></div>
      </div>
    </article></li>
  );
}

/** The ready-made campaigns, drawn with the customer's own name once they have typed it. */
export function PackageCards({ swipe }: { swipe?: boolean }) {
  const { settings, today } = useApp();
  return (
    <ul className={swipe ? 'packs swipe' : 'packs'}>
      {settings.small.on && <li><article>
        <img src={art('pack_small')} alt="" width="640" height="400" loading="lazy" />
        <div className="pack-in"><h3 className="pack-name">Small business</h3><p>One person holding your banner in your area at rush hour.</p>
          <small>3 × 2 ft banner, 1 person, {settings.small.hours} hours</small>
          <p className="pack-price"><b>{naira(settings.small.price)}</b> all in{settings.small.lagosOnly && ', in Lagos'}</p>
          <p className="small">One fixed price. Want more people or items? Pick any other package and add to it.</p>
          <div className="pack-go"><a className="btn" href="#small">Book this</a></div></div>
      </article></li>}
      {packagesOnSale(today, settings).map((p) => <Card key={p.id} p={p} />)}
    </ul>
  );
}

export function Packages() {
  const { go } = useApp();
  // A half-built campaign of their own is kept. One that came from a package is not what "from scratch" means.
  const own = () => { const s = stored.get<{ from?: string }>('gibisbig-spec', {}); if (s.from) { try { localStorage.removeItem('gibisbig-spec'); } catch { /* storage is optional */ } } go('studio'); };
  return (
    <main className="band packages">
      <h1>What are you planning?</h1>
      <p>Each one starts small, at its lowest price. Tap + to add people, items or hours and watch the price. Customise more to change anything.</p>
      <PackageCards />
      <div className="own"><div><h2>Something else in mind?</h2><p>Start from an empty street and add people, prints and music one by one.</p></div><button className="btn dark" onClick={own}>Build my own</button></div>
    </main>
  );
}
