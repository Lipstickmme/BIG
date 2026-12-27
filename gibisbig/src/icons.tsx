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
  clock: <><circle cx="24" cy="24" r="18" fill={Y} /><path className="i-spin" d="M24 24V13" /><path d="m24 24 7 5" /></>,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof art;
export const Icon = ({ name, size = 40, label }: { name: IconName; size?: number; label?: string }) => (
  <svg className="icon" viewBox="0 0 48 48" width={size} height={size} fill="none" stroke={I} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>{art[name]}</svg>
);
