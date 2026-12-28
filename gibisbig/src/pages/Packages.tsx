import { useEffect, useRef, useState } from 'react';
import { SPECIALS, type Settings } from '../../shared/config.ts';
import { addsFor, addTo, blankCampaign, inside, PACKAGES, packageSpec, packagesOnSale, type Add, type Package } from '../../shared/packages.ts';
import { bannerPrice, hoursText, naira, quoteCampaign, type CampaignSpec } from '../../shared/pricing.ts';
import { art } from '../design.ts';
import { GiftBar, useGift } from '../GiftCard.tsx';
import { keepDesign, lastDesign } from '../gifts.ts';
import { Icon, type IconName } from '../icons.tsx';
import { Offer, Stamp } from '../Promo.tsx';
import { snapshot, type Design } from '../scene.ts';
import { Count, startFresh, Stepper, stored, useApp, useNear } from '../ui.tsx';

const LINES = PACKAGES.map((p) => p.line);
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
  creators: { icon: 'creator', name: 'TikTok creator', price: (s) => `${hourly(s.creator.price)}, 1 video`, max: 10 },
  balloons: { icon: 'balloon', name: 'Balloon arch', price: (s) => each(s.extras.balloons), max: 10 },
  charity: { icon: 'heart', name: 'Food packs', price: (s) => each(s.extras.charity), step: 10, max: 5000 },
};

/** One package: its picture, its price, and the few things people add most. The price and picture follow every tap. */
function Card({ p }: { p: Package }) {
  const { settings, today, go } = useApp();
  const [base] = useState(() => packageSpec(p, today, settings)), [spec, setSpec] = useState(base);
  const [pic, setPic] = useState(''), [more, setMore] = useState(false), touched = useRef(false);
  const { total, logistics } = quoteCampaign({ ...spec, state: 'Lagos' }, settings), changed = JSON.stringify(spec) !== JSON.stringify(base);
  const [ref, near] = useNear<HTMLLIElement>();
  useEffect(() => {
    if (!near) return;
    const d = lastDesign(), named = !!d.name.trim();
    if (!named && !touched.current) return;
    const [name, bg, ink] = p.sample; let live = true;
    const wait = setTimeout(() => { queue = queue.then(async () => {
      if (!live) return;
      const got = await snapshot(spec, { ...d, ...(named ? {} : { name, bg, ink }), line: lineFor(d, p) }, p.place, 640, 400).catch(() => '');
      if (live && got) setPic(got);
    }); }, touched.current ? 250 : 0);
    return () => { live = false; clearTimeout(wait); };
  }, [spec, near]);
  const change = (next: CampaignSpec) => { touched.current = true; setSpec(next); };
  const open = (jump?: string) => {
    const d = lastDesign();
    stored.set('gibisbig-spec', spec);
    keepDesign({ ...d, line: lineFor(d, p) });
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
    <li ref={ref}><article>
      <img src={pic || art(`pack_${p.id}`)} alt="" width="640" height="400" loading="lazy" />
      <div className="pack-in"><h3 className="pack-name">{p.name}</h3><p>{p.text}</p>
        <small>{inside(spec).join(', ')}</small>
        <p className="pack-price">{!changed && 'From '}<b><Count value={total} format={naira} /></b> all in, in Lagos<small className="with">with {naira(logistics)} delivery</small></p>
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
        <Stamp />
        <img src={art('pack_small')} alt="" width="640" height="400" loading="lazy" />
        <div className="pack-in"><h3 className="pack-name">Small business</h3><p>One person holding your banner in your area at rush hour.</p>
          <small>3 × 2 ft banner, 1 person, {hoursText(settings.small.hours)}</small>
          <p className="pack-price"><b>{naira(settings.small.price)}</b> all in{settings.small.lagosOnly && ', in Lagos'} <Offer /></p>
          <p className="small">One fixed price. Want more people or items? Pick any other package and add to it.</p>
          <div className="pack-go"><a className="btn" href="#small">Book this</a></div></div>
      </article></li>}
      {packagesOnSale(today, settings).map((p) => <Card key={p.id} p={p} />)}
    </ul>
  );
}

/** Performers a customer can order on their own. Each one opens the builder with that performer already in the picture. */
export function Specials() {
  const { settings, today, go } = useApp(), on = SPECIALS.filter((x) => settings.sell[x.id]);
  if (!on.length) return null;
  const open = (x: (typeof SPECIALS)[number]) => {
    const { minHours, maxHours } = settings.limits;
    stored.set('gibisbig-spec', { ...blankCampaign(today), banners: 0, [x.field]: x.first, hours: Math.min(maxHours, Math.max(minHours, 2)) });
    stored.set('gibisbig-look', { place: x.id === 'biker' || x.id === 'limo' ? 'junction' : 'rally', jump: 'special' });
    go('studio');
  };
  return (
    <section className="specials">
      <h2>Special campaigns</h2>
      <p>Turn heads without a single banner, or add these to any crew.</p>
      <ul>{on.map((x) => <li key={x.id}><button type="button" onClick={() => open(x)}><img src={art(`x_${x.id}`)} alt="" loading="lazy" /><strong>{x.name}</strong><small>{x.hint}</small><span>{hourly(settings.specials[x.id])}{x.first > 1 && ' each'}</span></button></li>)}</ul>
    </section>
  );
}

export function Packages() {
  const { go } = useApp(), [gift, notGift] = useGift();
  const own = () => { if (!gift) startFresh(); go('studio'); };
  return (
    <main className="band packages">
      {gift && <GiftBar gift={gift} stop={notGift} />}
      <h1>What are you planning?</h1>
      <p>Each one starts small, at its lowest price. Tap + to add people, items or hours and watch the price. Customise more to change anything.</p>
      <PackageCards />
      <Specials />
      <div className="own"><div><h2>Something else in mind?</h2><p>Start from an empty street and add people, prints and music one by one.</p></div><button className="btn dark" onClick={own}>Build my own</button></div>
      {!gift && <div className="own"><div><h2>For someone you love?</h2><p>Pay for a campaign for their business and send them the card on WhatsApp.</p></div><a className="btn" href="#gift">Gift a campaign</a></div>}
    </main>
  );
}
