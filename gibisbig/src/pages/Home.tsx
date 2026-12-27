import { useDeferredValue, useMemo, useState } from 'react';
import { naira } from '../../shared/pricing.ts';
import { Icon, type IconName } from '../icons.tsx';
import type { Design, SceneSpec } from '../scene.ts';
import { Stage } from '../Stage.tsx';
import { stored, useApp } from '../ui.tsx';
import { DEFAULT_DESIGN, PALETTE } from './Studio.tsx';

const CREW: SceneSpec = { people: 0, banners: 1, bannerW: 10, bannerH: 4, flags: 4, flagSize: 'big', posters: 0, posterSize: 'A2', dancers: 2, talkers: 0, mascots: 1, shirts: true, caps: false, bandanas: false };
const art = (n: string) => `${import.meta.env.BASE_URL}art/${n}.webp`;

export function Home() {
  const { settings, go } = useApp();
  const [look, setLook] = useState<Design>(() => ({ ...DEFAULT_DESIGN, ...stored.get<Partial<Design>>('gibisbig-design', {}), art: {} }));
  const name = useDeferredValue(look.name);
  const design = useMemo(() => ({ ...look, name: name || 'Your name here', line: look.line || 'Big on every street' }), [look, name]);
  const start = () => { stored.set('gibisbig-design', look); go('studio'); };
  const p = settings.prices, r = settings.rates;
  const buy: [IconName, string, string][] = [
    ['shirt', 'Wear your shirt', `Shirts ${naira(p.shirt)}`], ['flag', 'Wave your flag', `Flags from ${naira(p.flagSmall)}`], ['poster', 'Hold your poster', `Posters from ${naira(p.posterA2)}`],
    ['banner', 'Raise your banner', `Banners from ${naira(p.bannerMinimum)}`], ['dance', 'Dance for you', `${naira(r.dance)} per hour`], ['talk', 'Talk to customers', `${naira(r.talk)} per hour`], ['mascot', 'Be your mascot', `${naira(r.mascot)} per hour`],
  ];
  return (
    <main className="home">
      <section className="hero">
        <Stage hero spec={CREW} design={design} place="junction" label="A crew in matching shirts holding a banner, waving flags and dancing at a busy junction" />
        <form className="hero-card" onSubmit={(e) => { e.preventDefault(); start(); }}>
          <h1>Put your name on the street</h1>
          <p>Hire verified people to hold it, wave it, wear it and dance for it. Type your name and watch.</p>
          <label className="sr" htmlFor="hero-name">Your business or campaign name</label>
          <div className="hero-row"><input id="hero-name" maxLength={60} placeholder="Type your business name" value={look.name} onChange={(e) => setLook({ ...look, name: e.target.value })} /><button className="btn">Build it</button></div>
          <div className="swatches" role="group" aria-label="Colours">{PALETTE.slice(0, 8).map(([bg, ink]) => <button type="button" key={bg} aria-label={`Use ${bg}`} aria-pressed={look.bg === bg} style={{ background: bg, color: ink }} onClick={() => setLook({ ...look, bg, ink })}>A</button>)}</div>
        </form>
      </section>

      <section className="band">
        <h2>What can your crew do?</h2>
        <div className="offers">{buy.map(([icon, title, price]) => <a key={title} href="#studio"><Icon name={icon} size={64} /><strong>{title}</strong><span>{price}</span></a>)}</div>
      </section>

      {settings.small.on && <section className="band pack">
        <div><h2>Small business? {naira(settings.small.price)}, all in.</h2><p>One printed banner with your name, and one person holding it in your area for {settings.small.hours} hours at rush hour. Printing and delivery included.</p></div>
        <a className="btn dark" href="#small">Get the package</a>
      </section>}

      <section className="band yellow">
        <h2>From idea to street in four moves</h2>
        <ol className="moves">
          <li><Icon name="megaphone" size={56} /><h3>Build it</h3><p>Add people, prints and dancers. The picture and the price change as you tap.</p></li>
          <li><Icon name="receipt" size={56} /><h3>Pay by transfer</h3><p>You get a proper invoice with the account to pay into. We then line up the people and make your prints.</p></li>
          <li><Icon name="pin" size={56} /><h3>Crew turns up</h3><p>Workers near your area join, check in and show your name to the street.</p></li>
          <li><Icon name="wallet" size={56} /><h3>They get paid</h3><p>You confirm who worked. Verified workers are paid, and empty places are refunded.</p></li>
        </ol>
      </section>

      <section className="split orange">
        <img src={art('student')} alt="A student smiling at their phone on a sunny street" loading="lazy" width="900" height="1125" />
        <div><h2>Free this Saturday? Get paid for it.</h2><p>Tell us your area and we notify you when a job comes up nearby. Then pick what you enjoy: hold, wave, dance or talk. Pay starts at {naira(r.hold)} an hour, sent after the job once your ID and face are checked.</p><a className="btn dark" href="#jobs">See jobs on the map</a></div>
      </section>

      <section className="split white">
        <div><h2>Only need the prints?</h2><p>Caps, bandanas, flyers, posters, flags, shirts and gift mugs with your design. See yours on each one before you order.</p><a className="btn" href="#shop">Open the print shop</a></div>
        <img src={art('printshop')} alt="A printer pulling an orange banner from a large format machine" loading="lazy" width="1200" height="900" />
      </section>

      <section className="band pink center">
        <Icon name="link" size={84} />
        <h2>{settings.referralPercent}% of our profit is yours</h2>
        <p>Know a business, a church or a candidate? Share your link. Each time someone you brought completes a campaign, {settings.referralPercent}% of the profit we make on it goes to you.</p>
        <a className="btn dark" href="#partner">Become a partner</a>
      </section>
    </main>
  );
}
