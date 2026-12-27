import { CAMPAIGN_KINDS, ELECTIONS, lastCampaignDay, MAX_PEOPLE, POSTER_SIZES, SOLD_LABEL } from './config.ts';
import type { CampaignKind, Election, PosterSize, Settings, Sold } from './config.ts';

export interface CampaignSpec {
  /** Set for the fixed-price small business package. */
  pack?: 'small';
  title: string;
  kind: CampaignKind;
  election?: Election;
  people: number;
  banners: number;
  bannerW: number;
  bannerH: number;
  flags: number;
  flagSize: 'small' | 'big';
  posters: number;
  posterSize: PosterSize;
  dancers: number;
  talkers: number;
  mascots: number;
  shirts: boolean;
  caps: boolean;
  bandanas: boolean;
  flyerPacks: number;
  hours: number;
  date: string;
  start: string;
  area: string;
  state: string;
  lat: number | null;
  lng: number | null;
  meeting: string;
}

export type Role = 'banner' | 'flag' | 'poster' | 'dance' | 'talk' | 'mascot' | 'wear';
export const ROLE_LABEL: Record<Role, string> = {
  banner: 'Hold a banner', flag: 'Wave a flag', poster: 'Hold a poster', dance: 'Dance',
  talk: 'Talk to customers', mascot: 'Wear the mascot', wear: 'Wear the shirt',
};

export interface Line { label: string; qty: number; unit: number; amount: number; group: 'print' | 'people' | 'fee' | 'area' | 'cover' }
export interface Quote {
  lines: Line[];
  roles: { role: Role; count: number; rate: number }[];
  people: number;
  print: number;
  labour: number;
  fee: number;
  logistics: number;
  total: number;
  profit: number;
  /** Profit apart from the service fee, which depends on who turns up. */
  margin: number;
  /** The no-show cover fee inside the total. Never refunded once the campaign runs. */
  cover: number;
  referral: number;
}

/** Up to 4.5 ft a banner is gripped by its top edge; anything taller goes up on poles. */
export const isRaised = (h: number) => h > 4.5;
/** One person can stretch a banner up to 3 ft wide. */
export const holdersFor = (w: number, h: number) => (w <= 3 && !isRaised(h) ? 1 : Math.max(2, Math.ceil(w / (isRaised(h) ? 4 : 5))));

export function rolesFor(s: CampaignSpec): Record<Role, number> {
  const banner = s.banners * holdersFor(s.bannerW, s.bannerH);
  const busy = banner + s.flags + s.posters + s.dancers + s.talkers + s.mascots;
  return {
    banner, flag: s.flags, poster: s.posters, dance: s.dancers, talk: s.talkers, mascot: s.mascots,
    wear: Math.max(0, s.people - busy),
  };
}
export const peopleFor = (s: CampaignSpec) => Object.values(rolesFor(s)).reduce((a, b) => a + b, 0);

export const bannerPrice = (w: number, h: number, set: Settings) =>
  Math.max(set.prices.bannerMinimum, Math.round((w * h * set.prices.bannerPerSqFt) / 100) * 100);
export const posterPrice = (size: PosterSize, set: Settings) => set.prices[`poster${size}`];

function finish(lines: Line[], roles: Quote['roles'], set: Settings): Quote {
  const sum = (g: Line['group']) => lines.filter((l) => l.group === g).reduce((a, l) => a + l.amount, 0);
  const [print, labour, fee, logistics, cover] = [sum('print'), sum('people'), sum('fee'), sum('area'), sum('cover')];
  const margin = Math.round((print * (100 - set.printCostPercent)) / 100) + cover, profit = fee + margin;
  return {
    lines, roles, people: roles.reduce((a, r) => a + r.count, 0), print, labour, fee, logistics,
    total: print + labour + fee + logistics + cover, profit, margin, cover,
    referral: Math.floor((profit * set.referralPercent) / 100),
  };
}

const area = (state: string, set: Settings): Line => {
  const amount = state === 'Lagos' ? set.logistics.lagos : set.logistics.other;
  return { label: `Delivery and coordination, ${state}`, qty: 1, unit: amount, amount, group: 'area' };
};

const coverFee = ({ cover }: Settings) => (cover.on ? cover.fee : 0);
const coverLine = (amount: number): Line[] => (amount > 0 ? [{ label: 'No-show cover, not refundable', qty: 1, unit: amount, amount, group: 'cover' }] : []);

export const RUSH_HOURS = { '07:00': 'Morning rush', '16:00': 'Evening rush' } as const;
/** Fills in everything the small business package fixes, whatever was sent. */
export const smallPackage = (s: CampaignSpec, set: Settings): CampaignSpec => ({
  ...s, pack: 'small', people: 1, banners: 1, bannerW: 3, bannerH: 2, flags: 0, flagSize: 'small', posters: 0, posterSize: 'A2', dancers: 0, talkers: 0, mascots: 0,
  shirts: false, caps: false, bandanas: false, flyerPacks: 0, hours: set.small.hours, start: Object.hasOwn(RUSH_HOURS, s.start) ? s.start : '07:00',
});
function quoteSmall(s: CampaignSpec, set: Settings): Quote {
  const { price, hours, printCost } = set.small, labour = set.rates.hold * hours, logistics = s.state && s.state !== 'Lagos' ? set.logistics.other : set.logistics.lagos;
  // One price for everything, so the costs come out of it instead of being added to it. This can be a loss.
  const margin = price - labour - printCost - logistics, cover = coverFee(set);
  return {
    lines: [{ label: `Small business package: 3 × 2 ft banner and one person for ${hours} hours`, qty: 1, unit: price - cover, amount: price - cover, group: 'area' }, ...coverLine(cover)],
    roles: [{ role: 'banner', count: 1, rate: set.rates.hold }], people: 1, print: 0, labour, fee: 0, logistics, total: price, profit: margin, margin, cover,
    referral: Math.max(0, Math.floor((margin * set.referralPercent) / 100)),
  };
}
export function passQuote({ pass }: Settings): Quote {
  return {
    lines: [{ label: `Next Job Pass, ${pass.days} days`, qty: 1, unit: pass.price, amount: pass.price, group: 'area' }],
    roles: [], people: 0, print: 0, labour: 0, fee: 0, logistics: 0, total: pass.price, profit: pass.price, margin: pass.price, cover: 0, referral: 0,
  };
}

export function quoteCampaign(s: CampaignSpec, set: Settings): Quote {
  if (s.pack === 'small') return quoteSmall(s, set);
  const lines: Line[] = [];
  const add = (group: Line['group'], label: string, qty: number, unit: number) => {
    if (qty > 0) lines.push({ label, qty, unit, amount: qty * unit, group });
  };
  const roles = rolesFor(s);
  const people = peopleFor(s);
  add('print', `Banner ${s.bannerW} × ${s.bannerH} ft`, s.banners, bannerPrice(s.bannerW, s.bannerH, set));
  add('print', s.flagSize === 'big' ? 'Big flag' : 'Small flag', s.flags, s.flagSize === 'big' ? set.prices.flagBig : set.prices.flagSmall);
  add('print', `${s.posterSize} poster`, s.posters, posterPrice(s.posterSize, set));
  add('print', 'Printed shirt', s.shirts ? people : 0, set.prices.shirt);
  add('print', 'Printed cap', s.caps ? people - s.mascots : 0, set.prices.cap);
  add('print', 'Printed bandana', s.bandanas ? people - s.mascots : 0, set.prices.bandana);
  add('print', 'Pack of 500 flyers', s.flyerPacks, set.prices.flyerPack);
  add('print', 'Mascot costume hire', s.mascots, set.prices.mascotCostume);
  const rate: Record<Role, number> = {
    banner: set.rates.hold, flag: set.rates.hold, poster: set.rates.hold, wear: set.rates.wear,
    talk: set.rates.talk, dance: set.rates.dance, mascot: set.rates.mascot,
  };
  const list = (Object.keys(roles) as Role[]).filter((r) => roles[r] > 0).map((r) => ({ role: r, count: roles[r], rate: rate[r] }));
  for (const r of list) add('people', `${ROLE_LABEL[r.role]}, ${s.hours} hours`, r.count, r.rate * s.hours);
  const labour = lines.filter((l) => l.group === 'people').reduce((a, l) => a + l.amount, 0);
  add('fee', `Service fee, ${set.serviceFeePercent}% of worker pay`, 1, Math.round((labour * set.serviceFeePercent) / 100));
  if (s.state) lines.push(area(s.state, set));
  lines.push(...coverLine(coverFee(set)));
  return finish(lines, list, set);
}

export const PRODUCTS = ['shirt', 'cap', 'bandana', 'flagSmall', 'flagBig', 'poster', 'banner', 'flyer', 'mug'] as const;
export type Product = (typeof PRODUCTS)[number];
export interface CartItem { product: Product; qty: number; w?: number; h?: number; posterSize?: PosterSize }

export function cartLine(i: CartItem, set: Settings): Line {
  const p = set.prices;
  const [label, unit]: [string, number] = {
    shirt: ['Printed shirt', p.shirt] as [string, number],
    cap: ['Printed cap', p.cap] as [string, number],
    bandana: ['Printed bandana', p.bandana] as [string, number],
    flagSmall: ['Small flag, 3 × 2 ft', p.flagSmall] as [string, number],
    flagBig: ['Big flag, 5 × 3 ft', p.flagBig] as [string, number],
    poster: [`${i.posterSize ?? 'A2'} poster`, posterPrice(i.posterSize ?? 'A2', set)] as [string, number],
    banner: [`Banner ${i.w ?? 6} × ${i.h ?? 3} ft`, bannerPrice(i.w ?? 6, i.h ?? 3, set)] as [string, number],
    flyer: ['Pack of 500 flyers', p.flyerPack] as [string, number],
    mug: ['Printed gift mug', p.mug] as [string, number],
  }[i.product];
  return { label, qty: i.qty, unit, amount: unit * i.qty, group: 'print' };
}
export const quoteCart = (items: CartItem[], state: string, set: Settings) =>
  finish([...items.map((i) => cartLine(i, set)), ...(state ? [area(state, set)] : [])], [], set);

const int = (v: unknown, min: number, max: number) => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const isDate = (d: unknown): d is string => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d));

/** Returns the first problem in words the hirer can act on, or null. Runs in the browser and on the server. */
export function checkCampaign(s: CampaignSpec, today: string, set: Settings): string | null {
  if (!set.open.campaigns) return 'We are not taking new campaigns right now. Please check back soon.';
  if (typeof s.title !== 'string' || !s.title.trim() || s.title.length > 60) return 'Add your business or campaign name (up to 60 letters).';
  if (!Object.hasOwn(CAMPAIGN_KINDS, s.kind)) return 'Choose who the campaign is for.';
  for (const k of ['people', 'banners', 'flags', 'posters', 'dancers', 'talkers', 'mascots', 'flyerPacks'] as const)
    if (!int(s[k], 0, MAX_PEOPLE)) return 'One of the amounts is not valid.';
  if (!Object.hasOwn(POSTER_SIZES, s.posterSize) || !['small', 'big'].includes(s.flagSize)) return 'Choose a size.';
  if (!int(s.bannerW, 3, 60) || !int(s.bannerH, 2, 20)) return 'Banners can be 3 to 60 ft wide and 2 to 20 ft tall.';
  const people = peopleFor(s);
  if (people < 1) return 'Add at least one person to your campaign.';
  if (s.pack === 'small') {
    if (!set.small.on) return 'The small business package is not on sale right now.';
    if (set.small.lagosOnly && s.state && s.state !== 'Lagos') return 'The small business package is for Lagos only for now. Pick an area in Lagos.';
  }
  const uses: [Sold, unknown][] = [['banner', s.banners], [s.flagSize === 'big' ? 'flagBig' : 'flagSmall', s.flags], ['poster', s.posters], ['mascot', s.mascots], ['shirt', s.shirts], ['cap', s.caps], ['bandana', s.bandanas], ['flyer', s.flyerPacks]];
  const gone = !s.pack && uses.find(([k, n]) => n && !set.sell[k]);
  if (gone) return `${SOLD_LABEL[gone[0]]} are not available right now. Remove them to continue.`;
  const { minHours, maxHours, maxPeople } = set.limits;
  if (people > maxPeople) return `One campaign can have up to ${maxPeople} people. Contact us for more.`;
  if (!s.pack && !int(s.hours, minHours, maxHours)) return `Campaigns run for ${minHours} to ${maxHours} hours.`;
  if (!s.state || !s.area || typeof s.lat !== 'number' || typeof s.lng !== 'number') return 'Pick your campaign area on the map.';
  if (typeof s.meeting !== 'string' || s.meeting.length > 200) return 'Keep the meeting point under 200 letters.';
  if (!isDate(s.date) || s.date <= today) return 'Choose a date from tomorrow onwards.';
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s.start)) return 'Choose a start time.';
  if (s.kind === 'political') {
    if (!s.election || !Object.hasOwn(ELECTIONS, s.election)) return 'Choose which election this campaign is for.';
    const polling = set.elections[s.election], last = lastCampaignDay(polling);
    if (s.date > last && s.date <= polling) return `The law ends campaigning 24 hours before polling day (${polling}). Choose ${last} or earlier.`;
    if (s.mascots > 0) return 'Masquerades are not allowed in political campaigns, so mascots are switched off. Remove the mascot to continue.';
  }
  return null;
}

/** What an invoice comes to in USDC, rounded up to the cent. Null when paying by Solana is switched off. */
export const usdcFor = (total: number, { solana }: Settings) => (solana.address && solana.nairaPerUsdc > 0 ? Math.ceil((total * 100) / solana.nairaPerUsdc) / 100 : null);

export const naira = (n: number) => `₦${Math.round(n).toLocaleString('en-NG')}`;
