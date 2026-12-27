import { useEffect, useState } from 'react';
import { inside, PACKAGES, packagePrice, packageSpec, packagesOnSale, type Package } from '../../shared/packages.ts';
import { naira } from '../../shared/pricing.ts';
import { snapshot, type Design } from '../scene.ts';
import { stored, useApp } from '../ui.tsx';
import { DEFAULT_DESIGN } from './Studio.tsx';

const art = (n: string) => `${import.meta.env.BASE_URL}art/${n}.webp`;
const LINES = PACKAGES.map((p) => p.line);
const savedDesign = (): Design => ({ ...DEFAULT_DESIGN, ...stored.get<Partial<Design>>('gibisbig-design', {}), art: {} });
/** Their own message stays. A line that came from another package is swapped for this one's. */
const lineFor = (d: Design, p: Package) => (!d.line || LINES.includes(d.line) ? p.line : d.line);

/** The ready-made campaigns, drawn with the customer's own name once they have typed it. */
export function PackageCards({ swipe }: { swipe?: boolean }) {
  const { settings, today, go } = useApp(); const [pics, setPics] = useState<Record<string, string>>({});
  const list = packagesOnSale(today, settings);
  useEffect(() => {
    const d = savedDesign(); let live = true;
    if (!d.name.trim()) return;
    void (async () => {
      for (const p of list) {
        const pic = await snapshot(packageSpec(p, today, settings), { ...d, line: lineFor(d, p) }, p.place, 640, 400).catch(() => '');
        if (!live) return;
        if (pic) setPics((o) => ({ ...o, [p.id]: pic }));
      }
    })();
    return () => { live = false; };
  }, []);
  const choose = (p: Package) => {
    const d = savedDesign();
    stored.set('gibisbig-spec', packageSpec(p, today, settings));
    stored.set('gibisbig-design', { ...d, line: lineFor(d, p), art: {} });
    stored.set('gibisbig-look', { place: p.place });
    go('studio');
  };
  return (
    <ul className={swipe ? 'packs swipe' : 'packs'}>
      {list.map((p) => (
        <li key={p.id}><button onClick={() => choose(p)}>
          <img src={pics[p.id] ?? art(`pack_${p.id}`)} alt="" width="640" height="400" loading="lazy" />
          <span className="pack-in"><strong className="pack-name">{p.name}</strong><span>{p.text}</span>
            <small>{inside(packageSpec(p, today, settings)).join(', ')}</small>
            <span className="pack-price"><b>{naira(packagePrice(p, today, settings))}</b> all in, in Lagos</span></span>
        </button></li>
      ))}
      {settings.small.on && <li><a href="#small">
        <img src={art('pack_small')} alt="" width="640" height="400" loading="lazy" />
        <span className="pack-in"><strong className="pack-name">Small business</strong><span>One person holding your banner in your area at rush hour.</span>
          <small>3 × 2 ft banner, 1 person, {settings.small.hours} hours</small>
          <span className="pack-price"><b>{naira(settings.small.price)}</b> all in{settings.small.lagosOnly && ', in Lagos'}</span></span>
      </a></li>}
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
      <p>Pick one to see it with your name on it. The price covers people, prints and delivery, and you can change anything.</p>
      <PackageCards />
      <div className="own"><div><h2>Something else in mind?</h2><p>Start from an empty street and add people, prints and music one by one.</p></div><button className="btn dark" onClick={own}>Build my own</button></div>
    </main>
  );
}
