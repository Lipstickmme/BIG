import { useEffect, useRef, useState } from 'react';
import { stored } from './ui.tsx';

interface Step { at: string; title: string; text: string }
/** What each page explains, in order. A step is left out when the thing it points at is not on the page. */
const GUIDES: Record<string, Step[]> = {
  home: [
    { at: '.hero-row', title: 'Type your name and message', text: 'Your name, short message and phone number go on the prints in the picture as you type. Build it opens the builder, where you add people one by one.' },
    { at: '.hero .swatches', title: 'Try different colours', text: 'Tap any circle to see your crew in that colour. You can change it as often as you like.' },
    { at: '.packs-band .packs > li', title: 'Pick a ready-made package', text: 'Each one has a starting price. Tap + to add people, hours or items. Swipe sideways to see more.' },
    { at: '.top nav', title: 'Find your way around', text: 'Create has the ready-made packages. Jobs shows paid work. Prints sells shirts, flags and more. Partner is for sharing your link. Me has your orders and your pay.' },
  ],
  packages: [
    { at: '.packs > li .adds', title: 'Add what you want', text: 'Tap + for more people, items or hours. Tap − to take them off again.' },
    { at: '.packs > li:nth-child(2) .pack-price', title: 'Watch the price', text: 'This is the full price in Lagos. It changes with every tap, so there are no surprises later.' },
    { at: '.packs > li:nth-child(2) .pack-go', title: 'Book it or change it', text: 'Both buttons open the builder, where you add your name, colours, area and date. Customise more takes you straight to the crew.' },
    { at: '.own', title: 'Or start from nothing', text: 'Build my own gives you an empty street. You choose everything.' },
  ],
  studio: [
    { at: '#your-name .two', title: 'Put your name on it', text: 'Type your name, a short message and how people can reach you. The picture changes as you type.' },
    { at: '#your-name .swatches', title: 'See it in different colours', text: 'Tap any circle and look at the picture. Background and Letters let you mix your own two colours.' },
    { at: '.upload', title: 'Have a logo or design?', text: 'Upload it, then choose where it goes: everything, or only the banners, flags, posters or shirts.' },
    { at: '.stage-top', title: 'Change the place', text: 'See your crew at a busy junction, a campus gate, a market or an open ground. This only changes the picture, not the price.' },
    { at: '#your-crew .tiles', title: 'Build your team', text: 'Tap a picture or + to add people, banners, flags or dancers. They walk into the picture. Tap − to remove them.' },
    { at: '#your-crew .group', title: 'Open these for more', text: 'Tap a line with + to open it. Shirts, caps, music, food, cakes and vehicles are inside.' },
    { at: '#your-area .map', title: 'Choose your area', text: 'Tap the map where you want your crew, or pick the state and area from the lists under it.' },
    { at: '.paybar', title: 'Your price, all the time', text: 'This is the full price so far. Tap see bill to check each item. Get my invoice comes last, and you pay nothing until you have seen it.' },
  ],
  small: [
    { at: '.studio-panel .two, .studio-panel .field', title: 'Put your name on it', text: 'Type your business name and it shows on the banner in the picture.' },
    { at: '.studio-panel .swatches', title: 'See it in different colours', text: 'Tap any circle and look at the banner change.' },
    { at: '.studio-panel .map', title: 'Choose your area', text: 'Tap the map where you want the person to stand, or use the lists under it.' },
    { at: '.studio-panel .chips', title: 'Pick a rush hour', text: 'This is when your person holds the banner.' },
    { at: '.paybar', title: 'One fixed price', text: 'Get my invoice shows you the bill and the account to pay into.' },
  ],
  shop: [
    { at: '.shop-design', title: 'Set your design once', text: 'Type your name, message and phone number, or upload your logo. It appears on every print below.' },
    { at: '.shop-head .swatches', title: 'Try different colours', text: 'Tap any circle to see every item in that colour.' },
    { at: '.shop-groups', title: 'See other kinds of print', text: 'Switch between things to wear, signs, vehicles and gifts.' },
    { at: '.goods > li:first-child > .stepper', title: 'Choose how many', text: 'Tap + or type a number. The price beside the name is for one.' },
    { at: '.basket', title: 'Check your order', text: 'What you picked adds up here. Add your address, then get your invoice.' },
  ],
  jobs: [
    { at: '.jobs-map', title: 'Paid jobs on the map', text: 'Each label is a job and what it pays. Tap one to see the details and join.' },
    { at: '.jobs-tools', title: 'Find what suits you', text: 'Use my location puts the closest jobs first. The list beside it shows only the kind of work you like.' },
    { at: '.jobs-list .alerts', title: 'Hear about new jobs', text: 'Choose your area and how far you can travel. We tell you when a job comes up there. It is free.' },
  ],
  partner: [
    { at: '.partner-hero .share, .partner-hero .btn', title: 'Your own link', text: 'Share it with businesses, churches and schools. We remember who came from you.' },
    { at: '#p-crew', title: 'See what you could earn', text: 'Slide to change the size of the crew and see your share of the profit.' },
  ],
  account: [
    { at: '.account .nums', title: 'Your pay', text: 'See what is on its way to you, what we have paid, and whether your ID has been checked.' },
    { at: '.account .paid', title: 'Get ready to be paid', text: 'Add your ID, a photo of your face and your bank details. We need all of them before we can send your pay.' },
  ],
};
export const hasGuide = (page: string) => page in GUIDES;

const KEY = 'gibisbig-guide';
const memory = () => stored.get<{ seen: string[]; off: boolean }>(KEY, { seen: [], off: false });

/**
 * Short tips that point at the real buttons. They open by themselves the first time a page is seen, and again from the
 * ? button. The page stays usable underneath, so people can try each thing while they read about it.
 */
export function Guide({ page, ready, busy, open, onOpen }: { page: string; ready: boolean; busy: boolean; open: boolean; onOpen: (open: boolean) => void }) {
  const [steps, setSteps] = useState<Step[]>([]), [i, setI] = useState(0);
  const card = useRef<HTMLDivElement>(null), ring = useRef<HTMLDivElement>(null), next = useRef<HTMLButtonElement>(null);
  const step = open && !busy ? steps[i] : undefined;

  useEffect(() => () => onOpen(false), []);
  useEffect(() => {
    if (!ready || busy || open || !hasGuide(page)) return;
    const { seen, off } = memory();
    if (off || seen.includes(page)) return;
    // Pages arrive in pieces, so wait until there is something to point at.
    const timer = setInterval(() => { if (document.querySelector(GUIDES[page][0].at) && !document.querySelector('dialog[open]')) onOpen(true); }, 1200);
    return () => clearInterval(timer);
  }, [page, ready, busy, open]);
  useEffect(() => { if (open) { setSteps((GUIDES[page] ?? []).filter((s) => document.querySelector(s.at))); setI(0); } }, [open]);

  const close = (off: boolean) => {
    const m = memory();
    stored.set(KEY, { seen: [...new Set([...m.seen, page])], off: m.off || off });
    onOpen(false);
  };

  useEffect(() => {
    const el = step && document.querySelector<HTMLElement>(step.at);
    if (!el) return;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // The menu, the price bar and the picture stay in place while the page scrolls.
    const pinned = !!el.closest('.top, .paybar, .studio-stage');
    const stage = document.querySelector('.studio-stage'), phone = innerWidth <= 900;
    // On the home page of a phone the picture sits above the form, so the card goes between them and covers neither.
    const hero = phone && !!el.closest('.hero');
    if (hero) scrollTo({ top: Math.max(0, scrollY + el.getBoundingClientRect().bottom - innerHeight + 84), behavior: still ? 'auto' : 'smooth' });
    else if (!pinned) {
      const clear = (stage && phone ? 61 + stage.getBoundingClientRect().height : 66) + 18;
      scrollBy({ top: el.getBoundingClientRect().top - clear, behavior: still ? 'auto' : 'smooth' });
    }
    next.current?.focus({ preventScroll: true });
    let id = 0, last = '';
    const place = () => {
      id = requestAnimationFrame(place);
      const c = card.current, r = ring.current, b = el.getBoundingClientRect();
      if (!c || !r) return;
      // On a phone the picture is above, and must stay in view: people are told to watch it change.
      const h = c.offsetHeight, w = c.offsetWidth;
      const below = (stage && phone && !pinned) || b.bottom + 16 + h <= innerHeight - 8 || (!hero && b.top < h + 80);
      const top = Math.max(70, Math.min(innerHeight - h - 10, below ? b.bottom + 16 : b.top - h - 16));
      const left = Math.max(10, Math.min(innerWidth - w - 10, b.left + b.width / 2 - w / 2));
      const now = [top, left, b.top, b.left, b.width, b.height].map(Math.round).join();
      if (now === last) return;
      last = now;
      c.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
      Object.assign(r.style, { transform: `translate(${b.left - 6}px, ${b.top - 6}px)`, width: `${b.width + 12}px`, height: `${b.height + 12}px`, zIndex: pinned ? '1000' : '690' });
    };
    place();
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close(false); };
    addEventListener('keydown', key);
    return () => { cancelAnimationFrame(id); removeEventListener('keydown', key); };
  }, [step]);

  if (!step) return null;
  const end = i === steps.length - 1;
  return (
    <>
      <div ref={ring} className="guide-ring" aria-hidden="true" />
      <div ref={card} className="guide" role="dialog" aria-label="How this page works">
        <div aria-live="polite"><small>{i + 1} of {steps.length}</small><h3>{step.title}</h3><p>{step.text}</p></div>
        <div className="guide-go">
          {!end && <button type="button" className="text" onClick={() => close(true)}>Skip tips</button>}
          <span />
          {i > 0 && <button type="button" className="btn small ghost" onClick={() => setI(i - 1)}>Back</button>}
          <button type="button" ref={next} className="btn small" onClick={() => (end ? close(false) : setI(i + 1))}>{end ? 'Got it' : 'Next'}</button>
        </div>
      </div>
    </>
  );
}
