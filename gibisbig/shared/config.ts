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
  company: { name: string; address: string; phone: string; email: string };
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
  company: { name: 'GIBISBIG', address: '', phone: '', email: '' },
};

/** Settings the owner has not confirmed yet. Shown with a "confirm" tag in Admin. */
export const PLACEHOLDERS = [
  'prices.posterA1', 'prices.posterA0', 'prices.bannerPerSqFt', 'prices.bannerMinimum',
  'prices.cap', 'prices.bandana', 'prices.flyerPack', 'prices.mug', 'prices.mascotCostume',
  'rates.hold', 'rates.wear', 'rates.talk', 'rates.dance', 'rates.mascot',
  'serviceFeePercent', 'printCostPercent', 'logistics.lagos', 'logistics.other',
  'bank.bankName', 'bank.accountName', 'bank.accountNumber',
  'company.address', 'company.phone', 'company.email',
];

export const MIN_HOURS = 2;
export const MAX_HOURS = 8;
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

/** Travel documents only: the owner asked for international IDs. Add 'nin' here to widen it. */
export const ID_TYPES = {
  passport: 'International passport',
  ecowas: 'ECOWAS national biometric ID card',
} as const;
export type IdType = keyof typeof ID_TYPES;

export const CAMPAIGN_KINDS = {
  business: 'Business',
  political: 'Political party or candidate',
  professional: 'Professional body or union',
  community: 'Community, faith or charity',
} as const;
export type CampaignKind = keyof typeof CAMPAIGN_KINDS;

/**
 * Electoral Act 2026 s.98(1): campaigning ends 24 hours before polling day.
 * Polling days are from INEC's revised timetable of 26 February 2026.
 */
export const ELECTIONS = {
  national: { label: 'President or National Assembly', polling: '2027-01-16', lastDay: '2027-01-14' },
  state: { label: 'Governor or State Assembly', polling: '2027-02-06', lastDay: '2027-02-04' },
} as const;
export type Election = keyof typeof ELECTIONS;
