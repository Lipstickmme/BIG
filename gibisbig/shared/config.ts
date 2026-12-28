/**
 * Every price, rate and rule that GIBISBIG charges by.
 *
 * `DEFAULT_SETTINGS` is only the starting point: an admin can change all of it from the
 * Admin screen, and the saved values win. Anything listed in `PLACEHOLDERS` was NOT given
 * by the business owner and must be confirmed before launch.
 */
export interface Settings {
  prices: {
    shirt: number;
    flagSmall: number;
    flagBig: number;
    posterA2: number;
    posterA1: number;
    posterA0: number;
    bannerPerSqFt: number;
    bannerMinimum: number;
    cap: number;
    bandana: number;
    flyerPack: number;
    mug: number;
    mascotCostume: number;
    polo: number;
    hoodie: number;
    tote: number;
    apron: number;
    fan: number;
    umbrella: number;
    bottle: number;
    stickers: number;
    wristbands: number;
    rollup: number;
    vest: number;
    lanyard: number;
    feather: number;
    tent: number;
    tablecloth: number;
    cards: number;
    pens: number;
    notebooks: number;
    calendar: number;
    paperbags: number;
    keyrings: number;
    cups: number;
    /** Branding one vehicle of each kind. */
    car: number;
    supercar: number;
    truck: number;
    bus: number;
  };
  /** Bought in from other suppliers for the day. `dj`, `sax`, `violin` and `band` (five players) are per hour, `bouncer` is per person per hour, `charity` is a food pack given out in the area, `paint` is per person painted. */
  extras: { food: number; charity: number; dj: number; sax: number; violin: number; band: number; bouncer: number; paint: number; cake: number; balloons: number };
  /** Share of an extra's price that goes to the supplier. */
  extrasCostPercent: number;
  /** What customers pay an hour for each special performer. `exotic` is the pay the dancer gets instead, with the service fee added on top. */
  specials: { cultural: number; hype: number; limo: number; biker: number; skater: number; exotic: number };
  /** Paid to the worker, naira per hour. */
  rates: { hold: number; wear: number; talk: number; dance: number; mascot: number };
  /** GIBISBIG's fee on top of worker pay. */
  serviceFeePercent: number;
  /** Share of a print price that goes on making it. Used to work out profit. */
  printCostPercent: number;
  /** Partner's share of GIBISBIG's profit on a referred campaign. */
  referralPercent: number;
  /**
   * Delivery and coordination. `lagos` and `other` cover one person and one parcel, then each further one adds to it.
   * It replaced a flat `logistics` price, and a saved `logistics` is ignored on purpose: a flat price is wrong as a starting one.
   */
  delivery: { lagos: number; other: number; person: number; parcel: number };
  bank: { bankName: string; accountName: string; accountNumber: string };
  /** Customers can pay in USDC on Solana when a wallet address and a naira rate are both set. */
  solana: { address: string; nairaPerUsdc: number };
  /** `whatsapp` is the short link from the WhatsApp Business app, so no number is shown to anyone. */
  company: { name: string; address: string; phone: string; whatsapp: string; email: string };
  /** A TikTok creator who films the campaign and posts one video. Customers pay `price` an hour, the creator gets `pay` an hour. */
  creator: { price: number; pay: number };
  /** The all-in small business package: one small banner and one person at rush hour. `printCost` is what the banner costs to make. */
  small: { on: boolean; price: number; hours: number; printCost: number; lagosOnly: boolean };
  /** The launch price stamp on the small business package. On `date` (Lagos) the package price becomes `price` by itself, see `onDay`. */
  promo: { on: boolean; text: string; date: string; price: number };
  /** A worker pays to be booked on the next job near them. `sharePercent` is the most of any campaign that passes may take. */
  pass: { on: boolean; price: number; days: number; sharePercent: number };
  /** A fee on every campaign that is not refunded. It pays the first standby worker sent when someone does not turn up. */
  cover: { on: boolean; fee: number };
  /** Added to a campaign that starts within `hours` of booking: a share of the rest of the invoice. */
  express: { on: boolean; percent: number; hours: number };
  limits: { minHours: number; maxHours: number; maxPeople: number };
  /** Polling days. Bookings close 24 hours before them, see `lastCampaignDay`. */
  elections: { national: string; state: string };
  /** IDs a worker may verify with. */
  ids: Record<IdType, boolean>;
  /** What is on sale. */
  sell: Record<Sold, boolean>;
  /** Which ready-made packages are shown. Their prices come from the prices and pay above. */
  packages: Record<PackageId, boolean>;
  /** Whether new campaigns, print orders and workers are being accepted. */
  open: { campaigns: boolean; shop: boolean; workers: boolean };
  /**
   * New accounts. Once `limit` people have joined in the last `hours`, the next ones see `message` until places open again.
   * `paused` stops new accounts at once. People who already have an account are never affected. README says how the limit was worked out.
   */
  signups: { on: boolean; limit: number; hours: number; paused: boolean; message: string };
  /** The founding crew. `places` people get in and the rest wait. The public list opens once `showFrom` vetted people are on it. */
  recruit: { on: boolean; places: number; reserve: number; showFrom: number; training: string };
  /** The first businesses. `offer` takes the no-show cover off each one's first campaign, at GIBISBIG's cost. */
  early: { on: boolean; places: number; offer: boolean };
  /** Shown at the top of every page when it is not empty. */
  notice: string;
  /** Which starting figures (see PLACEHOLDERS) the team has since saved. */
  confirmed: string[];
}

/** The site's main address, for links in emails. Vercel sends gibisbig.xyz to the www one. index.html and vercel.json repeat it, because they cannot read this. */
export const SITE = 'https://www.gibisbig.xyz';

/** Shown under the logo. index.html and the manifest repeat it, because they load before the app does. */
/** Says what GIBISBIG is, right under the logo. The name itself stays GIBISBIG. */
export const WHAT_IT_IS = 'The big market for hourly jobs';
export const TAGLINE = 'Real people. Real buzz. Pay by the hour.';

export const DEFAULT_SETTINGS: Settings = {
  prices: {
    shirt: 8000,
    flagSmall: 13000,
    flagBig: 14000,
    posterA2: 20000,
    posterA1: 26000,
    posterA0: 35000,
    bannerPerSqFt: 700,
    bannerMinimum: 20000,
    cap: 5000,
    bandana: 2500,
    flyerPack: 25000,
    mug: 6000,
    mascotCostume: 25000,
    polo: 12000,
    hoodie: 20000,
    tote: 6000,
    apron: 7000,
    fan: 1500,
    umbrella: 15000,
    bottle: 9000,
    stickers: 12000,
    wristbands: 25000,
    rollup: 55000,
    vest: 6500,
    lanyard: 45000,
    feather: 65000,
    tent: 300000,
    tablecloth: 78000,
    cards: 20000,
    pens: 60000,
    notebooks: 40000,
    calendar: 6000,
    paperbags: 100000,
    keyrings: 55000,
    cups: 45000,
    car: 150000,
    supercar: 400000,
    truck: 260000,
    bus: 300000,
  },
  extras: { food: 5000, charity: 5500, dj: 50000, sax: 20000, violin: 20000, band: 50000, bouncer: 29000, paint: 4000, cake: 45000, balloons: 60000 },
  extrasCostPercent: 75,
  specials: { cultural: 50000, hype: 20000, limo: 150000, biker: 25000, skater: 15000, exotic: 25000 },
  rates: { hold: 1500, wear: 1500, talk: 2000, dance: 2500, mascot: 3000 },
  serviceFeePercent: 20,
  printCostPercent: 60,
  referralPercent: 40,
  delivery: { lagos: 8000, other: 20000, person: 1000, parcel: 500 },
  bank: { bankName: '', accountName: '', accountNumber: '' },
  solana: { address: '', nairaPerUsdc: 0 },
  company: { name: 'GIBISBIG', address: '', phone: '', whatsapp: 'https://wa.me/message/NOLHVCXCW7SGH1', email: '' },
  creator: { price: 8000, pay: 6000 },
  small: { on: true, price: 25000, hours: 3, printCost: 3000, lagosOnly: true },
  promo: { on: true, text: 'Launch price', date: '2027-02-01', price: 35000 },
  // Off until the owner has cleared charging workers with a lawyer. See README, Rules to check.
  pass: { on: false, price: 1000, days: 30, sharePercent: 50 },
  cover: { on: true, fee: 2000 },
  express: { on: true, percent: 25, hours: 48 },
  limits: { minHours: 2, maxHours: 8, maxPeople: 500 },
  // INEC's revised timetable of 26 February 2026.
  elections: { national: '2027-01-16', state: '2027-02-06' },
  ids: { passport: true, ecowas: true, nin: false },
  sell: { shirt: true, cap: true, bandana: true, flagSmall: true, flagBig: true, poster: true, banner: true, flyer: true, mug: true, mascot: true,
    polo: true, hoodie: true, tote: true, apron: true, fan: true, umbrella: true, bottle: true, stickers: true, wristbands: true, rollup: true, vest: true, lanyard: true, feather: true, tent: true, tablecloth: true, cards: true, pens: true, notebooks: true, calendar: true, paperbags: true, keyrings: true, cups: true, food: true, charity: true, dj: true, sax: true, violin: true, band: true, bouncer: true, car: true, supercar: true, truck: true, bus: true, paint: true, cake: true, balloons: true, creator: true,
    cultural: true, hype: true, limo: true, biker: true, skater: true, exotic: true },
  packages: { opening: true, launch: true, campus: true, rally: true, birthday: true, moment: true, charity: true },
  open: { campaigns: true, shop: true, workers: true },
  signups: { on: true, limit: 40, hours: 6, paused: false, message: 'We are overwhelmed! So many people are joining GIBISBIG right now. Please try again in a few hours.' },
  recruit: { on: true, places: 500, reserve: 150, showFrom: 12, training: '' },
  early: { on: true, places: 50, offer: true },
  notice: '',
  confirmed: [],
};

/** Settings the owner has not confirmed yet. Shown with a "confirm" tag in Admin. */
export const PLACEHOLDERS = [
  'prices.posterA1', 'prices.posterA0', 'prices.bannerPerSqFt', 'prices.bannerMinimum',
  'prices.cap', 'prices.bandana', 'prices.flyerPack', 'prices.mug', 'prices.mascotCostume',
  'prices.polo', 'prices.hoodie', 'prices.tote', 'prices.apron', 'prices.fan', 'prices.umbrella', 'prices.bottle', 'prices.stickers', 'prices.wristbands', 'prices.rollup',
  'prices.vest', 'prices.lanyard', 'prices.feather', 'prices.tent', 'prices.tablecloth', 'prices.cards', 'prices.pens', 'prices.notebooks', 'prices.calendar', 'prices.paperbags', 'prices.keyrings', 'prices.cups',
  'extras.food', 'extras.paint', 'extras.cake', 'extras.balloons', 'extrasCostPercent',
  'specials.cultural', 'specials.hype', 'specials.limo', 'specials.biker', 'specials.skater', 'specials.exotic',
  'rates.hold', 'rates.wear', 'rates.talk', 'rates.dance', 'rates.mascot', 'creator.pay',
  'serviceFeePercent', 'printCostPercent', 'delivery.lagos', 'delivery.other', 'delivery.person', 'delivery.parcel',
  'small.printCost', 'pass.price', 'pass.days', 'pass.sharePercent', 'cover.fee', 'express.percent',
  'bank.bankName', 'bank.accountName', 'bank.accountNumber',
  'company.address', 'company.phone', 'company.email',
];

/** No setting can go past this: every person is a row in the database and a figure in the picture. */
export const MAX_PEOPLE = 500;

export const BANNER_SIZES: [number, number][] = [[6, 3], [8, 4], [10, 4], [12, 6], [20, 8], [30, 10]];
export const POSTER_SIZES = {
  A2: { w: 1.38, h: 1.95, label: 'A2', note: '42 × 59 cm' },
  A1: { w: 1.95, h: 2.76, label: 'A1', note: '59 × 84 cm' },
  A0: { w: 2.76, h: 3.9, label: 'A0', note: '84 × 119 cm' },
} as const;
export type PosterSize = keyof typeof POSTER_SIZES;
/** Whose vehicle gets branded. The one place to change if GIBISBIG starts supplying vehicles too. */
export const VEHICLE_NOTE = 'We brand your own vehicle';
export const FLAG_SIZES = {
  small: { w: 3, h: 2, note: '3 × 2 ft' },
  big: { w: 5, h: 3, note: '5 × 3 ft' },
} as const;

/** The owner asked for international IDs, so NIN starts switched off. The team can turn it on. */
export const ID_TYPES = {
  passport: 'International passport',
  ecowas: 'ECOWAS national biometric ID card',
  nin: 'National ID (NIN)',
} as const;
export type IdType = keyof typeof ID_TYPES;

export const CAMPAIGN_KINDS = {
  business: 'Business',
  political: 'Political party or candidate',
  professional: 'Professional body or union',
  charity: 'Charity or food drive',
  community: 'Community or faith group',
  celebration: 'Birthday or celebration',
} as const;
export type CampaignKind = keyof typeof CAMPAIGN_KINDS;

export const ELECTIONS = { national: 'President or National Assembly', state: 'Governor or State Assembly' } as const;
export type Election = keyof typeof ELECTIONS;
/** Electoral Act 2026 s.98(1): campaigning ends 24 hours before polling day, so the last full day is two days before. */
export const lastCampaignDay = (polling: string) => new Date(Date.parse(polling) - 2 * 86400_000).toISOString().slice(0, 10);

export type Sold = 'shirt' | 'cap' | 'bandana' | 'flagSmall' | 'flagBig' | 'poster' | 'banner' | 'flyer' | 'mug' | 'mascot'
  | 'polo' | 'hoodie' | 'tote' | 'apron' | 'fan' | 'umbrella' | 'bottle' | 'stickers' | 'wristbands' | 'rollup' | 'vest' | 'lanyard' | 'feather' | 'tent' | 'tablecloth' | 'cards' | 'pens' | 'notebooks' | 'calendar' | 'paperbags' | 'keyrings' | 'cups' | 'food' | 'charity' | 'dj' | 'sax' | 'violin' | 'band' | 'bouncer' | 'car' | 'supercar' | 'truck' | 'bus' | 'paint' | 'cake' | 'balloons' | 'creator' | 'cultural' | 'hype' | 'limo' | 'biker' | 'skater' | 'exotic';
export type PackageId = 'opening' | 'launch' | 'campus' | 'rally' | 'birthday' | 'moment' | 'charity';
export const SOLD_LABEL: Record<Sold, string> = {
  shirt: 'Shirts', cap: 'Caps', bandana: 'Bandanas', flagSmall: 'Small flags', flagBig: 'Big flags', poster: 'Posters', banner: 'Banners', flyer: 'Flyers', mug: 'Gift mugs', mascot: 'Mascots',
  polo: 'Polo shirts', hoodie: 'Hoodies', tote: 'Tote bags', apron: 'Aprons', fan: 'Hand fans', umbrella: 'Umbrellas', bottle: 'Water bottles', stickers: 'Stickers', wristbands: 'Wristbands', rollup: 'Roll-up stands',
  vest: 'Reflective vests', lanyard: 'Lanyards', feather: 'Feather flags', tent: 'Canopy tents', tablecloth: 'Table cloths', cards: 'Business cards', pens: 'Pens', notebooks: 'Notebooks', calendar: 'Desk calendars', paperbags: 'Paper bags', keyrings: 'Key rings', cups: 'Paper cups',
  food: 'Food packs', charity: 'Charity food packs', dj: 'Mobile DJs', sax: 'Saxophonists', violin: 'Violinists', band: 'Marching bands', bouncer: 'Bouncers', car: 'Branded cars', supercar: 'Branded supercars', truck: 'Branded trucks', bus: 'Branded buses', paint: 'Face and arm paint', cake: 'Cakes', balloons: 'Balloon decorations', creator: 'Content creators',
  cultural: 'Cultural dancers', hype: 'Party starters', limo: 'Limos with models', biker: 'Bikers', skater: 'Skaters', exotic: 'Exotic dancers (18+)',
};

/**
 * Special campaigns that the team books by hand, like the musicians. `people` travel in our transport: a limo and bikes bring their own.
 * `first` is how many a customer starts with. Exotic dancers are not here, because they take a place on a campaign themselves.
 */
export const SPECIALS = [
  { id: 'cultural', field: 'culturals', name: 'Cultural dancers', hint: '4 dancers and a drummer', line: 'Cultural troupe, 4 dancers and a drummer', people: 5, max: 5, first: 1 },
  { id: 'hype', field: 'hypes', name: 'Party starter', hint: 'Gets the crowd going', line: 'Party starter', people: 1, max: 5, first: 1 },
  { id: 'limo', field: 'limos', name: 'Models in a limo', hint: 'Driver and 2 models', line: 'Limo with a driver and 2 models', people: 0, max: 5, first: 1 },
  { id: 'biker', field: 'bikers', name: 'Bikers party', hint: 'Each rider on a power bike', line: 'Biker on a power bike', people: 0, max: 50, first: 4 },
  { id: 'skater', field: 'skaters', name: 'Skaters', hint: 'Helmet and pads on', line: 'Skater with safety gear', people: 1, max: 50, first: 3 },
] as const;
/** Where exotic dancers can perform. Never a home, a street, a campus or a hotel bedroom. */
export const VENUES = { club: 'Nightclub or lounge', hall: 'Event centre or hall', hotel: 'Hotel event room' } as const;
export type Venue = keyof typeof VENUES;
export const MAX_EXOTIC = 6;

/** The jobs people can say they are available for when they apply to the crew. No bouncers: guards need a licensed company. */
export const SKILLS = { hold: 'Hold banners and flags', wear: 'Wear the shirt', talk: 'Talk to customers', dance: 'Dance', mascot: 'Wear the mascot', create: 'Make TikTok videos',
  sax: 'Play the saxophone', violin: 'Play the violin', band: 'Play in a marching band', dj: 'DJ', charity: 'Charity work', paint: 'Face and arm painting', balloons: 'Balloon decorating',
  cultural: 'Cultural dancing', hype: 'Get a party started', model: 'Model', biker: 'Ride my own power bike', skate: 'Skate', exotic: 'Exotic dancing (18+)' } as const;
export type Skill = keyof typeof SKILLS;
/** What everyone may see. Exotic dancing is between that worker and the team, so it is never on the public crew list. */
export const { exotic: _private, ...PUBLIC_SKILLS } = SKILLS;
export const DAYS = { mon: 'Mon', tue: 'Tue', wed: 'Wed', thu: 'Thu', fri: 'Fri', sat: 'Sat', sun: 'Sun' } as const;
export type Day = keyof typeof DAYS;
/** Lists are stored as `,dance,talk,` so that one item can be searched for. */
export const listOf = (stored: string) => stored.split(',').filter(Boolean);

export const WHATSAPP_LINK = /^https:\/\/wa\.me\/message\/[A-Z0-9]{8,24}$/;
/** Saved settings on top of the starting ones, so a setting added later is never missing. */
/** The crew places people can take now. The reserve is known to the team only. */
export const openPlaces = ({ places, reserve }: Settings['recruit']) => Math.max(0, places - reserve);

export function withDefaults(saved: any): Settings {
  const out: any = structuredClone(DEFAULT_SETTINGS);
  for (const k of Object.keys(out)) if (k in saved) out[k] = typeof out[k] === 'object' && !Array.isArray(out[k]) ? { ...out[k], ...saved[k] } : saved[k];
  // Settings saved before the link hold a phone number instead. The link takes its place, also where the same number was the contact phone.
  const digits = (x: string) => x.replace(/\D/g, '').replace(/^234/, '0'), c = out.company;
  if (c.whatsapp && !WHATSAPP_LINK.test(c.whatsapp)) {
    if (digits(c.phone) === digits(c.whatsapp)) c.phone = '';
    c.whatsapp = DEFAULT_SETTINGS.company.whatsapp;
  }
  return out;
}
/** The settings as they stand on a day in Lagos: once the launch offer is over, the package costs its new price and the stamp is gone. */
export const onDay = (s: Settings, today: string): Settings =>
  (s.promo.on && today >= s.promo.date ? { ...s, small: { ...s.small, price: s.promo.price }, promo: { ...s.promo, on: false } } : s);
