/**
 * The campaign simulator. Draws photo cutouts of real-looking people on a real-looking street, in feet,
 * so a 20 ft banner really is 20 ft next to a 5.6 ft person. Shirts, posters, flags and banners are
 * tinted with the user's own design; the photo's folds and shadows show through (multiply blending).
 */
import { FLAG_SIZES, POSTER_SIZES } from '../shared/config.ts';
import { art as artUrl } from './design.ts';
import { holdersFor, isRaised, rolesFor, type CampaignSpec, type CrewRole as Role } from '../shared/pricing.ts';

export type ArtSlot = 'all' | 'banner' | 'flag' | 'poster' | 'shirt';
/** `contact` is how people reach them, in their own words. Orders from before 28 December 2026 do not have it. */
export interface Design { name: string; line: string; contact?: string; bg: string; ink: string; art: Partial<Record<ArtSlot, string>> }
export type Place = 'junction' | 'campus' | 'market' | 'rally';
export const PLACES: Record<Place, { label: string; horizon: number }> = {
  junction: { label: 'Busy junction', horizon: 0.4 }, campus: { label: 'Campus gate', horizon: 0.44 },
  market: { label: 'Market', horizon: 0.36 }, rally: { label: 'Open ground', horizon: 0.4 },
};
export type SceneSpec = Pick<CampaignSpec, 'people' | 'banners' | 'bannerW' | 'bannerH' | 'flags' | 'flagSize' | 'posters' | 'posterSize' | 'dancers' | 'talkers' | 'mascots' | 'shirts' | 'caps' | 'bandanas' | 'food' | 'djs' | 'cakes' | 'balloons' | 'saxes' | 'violins' | 'bands' | 'charity' | 'bouncers' | 'creators' | 'cars' | 'supercars' | 'trucks' | 'buses' | 'paint' | 'culturals' | 'hypes' | 'limos' | 'bikers' | 'skaters' | 'exotics'>;

interface Sprite {
  /** Pixels per foot in the photo. */ ppf: number;
  head?: { x: number; top: number; w: number };
  chest: { x: number; y: number; w: number; tilt?: number };
  fists?: [number, number, number, number][]; grip?: number;
  pole?: [number, number, number, number];
  board?: [number, number, number, number];
}
const SPRITES: Record<string, Sprite> = {
  banner_f: { ppf: 162, head: { x: 219, top: 0, w: 88 }, chest: { x: 219, y: 262, w: 122 }, fists: [[0, 136, 58, 82], [384, 136, 56, 82]], grip: 178 },
  banner_m: { ppf: 156, head: { x: 240, top: 0, w: 82 }, chest: { x: 242, y: 268, w: 132 }, fists: [[0, 160, 52, 86], [430, 160, 50, 86]], grip: 205 },
  flag_f: { ppf: 148, head: { x: 145, top: 285, w: 118 }, chest: { x: 146, y: 530, w: 104 }, pole: [326, 0, 305, 1100] },
  flag_m: { ppf: 150, head: { x: 136, top: 237, w: 84 }, chest: { x: 140, y: 478, w: 124 }, pole: [364, 0, 337, 1100] },
  poster_f: { ppf: 162, head: { x: 151, top: 2, w: 112 }, chest: { x: 151, y: 190, w: 60 }, board: [16, 210, 287, 565] },
  poster_m: { ppf: 156, head: { x: 142, top: 2, w: 98 }, chest: { x: 142, y: 170, w: 60 }, board: [38, 206, 248, 489] },
  dance_m: { ppf: 160, head: { x: 275, top: 0, w: 88 }, chest: { x: 312, y: 226, w: 128, tilt: 0.06 } },
  talk_f: { ppf: 162, head: { x: 210, top: 2, w: 104 }, chest: { x: 226, y: 226, w: 112 } },
  mascot: { ppf: 142, chest: { x: 262, y: 412, w: 168 } },
  stand_f: { ppf: 162, head: { x: 134, top: 0, w: 90 }, chest: { x: 135, y: 250, w: 122 } },
  stand_m: { ppf: 156, head: { x: 142, top: 0, w: 86 }, chest: { x: 142, y: 252, w: 134 } },
};
const ROLE_SPRITES: Record<Role, string[]> = {
  banner: ['banner_f', 'banner_m'], flag: ['flag_m', 'flag_f'], poster: ['poster_f', 'poster_m'], dance: ['dance_m'],
  talk: ['talk_f'], mascot: ['mascot'], exotic: ['dance_m'], wear: ['stand_m', 'stand_f'],
};
/** Things that stand with the crew: how wide they are in feet, and how tall. */
const PROPS = { dj: { w: 7.2, tall: 6 }, food: { w: 5.6, tall: 3.4 }, cake: { w: 3.4, tall: 4 }, sax: { w: 2.25, tall: 5.9 }, violin: { w: 2.7, tall: 5.8 }, band: { w: 8.8, tall: 6 }, bouncer: { w: 1.95, tall: 6.2 }, creator: { w: 3.74, tall: 6.1 },
  cultural: { w: 11, tall: 6.8 }, hype: { w: 2.7, tall: 6.8 }, limo: { w: 18, tall: 6 }, biker: { w: 7, tall: 5.3 }, skater: { w: 5.2, tall: 5.6 },
  car: { w: 14, tall: 4.7 }, supercar: { w: 14, tall: 4 }, truck: { w: 19, tall: 9 }, bus: { w: 26, tall: 7.2 } };
type Prop = keyof typeof PROPS;
export type Vehicle = 'car' | 'supercar' | 'truck' | 'bus';
/** Where the design sits on a vehicle 1000 px long, and its wheels, which keep their own colour. */
const VEHICLES: Record<Vehicle, { box: [number, number, number, number]; wheels: [number, number, number][]; panel?: true }> = {
  car: { box: [300, 148, 420, 112], wheels: [[190, 263, 74], [807, 263, 74]] },
  supercar: { box: [322, 128, 320, 100], wheels: [[218, 196, 88], [838, 196, 88]] },
  truck: { box: [364, 20, 580, 296], wheels: [[112, 407, 64], [715, 407, 64]], panel: true },
  bus: { box: [282, 147, 400, 92], wheels: [[227, 228, 46], [738, 228, 46]] },
};
/** A plain white vehicle in the customer's colours, with their name on its side. */
export async function vehicle(kind: Vehicle, design: Design, picture: HTMLImageElement | null) {
  const im = await art(`x_${kind}`), { box, wheels, panel } = VEHICLES[kind], c = canvas(1000, (1000 * im.height) / im.width), g = c.getContext('2d')!;
  const photo = () => g.drawImage(im, 0, 0, c.width, c.height);
  photo(); g.globalCompositeOperation = 'multiply'; g.fillStyle = design.bg; g.fillRect(0, 0, c.width, c.height);
  g.globalCompositeOperation = 'source-over'; g.drawImage(paintDesign(design, picture, box[2] * 1.5, box[3] * 1.5, panel ? 'panel' : 'shirt'), ...box);
  for (const [x, y, r] of wheels) { g.save(); g.beginPath(); g.arc(x, y, r, 0, 7); g.clip(); photo(); g.restore(); }
  g.globalCompositeOperation = 'destination-in'; photo();
  return c;
}
const ARCH = { tall: 9.6, room: 1.4 };
const PAD = 60; // room above a head for a cap
const MAX_DRAWN = 90;
const FLAG_FRAMES = 36, FLAG_PAD = 0.1;

const images = new Map<string, Promise<HTMLImageElement>>();
export function loadImage(src: string) {
  let p = images.get(src);
  if (!p) {
    p = new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error(`Could not load ${src.slice(0, 60)}`)); i.src = src; });
    images.set(src, p);
    p.catch(() => images.delete(src));
  }
  return p;
}
const art = (n: string) => loadImage(artUrl(n));
const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const luma = (hex: string) => { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
const FONT = '"Bagel Fat One", "Arial Black", sans-serif';

function fitText(g: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, h: number) {
  const words = text.trim().split(/\s+/);
  const width = (ls: string[], size: number) => { g.font = `${size}px ${FONT}`; return Math.max(...ls.map((l) => g.measureText(l).width)); };
  let best = { size: 0, lines: [text] };
  for (let n = 1; n <= Math.min(words.length, 4); n++) {
    // Break into n lines of roughly equal length.
    const target = text.length / n; const lines: string[] = []; let cur = '';
    for (const word of words) {
      if (cur && lines.length < n - 1 && (cur + word).length > target) { lines.push(cur); cur = word; } else cur = cur ? `${cur} ${word}` : word;
    }
    lines.push(cur);
    const size = Math.min(h / (lines.length * 1.02), (100 * w) / width(lines, 100));
    if (size > best.size) best = { size, lines };
  }
  g.font = `${best.size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  best.lines.forEach((l, i) => g.fillText(l, x + w / 2, y + h / 2 + (i - (best.lines.length - 1) / 2) * best.size * 1.02));
}

/** Paints the user's artwork, or a ready-made layout of their name, into a w × h canvas. */
export function paintDesign(d: Design, image: HTMLImageElement | null, w: number, h: number, kind: 'panel' | 'shirt'): HTMLCanvasElement {
  const c = canvas(w, h); const g = c.getContext('2d')!;
  if (image) {
    if (kind === 'panel') { g.fillStyle = d.bg; g.fillRect(0, 0, w, h); }
    const s = Math.min(w / image.width, h / image.height) * (kind === 'panel' ? 0.94 : 1);
    g.drawImage(image, (w - image.width * s) / 2, (h - image.height * s) / 2, image.width * s, image.height * s);
    return c;
  }
  const name = (d.name || 'YOUR NAME').toUpperCase();
  if (kind === 'shirt') { g.fillStyle = d.ink; fitText(g, name, 0, 0, w, h); return c; }
  g.fillStyle = d.bg; g.fillRect(0, 0, w, h);
  // Sun rays and a ribbon, like hand-painted shop signs.
  g.save(); g.globalAlpha = luma(d.bg) > 0.55 ? 0.09 : 0.16; g.fillStyle = luma(d.bg) > 0.55 ? '#000' : '#fff';
  const r = Math.hypot(w, h);
  for (let i = 0; i < 16; i++) { g.beginPath(); g.moveTo(w / 2, h * 1.05); g.arc(w / 2, h * 1.05, r, Math.PI + (i * Math.PI) / 16, Math.PI + ((i + 0.5) * Math.PI) / 16); g.fill(); }
  g.restore();
  const b = Math.min(w, h) * 0.035; g.strokeStyle = d.ink; g.lineWidth = b * 0.7; g.strokeRect(b * 1.6, b * 1.6, w - b * 3.2, h - b * 3.2);
  // The short message and how to reach them share the ribbon, one line each.
  const under = [d.line, d.contact].filter((t): t is string => !!t?.trim()), both = under.length > 1;
  const ribbon = under.length ? h * (w > h ? (both ? 0.36 : 0.25) : both ? 0.24 : 0.16) : 0;
  g.fillStyle = d.ink; fitText(g, name, w * 0.07, h * 0.1, w * 0.86, h * 0.8 - ribbon);
  if (ribbon) {
    g.fillRect(b * 1.6, h - ribbon - b * 1.6, w - b * 3.2, ribbon);
    const each = (ribbon * (both ? 0.86 : 0.8)) / under.length, top = h - ribbon * (both ? 0.93 : 0.9) - b * 1.6;
    g.fillStyle = d.bg; under.forEach((t, i) => fitText(g, t, w * 0.07, top + i * each, w * 0.86, each * (both ? 0.92 : 1)));
  }
  return c;
}

interface Unit { role: Role; prop?: Prop; w: number; tall: number; members: { sprite: string; flip: boolean; dx: number }[]; hold?: 'low' | 'raised'; size?: [number, number] }
interface Placed { unit: Unit; x: number; row: number }

function layout(s: SceneSpec): { placed: Placed[]; rows: number; width: number; tall: number; hidden: number } {
  const roles = rolesFor(s as CampaignSpec);
  const units: Unit[] = [];
  let left = MAX_DRAWN, total = 0;
  const holders = holdersFor(s.bannerW, s.bannerH), raised = isRaised(s.bannerH);
  const banners: Unit[] = [];
  for (let b = 0; b < s.banners; b++) {
    total += holders;
    if (left < holders) continue;
    left -= holders;
    const inset = Math.min(1.1, s.bannerW * 0.16);
    banners.push({
      role: 'banner', hold: raised ? 'raised' : 'low', size: [s.bannerW, s.bannerH], w: s.bannerW + 1.6, tall: raised ? 7 + s.bannerH : 5.8,
      members: Array.from({ length: holders }, (_, i) => ({ sprite: ROLE_SPRITES.banner[(i + b) % 2], flip: i % 4 > 1, dx: -s.bannerW / 2 + inset + ((s.bannerW - 2 * inset) * i) / Math.max(1, holders - 1) + (holders === 1 ? s.bannerW / 2 - inset : 0) })),
    });
  }
  const flagW = FLAG_SIZES[s.flagSize].w;
  const width: Record<Role, number> = { banner: 0, flag: 2.4 + flagW, poster: s.posterSize === 'A0' ? 3.4 : 2.5, dance: 3.3, talk: 2.4, mascot: 3.2, wear: 2.1, exotic: 3.3 };
  const tall: Partial<Record<Role, number>> = { flag: 7.7, mascot: 6.4 };
  for (const role of ['mascot', 'dance', 'exotic', 'talk', 'poster', 'wear', 'flag'] as Role[])
    for (let i = 0; i < roles[role]; i++) {
      total++;
      if (left <= 0) continue;
      left--;
      if (role === 'poster' && s.posterSize === 'A0') {
        // An A0 sheet is as wide as a person's reach, so it is held by the top edge like a small banner.
        units.push({ role, hold: 'low', size: [POSTER_SIZES.A0.w, POSTER_SIZES.A0.h], w: width.poster, tall: 5.8, members: [{ sprite: ROLE_SPRITES.banner[i % 2], flip: i % 4 > 1, dx: 0 }] });
        continue;
      }
      // One cutout holds an A2-sized board, the other an A1-sized one.
      const set = role === 'poster' ? [s.posterSize === 'A1' ? 'poster_f' : 'poster_m'] : ROLE_SPRITES[role];
      units.push({ role, w: width[role], tall: tall[role] ?? 5.8, members: [{ sprite: set[i % set.length], flip: role !== 'flag' && role !== 'talk' && (set.length > 1 ? i % 4 > 1 : i % 2 > 0), dx: 0 }] });
    }
  const props: Unit[] = ([['hype', Math.min(3, s.hypes ?? 0)], ['skater', Math.min(5, s.skaters ?? 0)], ['cultural', Math.min(2, s.culturals ?? 0)], ['biker', Math.min(5, s.bikers ?? 0)], ['limo', Math.min(2, s.limos ?? 0)], ['supercar', Math.min(3, s.supercars)], ['car', Math.min(3, s.cars)], ['bouncer', Math.min(6, s.bouncers)], ['creator', Math.min(3, s.creators ?? 0)], ['band', Math.min(2, s.bands)], ['sax', Math.min(3, s.saxes)], ['violin', Math.min(3, s.violins)], ['cake', Math.min(2, s.cakes)], ['food', Math.min(1, s.food + s.charity)], ['dj', Math.min(2, s.djs)]] as [Prop, number][])
    .flatMap(([prop, n]) => Array.from({ length: n }, (): Unit => ({ role: 'wear', prop, w: PROPS[prop].w + 0.4, tall: PROPS[prop].tall, members: [] })));
  // Buses and trucks are taller than people, so the crew stands in front of them.
  const fleet: Vehicle[] = [...Array<Vehicle>(Math.min(2, s.buses)).fill('bus'), ...Array<Vehicle>(Math.min(2, s.trucks)).fill('truck')];
  // Performers and tables go to the front, beside the first banner. Anything behind it would be hidden.
  units.unshift(...props);
  const ordered = raised ? [...units, ...banners] : [...banners, ...units];
  const sum = ordered.reduce((a, u) => a + u.w, 0);
  const target = Math.max(...ordered.map((u) => u.w), ...fleet.map((v) => PROPS[v].w * 0.8), Math.min(sum, Math.max(15.5, Math.sqrt(sum) * 2.9, Math.min(s.cars + s.supercars + (s.limos ?? 0) + (s.bikers ?? 0) + (s.culturals ?? 0) ? 32 : 24, (raised ? 0 : (banners[0]?.w ?? 0)) + props.reduce((a, u) => a + u.w, 0.1)))));
  const rows: Unit[][] = [[]]; let used = 0;
  for (const u of ordered) {
    if (used + u.w > target + 0.01 && rows.at(-1)!.length) { rows.push([]); used = 0; }
    rows.at(-1)!.push(u); used += u.w;
  }
  const placed: Placed[] = [];
  rows.forEach((row, r) => {
    // Middle first, then out to both sides, so banners sit in the centre.
    const order: Unit[] = [];
    const main = row.filter((u) => u.role === 'banner'), rest = row.filter((u) => u.role !== 'banner');
    rest.forEach((u, i) => (i % 2 ? order.push(u) : order.unshift(u)));
    order.splice(Math.floor(order.length / 2), 0, ...main);
    let x = -order.reduce((a, u) => a + u.w, 0) / 2 + (r % 2 && !main.length ? 0.9 : 0);
    for (const u of order) { placed.push({ unit: u, x: x + u.w / 2, row: r }); x += u.w; }
  });
  fleet.forEach((prop, i) => placed.push({ unit: { role: 'wear', prop, w: PROPS[prop].w, tall: PROPS[prop].tall, members: [] }, x: fleet.length < 2 ? 0 : (i % 2 ? -1 : 1) * PROPS[prop].w * 0.3, row: rows.length + i * 0.6 }));
  return { placed, rows: rows.length, width: target, tall: Math.max(...ordered.map((u) => u.tall), ...fleet.map((v) => PROPS[v].tall), 5.8, s.balloons ? ARCH.tall : 0), hidden: total - (MAX_DRAWN - left) };
}

export class Scene {
  private people = new Map<string, HTMLCanvasElement>();
  private panels = new Map<string, HTMLCanvasElement>();
  private bg: HTMLImageElement | null = null;
  private props = new Map<Prop, HTMLImageElement | HTMLCanvasElement>();
  private arch: HTMLCanvasElement | null = null;
  private plan = layout({ people: 1, banners: 0, bannerW: 6, bannerH: 3, flags: 0, flagSize: 'small', posters: 0, posterSize: 'A2', dancers: 0, talkers: 0, mascots: 0, shirts: false, caps: false, bandanas: false, food: 0, djs: 0, cakes: 0, balloons: 0, saxes: 0, violins: 0, bands: 0, charity: 0, bouncers: 0, creators: 0, cars: 0, supercars: 0, trucks: 0, buses: 0, paint: false });
  private spec: SceneSpec | null = null;
  private place: Place = 'junction';
  private zoom = 0;
  private version = 0;
  measure = true;
  /** Where the crew stands across the picture, and how much of its width it may use. */
  focus = { x: 0.5, w: 0.95 };
  get hidden() { return this.plan.hidden; }

  /** Loads what the scene needs, then swaps it in. A newer call wins over an older one still loading. */
  async set(spec: SceneSpec, design: Design, place: Place): Promise<boolean> {
    const v = ++this.version, plan = layout(spec), people = new Map<string, HTMLCanvasElement>(), props = new Map<Prop, HTMLImageElement | HTMLCanvasElement>();
    const lettering = document.fonts.load(`20px ${FONT}`).catch(() => {});
    const pick = async (slot: ArtSlot) => { const src = design.art[slot] ?? design.art.all; return src ? loadImage(src).catch(() => null) : null; };
    const street = art(`bg_${place}`), cap = spec.caps ? art('cap') : null;
    const prints = Promise.all([pick('banner'), pick('flag'), pick('poster'), pick('shirt'), lettering]);
    const panels = prints.then(([banner, flag, poster]) => {
      const f = FLAG_SIZES[spec.flagSize], wide = 1400 * Math.min(1, spec.bannerW / spec.bannerH / 2);
      return new Map([
        ['banner', paintDesign(design, banner, wide, (wide * spec.bannerH) / spec.bannerW, 'panel')],
        ['poster', paintDesign(design, poster, 420, 594, 'panel')],
        ['flag', paintDesign(design, flag, 360, (360 * f.h) / f.w, 'panel')],
      ]);
    });
    // The first time there is nothing to look at yet, so show the street at once and let each person walk in as they arrive.
    if (!this.spec) {
      Object.assign(this, { plan, spec, place, people, props });
      street.then((bg) => { this.bg ??= bg; }, () => {});
      panels.then((p) => { if (!this.panels.size) this.panels = p; }, () => {});
    }
    const wanted = new Set(plan.placed.flatMap((p) => p.unit.members.map((m) => `${m.sprite}|${m.flip}`)));
    const [bg, ready] = await Promise.all([
      street, panels,
      ...[...wanted].map(async (key) => {
        const [name, flip] = key.split('|');
        const [body, shirtMask, board, hat, [, , poster, shirt]] = await Promise.all([art(name), spec.shirts ? art(`${name}_shirt`) : null, SPRITES[name].board ? art(`${name}_board`) : null, cap, prints]);
        people.set(key, dress(name, flip === 'true', { body, shirtMask, board, cap: hat, shirt, poster }, spec, design));
      }),
      ...[...new Set(plan.placed.flatMap((p) => p.unit.prop ?? []))].map(async (p) => props.set(p, p in VEHICLES ? await vehicle(p as Vehicle, design, (await prints)[0]) : await art(`x_${p}`))),
    ] as const);
    if (v !== this.version) return false;
    const arch = spec.balloons ? balloonArch(Math.max(9, Math.min(18, plan.width * 0.86)), design) : null;
    Object.assign(this, { props, arch, people, plan, spec, place, bg, panels: ready });
    return true;
  }

  draw(g: CanvasRenderingContext2D, W: number, H: number, t: number, ease = true) {
    const { spec, bg, plan } = this;
    if (!spec || !bg) return;
    g.imageSmoothingQuality = 'high';
    const hz = PLACES[this.place].horizon;
    const s = Math.max(W / bg.width, H / bg.height);
    // Keep the horizon line in the same spot whatever the shape of the screen.
    const bgY = Math.min(0, Math.max(H - bg.height * s, H * hz - bg.height * s * hz));
    g.drawImage(bg, (W - bg.width * s) / 2, bgY, bg.width * s, bg.height * s);
    const horizon = bgY + bg.height * s * hz;

    const want = Math.min((W * this.focus.w) / plan.width, (H * 0.9) / plan.tall, (H * 0.66) / 5.8);
    this.zoom = ease && this.zoom ? this.zoom + (want - this.zoom) * 0.14 : want;
    const ppf = this.zoom;
    const front = Math.min(H * 0.965, Math.max(horizon + ppf * 5.8 * 1.16, H * 0.74, plan.tall * ppf + H * 0.03));
    if (this.arch) {
      const k = 1 / (1 + (plan.rows - 0.4) * 0.13), f = ppf * k, feet = horizon + (front - horizon) * k, w = (this.arch.width / ARCH_PPF) * f, h = (this.arch.height / ARCH_PPF) * f;
      g.drawImage(this.arch, W * this.focus.x - w / 2, feet - h, w, h);
    }
    for (const { unit, x, row } of [...plan.placed].sort((a, b) => b.row - a.row)) {
      const k = 1 / (1 + row * 0.13);
      const f = ppf * k, feet = horizon + (front - horizon) * k, cx = W * this.focus.x + x * f;
      if (unit.prop ? !this.props.has(unit.prop) : !unit.members.every((m) => this.people.has(`${m.sprite}|${m.flip}`)) || !this.panels.size) continue;
      if (unit.prop) {
        const im = this.props.get(unit.prop)!, w = PROPS[unit.prop].w * f, h = (w * im.height) / im.width, beat = unit.prop === 'dj' ? Math.abs(Math.sin(t * 6)) * 0.006 : 0;
        // The limo stands a step behind its models, so its shadow does too.
        g.fillStyle = 'rgba(20,10,0,.24)'; g.beginPath(); g.ellipse(cx, feet - f * (unit.prop === 'limo' ? 1.25 : 0.06), w * 0.5, f * 0.22, 0, 0, 7); g.fill();
        g.drawImage(im, cx - w / 2, feet - h * (1 + beat), w, h * (1 + beat));
      } else if (unit.hold) this.banner(g, unit, cx, feet, f, t);
      else this.person(g, unit.members[0], unit.role, cx, feet, f, t, x, spec);
    }
  }

  private body(g: CanvasRenderingContext2D, key: string, name: string, cx: number, feet: number, f: number, angle = 0, lift = 0) {
    const im = this.people.get(key)!; const k = f / SPRITES[name].ppf;
    g.fillStyle = 'rgba(20,10,0,.28)'; g.beginPath(); g.ellipse(cx, feet - f * 0.05, f * 0.95, f * 0.17, 0, 0, 7); g.fill();
    g.save(); g.translate(cx, feet - lift); g.rotate(angle); g.drawImage(im, (-im.width * k) / 2, -im.height * k, im.width * k, im.height * k); g.restore();
  }

  private person(g: CanvasRenderingContext2D, m: Unit['members'][0], role: Role, cx: number, feet: number, f: number, t: number, seed: number, spec: SceneSpec) {
    const key = `${m.sprite}|${m.flip}`, sp = SPRITES[m.sprite], beat = t * 6 + seed;
    if (role === 'flag') {
      const fl = FLAG_SIZES[spec.flagSize], k = f / sp.ppf, im = this.people.get(key)!;
      const left = cx - (fl.w / 2) * f; // person sits left of centre so the flag has room
      const sway = Math.sin(t * 1.6 + seed) * 0.025;
      this.body(g, key, m.sprite, left, feet, f, sway);
      const [px, py, qx, qy] = sp.pole!;
      g.save(); g.translate(left, feet); g.rotate(sway); g.translate((px - im.width / 2) * k, (py + PAD - im.height) * k + f * 0.05); g.rotate(-Math.atan2(qx - px, qy - py));
      const n = Math.floor(((((t * 4 + seed * 2) / (Math.PI * 2)) % 1) + 1) * FLAG_FRAMES) % FLAG_FRAMES;
      const cloth = this.flagFrame(n), pad = cloth.height * (FLAG_PAD / (1 + 2 * FLAG_PAD));
      const q = (fl.w * f) / cloth.width;
      g.drawImage(cloth, 0, -pad * q, cloth.width * q, cloth.height * q);
      g.restore();
      return;
    }
    const dance = role === 'dance' || role === 'exotic', mascot = role === 'mascot';
    this.body(g, key, m.sprite, cx, feet, f, dance ? Math.sin(beat) * 0.07 : mascot ? Math.sin(beat / 2) * 0.03 : 0, dance ? Math.abs(Math.sin(beat)) * f * 0.28 : 0);
  }

  /** One step of the waving loop, drawn on first use and shared by every flag. */
  private flagFrame(n: number) {
    const key = `flag${n}`;
    let c = this.panels.get(key);
    if (!c) {
      const im = this.panels.get('flag')!, pad = im.height * FLAG_PAD;
      c = canvas(im.width, im.height + pad * 2);
      wave(c.getContext('2d')!, im, 0, pad, im.width, im.height, (n / FLAG_FRAMES) * Math.PI * 2, 0.065);
      this.panels.set(key, c);
    }
    return c;
  }

  private banner(g: CanvasRenderingContext2D, unit: Unit, cx: number, feet: number, f: number, t: number) {
    const [bw, bh] = unit.size!, w = bw * f, h = bh * f, im = this.panels.get(unit.role)!;
    const up = unit.hold === 'raised';
    const top = up ? feet - (6.9 + bh) * f : feet - 4.55 * f;
    const at = unit.members.map((m) => ({ m, sp: SPRITES[m.sprite], x: cx + m.dx * f, key: `${m.sprite}|${m.flip}` }));
    // Each holder's hands sit at a slightly different height, so shift the person to meet the banner edge.
    const lift = (sp: Sprite) => (up ? 0 : 4.55 * f - ((900 - sp.grip!) / sp.ppf) * f);
    if (up) {
      for (const a of at) for (const [fx] of a.sp.fists!.slice(a.m.dx > 0 ? 1 : 0, a.m.dx > 0 ? 2 : 1)) {
        const x = a.x + ((fx + 26 - this.people.get(a.key)!.width / 2) * f) / a.sp.ppf;
        g.fillStyle = '#c79a63'; g.fillRect(x - f * 0.05, top + h * 0.02, f * 0.1, feet - f * 3.6 - top - h * 0.02);
      }
      wave(g, im, cx - w / 2, top, w, h, t * 2, 0.008);
      for (const a of at) this.body(g, a.key, a.m.sprite, a.x, feet, f);
    } else {
      for (const a of at) this.body(g, a.key, a.m.sprite, a.x, feet, f, 0, lift(a.sp));
      g.fillStyle = 'rgba(20,10,0,.18)'; g.fillRect(cx - w / 2, feet - f * 0.12, w, f * 0.14);
      wave(g, im, cx - w / 2, top, w, h, t * 2, 0.012);
    }
    // Hands go back on top so they grip the edge.
    for (const a of at) {
      const body = this.people.get(a.key)!, k = f / a.sp.ppf, y0 = feet - lift(a.sp) - body.height * k;
      for (const [fx, fy, fw, fh] of a.sp.fists!) {
        const sx = a.m.flip ? body.width - fx - fw : fx;
        const x = a.x + (sx - body.width / 2) * k;
        if (x + fw * k < cx - w / 2 - f * 0.3 || x > cx + w / 2 + f * 0.3) continue;
        g.drawImage(body, sx, fy + PAD, fw, fh, x, y0 + (fy + PAD) * k, fw * k, fh * k);
      }
    }
    if (this.measure && unit.role === 'banner') {
      const y = Math.max(16, top - f * 0.28 - (up ? 0 : f * 1.45)), size = Math.max(11, Math.min(16, w / 9));
      const label = `${bw} ft wide × ${bh} ft tall`;
      g.strokeStyle = '#fff'; g.lineWidth = 2; g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 4;
      g.beginPath(); g.moveTo(cx - w / 2, y); g.lineTo(cx + w / 2, y); g.moveTo(cx - w / 2, y - 5); g.lineTo(cx - w / 2, y + 5); g.moveTo(cx + w / 2, y - 5); g.lineTo(cx + w / 2, y + 5); g.stroke();
      g.shadowBlur = 0; g.font = `600 ${size}px "Outfit Variable", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      const tw = g.measureText(label).width + 14;
      g.fillStyle = '#fff'; g.beginPath(); g.roundRect(cx - tw / 2, y - size * 0.8, tw, size * 1.6, size); g.fill(); g.fillStyle = '#241037'; g.fillText(label, cx, y + 1);
    }
  }
}

const ARCH_PPF = 60;
/** An arch of balloons in the design's colours, drawn once and placed behind the crew. */
function balloonArch(feet: number, d: Design) {
  const c = canvas(feet * ARCH_PPF, ARCH.tall * ARCH_PPF), g = c.getContext('2d')!, r = 0.5 * ARCH_PPF, W = c.width, H = c.height;
  const colours = [d.bg, '#ffc800', '#ffffff', luma(d.ink) > 0.9 ? '#ff2e7e' : d.ink], rx = W / 2 - ARCH.room * r, ry = H - ARCH.room * r * 1.6;
  const n = Math.round((feet + ARCH.tall * 1.6) * 1.9);
  // A fixed sequence, so the arch does not reshuffle whenever something else changes.
  let seed = 7; const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i <= n; i++) for (const side of [-1, 1, 0]) {
    const a = Math.PI * (1 + i / n), size = r * (0.72 + rand() * 0.5), off = side * r * 0.62;
    const x = W / 2 + Math.cos(a) * (rx + off), y = H - r * 0.4 + Math.sin(a) * (ry + off), colour = colours[Math.floor(rand() * colours.length)];
    g.fillStyle = colour; g.beginPath(); g.ellipse(x, y, size * 0.92, size, 0, 0, 7); g.fill();
    const s = g.createRadialGradient(x - size * 0.35, y - size * 0.4, size * 0.05, x, y, size * 1.05);
    s.addColorStop(0, 'rgba(255,255,255,.75)'); s.addColorStop(0.25, 'rgba(255,255,255,.12)'); s.addColorStop(0.7, 'rgba(0,0,0,.05)'); s.addColorStop(1, 'rgba(0,0,0,.36)');
    g.fillStyle = s; g.fill();
  }
  return c;
}

/** Cloth in the wind: thin vertical strips on whole pixels, each shifted and shaded by the slope of the wave. */
function wave(g: CanvasRenderingContext2D, im: HTMLCanvasElement, x: number, y: number, w: number, h: number, phase: number, amp: number) {
  const flag = amp > 0.05, left = Math.round(x), width = Math.max(1, Math.round(w)), step = width > 500 ? 4 : 2;
  for (let i = 0; i < width; i += step) {
    const u = i / width, sw = Math.min(step, width - i), grow = flag ? Math.min(1, u * 2.2) : 1;
    const dy = Math.sin(u * 5.5 - phase) * h * amp * grow, slope = Math.cos(u * 5.5 - phase) * grow;
    g.drawImage(im, u * im.width, 0, (sw / width) * im.width, im.height, left + i, y + dy, sw, h);
    const shade = slope * (flag ? 0.24 : 0.08);
    g.fillStyle = shade > 0 ? `rgba(0,0,0,${shade})` : `rgba(255,255,255,${-shade * 0.8})`;
    g.fillRect(left + i, y + dy, sw, h);
  }
}

interface Kit { body: HTMLImageElement; shirtMask: HTMLImageElement | null; board: HTMLImageElement | null; cap: HTMLImageElement | null; shirt: HTMLImageElement | null; poster: HTMLImageElement | null }
/** One person in the chosen kit, drawn once and reused every frame. */
function dress(name: string, flip: boolean, k: Kit, spec: SceneSpec, d: Design) {
  // SPRITES is measured on the full-size photo. The phone copy is half that, and is drawn at the same size.
  const sp = SPRITES[name], H = name.startsWith('flag') ? 1100 : 900, W = Math.round((k.body.width * H) / k.body.height);
  const c = canvas(W, H + PAD), g = c.getContext('2d')!;
  const fx = (x: number) => (flip ? W - x : x);
  const put = (target: CanvasRenderingContext2D, im: CanvasImageSource) => { target.save(); if (flip) { target.translate(W, 0); target.scale(-1, 1); } target.drawImage(im, 0, 0, W, H); target.restore(); };
  g.translate(0, PAD); put(g, k.body);
  /** Paints a layer, keeps it inside the mask, and multiplies it into the photo. */
  const print = (mask: HTMLImageElement, paint: (l: CanvasRenderingContext2D) => void) => {
    const layer = canvas(W, H), l = layer.getContext('2d')!;
    l.save(); paint(l); l.restore(); l.globalCompositeOperation = 'destination-in'; put(l, mask);
    g.globalCompositeOperation = 'multiply'; g.drawImage(layer, 0, 0); g.globalCompositeOperation = 'source-over';
  };
  if (spec.shirts && k.shirtMask) print(k.shirtMask, (l) => {
    l.fillStyle = d.bg; l.fillRect(0, 0, W, H);
    if (sp.board) return; // the poster covers the chest
    const { x, y, w, tilt = 0 } = sp.chest;
    const logo = paintDesign(d, k.shirt, w * 3, w * 2.3, 'shirt');
    l.translate(fx(x), y); l.rotate(flip ? -tilt : tilt); l.drawImage(logo, -w / 2, -w * 0.383, w, w * 0.766);
  });
  if (k.board && sp.board) print(k.board, (l) => {
    const [x0, y0, x1, y1] = sp.board!;
    l.drawImage(paintDesign(d, k.poster, (x1 - x0) * 2, (y1 - y0) * 2, 'panel'), flip ? W - x1 : x0, y0, x1 - x0 + 1, y1 - y0 + 1);
  });
  if (sp.head && spec.paint) {
    // Two brush strokes on each cheek.
    const { x, top, w } = sp.head, u = Math.min(w, 92);
    for (const side of [-1, 1]) for (const [i, colour] of [d.bg, d.ink === '#ffffff' || d.ink === d.bg ? '#ffc800' : d.ink].entries()) {
      g.save(); g.translate(fx(x) + side * u * 0.25, top + u * (0.86 + i * 0.13)); g.rotate(side * -0.3); g.globalAlpha = 0.9;
      g.fillStyle = colour; g.beginPath(); g.ellipse(0, 0, u * 0.13, u * 0.05, 0, 0, 7); g.fill(); g.restore();
    }
  }
  if (sp.head && spec.bandanas) {
    const { x, top, w } = sp.head, y = top + Math.min(w, 96) * 1.62, r = Math.min(w, 92) * 0.62;
    g.save(); g.translate(fx(x), y); g.fillStyle = d.ink === '#ffffff' ? '#ffc800' : d.ink;
    g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 6; g.shadowOffsetY = 3;
    g.beginPath(); g.moveTo(-r, -r * 0.2); g.quadraticCurveTo(0, r * 0.42, r, -r * 0.2); g.quadraticCurveTo(r * 0.7, r * 0.6, 0, r * 1.25); g.quadraticCurveTo(-r * 0.7, r * 0.6, -r, -r * 0.2); g.fill();
    g.shadowColor = 'transparent'; g.fillStyle = d.bg;
    for (const [dx, dy] of [[-0.45, 0.32], [0, 0.42], [0.45, 0.32], [-0.22, 0.68], [0.22, 0.68], [0, 0.95]]) { g.beginPath(); g.arc(dx * r, dy * r, r * 0.075, 0, 7); g.fill(); }
    g.restore();
  }
  if (sp.head && spec.caps && k.cap) {
    const { x, top, w } = sp.head, cw = w * 1.24, ch = cw * 0.74, layer = canvas(cw * 2, ch * 2), l = layer.getContext('2d')!;
    l.drawImage(k.cap, 0, 0, layer.width, layer.height);
    l.globalCompositeOperation = 'multiply'; l.fillStyle = d.bg; l.fillRect(0, 0, layer.width, layer.height);
    l.globalCompositeOperation = 'source-over';
    l.drawImage(paintDesign(d, null, cw * 1.6, ch * 0.9, 'shirt'), cw * 0.45, ch * 0.42, cw * 1.1, ch * 0.62);
    l.globalCompositeOperation = 'destination-in'; l.drawImage(k.cap, 0, 0, layer.width, layer.height);
    g.drawImage(layer, fx(x) - cw / 2, top - ch * 0.36, cw, ch);
  }
  return c;
}

/** A still of the scene for job cards and invoices. */
export async function snapshot(spec: SceneSpec, design: Design, place: Place, w = 720, h = 450) {
  const s = new Scene(); s.measure = false;
  await s.set(spec, design, place);
  const c = canvas(w, h); s.draw(c.getContext('2d')!, w, h, 1.2, false);
  return c.toDataURL('image/jpeg', 0.8);
}
