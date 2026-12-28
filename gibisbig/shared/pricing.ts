import { CAMPAIGN_KINDS, ELECTIONS, lastCampaignDay, MAX_EXOTIC, MAX_PEOPLE, POSTER_SIZES, SOLD_LABEL, SPECIALS, VENUES } from './config.ts';
import type { CampaignKind, Election, PackageId, PosterSize, Settings, Sold, Venue } from './config.ts';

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
  /** Bought-in extras. `paint` puts brand colours on the face and arms of everyone but mascots. */
  food: number;
  djs: number;
  cakes: number;
  balloons: number;
  saxes: number;
  violins: number;
  /** Marching bands of five players each. */
  bands: number;
  /** Food packs the crew gives away in the area. `food` is for the crew and guests. */
  charity: number;
  bouncers: number;
  /** Content creators, who film the campaign and post one TikTok video each. Not part of the crew that holds and wears things. */
  creators: number;
  /** The customer's own vehicles, branded with the design. */
  cars: number;
  supercars: number;
  trucks: number;
  buses: number;
  paint: boolean;
  /** Special campaigns. Optional, because campaigns booked before they existed do not have them. */
  culturals?: number;
  hypes?: number;
  limos?: number;
  bikers?: number;
  skaters?: number;
  /** Exotic dancers. They are booked without any other crew, at a venue, by a customer who says every guest is an adult. */
  exotics?: number;
  venue?: Venue;
  adultsOnly?: boolean;
  /** Naira added for every worker, on top of their pay. It goes to them in full. */
  tip?: number;
  /** The ready-made package it started from, for the team's records. It does not change the price. */
  from?: PackageId;
  hours: number;
  date: string;
  start: string;
  area: string;
  state: string;
  lat: number | null;
  lng: number | null;
  meeting: string;
  /** When the customer last moved the start time or meeting point after booking. */
  changed?: string;
}

/** What a campaign without any extras carries. Fills the gaps in drafts saved before extras existed. */
export const NO_EXTRAS = { food: 0, djs: 0, cakes: 0, balloons: 0, saxes: 0, violins: 0, bands: 0, charity: 0, bouncers: 0, creators: 0, cars: 0, supercars: 0, trucks: 0, buses: 0, paint: false, culturals: 0, hypes: 0, limos: 0, bikers: 0, skaters: 0, exotics: 0 };
/** How many food packs one person can be asked to give out. */
export const PACKS_EACH = 50;

/** The most a customer can add for each worker. */
export const MAX_TIP = 100_000;

export type CrewRole = 'banner' | 'flag' | 'poster' | 'dance' | 'talk' | 'mascot' | 'wear' | 'exotic';
export type Role = CrewRole | 'create';
export const ROLE_LABEL: Record<Role, string> = {
  banner: 'Hold a banner', flag: 'Wave a flag', poster: 'Hold a poster', dance: 'Dance',
  talk: 'Talk to customers', mascot: 'Wear the mascot', wear: 'Wear the shirt', create: 'Film and post a TikTok', exotic: 'Exotic dance (18+)',
};

export interface Line { label: string; qty: number; unit: number; amount: number; group: 'print' | 'extra' | 'people' | 'fee' | 'area' | 'cover' | 'express' | 'tip' }
export interface Quote {
  lines: Line[];
  roles: { role: Role; count: number; rate: number }[];
  people: number;
  print: number;
  extras: number;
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
  /** Tips inside the total. All of it is paid out, or refunded when a place stays empty. */
  tips?: number;
  /** What GIBISBIG keeps from each content creator. Given back with their pay when nobody comes. */
  creatorCut?: number;
  /** The no-show cover fee GIBISBIG pays itself, on an early business's first campaign. A standby worker still gets it. */
  gift?: number;
}

/** Up to 4.5 ft a banner is gripped by its top edge; anything taller goes up on poles. */
export const isRaised = (h: number) => h > 4.5;
/** One person can stretch a banner up to 3 ft wide. */
export const holdersFor = (w: number, h: number) => (w <= 3 && !isRaised(h) ? 1 : Math.max(2, Math.ceil(w / (isRaised(h) ? 4 : 5))));

export function rolesFor(s: CampaignSpec): Record<CrewRole, number> {
  const banner = s.banners * holdersFor(s.bannerW, s.bannerH);
  const exotic = s.exotics ?? 0, busy = exotic + banner + s.flags + s.posters + s.dancers + s.talkers + s.mascots;
  return {
    banner, flag: s.flags, poster: s.posters, dance: s.dancers, talk: s.talkers, mascot: s.mascots,
    wear: Math.max(0, s.people - busy), exotic,
  };
}
export const peopleFor = (s: CampaignSpec) => Object.values(rolesFor(s)).reduce((a, b) => a + b, 0);

/** Everyone in the special performances the team books by hand. They are not workers on the job map. */
export const performersFor = (s: CampaignSpec) => SPECIALS.reduce((a, x) => a + (s[x.field] ?? 0) * (x.people || (x.id === 'limo' ? 2 : 1)), 0);

export const bannerPrice = (w: number, h: number, set: Settings) =>
  Math.max(set.prices.bannerMinimum, Math.round((w * h * set.prices.bannerPerSqFt) / 100) * 100);
export const posterPrice = (size: PosterSize, set: Settings) => set.prices[`poster${size}`];

function finish(lines: Line[], roles: Quote['roles'], set: Settings, creators = { price: 0, cut: 0, count: 0 }): Quote {
  const sum = (g: Line['group']) => lines.filter((l) => l.group === g).reduce((a, l) => a + l.amount, 0);
  const [print, extras, labour, fee, logistics, cover] = [sum('print'), sum('extra'), sum('people'), sum('fee'), sum('area'), sum('cover')];
  const margin = Math.round((print * (100 - set.printCostPercent) + (extras - creators.price * creators.count) * (100 - set.extrasCostPercent)) / 100) + cover + creators.cut * creators.count, profit = fee + margin;
  return {
    lines, roles, people: roles.reduce((a, r) => a + (r.role === 'create' ? 0 : r.count), 0), print, extras, labour, fee, logistics,
    total: print + extras + labour + fee + logistics + cover, profit, margin, cover,
    referral: Math.floor((profit * set.referralPercent) / 100), creatorCut: creators.cut,
  };
}

/** Small things travel ten to a parcel. Banners, flags and other big things are a parcel each. */
const PER_PARCEL = 10;
const parcelsOf = (big: number, small: number) => big + Math.ceil(small / PER_PARCEL);
/** What delivery costs. The first person and the first parcel are in the starting price. */
export const deliveryPrice = (state: string, people: number, parcels: number, { delivery: d }: Settings) =>
  (state === 'Lagos' ? d.lagos : d.other) + Math.max(0, people - 1) * d.person + Math.max(0, parcels - 1) * d.parcel;
const area = (state: string, people: number, parcels: number, set: Settings): Line => {
  const amount = deliveryPrice(state, people, parcels, set), load = [people && `${people} ${people === 1 ? 'person' : 'people'}`, parcels && `${parcels} ${parcels === 1 ? 'parcel' : 'parcels'}`].filter(Boolean).join(', ');
  return { label: `Delivery and coordination, ${state}${load && ` (${load})`}`, qty: 1, unit: amount, amount, group: 'area' };
};
/** Everyone and everything a campaign has to move: performers and bouncers count as people too. */
function campaignLoad(s: CampaignSpec): [people: number, parcels: number] {
  const crew = peopleFor(s), dressed = crew - s.mascots;
  return [
    crew + s.djs + s.saxes + s.violins + s.bands * 5 + s.bouncers + (s.creators ?? 0) + SPECIALS.reduce((a, x) => a + (s[x.field] ?? 0) * x.people, 0),
    parcelsOf(s.banners + s.flags + s.mascots + s.flyerPacks + s.cars + s.supercars + s.trucks + s.buses + s.djs + s.cakes + s.balloons,
      s.posters + (s.shirts ? crew : 0) + (s.caps ? dressed : 0) + (s.bandanas ? dressed : 0) + s.food + s.charity),
  ];
}

/** One tip for every worker the campaign pays. No fee is taken from it, so it never changes the profit. */
function withTips(q: Quote, s: CampaignSpec): Quote {
  const count = q.roles.reduce((a, r) => a + r.count, 0), unit = s.tip ?? 0, amount = unit * count;
  return amount > 0 ? { ...q, lines: [...q.lines, { label: 'Tip for each worker, paid to them in full', qty: count, unit, amount, group: 'tip' }], total: q.total + amount, tips: amount } : q;
}
const coverFee = ({ cover }: Settings) => (cover.on ? cover.fee : 0);
const coverLine = (amount: number): Line[] => (amount > 0 ? [{ label: 'No-show cover, not refundable', qty: 1, unit: amount, amount, group: 'cover' }] : []);

export const RUSH_HOURS = { '07:00': 'Morning rush', '16:00': 'Evening rush' } as const;
export const rushLabel = (start: keyof typeof RUSH_HOURS, hours: number) => {
  const say = (h: number) => `${((h + 11) % 12) + 1} ${h < 12 ? 'am' : 'pm'}`, from = Number(start.slice(0, 2));
  return `${RUSH_HOURS[start]}, ${say(from)} to ${say(from + hours)}`;
};
/** Fills in everything the small business package fixes, whatever was sent. */
export const smallPackage = (s: CampaignSpec, set: Settings): CampaignSpec => ({
  ...s, pack: 'small', people: 1, banners: 1, bannerW: 3, bannerH: 2, flags: 0, flagSize: 'small', posters: 0, posterSize: 'A2', dancers: 0, talkers: 0, mascots: 0,
  shirts: false, caps: false, bandanas: false, flyerPacks: 0, ...NO_EXTRAS, from: undefined, hours: set.small.hours, start: Object.hasOwn(RUSH_HOURS, s.start) ? s.start : '07:00',
});
export const hoursText = (n: number) => `${n} ${n === 1 ? 'hour' : 'hours'}`;
function quoteSmall(s: CampaignSpec, set: Settings): Quote {
  const { price, hours, printCost } = set.small, labour = set.rates.hold * hours, logistics = deliveryPrice(s.state || 'Lagos', 1, 1, set);
  // One price for everything, so the costs come out of it instead of being added to it. This can be a loss.
  const margin = price - labour - printCost - logistics, cover = coverFee(set);
  return {
    lines: [{ label: `Small business package: 3 × 2 ft banner and one person for ${hoursText(hours)}`, qty: 1, unit: price - cover, amount: price - cover, group: 'area' }, ...coverLine(cover)],
    roles: [{ role: 'banner', count: 1, rate: set.rates.hold }], people: 1, print: 0, extras: 0, labour, fee: 0, logistics, total: price, profit: margin, margin, cover,
    referral: Math.max(0, Math.floor((margin * set.referralPercent) / 100)),
  };
}
export function passQuote({ pass }: Settings): Quote {
  return {
    lines: [{ label: `Next Job Pass, ${pass.days} days`, qty: 1, unit: pass.price, amount: pass.price, group: 'area' }],
    roles: [], people: 0, print: 0, extras: 0, labour: 0, fee: 0, logistics: 0, total: pass.price, profit: pass.price, margin: pass.price, cover: 0, referral: 0,
  };
}

/** Whether a campaign starts too soon for the normal price. Start times are Nigerian time, which is UTC+1 all year. */
export const isExpress = (s: Pick<CampaignSpec, 'date' | 'start'>, { express }: Settings, now: number) => express.on && express.percent > 0 && Date.parse(`${s.date}T${s.start}:00+01:00`) - now < express.hours * 3600_000;

/** True once a campaign's last hour has passed in Nigeria. */
export const isOver = (o: { date: string; start: string | null; hours: number }, now: number) => !!o.start && Date.parse(`${o.date}T${o.start}:00+01:00`) + o.hours * 3600_000 <= now;

/** Give `now` to add the express fee when the campaign is close. Without it, this is the normal price. */
export function quoteCampaign(s: CampaignSpec, set: Settings, now?: number): Quote {
  const q = normalQuote(s, set);
  if (now === undefined || !isExpress(s, set, now)) return withTips(q, s);
  const { percent, hours } = set.express, fee = Math.round(((q.total - q.cover) * percent) / 10_000) * 100, profit = q.profit + fee;
  return withTips({
    ...q, lines: [...q.lines, { label: `Express, starts in under ${hours} hours (${percent}%)`, qty: 1, unit: fee, amount: fee, group: 'express' }],
    total: q.total + fee, profit, margin: q.margin + fee, referral: Math.max(0, Math.floor((profit * set.referralPercent) / 100)),
  }, s);
}
/** The first campaign of an early business: the same order without the no-show cover fee. */
export function earlyQuote(s: CampaignSpec, set: Settings, now?: number): Quote {
  const gift = coverFee(set);
  if (!gift || (!peopleFor(s) && !s.creators)) return quoteCampaign(s, set, now);
  const q = quoteCampaign(s, { ...set, cover: { on: false, fee: 0 }, small: { ...set.small, price: set.small.price - gift } }, now);
  return { ...q, gift, lines: [...q.lines, { label: 'No-show cover, free on your first campaign', qty: 1, unit: 0, amount: 0, group: 'cover' }] };
}
function normalQuote(s: CampaignSpec, set: Settings): Quote {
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
  add('print', 'Car branding', s.cars, set.prices.car);
  add('print', 'Supercar branding', s.supercars, set.prices.supercar);
  add('print', 'Truck branding', s.trucks, set.prices.truck);
  add('print', 'Bus branding', s.buses, set.prices.bus);
  const x = set.extras;
  add('extra', `Mobile DJ with sound, ${s.hours} hours`, s.djs, x.dj * s.hours);
  add('extra', `Saxophonist, ${s.hours} hours`, s.saxes, x.sax * s.hours);
  add('extra', `Violinist, ${s.hours} hours`, s.violins, x.violin * s.hours);
  add('extra', `Marching band of 5, ${s.hours} hours`, s.bands, x.band * s.hours);
  add('extra', `Bouncer in full kit, ${s.hours} hours`, s.bouncers, x.bouncer * s.hours);
  add('extra', 'Food pack with a drink', s.food, x.food);
  add('extra', 'Charity food pack, given out by the crew', s.charity, x.charity);
  add('extra', 'Celebration cake', s.cakes, x.cake);
  add('extra', 'Balloon arch and decoration', s.balloons, x.balloons);
  add('extra', 'Face and arm paint, per person', s.paint ? people - s.mascots : 0, x.paint);
  for (const x of SPECIALS) add('extra', `${x.line}, ${hoursText(s.hours)}`, s[x.field] ?? 0, set.specials[x.id] * s.hours);
  const { price, pay } = set.creator, creators = { price: price * s.hours, cut: (price - pay) * s.hours, count: s.creators ?? 0 };
  add('extra', `Content creator, films and posts a TikTok video, ${hoursText(s.hours)}`, creators.count, creators.price);
  const rate: Record<CrewRole, number> = {
    banner: set.rates.hold, flag: set.rates.hold, poster: set.rates.hold, wear: set.rates.wear,
    talk: set.rates.talk, dance: set.rates.dance, mascot: set.rates.mascot, exotic: set.specials.exotic,
  };
  const list: Quote['roles'] = (Object.keys(roles) as CrewRole[]).filter((r) => roles[r] > 0).map((r) => ({ role: r, count: roles[r], rate: rate[r] }));
  for (const r of list) add('people', `${ROLE_LABEL[r.role]}, ${s.hours} hours`, r.count, r.rate * s.hours);
  if (creators.count) list.push({ role: 'create', count: creators.count, rate: pay });
  const labour = lines.filter((l) => l.group === 'people').reduce((a, l) => a + l.amount, 0);
  add('fee', `Service fee, ${set.serviceFeePercent}% of worker pay`, 1, Math.round((labour * set.serviceFeePercent) / 100));
  if (s.state) lines.push(area(s.state, ...campaignLoad(s), set));
  // Performers the team books by hand have no standby, so a campaign of only those has nothing to cover.
  if (list.length) lines.push(...coverLine(coverFee(set)));
  return finish(lines, list, set, creators);
}

export const PRODUCTS = ['shirt', 'cap', 'bandana', 'flagSmall', 'flagBig', 'poster', 'banner', 'flyer', 'mug', 'polo', 'hoodie', 'tote', 'apron', 'fan', 'umbrella', 'bottle', 'stickers', 'wristbands', 'rollup',
  'vest', 'lanyard', 'feather', 'tent', 'tablecloth', 'cards', 'pens', 'notebooks', 'calendar', 'paperbags', 'keyrings', 'cups',
  'car', 'supercar', 'truck', 'bus'] as const;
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
    polo: ['Printed polo shirt', p.polo] as [string, number],
    hoodie: ['Printed hoodie', p.hoodie] as [string, number],
    tote: ['Printed tote bag', p.tote] as [string, number],
    apron: ['Printed apron', p.apron] as [string, number],
    fan: ['Printed hand fan', p.fan] as [string, number],
    umbrella: ['Printed umbrella', p.umbrella] as [string, number],
    bottle: ['Printed water bottle', p.bottle] as [string, number],
    stickers: ['Pack of 100 stickers', p.stickers] as [string, number],
    wristbands: ['Pack of 50 wristbands', p.wristbands] as [string, number],
    rollup: ['Roll-up banner stand', p.rollup] as [string, number],
    vest: ['Printed reflective vest', p.vest] as [string, number],
    lanyard: ['Pack of 20 lanyards', p.lanyard] as [string, number],
    feather: ['Feather flag with its stand', p.feather] as [string, number],
    tent: ['Printed canopy tent', p.tent] as [string, number],
    tablecloth: ['Printed table cloth', p.tablecloth] as [string, number],
    cards: ['Pack of 100 business cards', p.cards] as [string, number],
    pens: ['Pack of 100 pens', p.pens] as [string, number],
    notebooks: ['Pack of 20 notebooks', p.notebooks] as [string, number],
    calendar: ['Printed desk calendar', p.calendar] as [string, number],
    paperbags: ['Pack of 100 paper bags', p.paperbags] as [string, number],
    keyrings: ['Pack of 20 key rings', p.keyrings] as [string, number],
    cups: ['Pack of 100 paper cups', p.cups] as [string, number],
    car: ['Car branding', p.car] as [string, number],
    supercar: ['Supercar branding', p.supercar] as [string, number],
    truck: ['Truck branding', p.truck] as [string, number],
    bus: ['Bus branding', p.bus] as [string, number],
  }[i.product];
  return { label, qty: i.qty, unit, amount: unit * i.qty, group: 'print' };
}
const BIG: Product[] = ['banner', 'flagSmall', 'flagBig', 'flyer', 'rollup', 'stickers', 'wristbands', 'lanyard', 'feather', 'tent', 'tablecloth', 'cards', 'pens', 'notebooks', 'paperbags', 'keyrings', 'cups', 'car', 'supercar', 'truck', 'bus'];
export function quoteCart(items: CartItem[], state: string, set: Settings): Quote {
  const count = (big: boolean) => items.filter((i) => BIG.includes(i.product) === big).reduce((a, i) => a + i.qty, 0);
  return finish([...items.map((i) => cartLine(i, set)), ...(state ? [area(state, 0, parcelsOf(count(true), count(false)), set)] : [])], [], set);
}

const int = (v: unknown, min: number, max: number) => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const isDate = (d: unknown): d is string => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d));

/** Words that say an address or event is one where exotic dancers are never booked. */
const NOT_THERE = /\b(campus|school|college|university|polytechnic|hostel|nursery|cr[eè]che|child|children|children['’]?s|kids?|teens?|church|mosque|hospital)\b/i;
export const notForDancers = (text: string) => NOT_THERE.test(text);
/** The rules for exotic dancers that can be read from the campaign. Who is booking, and who is dancing, is checked on the server. */
function checkExotic(s: CampaignSpec): string | null {
  if (s.kind !== 'business' && s.kind !== 'celebration') return 'Exotic dancers can be booked only for a business event or an adult celebration. Remove them to continue.';
  if (s.from === 'campus' || notForDancers(`${s.title} ${s.meeting}`)) return 'Exotic dancers are never booked for a campus, a school, a place of worship or an event with children.';
  if (peopleFor(s) > s.exotics! || s.creators || s.charity || s.flyerPacks || s.shirts || s.caps || s.bandanas || s.paint) return 'Exotic dancers are booked on their own, so nobody else in a crew is sent to an adult event. Remove the other people, prints and creators to continue. Music, bouncers, food and party items can stay.';
  if (!s.venue || !Object.hasOwn(VENUES, s.venue)) return 'Choose the kind of venue for the exotic dancers.';
  if (s.adultsOnly !== true) return 'Tick the box to agree to the rules for exotic dancers.';
  return null;
}

/** Returns the first problem in words the hirer can act on, or null. Runs in the browser and on the server. */
export function checkCampaign(s: CampaignSpec, today: string, set: Settings): string | null {
  if (!set.open.campaigns) return 'We are not taking new campaigns right now. Please check back soon.';
  if (typeof s.title !== 'string' || !s.title.trim() || s.title.length > 60) return 'Add your business or campaign name (up to 60 letters).';
  if (!Object.hasOwn(CAMPAIGN_KINDS, s.kind)) return 'Choose who the campaign is for.';
  for (const k of ['people', 'banners', 'flags', 'posters', 'dancers', 'talkers', 'mascots', 'flyerPacks'] as const)
    if (!int(s[k], 0, MAX_PEOPLE)) return 'One of the amounts is not valid.';
  if (!int(s.food, 0, 2000) || !int(s.djs, 0, 5) || !int(s.cakes, 0, 10) || !int(s.balloons, 0, 10) || !int(s.saxes, 0, 10) || !int(s.violins, 0, 10) || !int(s.bands, 0, 5) || !int(s.charity, 0, 5000) || !int(s.bouncers, 0, 50) || !int(s.creators ?? 0, 0, 10) || [s.cars, s.supercars, s.trucks, s.buses].some((n) => !int(n, 0, 20))) return 'One of the amounts is not valid.';
  if (SPECIALS.some((x) => !int(s[x.field] ?? 0, 0, x.max))) return 'One of the amounts is not valid.';
  if (!int(s.exotics ?? 0, 0, MAX_EXOTIC)) return `You can book up to ${MAX_EXOTIC} exotic dancers.`;
  if (!int(s.tip ?? 0, 0, MAX_TIP)) return `A tip can be up to ${naira(MAX_TIP)} for each worker.`;
  if (!Object.hasOwn(POSTER_SIZES, s.posterSize) || !['small', 'big'].includes(s.flagSize)) return 'Choose a size.';
  if (!int(s.bannerW, 3, 60) || !int(s.bannerH, 2, 20)) return 'Banners can be 3 to 60 ft wide and 2 to 20 ft tall.';
  const people = peopleFor(s);
  if (people < 1 && !performersFor(s)) return 'Add at least one person to your campaign.';
  if (s.pack === 'small') {
    if (!set.small.on) return 'The small business package is not on sale right now.';
    if (set.small.lagosOnly && s.state && s.state !== 'Lagos') return 'The small business package is for Lagos only for now. Pick an area in Lagos.';
  }
  const uses: [Sold, unknown][] = [['banner', s.banners], [s.flagSize === 'big' ? 'flagBig' : 'flagSmall', s.flags], ['poster', s.posters], ['mascot', s.mascots], ['shirt', s.shirts], ['cap', s.caps], ['bandana', s.bandanas], ['flyer', s.flyerPacks], ['food', s.food], ['charity', s.charity], ['dj', s.djs], ['sax', s.saxes], ['violin', s.violins], ['band', s.bands], ['bouncer', s.bouncers], ['creator', s.creators], ...SPECIALS.map((x): [Sold, unknown] => [x.id, s[x.field]]), ['exotic', s.exotics], ['car', s.cars], ['supercar', s.supercars], ['truck', s.trucks], ['bus', s.buses], ['cake', s.cakes], ['balloons', s.balloons], ['paint', s.paint]];
  const gone = !s.pack && uses.find(([k, n]) => n && !set.sell[k]);
  if (gone) return `${SOLD_LABEL[gone[0]]} are not available right now. Remove them to continue.`;
  const { minHours, maxHours, maxPeople } = set.limits;
  if (people > maxPeople) return `One campaign can have up to ${maxPeople} people. Contact us for more.`;
  if (!s.pack && !int(s.hours, minHours, maxHours)) return `Campaigns run for ${minHours} to ${maxHours} hours.`;
  if (s.charity > people * PACKS_EACH) return `Add more people to give out the food: at least 1 for every ${PACKS_EACH} packs, so ${Math.ceil(s.charity / PACKS_EACH)} for ${s.charity} packs.`;
  if (!s.state || !s.area || typeof s.lat !== 'number' || typeof s.lng !== 'number') return 'Pick your campaign area on the map.';
  if (typeof s.meeting !== 'string' || !s.meeting.trim()) return 'Add the meeting point, so your crew knows where to go.';
  if (s.meeting.length > 200) return 'Keep the meeting point under 200 letters.';
  if (!isDate(s.date) || s.date <= today) return 'Choose a date from tomorrow onwards.';
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s.start)) return 'Choose a start time.';
  if (s.exotics) {
    const wrong = checkExotic(s);
    if (wrong) return wrong;
  }
  if (s.kind === 'political') {
    if (!s.election || !Object.hasOwn(ELECTIONS, s.election)) return 'Choose which election this campaign is for.';
    const polling = set.elections[s.election], last = lastCampaignDay(polling);
    if (s.date > last && s.date <= polling) return `The law ends campaigning 24 hours before polling day (${polling}). Choose ${last} or earlier.`;
    if (s.mascots > 0) return 'Masquerades are not allowed in political campaigns, so mascots are switched off. Remove the mascot to continue.';
    if (s.bouncers > 0) return 'Bouncers cannot be booked for a political campaign. The Electoral Act restricts using security groups at campaigns. Remove the bouncers to continue.';
    if (s.creators > 0) return 'Content creators cannot be booked for a political campaign, because TikTok does not allow paid political posts. Remove the creator to continue.';
    if (s.charity > 0) return 'Food cannot be given to the public at a political campaign, because it can count as buying votes. Remove the charity food packs to continue.';
    if (s.food > people) return `At a political campaign, food packs are only for your crew: ${people} at most. Giving food to voters can count as bribery.`;
  }
  return null;
}

/** A campaign bought for someone else. `theirs`: they pick the day and the words. `surprise`: the buyer picks everything, and the team calls first. */
export interface Gift {
  to: string;
  from: string;
  message: string;
  how: 'theirs' | 'surprise';
  /** Who the team calls to agree a surprise. */
  call?: string;
}
export const MAX_GIFT_MESSAGE = 300;
/** Stands in for the parts of a gift that the person receiving it picks later. */
export const PICKED_LATER = { date: '9999-12-31', start: '07:00', meeting: 'They pick this' };

/** The first problem with a gift, in words the buyer can act on, or null. */
export function checkGift(g: Gift): string | null {
  if (!g.to?.trim()) return 'Add the name of the person you are surprising.';
  if (!g.from?.trim()) return 'Add your own name, so they know who it is from.';
  if (!g.message?.trim()) return 'Write them a short message.';
  if (g.how !== 'theirs' && g.how !== 'surprise') return 'Choose who picks the day.';
  if (g.how === 'surprise' && !g.call?.trim()) return 'Add a phone number we can call to agree the surprise.';
  return null;
}
/** What a gift cannot be. Checked apart from the card, because it depends on the campaign. */
export function notAGift(s: CampaignSpec): string | null {
  if (s.kind === 'political') return 'A political campaign cannot be a gift. Choose another kind, or book it as your own.';
  if (s.exotics) return 'Exotic dancers cannot be part of a gift. Remove them to continue.';
  return null;
}

/** The first day someone can pick for their gift. It is far enough away to never need the express fee, because the gift is already paid. */
export function firstGiftDay(today: string, set: Settings, now: number): string {
  const after = (n: number) => new Date(Date.parse(today) + n * 86400_000).toISOString().slice(0, 10);
  let n = 1;
  while (isExpress({ date: after(n), start: '00:00' }, set, now)) n++;
  return after(n);
}
export interface GiftPick { name: string; date: string; start: string; meeting: string }
/** The first problem with what someone picked for their gift, or null. */
export function checkPick(p: GiftPick, small: boolean, first: string): string | null {
  if (!p.name.trim()) return 'Add the name to print.';
  if (!isDate(p.date)) return 'Choose a day.';
  if (p.date < first) return `Choose ${first} or later, so we have time to print and find your crew.`;
  if (p.date > new Date(Date.parse(first) + 366 * 86400_000).toISOString().slice(0, 10)) return 'Choose a day within the next year.';
  if (small ? !Object.hasOwn(RUSH_HOURS, p.start) : !/^([01]\d|2[0-3]):[0-5]\d$/.test(p.start)) return 'Choose a start time.';
  if (!p.meeting.trim()) return 'Say where the crew should meet you.';
  return null;
}

/** An amount in USDC the way a wallet shows it: at least two decimals, and more only when they count. */
export const usdcText = (n: number) => n.toFixed(4).replace(/(\.\d\d)0+$/, '$1').replace(/(\.\d{3})0$/, '$1');

/** What a customer was promised: this much USDC, at this rate, to this wallet, until this time. */
export interface UsdcQuote { usdc: number; rate: number; to: string; until: string }
/** How long an amount in USDC stands, so that a customer has time to buy some first. */
export const USDC_HOLD_HOURS = 24;
/** A refund goes back in USDC, as the same share of what was sent. A later change of rate makes no difference. */
export const usdcBack = (o: { pay_usdc: number; refund_due: number; total: number }) => Math.round((o.pay_usdc * o.refund_due * 100) / o.total) / 100;

/** What an invoice comes to in USDC, rounded up to the cent. Null when paying by Solana is switched off. */
export const usdcFor = (total: number, { solana }: Settings) => (solana.address && solana.nairaPerUsdc > 0 ? Math.ceil((total * 100) / solana.nairaPerUsdc) / 100 : null);

/** A public link to one TikTok video, without its tracking parts. Null when it is anything else. */
export function tiktokLink(text: string): string | null {
  try {
    const u = new URL(/^https?:/i.test(text.trim()) ? text.trim() : `https://${text.trim()}`), path = u.pathname.replace(/\/$/, '');
    const full = /^(www\.|m\.)?tiktok\.com$/.test(u.hostname) && (/^\/@[\w.-]{2,30}\/(video|photo)\/\d{8,25}$/.test(path) || /^\/t\/\w{6,20}$/.test(path)), short = /^(vm|vt)\.tiktok\.com$/.test(u.hostname) && /^\/\w{6,20}$/.test(path);
    return full || short ? `https://${u.hostname.replace(/^m\./, 'www.')}${path}` : null;
  } catch { return null; }
}

export const naira = (n: number) => `₦${Math.round(n).toLocaleString('en-NG')}`;
