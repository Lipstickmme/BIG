import type { ReactNode } from 'react';

/** GIBISBIG's own icon set. Two flat colours and an ink line; each one has a small idle movement (see styles.css). */
const I = '#241037', O = '#ff6a00', Y = '#ffc800', P = '#ff2e7e', T = '#00b8a9', V = '#7a4dff', W = '#fff';
const art = {
  flag: <><path d="M12 6v36" /><path className="i-wave" fill={O} d="M12 8c7-4 12 4 24 0v15c-12 4-17-4-24 0z" /></>,
  banner: <><path d="M8 8v34M40 8v34" /><g className="i-bob"><rect x="6" y="12" width="36" height="17" rx="2" fill={P} /><path stroke={W} d="M13 18h22M17 23.500h14" /></g></>,
  poster: <g className="i-tilt"><rect x="11" y="6" width="26" height="34" rx="3" fill={Y} /><circle cx="24" cy="18" r="5" fill={P} /><path d="M17 29h14M20 34h8" /></g>,
  shirt: <g className="i-bob"><path fill={O} d="M17 7 6 14l4 9 5-2v20h18V21l5 2 4-9-11-7c-1 5-13 5-14 0z" /><path stroke={W} d="m24 21 1.700 3.600 3.900.500-2.900 2.700.8 3.900-3.500-2-3.500 2 .8-3.900-2.900-2.700 3.900-.500z" fill={W} strokeWidth="1" /></g>,
  cap: <g className="i-tilt"><path fill={T} d="M8 28C8 16 15 10 24 10s16 6 16 18z" /><path fill={Y} d="M8 28h32c4 3 5 6 4 8-8-3-28-3-40-1 0-3 1-5 4-7z" /><path d="M24 10V7" /></g>,
  bandana: <g className="i-wiggle"><path fill={P} d="M5 14c12 5 26 5 38 0L24 41z" /><g fill={W} stroke="none"><circle cx="18" cy="22" r="2" /><circle cx="30" cy="22" r="2" /><circle cx="24" cy="30" r="2" /></g></g>,
  dance: <g><circle className="i-bob" cx="25" cy="9" r="5" fill={Y} /><path className="i-groove" d="M25 15v13M25 18l-11-5M25 18l11 4M25 28l-9 5 2 9M25 28l7 6-1 9" strokeWidth="4" /><path className="i-pulse" stroke={P} d="M7 24v-8l5-1M41 32v-8l5-1" /></g>,
  talk: <><path fill={T} d="M6 9h26v18H18l-7 7v-7H6z" /><path className="i-pulse" stroke={W} d="M13 18h.1M19 18h.1M25 18h.1" strokeWidth="4" /><path className="i-bob" fill={Y} d="M26 31h16v9h-3v4l-5-4h-8z" /></>,
  mascot: <g className="i-wiggle"><circle cx="24" cy="25" r="17" fill={Y} /><circle cx="24" cy="26" r="11" fill={O} /><path d="M20 24h.1M28 24h.1" strokeWidth="4" /><path fill={P} d="M20 30c2 3 6 3 8 0z" /></g>,
  people: <><circle className="i-bob" cx="17" cy="15" r="6" fill={O} /><path fill={O} d="M5 40c0-10 5-15 12-15s12 5 12 15z" /><circle className="i-bob i-late" cx="33" cy="18" r="5" fill={V} /><path fill={V} d="M31 27c8-1 12 5 12 13h-9" /></>,
  flyer: <><rect x="9" y="12" width="22" height="28" rx="2" fill={W} transform="rotate(-8 20 26)" /><g className="i-tilt"><rect x="16" y="8" width="22" height="28" rx="2" fill={P} /><path stroke={W} d="M21 15h12M21 21h12M21 27h7" /></g></>,
  gift: <><rect x="8" y="22" width="32" height="20" rx="2" fill={P} /><g className="i-lid"><rect x="5" y="14" width="38" height="9" rx="2" fill={Y} /><path fill={O} d="M24 14c-10 0-10-9-5-9 4 0 5 9 5 9s1-9 5-9c5 0 5 9-5 9z" /></g><path d="M24 23v19" /></>,
  pin: <><ellipse cx="24" cy="42" rx="10" ry="3" fill={Y} /><g className="i-hop"><path fill={O} d="M24 40S9 27 9 17a15 15 0 0 1 30 0c0 10-15 23-15 23z" /><circle cx="24" cy="17" r="6" fill={W} /></g></>,
  shield: <><path fill={T} d="M24 5 8 11v12c0 10 7 16 16 20 9-4 16-10 16-20V11z" /><path className="i-draw" stroke={W} d="m16 24 6 6 11-12" strokeWidth="4" /></>,
  wallet: <><rect x="5" y="13" width="38" height="28" rx="5" fill={V} /><path className="i-bob" fill={T} d="M13 13V6h22v7" /><path fill={Y} d="M43 22H31a5 5 0 0 0 0 10h12z" /></>,
  megaphone: <><g className="i-tilt"><path fill={O} d="M8 20v9l7 1 18 9V9L15 19z" /><path fill={Y} d="M13 30l3 12h6l-3-9" /></g><path className="i-pulse" stroke={P} d="M39 17c3 4 3 10 0 14M43 12c6 7 6 17 0 24" /></>,
  bag: <g className="i-wiggle"><path fill={Y} d="M8 16h32l3 26H5z" /><path d="M16 21v-7a8 8 0 0 1 16 0v7" /></g>,
  user: <><circle className="i-bob" cx="24" cy="16" r="9" fill={Y} /><path fill={O} d="M7 43c0-11 7-16 17-16s17 5 17 16z" /></>,
  link: <g className="i-wiggle"><circle cx="12" cy="24" r="7" fill={Y} /><circle cx="36" cy="12" r="7" fill={P} /><circle cx="36" cy="36" r="7" fill={T} /><path d="m18 21 12-6M18 27l12 6" /></g>,
  receipt: <g className="i-bob"><path fill={W} d="M10 5h28v38l-5-4-4 4-5-4-5 4-4-4-5 4z" /><path stroke={O} d="M17 14h14M17 21h14" /><path stroke={P} d="M17 28h8" /></g>,
  camera: <><path fill={V} d="M5 14h9l3-5h14l3 5h9v26H5z" /><circle cx="24" cy="26" r="8" fill={W} /><circle className="i-pulse" cx="24" cy="26" r="3.500" fill={P} /></>,
  creator: <><rect x="13" y="4" width="22" height="40" rx="5" fill={V} /><path d="M21 39h6" stroke={W} /><path className="i-pulse" fill={Y} d="M20 15v14l11-7z" /></>,
  dj: <><rect x="5" y="20" width="38" height="20" rx="4" fill={V} /><g className="i-spin-all"><circle cx="16" cy="30" r="6.500" fill={Y} /><path d="M16 30v-4" /></g><g className="i-spin-all"><circle cx="32" cy="30" r="6.500" fill={P} /><path d="M32 30v-4" /></g><path className="i-pulse" stroke={O} d="M17 13V6l12-2v7" /></>,
  sax: <g className="i-wiggle"><path fill={Y} d="M14 7h7l1 4-3 1 6 19c1 4 5 4 6 0l1-9h11c-2 5-3 8-4 13-2 9-14 10-18 1L14 12z" /><path stroke={P} d="M20 19h.1M22 25h.1M25 31h.1" strokeWidth="4" /></g>,
  violin: <><g className="i-wiggle"><path fill={O} d="M24 18c5-3 9 1 7 6-1 3 0 4 1 7 2 7-3 12-8 12s-10-5-8-12c1-3 2-4 1-7-2-5 2-9 7-6z" /><path d="M24 4v32M20 6h8M21 37h6" /></g><path className="i-tilt" stroke={P} d="M8 38 42 16" /></>,
  drum: <><path fill={P} d="M6 21v14c0 4 8 8 18 8s18-4 18-8V21" /><ellipse cx="24" cy="20" rx="18" ry="7" fill={Y} /><path d="M12 28l6 13M24 28v14M36 28l-6 13" stroke={W} /><g className="i-wiggle"><path stroke={O} d="M10 4l12 14M38 4 26 18" /></g></>,
  car: <g className="i-bob"><path fill={O} d="M4 34v-9l6-2 6-10h16l7 10 5 3v8z" /><path fill={W} d="M17 22l4-6h9l4 6z" /><circle cx="14" cy="35" r="5" fill={Y} /><circle cx="35" cy="35" r="5" fill={Y} /></g>,
  supercar: <g className="i-wiggle"><path fill={P} d="M3 33v-6l12-4 8-6h10l7 6 5 2v8z" /><path fill={W} d="M20 23l5-4h7l3 4z" /><circle cx="14" cy="34" r="5" fill={Y} /><circle cx="36" cy="34" r="5" fill={Y} /></g>,
  truck: <g className="i-bob"><path fill={T} d="M18 10h27v25H18z" /><path fill={O} d="M4 35V24l5-7h9v18z" /><circle cx="13" cy="36" r="5" fill={Y} /><circle cx="36" cy="36" r="5" fill={Y} /></g>,
  bus: <g className="i-bob"><rect x="4" y="11" width="40" height="25" rx="4" fill={Y} /><path fill={W} d="M9 17h7v7H9zM20 17h7v7h-7zM31 17h8v7h-8z" /><circle cx="14" cy="37" r="4.500" fill={P} /><circle cx="34" cy="37" r="4.500" fill={P} /></g>,
  bouncer: <><circle className="i-bob" cx="24" cy="13" r="8" fill="#8a5a3c" /><path strokeWidth="4" d="M17 12h14" /><path fill={V} d="M7 43c0-12 6-18 17-18s17 6 17 18z" /><path fill={W} d="M20 25l4 9 4-9z" /></>,
  cultural: <><path fill={O} d="M10 17h28l-7 12 7 13H10l7-13z" /><ellipse cx="24" cy="17" rx="14" ry="5" fill={Y} /><path stroke={W} d="M17 22l4 7-5 12M31 22l-4 7 5 12" /><path className="i-wiggle" stroke={P} strokeWidth="4" d="M7 4l12 10M41 4 29 14" /></>,
  hype: <><g className="i-tilt"><circle cx="17" cy="15" r="9" fill={P} /><path stroke={W} d="M12 13l8 7M15 9l8 7" /><path fill={V} d="m22 23 5-5 14 17-5 6z" /></g><path className="i-pulse" stroke={O} d="M33 6v6M41 10l-4 5M44 19h-6" /></>,
  limo: <g className="i-bob"><path fill={W} d="M2 34v-9l6-2 5-8h26l4 8 3 2v9z" /><path fill={V} d="M12 22l3-4h5v4zM23 22v-4h6v4zM32 22v-4h5l2 4z" /><path stroke={Y} d="M4 28h40" /><circle cx="11" cy="35" r="5" fill={Y} /><circle cx="37" cy="35" r="5" fill={Y} /></g>,
  biker: <g className="i-bob"><circle cx="11" cy="35" r="7" fill={Y} /><circle cx="37" cy="35" r="7" fill={Y} /><path fill={O} d="M11 32l9-8h12l5 8-8 3H19z" /><path d="M14 20l6 4M14 20h-4" /><path fill={V} d="m20 24 3-9h6l3 9z" /><circle cx="25" cy="9" r="6" fill={P} /><path stroke={W} d="M21 9h5" /></g>,
  skater: <g className="i-wiggle"><path fill={T} d="M14 6h13v15l11 5c3 1 4 4 4 8H14z" /><path stroke={W} d="M20 12h7M20 17h7" /><path strokeWidth="4" d="M11 34h33" /><circle cx="18" cy="40" r="4" fill={P} /><circle cx="37" cy="40" r="4" fill={P} /></g>,
  stage: <><path className="i-pulse" fill={Y} d="M20 11h8l11 27H9z" /><path fill={V} d="M17 4h14l-3 8h-8z" /><ellipse cx="24" cy="39" rx="18" ry="5" fill={P} /></>,
  heart: <><path className="i-pulse" fill={P} d="M24 25C14 19 13 14 14 10c2-5 8-5 10 0 2-5 8-5 10 0 1 4 0 9-10 15z" /><path fill={Y} d="M4 29h9c5 0 7 4 12 4h5c4 0 4 5 0 5h-8 9l9-6c4-2 6 2 3 5l-11 7H18l-6-3H4z" /></>,
  food: <><path fill={Y} d="M6 22h36l-4 19H10z" /><path fill={O} d="M9 22c0-7 7-10 15-10s15 3 15 10z" /><path className="i-pulse" stroke={P} d="M18 8c-2-2 2-3 0-5M28 8c-2-2 2-3 0-5" /></>,
  cake: <><rect x="8" y="24" width="32" height="17" rx="3" fill={P} /><path fill={W} d="M8 27c4 6 7 0 10 3s8 3 11 0 7 3 11-3v-2H8z" /><path d="M24 24v-8" /><path className="i-pulse" fill={Y} d="M24 14c-4-3 0-6 0-9 1 3 4 6 0 9z" /></>,
  balloon: <><g className="i-bob"><path fill={P} d="M17 27c-6-3-9-8-9-13a9 9 0 0 1 18 0c0 5-3 10-9 13z" /></g><g className="i-bob i-late"><path fill={Y} d="M32 31c-6-3-8-7-8-12a8 8 0 0 1 16 0c0 5-2 9-8 12z" /></g><path d="M17 27c1 6 6 8 7 17M32 31c-1 5-6 7-8 13" /></>,
  paint: <><circle cx="24" cy="25" r="17" fill="#8a5a3c" /><path d="M18 22h.1M30 22h.1" strokeWidth="4" /><path d="M19 33c3 3 7 3 10 0" /><g className="i-pulse"><path stroke={O} strokeWidth="4" d="M10 27l5 2M38 27l-5 2" /><path stroke={Y} strokeWidth="4" d="M12 33l4 1M36 33l-4 1" /></g></>,
  whatsapp: <><path fill="#25d366" d="M24 5a19 19 0 0 0-16 29L5 43l9.500-3A19 19 0 1 0 24 5z" /><path fill={W} stroke="none" d="M17.500 14.500c-2 1-3.500 3.500-2 7.500 2 5 6 9 11 11 4 1.500 6.500 0 7.500-2l.3-2.500-5-2.500-2.300 2.500c-3-1.200-5.200-3.400-6.500-6.300l2.200-2.500-2-5z" /></>,
  mail: <g className="i-bob"><rect x="5" y="11" width="38" height="27" rx="4" fill={Y} /><path fill={O} d="M6 13l18 15 18-15z" /></g>,
  star: <path className="i-tilt" fill={Y} d="m24 5 5.700 12 13.300 1.700-9.700 9.200 2.400 13.100L24 34.700 12.300 41l2.400-13.100L5 18.700 18.300 17z" />,
  clock: <><circle cx="24" cy="24" r="18" fill={Y} /><path className="i-spin" d="M24 24V13" /><path d="m24 24 7 5" /></>,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof art;
export const Icon = ({ name, size = 40, label }: { name: IconName; size?: number; label?: string }) => (
  <svg className="icon" viewBox="0 0 48 48" width={size} height={size} fill="none" stroke={I} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>{art[name]}</svg>
);

/** The GIBISBIG mark, redrawn from the owner's logo file. */
export const LOGO_PATH = 'M83.48 21.91A43.7 43.7 0 1 0 93.7 50M68.16 34.77A23.7 23.7 0 1 0 73.7 50M51 50H100';
export const Logo = ({ size = 34, colour = '#c44f07' }: { size?: number; colour?: string }) => (
  <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true"><path d={LOGO_PATH} fill="none" stroke={colour} strokeWidth="11.6" /></svg>
);
