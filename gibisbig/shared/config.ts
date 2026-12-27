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
  };
  /** Paid to the worker, naira per hour. */
  rates: { hold: number; wear: number; talk: number; dance: number; mascot: number };
  /** GIBISBIG's fee on top of worker pay. */
  serviceFeePercent: number;
  /** Share of a print price that goes on making it. Used to work out profit. */
  printCostPercent: number;
  /** Partner's share of GIBISBIG's profit on a referred campaign. */
  referralPercent: number;
  logistics: { lagos: number; other: number };
  bank: { bankName: string; accountName: string; accountNumber: string };
  /** Customers can pay in USDC on Solana when a wallet address and a naira rate are both set. */
  solana: { address: string; nairaPerUsdc: number };
  company: { name: string; address: string; phone: string; email: string };
  /** The all-in small business package: one small banner and one person at rush hour. `printCost` is what the banner costs to make. */
  small: { on: boolean; price: number; hours: number; printCost: number; lagosOnly: boolean };
  /** A worker pays to be booked on the next job near them. `sharePercent` is the most of any campaign that passes may take. */
  pass: { on: boolean; price: number; days: number; sharePercent: number };
  /** A fee on every campaign that is not refunded. It pays the first standby worker sent when someone does not turn up. */
  cover: { on: boolean; fee: number };
  limits: { minHours: number; maxHours: number; maxPeople: number };
  /** Polling days. Bookings close 24 hours before them, see `lastCampaignDay`. */
  elections: { national: string; state: string };
  /** IDs a worker may verify with. */
  ids: Record<IdType, boolean>;
  /** What is on sale. */
  sell: Record<Sold, boolean>;
  /** Whether new campaigns, print orders and workers are being accepted. */
  open: { campaigns: boolean; shop: boolean; workers: boolean };
  /** Shown at the top of every page when it is not empty. */
  notice: string;
  /** Which starting figures (see PLACEHOLDERS) the team has since saved. */
  confirmed: string[];
}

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
  },
  rates: { hold: 1500, wear: 1500, talk: 2000, dance: 2500, mascot: 3000 },
  serviceFeePercent: 20,
  printCostPercent: 60,
  referralPercent: 40,
  logistics: { lagos: 10000, other: 25000 },
  bank: { bankName: '', accountName: '', accountNumber: '' },
  solana: { address: '', nairaPerUsdc: 0 },
  company: { name: 'GIBISBIG', address: '', phone: '', email: '' },
  small: { on: true, price: 25000, hours: 3, printCost: 3000, lagosOnly: true },
  // Off until the owner has cleared charging workers with a lawyer. See README, Rules to check.
  pass: { on: false, price: 1000, days: 30, sharePercent: 50 },
  cover: { on: true, fee: 2000 },
  limits: { minHours: 2, maxHours: 8, maxPeople: 500 },
  // INEC's revised timetable of 26 February 2026.
  elections: { national: '2027-01-16', state: '2027-02-06' },
  ids: { passport: true, ecowas: true, nin: false },
  sell: { shirt: true, cap: true, bandana: true, flagSmall: true, flagBig: true, poster: true, banner: true, flyer: true, mug: true, mascot: true },
  open: { campaigns: true, shop: true, workers: true },
  notice: '',
  confirmed: [],
};

/** Settings the owner has not confirmed yet. Shown with a "confirm" tag in Admin. */
export const PLACEHOLDERS = [
  'prices.posterA1', 'prices.posterA0', 'prices.bannerPerSqFt', 'prices.bannerMinimum',
  'prices.cap', 'prices.bandana', 'prices.flyerPack', 'prices.mug', 'prices.mascotCostume',
  'rates.hold', 'rates.wear', 'rates.talk', 'rates.dance', 'rates.mascot',
  'serviceFeePercent', 'printCostPercent', 'logistics.lagos', 'logistics.other',
  'small.printCost', 'pass.price', 'pass.days', 'pass.sharePercent', 'cover.fee',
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
  community: 'Community, faith or charity',
} as const;
export type CampaignKind = keyof typeof CAMPAIGN_KINDS;

export const ELECTIONS = { national: 'President or National Assembly', state: 'Governor or State Assembly' } as const;
export type Election = keyof typeof ELECTIONS;
/** Electoral Act 2026 s.98(1): campaigning ends 24 hours before polling day, so the last full day is two days before. */
export const lastCampaignDay = (polling: string) => new Date(Date.parse(polling) - 2 * 86400_000).toISOString().slice(0, 10);

export type Sold = 'shirt' | 'cap' | 'bandana' | 'flagSmall' | 'flagBig' | 'poster' | 'banner' | 'flyer' | 'mug' | 'mascot';
export const SOLD_LABEL: Record<Sold, string> = {
  shirt: 'Shirts', cap: 'Caps', bandana: 'Bandanas', flagSmall: 'Small flags', flagBig: 'Big flags', poster: 'Posters', banner: 'Banners', flyer: 'Flyers', mug: 'Gift mugs', mascot: 'Mascots',
};
