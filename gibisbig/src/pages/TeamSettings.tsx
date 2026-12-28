import { useState, type ReactNode } from 'react';
import { ELECTIONS, ID_TYPES, PLACEHOLDERS, SOLD_LABEL, type Settings } from '../../shared/config.ts';
import { PACKAGES } from '../../shared/packages.ts';
import { deliveryPrice, naira } from '../../shared/pricing.ts';
import { api, DEMO } from '../api.ts';
import { Pin } from '../SignIn.tsx';
import { useAction, useApp } from '../ui.tsx';
import { TeamTraining } from './TeamTraining.tsx';

type Key = Exclude<keyof Settings, 'confirmed'>;
const LABEL: Record<string, string> = {
  'prices.shirt': 'Shirt', 'prices.flagSmall': 'Small flag', 'prices.flagBig': 'Big flag', 'prices.posterA2': 'Poster A2', 'prices.posterA1': 'Poster A1', 'prices.posterA0': 'Poster A0', 'prices.bannerPerSqFt': 'Banner, per square foot', 'prices.bannerMinimum': 'Banner, lowest price', 'prices.cap': 'Cap', 'prices.bandana': 'Bandana', 'prices.flyerPack': '500 flyers', 'prices.mug': 'Gift mug', 'prices.mascotCostume': 'Mascot costume hire',
  'prices.polo': 'Polo shirt', 'prices.hoodie': 'Hoodie', 'prices.tote': 'Tote bag', 'prices.apron': 'Apron', 'prices.fan': 'Hand fan', 'prices.umbrella': 'Umbrella', 'prices.bottle': 'Water bottle', 'prices.stickers': '100 stickers', 'prices.wristbands': '50 wristbands', 'prices.rollup': 'Roll-up stand', 'prices.vest': 'Reflective vest', 'prices.lanyard': '20 lanyards', 'prices.feather': 'Feather flag with stand', 'prices.tent': 'Canopy tent', 'prices.tablecloth': 'Table cloth', 'prices.cards': '100 business cards', 'prices.pens': '100 pens', 'prices.notebooks': '20 notebooks', 'prices.calendar': 'Desk calendar', 'prices.paperbags': '100 paper bags', 'prices.keyrings': '20 key rings', 'prices.cups': '100 paper cups', 'prices.car': 'Car branding', 'prices.supercar': 'Supercar branding', 'prices.truck': 'Truck branding', 'prices.bus': 'Bus branding',
  'extras.food': 'Food pack with a drink', 'extras.charity': 'Charity food pack, given out', 'extras.dj': 'Mobile DJ, per hour', 'extras.sax': 'Saxophonist, per hour', 'extras.violin': 'Violinist, per hour', 'extras.band': 'Marching band of 5, per hour', 'extras.bouncer': 'Bouncer in full kit, per hour', 'extras.paint': 'Face and arm paint, per person', 'extras.cake': 'Cake', 'extras.balloons': 'Balloon arch', extrasCostPercent: 'What suppliers cost you, % of price',
  'specials.cultural': 'Cultural troupe of 5, per hour', 'specials.hype': 'Party starter, per hour', 'specials.limo': 'Limo with a driver and 2 models, per hour', 'specials.biker': 'Biker on a power bike, per hour', 'specials.skater': 'Skater, per hour', 'specials.exotic': 'Exotic dancer, what they are paid per hour',
  'creator.price': 'What the customer pays, per hour', 'creator.pay': 'What the creator gets, per hour',
  'rates.hold': 'Hold banner, flag or poster', 'rates.wear': 'Wear the shirt', 'rates.talk': 'Talk to customers', 'rates.dance': 'Dance', 'rates.mascot': 'Mascot',
  serviceFeePercent: 'Service fee, % of worker pay', printCostPercent: 'What printing costs you, % of price', referralPercent: 'Partner share, % of profit', 'logistics.lagos': 'Delivery in Lagos', 'logistics.other': 'Delivery in other states',
  'delivery.lagos': 'Starting price in Lagos', 'delivery.other': 'Starting price in other states', 'delivery.person': 'Each extra person', 'delivery.parcel': 'Each extra parcel',
  'bank.bankName': 'Bank', 'bank.accountName': 'Account name', 'bank.accountNumber': 'Account number', 'solana.address': 'Solana wallet address', 'solana.nairaPerUsdc': 'Naira for 1 USDC',
  'company.name': 'Registered company name', 'company.address': 'Address', 'company.phone': 'Phone', 'company.whatsapp': 'WhatsApp link', 'company.email': 'Email', 'limits.minHours': 'Shortest campaign, hours', 'limits.maxHours': 'Longest campaign, hours', 'limits.maxPeople': 'Most people in one campaign',
  'elections.national': `Polling day: ${ELECTIONS.national}`, 'elections.state': `Polling day: ${ELECTIONS.state}`, 'open.campaigns': 'Take new campaigns', 'open.shop': 'Take print orders', 'open.workers': 'Let workers join jobs', notice: 'Message at the top of every page',
  'recruit.on': 'Take applications', 'recruit.places': 'Places in total', 'recruit.reserve': 'Places kept in reserve (only the team sees this)', 'recruit.showFrom': 'Open the public crew list at this many people', 'recruit.training': 'Extra note about the training, such as a live class (optional)',
  'early.on': 'Let businesses join the early list', 'early.places': 'Places', 'early.offer': 'Give each one their first campaign without the no-show cover fee',
  'signups.on': 'Limit new sign-ups', 'signups.limit': 'Most new people', 'signups.hours': 'In how many hours', 'signups.paused': 'Pause all new sign-ups now', 'signups.message': 'What people see when sign-ups are full or paused',
  'small.on': 'Sell this package', 'small.price': 'Price, all in', 'small.hours': 'Hours held', 'small.printCost': 'What the banner costs you to make', 'small.lagosOnly': 'Lagos only', 'pass.on': 'Sell this pass', 'pass.price': 'Price', 'pass.days': 'Days before a refund', 'pass.sharePercent': 'Most places passes can take, %',
  'promo.on': 'Show the stamp and raise the price', 'promo.text': 'Words on the stamp', 'promo.date': 'Day the price goes up', 'promo.price': 'New price from that day',
  'express.on': 'Charge for late bookings', 'express.percent': 'Express fee, % of the order', 'express.hours': 'When it starts within this many hours',
  'cover.on': 'Charge the no-show cover', 'cover.fee': 'Cover fee for each campaign',
  ...Object.fromEntries(PACKAGES.map((p) => [`packages.${p.id}`, p.name])), ...Object.fromEntries(Object.entries(ID_TYPES).map(([k, v]) => [`ids.${k}`, v])), ...Object.fromEntries(Object.entries(SOLD_LABEL).map(([k, v]) => [`sell.${k}`, v])),
};
/** Turns saved keys such as `bank.bankName, pass.on` into the words used on this page. */
export const settingNames = (keys: string) => keys.split(', ').map((k) => LABEL[k] ?? k).join(', ');
const waiting = (s: Settings) => PLACEHOLDERS.filter((p) => !s.confirmed.includes(p));

/** What the team still has to do before taking real customers. */
export function toFix(s: Settings): string[] {
  const left = waiting(s).filter((p) => !/^(bank|company)\./.test(p)).length;
  return [
    !s.bank.accountNumber && !s.solana.address && 'Add your bank account or a USDC wallet. Invoices tell customers not to pay until you do.',
    !s.company.phone && !s.company.email && !s.company.whatsapp && 'Add a WhatsApp link, phone number or email, so customers can reach you.',
    (!s.company.address || !s.company.email) && 'Add your registered company name, address and email under Company details. Invoices and the privacy page show them.',
    left > 0 && `Check ${left} starting ${left === 1 ? 'price' : 'prices and rates'} marked “confirm”.`,
  ].filter((x): x is string => !!x);
}

const SECTIONS: { title: string; keys: Key[]; text?: ReactNode | ((s: Settings) => ReactNode); secret?: boolean }[] = [
  { title: 'Print prices', keys: ['prices'], text: 'In naira. New prices apply from the next invoice.' },
  { title: 'Music, food, paint and party', keys: ['extras', 'extrasCostPercent'], text: 'The prices customers pay. The last box is how much of that you pay the performers and suppliers, and it is used to work out your profit and the partner share. Bouncers: guarding needs a licence from the NSCDC, so book them through a licensed guard company.' },
  { title: 'Special campaigns', keys: ['specials'], text: (s) => <>The first five are what customers pay, and you book those people yourself, like the musicians. What they cost you follows the percentage under Music, food, paint and party. Limo owners in Lagos often charge for half a day at least, so check the price still works for a short booking. Before you book anyone, ask for: a limo’s vehicle papers, insurance and the driver’s licence; a biker’s licence, insurance and helmet, and a bike of 200cc or more, because Lagos impounds smaller ones; a helmet and pads for skaters. Exotic dancers take the job in the app themselves and your service fee is added on top, so a customer pays {naira(Math.round(s.specials.exotic * (100 + s.serviceFeePercent) / 100))} an hour. The app only lets adults with a checked ID book or see it, and only for a club, hall or hotel event room. Indecent acts in public are a crime in Lagos, so refuse any booking that is not a clothed show. To stop selling something, untick it under What is on sale.</> },
  { title: 'Content creators (TikTok)', keys: ['creator'], text: (s) => `They film the campaign and post one video on their own TikTok. The customer pays the price, the creator gets the pay, and you keep the difference: ${naira(s.creator.price - s.creator.pay)} an hour now. No service fee is added. They are paid after they share the link, or a week after the campaign if the customer never says yes to posting. Political campaigns cannot book them, because TikTok bans paid political posts. The regulator, ARCON, says adverts by content creators need its approval before they go up, so customers confirm that first.` },
  { title: 'Ready-made packages', keys: ['packages'], text: 'Tick the ones customers can pick. Their prices follow your prices and pay by themselves, so there is nothing to set here.' },
  { title: 'Worker pay per hour', keys: ['rates'], text: 'What each worker receives. Your service fee is added on top.' },
  { title: 'Small business package', keys: ['small'], text: (s) => {
    const cost = s.rates.hold * s.small.hours + s.small.printCost, left = s.small.price - cost - s.delivery.lagos, far = s.small.price - cost - s.delivery.other;
    const says = (n: number) => (n < 0 ? <strong>loses {naira(-n)}</strong> : `leaves ${naira(n)}`);
    return <>One 3 × 2 ft banner and one person at rush hour. With your saved figures, a Lagos package {says(left)} after worker pay, the banner and delivery{left > 0 && `, and ${naira(left - Math.floor((left * s.referralPercent) / 100))} if a partner brought it`}. Outside Lagos it {says(far)}.</>;
  } },
  { title: 'Launch price on the small business package', keys: ['promo'], text: 'A stamp on the package that tells customers when the price goes up. On that day, at midnight in Lagos, the package changes to the new price by itself and the stamp goes. Invoices already made keep their price.' },
  { title: 'Express bookings', keys: ['express'], text: 'Added when a campaign starts soon after it is booked, as its own line on the invoice. It is worked out on everything except the no-show cover and tips, and it counts as profit.' },
  { title: 'No-show cover', keys: ['cover'], text: 'Customers pay this once for each campaign and it is not refunded. If a worker does not come, the first standby worker who takes the place is paid this fee on top of the normal pay. If nobody is needed, you keep it. The small business package includes it, so that price stays the same.' },
  { title: 'Next Job Pass for workers', keys: ['pass'], text: 'Workers pay to be booked on the next job near them. Alerts and joining jobs stay free. Nigeria’s Labour Act controls agencies that charge for finding work, and an international agreement Nigeria has signed says agencies should not charge workers. Get legal advice before you switch this on.' },
  { title: 'Delivery', keys: ['delivery'], text: (s) => {
    const like = (people: number, parcels: number) => naira(deliveryPrice('Lagos', people, parcels, s));
    return `The starting price covers one person and one parcel, then it goes up as the order grows. A banner, a flag, a mascot suit or a pack of flyers is one parcel. Shirts, caps, posters and food travel ten to a parcel. With your saved figures, delivery in Lagos is ${like(1, 1)} for 1 person and 1 banner, ${like(5, 4)} for 5 people and 4 parcels, and ${like(30, 15)} for 30 people and 15 parcels. It counts as a cost, not profit.`;
  } },
  { title: 'Fees and profit', keys: ['serviceFeePercent', 'printCostPercent', 'referralPercent'] },
  { title: 'Bank account customers pay into', keys: ['bank'], text: 'Customers with a Nigerian phone number are shown this account first. Invoices show it once all three boxes are filled. Type the account name exactly as the bank shows it, because customers check it before they send.', secret: true },
  { title: 'Pay with USDC on Solana', keys: ['solana'], secret: true, text: <>For customers outside Nigeria. They are shown USDC first once both boxes are filled, and anyone can switch on the invoice. With no bank account saved, it is the only way to pay. Clear the address to switch it off. Update the rate often, because it sets how much USDC they send. Each invoice keeps its amount for 24 hours, so a new rate only changes the ones opened after that. Only paste the public address here, never your secret phrase. Under Central Bank rules in force since November 2026, dollar stablecoins may not be used to price or settle naira bills in Nigeria unless the law allows it, so get legal advice before you switch this on.</> },
  { title: 'Company details', keys: ['company'], text: 'Shown on every invoice and on the privacy page.' },
  { title: 'Open or closed', keys: ['open', 'notice'] },
  { title: 'First workers', keys: ['recruit'], text: 'The founding crew. The public counter shows the total without the reserve. Lower the reserve to open more places, for example after removing duplicate or unqualified people. When the open places are full, new people go on a waiting list and are told when one opens. The public list shows only vetted people who agreed to it, with a photo you have looked at. This is separate from the sign-up limit, which protects the site.' },
  { title: 'First businesses', keys: ['early'], text: (s) => `They see the vetted crew before the public list opens. If you tick the offer, each of them books their first campaign without the ${naira(s.cover.fee)} no-show cover fee. If someone does not come, you pay the standby worker that fee yourself.` },
  { title: 'Sign-up limit', keys: ['signups'], text: (s) => `Keeps the site from being overwhelmed. Now: up to ${s.signups.limit} new people in any ${s.signups.hours} hours. After that, new people see your message until places open again. Everyone who already has an account can still sign in, book and pay. The starting limit assumes the free Supabase and Vercel plans, so raise it after you upgrade.` },
  { title: 'What is on sale', keys: ['sell'] },
  { title: 'IDs you accept from workers', keys: ['ids'] },
  { title: 'Campaign limits and election days', keys: ['limits', 'elections'], text: 'Political bookings close 24 hours before polling day. Change these only if INEC moves the election.' },
];

export function TeamSettings({ start, onSaved }: { start: Settings; onSaved: (s: Settings) => void }) {
  return <div className="settings"><p>Tap a line to open it. Each one saves on its own. Invoices already made keep their old prices. Items marked <em className="tag">confirm</em> are starting figures: change them, or press Save to accept them.</p>
    {SECTIONS.map((x) => <Section key={x.title} {...x} start={start} onSaved={onSaved} />)}<TeamTraining /><EmailStatus /></div>;
}

function EmailStatus() {
  const { emails, toast } = useApp(); const [act, busy] = useAction();
  return <details><summary>Email alerts{emails !== 'on' && <em className="tag">{emails === 'test' ? 'testing' : 'off'}</em>}</summary><fieldset aria-label="Email alerts">
    <p className="full">{emails === 'on' ? 'On. Customers and workers who add their email hear about payments, refunds, cancellations, ID checks and account changes.' : emails === 'test' ? 'The Resend key is in. Resend only delivers to your own Resend address until your domain is verified there and EMAIL_FROM is added in Vercel, so customers do not see the email box yet.' : 'Off. Add RESEND_API_KEY in Vercel and redeploy to switch them on.'} You are emailed when a customer says they have paid, and when someone writes to support. Those go to team members who add an email under Me, or else to the letterhead email.</p>
    {emails !== 'off' && !DEMO && <div className="full"><button type="button" className="btn small" disabled={busy} onClick={() => act(async () => { const { to } = await api('adminTestEmail'); toast(`Test sent to ${to}. Check spam too.`); })}>Send a test email</button></div>}
  </fieldset></details>;
}

function Section({ title, keys, text, secret, start, onSaved }: (typeof SECTIONS)[number] & { start: Settings; onSaved: (s: Settings) => void }) {
  const [act, busy] = useAction(); const [pin, setPin] = useState('');
  const [v, setV] = useState<any>(() => structuredClone(Object.fromEntries(keys.map((k) => [k, start[k]]))));
  const wait = waiting(start), todo = wait.filter((w) => keys.some((k) => w === k || w.startsWith(`${k}.`))).length;
  const row = (path: string, x: string | number | boolean, put: (n: unknown) => void) => {
    const id = `set-${path}`, name = <span>{LABEL[path]}{wait.includes(path) && <em className="tag">confirm</em>}</span>;
    if (typeof x === 'boolean') return <label className="check" htmlFor={id} key={path}><input id={id} type="checkbox" checked={x} onChange={(e) => put(e.target.checked)} />{name}</label>;
    if (path === 'recruit.training') return <label className="field full" htmlFor={id} key={path}>{name}<textarea id={id} rows={5} maxLength={800} value={x} onChange={(e) => put(e.target.value)} /></label>;
    const number = typeof x === 'number';
    return <label className={`field${['solana.address', 'notice', 'signups.message'].includes(path) ? ' full' : ''}`} htmlFor={id} key={path}>{name}<input id={id} type={path.startsWith('elections.') || path === 'promo.date' ? 'date' : 'text'} inputMode={number ? 'numeric' : undefined} autoComplete="off" maxLength={['notice', 'signups.message'].includes(path) ? 240 : path === 'promo.text' ? 24 : 160} value={x} onChange={(e) => put(number ? Number(e.target.value.replace(/\D/g, '')) : e.target.value)} /></label>;
  };
  return (
    <form onSubmit={(e) => { e.preventDefault(); void act(async () => {
      const { settings } = await api('adminSaveSettings', { settings: v, pin });
      setV(structuredClone(Object.fromEntries(keys.map((k) => [k, settings[k]])))); setPin(''); onSaved(settings);
    }, `Saved: ${title}.`); }}>
      <details><summary>{title}{todo > 0 && <em className="tag">{todo} to confirm</em>}</summary><fieldset aria-label={title}>{text && <p className="full">{typeof text === 'function' ? text(start) : text}</p>}
        {keys.flatMap((k) => (typeof v[k] === 'object' ? Object.entries(v[k]).map(([n, x]) => row(`${k}.${n}`, x as string, (y) => setV({ ...v, [k]: { ...v[k], [n]: y } }))) : [row(k, v[k], (y) => setV({ ...v, [k]: y }))]))}
        {secret && !DEMO && <Pin id={`pin-${keys[0]}`} label="Your own 5 digit code" value={pin} onChange={setPin} />}
        <div className="full"><button className="btn small" disabled={busy}>Save</button></div>
      </fieldset></details>
    </form>
  );
}
