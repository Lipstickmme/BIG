import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { TAGLINE } from '../../shared/config.ts';
import { naira } from '../../shared/pricing.ts';
import { api } from '../api.ts';
import { art, DEFAULT_DESIGN, PALETTE } from '../design.ts';
import { GiftCard } from '../GiftCard.tsx';
import { Icon, type IconName } from '../icons.tsx';
import type { Design, SceneSpec } from '../scene.ts';
import { Stage } from '../Stage.tsx';
import { niceDate, Photo, places, Stars, startFresh, stored, useApp } from '../ui.tsx';
import { PackageCards, Specials } from './Packages.tsx';

const CREW: SceneSpec = { people: 0, banners: 1, bannerW: 10, bannerH: 4, flags: 4, flagSize: 'big', posters: 0, posterSize: 'A2', dancers: 2, talkers: 0, mascots: 1, shirts: true, caps: false, bandanas: false, food: 0, djs: 0, cakes: 0, balloons: 0, saxes: 0, violins: 0, bands: 0, charity: 0, bouncers: 0, creators: 0, cars: 0, supercars: 0, trucks: 0, buses: 0, paint: false };

/** The top of the page needs no prices, so it shows at once. `wait` stands in for the rest until they arrive. */
interface Show { count: number; average: number; rows: { stars: number; words: string; title: string; area: string | null; date: string | null; photo: string | null }[]; drive: { crewLeft: number; earlyLeft: number; open: boolean; shown: number } }

export function Home({ wait }: { wait: React.ReactNode }) {
  const { settings, go, ready } = useApp();
  const [look, setLook] = useState<Design>(() => ({ ...DEFAULT_DESIGN, ...stored.get<Partial<Design>>('gibisbig-design', {}), art: {} }));
  const name = useDeferredValue(look.name);
  const design = useMemo(() => ({ ...look, name: name || 'Your name here', line: look.line || 'Big on every street' }), [look, name]);
  const [show, setShow] = useState<Show | null>(null);
  useEffect(() => { api('showcase').then(setShow, () => {}); }, []);
  // Kept as they type, so it follows them to a package or the print shop as well as the builder.
  useEffect(() => stored.set('gibisbig-design', look), [look]);
  const start = () => { startFresh(); go('studio'); };
  const p = settings.prices, r = settings.rates, x = settings.extras, sell = settings.sell;
  const buy: [IconName, string, string][] = [
    ['shirt', 'Wear your shirt', `Shirts ${naira(p.shirt)}`], ['flag', 'Wave your flag', `Flags from ${naira(p.flagSmall)}`], ['poster', 'Hold your poster', `Posters from ${naira(p.posterA2)}`],
    ['banner', 'Raise your banner', `Banners from ${naira(p.bannerMinimum)}`], ['dance', 'Dance for you', `${naira(r.dance)} per hour`], ['talk', 'Talk to customers', `${naira(r.talk)} per hour`], ['mascot', 'Be your mascot', `${naira(r.mascot)} per hour`],
    ...(sell.creator ? [['creator', 'Film it for TikTok', `${naira(settings.creator.price)} per hour`] as [IconName, string, string]] : []), ...(sell.dj ? [['dj', 'Bring a mobile DJ', `${naira(x.dj)} per hour`] as [IconName, string, string]] : []), ...(sell.sax ? [['sax', 'Play the saxophone', `${naira(x.sax)} per hour`] as [IconName, string, string]] : []), ...(sell.violin ? [['violin', 'Play the violin', `${naira(x.violin)} per hour`] as [IconName, string, string]] : []), ...(sell.band ? [['drum', 'March with a band of 5', `${naira(x.band)} per hour`] as [IconName, string, string]] : []), ...(sell.paint ? [['paint', 'Wear your colours in paint', `${naira(x.paint)} each`] as [IconName, string, string]] : []), ...(sell.bouncer ? [['bouncer', 'Keep order as bouncers', `${naira(x.bouncer)} per hour`] as [IconName, string, string]] : []), ...(sell.car ? [['car', 'Brand your car', `${naira(p.car)}`] as [IconName, string, string]] : []), ...(sell.charity ? [['heart', 'Give out food for charity', `${naira(x.charity)} a pack`] as [IconName, string, string]] : []),
  ];
  return (
    <main className="home">
      <section className="hero">
        <Stage hero spec={CREW} design={design} place="junction" label="A crew in matching shirts holding a banner, waving flags and dancing at a busy junction" />
        <form className="hero-card" onSubmit={(e) => { e.preventDefault(); start(); }}>
          <p className="tagline">{TAGLINE}</p>
          <h1>Put your name on the street</h1>
          <p>Hire verified people to hold it, wave it, wear it and dance for it. Type your name and watch.</p>
          <label className="sr" htmlFor="hero-name">Your business or campaign name</label>
          <div className="hero-row"><input id="hero-name" maxLength={60} placeholder="Type your business name" value={look.name} onChange={(e) => setLook({ ...look, name: e.target.value })} />
            <label className="sr" htmlFor="hero-line">Short message</label><input id="hero-line" maxLength={80} placeholder="Short message, like Now open!" value={look.line} onChange={(e) => setLook({ ...look, line: e.target.value })} />
            <label className="sr" htmlFor="hero-contact">Phone number or contact</label><input id="hero-contact" maxLength={60} placeholder="Phone, WhatsApp or address" value={look.contact ?? ''} onChange={(e) => setLook({ ...look, contact: e.target.value })} />
            <small>Add a phone number or where to find you, so people who see it can reach you.</small>
            <button className="btn">Build it</button></div>
          <div className="swatches" role="group" aria-label="Colours"><span className="swatch-tip">Tap a colour. Your crew changes into it.</span>{PALETTE.slice(0, 8).map(([bg, ink]) => <button type="button" key={bg} aria-label={`Use ${bg}`} aria-pressed={look.bg === bg} style={{ background: bg, color: ink }} onClick={() => setLook({ ...look, bg, ink })}>A</button>)}</div>
          <small className="hero-privacy">We never sell your details. <a href="#privacy">Privacy</a></small>
        </form>
      </section>

      {!ready ? wait : <>
      <section className="band packs-band">
        <h2>Start small. Add as you like.</h2>
        <PackageCards swipe />
        <p><a href="#packages">Compare all packages, or build your own</a></p>
      </section>

      <div className="band"><Specials /></div>

      <First drive={show?.drive} />

      <Showcase d={show} />

      <section className="band">
        <h2>What can your crew do?</h2>
        <div className="offers swipe">{buy.map(([icon, title, price]) => <a key={title} href="#studio"><Icon name={icon} size={64} /><strong>{title}</strong><span>{price}</span></a>)}</div>
      </section>

      <section className="band yellow">
        <h2>From idea to street in four moves</h2>
        <ol className="moves">
          <li><Icon name="megaphone" size={56} /><h3>Build it</h3><p>Add people, prints and dancers. The picture and the price change as you tap.</p></li>
          <li><Icon name="receipt" size={56} /><h3>Pay the invoice</h3><p>You get a proper invoice that shows how to pay. We then line up the people and make your prints.</p></li>
          <li><Icon name="pin" size={56} /><h3>Crew turns up</h3><p>Workers near your area join, check in and show your name to the street.</p></li>
          <li><Icon name="wallet" size={56} /><h3>They get paid</h3><p>You confirm who worked. Verified workers are paid, and empty places are refunded.</p></li>
        </ol>
      </section>

      <section className="split orange">
        <img src={art('student')} alt="A student smiling at their phone on a sunny street" loading="lazy" width="900" height="1125" />
        <div><h2>Free this Saturday? Get paid for it.</h2><p>Tell us your area and we notify you when a job comes up nearby. Then pick what you enjoy: hold, wave, dance or talk. Pay starts at {naira(r.hold)} an hour, sent after the job once your ID and face are checked.</p><a className="btn dark" href="#jobs">See jobs on the map</a></div>
      </section>

      {settings.packages.birthday && <section className="split pinkish">
        <div><h2>Surprise someone. Loudly.</h2><p>Birthdays, proposals, graduations and welcome-homes. A dancer turns up with their name on a banner. Add a cake, balloons, a DJ, a saxophonist or a violinist. We keep the name off the job map, so it stays a secret.</p><a className="btn dark" href="#packages">Plan a surprise</a></div>
        <img src={art('party')} alt="A woman laughing in surprise as a crew in orange shirts brings her a cake and balloons" loading="lazy" width="1200" height="905" />
      </section>}

      <section className="split gift-split">
        <div className="gift-see"><GiftCard to="Mum" from="Ada" message="You fed the whole street for years. Now the street is coming to you." /></div>
        <div><h2>Gift a campaign.</h2><p>Don’t just say you support their business. Send them a crowd. Pay for a campaign for a parent, a partner or a friend, and send them the card on WhatsApp. They pick the day, or you keep it a surprise.</p><a className="btn dark" href="#gift">Send a gift</a></div>
      </section>

      {settings.packages.charity && sell.charity && <section className="split warm">
        <img src={art('charity')} alt="Volunteers in orange shirts handing food packs to people on a Lagos street" loading="lazy" width="1200" height="905" />
        <div><h2>Feed people in your name.</h2><p>Pay for food packs and our crew gives them out where you choose, in your charity’s or company’s shirts. {naira(x.charity)} a pack.</p><a className="btn dark" href="#packages">Plan a food drive</a></div>
      </section>}

      <section className="split white">
        <div><h2>Only need the prints?</h2><p>Polos, hoodies, tote bags, umbrellas, hand fans, stickers, flags, and branding for your car, bus or truck. See yours on each one before you order.</p><a className="btn" href="#shop">Open the print shop</a></div>
        <img src={art('printshop')} alt="A printer pulling an orange banner from a large format machine" loading="lazy" width="1200" height="900" />
      </section>

      <section className="band pink center">
        <Icon name="link" size={84} />
        <h2>{settings.referralPercent}% of our profit is yours</h2>
        <p>Know a business, a church or a candidate? Share your link. Each time someone you brought completes a campaign, {settings.referralPercent}% of the profit we make on it goes to you.</p>
        <a className="btn dark" href="#partner">Become a partner</a>
      </section>
      </>}
    </main>
  );
}

/** The two early lists: workers on one side, businesses on the other. The numbers are the real ones, so they wait for the server. */
function First({ drive }: { drive?: Show['drive'] }) {
  const { recruit, early } = useApp().settings;
  if (!recruit.on && !early.on && !drive?.open) return null;
  return (
    <section className="band firsts">
      {recruit.on && <div className="first-work"><Icon name="people" size={72} /><h2>First {recruit.places.toLocaleString('en-NG')} workers across Nigeria</h2><p>Apply, get checked, get trained, and be ready when a campaign comes to your area. Applying is free.</p>{drive && <p className="left"><strong>{drive.crewLeft ? `${places(drive.crewLeft)} open now` : 'Waiting list open'}</strong></p>}<a className="btn dark" href="#join">Apply to join</a></div>}
      {(early.on || drive?.open) && <div className="first-hire"><Icon name="shield" size={72} /><h2>{drive?.open ? 'Meet the crew' : `First ${early.places} businesses`}</h2><p>{drive?.open ? `See who is vetted and ready to work, with their areas and what they do. ${drive.shown} so far.` : 'Need people for a launch, an opening or an event? Join the early list and see our vetted crew before everyone else.'}</p>{early.on && drive && drive.earlyLeft > 0 && <p className="left"><strong>{places(drive.earlyLeft)} left{drive.open && ' for early businesses'}</strong></p>}<a className="btn" href="#crew">{drive?.open ? 'See the crew' : 'Join the early list'}</a></div>}
    </section>
  );
}

/** Real reviews only. Nothing shows here until a customer and the team have both agreed to it. */
function Showcase({ d }: { d: Show | null }) {
  if (!d?.rows.length) return null;
  return (
    <section className="band warm">
      <h2>Campaigns we have done</h2>
      <p>{d.average} out of 5, from {d.count} {d.count === 1 ? 'review' : 'reviews'} by customers whose order was completed.</p>
      <ul className="proofs">{d.rows.map((r, i) => (
        <li key={i}>{r.photo && <Photo id={r.photo} alt={`The crew working for ${r.title}`} />}<Stars n={r.stars} />{r.words && <p>“{r.words}”</p>}<small><strong>{r.title}</strong>{r.area && `, ${r.area}`}{r.date && `, ${niceDate(r.date)}`}</small></li>
      ))}</ul>
    </section>
  );
}
