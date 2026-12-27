import { ELECTIONS, lastCampaignDay, type Election, type PackageId, type Settings, type Sold } from './config.ts';
import { NO_EXTRAS, PACKS_EACH, peopleFor, quoteCampaign, type CampaignSpec } from './pricing.ts';

/** What a customer can add to a package from its card. Everything else is in the full builder. */
export type Add = 'dancers' | 'talkers' | 'flags' | 'banners' | 'mascots' | 'flyerPacks' | 'djs' | 'saxes' | 'violins' | 'cakes' | 'balloons' | 'charity' | 'creators';
const SOLD_AS: Partial<Record<Add, Sold>> = { banners: 'banner', mascots: 'mascot', flyerPacks: 'flyer', djs: 'dj', saxes: 'sax', violins: 'violin', cakes: 'cake', balloons: 'balloons', charity: 'charity', creators: 'creator' };

/**
 * Ready-made campaigns. Each one starts as small as it can be while still doing its job, so the first price is the lowest
 * one, and the customer adds to it. It only fills in the builder, so its price always follows the team's own prices.
 */
export interface Package {
  id: PackageId;
  name: string;
  text: string;
  place: 'junction' | 'campus' | 'market' | 'rally';
  line: string;
  /** The made-up name and colours on its picture until the customer types their own. */
  sample: [name: string, bg: string, ink: string];
  spec: Partial<CampaignSpec>;
  /** Most useful first: the card shows two and folds the rest away. */
  adds: Add[];
}
export const PACKAGES: Package[] = [
  { id: 'opening', name: 'Business opening', text: 'Your banner and a dancer, so the street knows you are open. Add a DJ or balloons if you like.', place: 'market', line: 'Now open!', sample: ['Amara Beauty', '#f778ba', '#241037'],
    spec: { kind: 'business', banners: 1, bannerW: 3, bannerH: 2, dancers: 1, hours: 2 }, adds: ['dancers', 'creators', 'talkers', 'flags', 'djs', 'balloons'] },
  { id: 'launch', name: 'Product launch', text: 'A big flag, a dancer and someone telling people why they should try it.', place: 'junction', line: 'Try it today', sample: ['Zing Cola', '#ff6a00', '#ffffff'],
    spec: { kind: 'business', banners: 0, flags: 1, flagSize: 'big', dancers: 1, talkers: 1, hours: 2 }, adds: ['dancers', 'creators', 'talkers', 'flags', 'mascots', 'djs'] },
  { id: 'campus', name: 'Campus push', text: 'One student waves your flag while another talks to students.', place: 'campus', line: 'Student deals inside', sample: ['CampusBuka', '#00a99d', '#ffffff'],
    spec: { kind: 'business', banners: 0, flags: 1, flagSize: 'small', talkers: 1, hours: 2 }, adds: ['talkers', 'creators', 'flags', 'flyerPacks', 'banners', 'dancers'] },
  { id: 'rally', name: 'Political rally', text: 'Two supporters wave your flags. Grow it to a whole crowd.', place: 'rally', line: 'Forward together', sample: ['Your Party', '#1769ff', '#ffffff'],
    spec: { kind: 'political', banners: 0, flags: 2, flagSize: 'small', hours: 2 }, adds: ['flags', 'banners', 'talkers', 'dancers'] },
  { id: 'birthday', name: 'Birthday surprise', text: 'A dancer and a banner with their name turn up. Add a cake, balloons or a DJ.', place: 'campus', line: 'Happy birthday!', sample: ['Ada', '#6b3df5', '#ffffff'],
    spec: { kind: 'celebration', banners: 1, bannerW: 3, bannerH: 2, dancers: 1, hours: 2 }, adds: ['dancers', 'cakes', 'balloons', 'djs', 'saxes', 'creators'] },
  { id: 'moment', name: 'Special occasion', text: 'Proposals, graduations and welcome-homes: a flag with your message and a dancer. Add live music.', place: 'rally', line: 'We are proud of you', sample: ['Congrats Tunde', '#ffc800', '#241037'],
    spec: { kind: 'celebration', banners: 0, flags: 1, flagSize: 'small', dancers: 1, hours: 2 }, adds: ['dancers', 'violins', 'saxes', 'balloons', 'banners', 'creators'] },
  { id: 'charity', name: 'Charity food drive', text: 'Someone in your shirt gives out food packs to people who need them, in the area you choose.', place: 'market', line: 'Free food today', sample: ['Helping Hands', '#ff6a00', '#ffffff'],
    spec: { kind: 'charity', banners: 0, talkers: 1, shirts: true, charity: 10, hours: 2 }, adds: ['charity', 'talkers', 'banners', 'flags', 'creators'] },
];
/** The adds a package offers today, without anything the team has taken off sale. */
export const addsFor = (p: Package, { sell }: Settings) => p.adds.filter((a) => (a === 'flags' ? sell.flagBig || sell.flagSmall : !SOLD_AS[a] || sell[SOLD_AS[a]]));
/** Changes one amount. Giving out food needs hands, so the crew grows with the packs. */
export function addTo(s: CampaignSpec, add: Add, n: number): CampaignSpec {
  const next = { ...s, [add]: n };
  if (add === 'charity' || add === 'talkers') next.talkers = Math.max(next.talkers, Math.ceil(next.charity / PACKS_EACH));
  return next;
}

export const blankCampaign = (today: string): CampaignSpec => ({
  title: '', kind: 'business', election: 'national', people: 0, banners: 1, bannerW: 10, bannerH: 4, flags: 0, flagSize: 'big', posters: 0, posterSize: 'A2', dancers: 0, talkers: 0, mascots: 0,
  shirts: false, caps: false, bandanas: false, flyerPacks: 0, ...NO_EXTRAS, hours: 4, date: new Date(Date.parse(today) + 4 * 86400_000).toISOString().slice(0, 10), start: '09:00', area: '', state: '', lat: null, lng: null, meeting: '',
});

/** The election a political campaign can still be booked for, or null once both have closed. */
export const nextElection = (today: string, set: Settings): Election | null =>
  (Object.keys(ELECTIONS) as Election[]).filter((e) => lastCampaignDay(set.elections[e]) > today).sort((a, b) => set.elections[a].localeCompare(set.elections[b]))[0] ?? null;

/** Fills in the builder from a package, leaving out anything the team has taken off sale. */
export function packageSpec(p: Package, today: string, set: Settings): CampaignSpec {
  const s: CampaignSpec = { ...blankCampaign(today), ...p.spec, from: p.id }, { sell, limits } = set;
  if (s.flags && !sell[s.flagSize === 'big' ? 'flagBig' : 'flagSmall']) s.flagSize = s.flagSize === 'big' ? 'small' : 'big';
  if (!sell.banner) s.banners = 0;
  if (!sell.flagBig && !sell.flagSmall) s.flags = 0;
  if (!sell.mascot) s.mascots = 0;
  if (!sell.flyer) s.flyerPacks = 0;
  if (!sell.shirt) s.shirts = false;
  if (!sell.food) s.food = 0;
  if (!sell.charity) s.charity = 0;
  if (!sell.dj) s.djs = 0;
  if (!sell.sax) s.saxes = 0;
  if (!sell.violin) s.violins = 0;
  if (!sell.band) s.bands = 0;
  if (!sell.cake) s.cakes = 0;
  if (!sell.balloons) s.balloons = 0;
  if (!sell.paint) s.paint = false;
  // Taking the only thing off sale must not leave an empty street.
  if (!peopleFor(s)) s.talkers = 1;
  s.hours = Math.min(limits.maxHours, Math.max(limits.minHours, s.hours));
  if (s.kind === 'political') {
    s.election = nextElection(today, set) ?? 'state';
    // Near the end of campaigning, four days from now can already be too late.
    const last = lastCampaignDay(set.elections[s.election]);
    if (s.date > last) s.date = last;
    s.food = Math.min(s.food, peopleFor(s));
  }
  return s;
}
export const packagesOnSale = (today: string, set: Settings) => PACKAGES.filter((p) => set.packages[p.id] && (p.spec.kind !== 'political' || nextElection(today, set)) && (p.id !== 'charity' || set.sell.charity));
/** Everything included for a Lagos address, so the price shown is the price paid there. */
export const packagePrice = (p: Package, today: string, set: Settings) => quoteCampaign({ ...packageSpec(p, today, set), state: 'Lagos' }, set).total;

/** What is inside, in a few words each. */
export function inside(s: CampaignSpec): string[] {
  const n = (k: number, one: string, many = `${one}s`) => (k ? [`${k} ${k === 1 ? one : many}`] : []);
  return [
    ...(s.banners ? [s.banners === 1 ? `${s.bannerW} × ${s.bannerH} ft banner` : `${s.banners} banners of ${s.bannerW} × ${s.bannerH} ft`] : []), ...n(s.flags, `${s.flagSize} flag`), ...n(s.dancers, 'dancer'), ...(s.kind === 'charity' ? n(s.talkers, 'person to welcome people', 'people to welcome everyone') : n(s.talkers, 'person talking to customers', 'people talking to customers')), ...n(s.mascots, 'mascot'),
    ...(s.djs ? ['mobile DJ'] : []), ...n(s.saxes, 'saxophonist'), ...n(s.violins, 'violinist'), ...(s.bands ? ['marching band of 5'] : []), ...(s.cakes ? ['cake'] : []), ...(s.balloons ? ['balloon arch'] : []), ...(s.paint ? ['face and arm paint'] : []), ...(s.shirts ? ['printed shirts'] : []), ...n(s.bouncers, 'bouncer'), ...n(s.creators, 'content creator'), ...n(s.cars, 'branded car'), ...n(s.supercars, 'branded supercar'), ...n(s.trucks, 'branded truck'), ...n(s.buses, 'branded bus', 'branded buses'),
    ...(s.flyerPacks ? [`${s.flyerPacks * 500} flyers`] : []), ...n(s.food, 'food pack'), ...n(s.charity, 'food pack to give away', 'food packs to give away'), `${s.hours} hours`,
  ];
}
