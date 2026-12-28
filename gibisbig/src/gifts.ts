import type { Gift } from '../shared/pricing.ts';
import { DEFAULT_DESIGN } from './design.ts';
import type { Design } from './scene.ts';
import { DEMO } from './api.ts';
import { stored } from './ui.tsx';

/** A gift on its way through the builder. It lasts as long as the tab, so a later campaign is never sent as a gift by mistake. */
export type GiftDraft = Gift & { business: string };
const KEY = 'gibisbig-gift';
export const gifting = {
  get(): GiftDraft | null { try { return JSON.parse(sessionStorage.getItem(KEY) ?? 'null'); } catch { return null; } },
  set(g: GiftDraft) { try { sessionStorage.setItem(KEY, JSON.stringify(g)); } catch { /* storage is optional */ } },
  stop() { try { sessionStorage.removeItem(KEY); } catch { /* storage is optional */ } },
};

/** The words and colours typed last time. A gift has its own, so somebody else's shop never replaces the customer's. */
const designKey = () => (gifting.get() ? 'gibisbig-gift-design' : 'gibisbig-design');
export const lastDesign = (): Design => ({ ...DEFAULT_DESIGN, ...stored.get<Partial<Design>>(designKey(), {}), art: {} });
export const keepDesign = (d: Design) => stored.set(designKey(), { ...d, art: {} });

export const giftLink = (key: string) => `${DEMO ? location.href.split('#')[0] : `${location.origin}/`}#gift-${key}`;
/** Opens WhatsApp with the message written, so the buyer only chooses who gets it. */
export const giftOnWhatsApp = (g: Gift, title: string, key: string) => `https://wa.me/?text=${encodeURIComponent(
  g.how === 'theirs' ? `${g.to}, I got you a gift: real people out on the street for ${title}! Open it to pick your day and your words: ${giftLink(key)}`
    : `${g.to}, surprise! The people on the street for ${title} are from me. Open your card: ${giftLink(key)}`)}`;
