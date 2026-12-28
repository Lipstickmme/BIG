import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { api, type Boot, type User } from './api.ts';
import type { CampaignSpec } from '../shared/pricing.ts';
import { gifting } from './gifts.ts';
import { Icon } from './icons.tsx';
import type { Design } from './scene.ts';

export interface AppState extends Boot {
  /** False until the real prices are known. Only the top of the home page shows before that. */
  ready: boolean;
  setUser: (u: User | null) => void;
  setSettings: (s: Boot['settings']) => void;
  /** Opens sign-in if needed, then runs `then` once the person is signed in. */
  signedIn: (then: (u: User) => void) => void;
  toast: (message: string, bad?: boolean) => void;
  go: (page: string) => void;
}
export const AppContext = createContext<AppState>(null!);
export const useApp = () => useContext(AppContext);

/** Runs an action with a busy flag, and shows any problem as a toast. */
export function useAction() {
  const { toast } = useApp();
  const [busy, setBusy] = useState(false);
  const act = async (run: () => Promise<unknown>, done?: string) => {
    if (busy) return;
    setBusy(true);
    try { await run(); if (done) toast(done); } catch (e) { toast((e as Error).message, true); } finally { setBusy(false); }
  };
  return [act, busy] as const;
}

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; if (!d.open) d.showModal(); return () => d.close(); }, []);
  return (
    <dialog ref={ref} className="dialog" aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }} onMouseDown={(e) => e.target === ref.current && onClose()}>
      <div className="dialog-in">
        <button className="x" aria-label="Close" onClick={onClose}>×</button>
        <h2>{title}</h2>
        {children}
      </div>
    </dialog>
  );
}

/** What is typed stays as typed until it is a number we can use, so "12" does not become "32" on the way when the lowest is 3. */
export function Stepper({ label, value, onChange, min = 0, max = 500 }: { label: string; value: number; onChange: (n: number) => void; min?: number; max?: number }) {
  const [typed, setTyped] = useState<string | null>(null);
  const keep = (n: number) => Math.min(max, Math.max(min, n));
  const step = (n: number) => { setTyped(null); onChange(keep(n)); };
  const type = (text: string) => {
    const digits = text.replace(/\D/g, ''), n = Number(digits);
    setTyped(digits);
    if (digits && n >= min) onChange(keep(n));
  };
  return (
    <div className="stepper">
      <button type="button" aria-label={`Fewer: ${label}`} disabled={value <= min} onClick={() => step(value - 1)}>−</button>
      <input aria-label={label} inputMode="numeric" value={typed ?? value} onFocus={(e) => e.target.select()} onChange={(e) => type(e.target.value)} onBlur={() => { if (typed !== null) step(typed ? Number(typed) : min); }} />
      <button type="button" aria-label={`More: ${label}`} disabled={value >= max} onClick={() => step(value + 1)}>+</button>
    </div>
  );
}

export function Chips<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {options.map(([v, text]) => <button type="button" key={v} aria-pressed={v === value} onClick={() => onChange(v)}>{text}</button>)}
    </div>
  );
}

/** Like Chips, but any number of them can be on. */
export const Picks = ({ label, value, options, onChange }: { label: string; value: string[]; options: Record<string, string>; onChange: (v: string[]) => void }) => (
  <div className="chips" role="group" aria-label={label}>{Object.entries(options).map(([k, text]) => <button type="button" key={k} aria-pressed={value.includes(k)} onClick={() => onChange(value.includes(k) ? value.filter((x) => x !== k) : [...value, k])}>{text}</button>)}</div>
);

/** Stands in for something that is loading, and becomes the reason and a way to try again if it fails. */
export const Loading = ({ text, error, retry }: { text: string; error: string; retry: () => void }) => (
  <p className="empty" role="status">{error || text}{error && <> <button className="text" onClick={retry}>Try again</button></>}</p>
);

/** How people can reach the customer, printed under their short message. A print nobody can answer sells less, so it says why. */
export function Contact({ id, value, onChange, party }: { id: string; value?: string; onChange: (v: string) => void; party?: boolean }) {
  return <label className="field reach" htmlFor={id}>{party ? 'Contact, if you want one' : 'Phone number or contact'}<input id={id} maxLength={60} placeholder="Call or WhatsApp 0801 234 5678" value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
    <small>{party ? 'You can leave this empty. Everyone on the street can read it.' : 'Tell people where to find you: phone, WhatsApp, Instagram or address. Everyone can read it.'}</small></label>;
}

/** Turns true once the element is close to the screen, and stays true. Used to put off downloads nobody has scrolled to. */
export function useNear<T extends HTMLElement>(margin = 500) {
  const ref = useRef<T>(null), [near, setNear] = useState(false);
  useEffect(() => {
    if (near || !ref.current) return;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) setNear(true); }, { rootMargin: `${margin}px` });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [near]);
  return [ref, near] as const;
}

/** Counts up to a new amount, so a price change is felt as well as seen. */
export function Count({ value, format }: { value: number; format: (n: number) => string }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { from.current = value; setShown(value); return; }
    const start = performance.now(), a = from.current; let id = 0;
    const step = (t: number) => {
      const p = Math.min(1, (t - start) / 350), v = a + (value - a) * (1 - (1 - p) ** 3);
      from.current = v; setShown(v);
      if (p < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [value]);
  return <>{format(shown)}</>;
}

/** Shrinks a chosen picture in the browser and returns it as a data URL. */
export async function readPicture(file: File, max = 1400, most = 650_000): Promise<string> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error('Use a JPG, PNG or WebP picture.');
  const bmp = await createImageBitmap(file).catch(() => { throw new Error('We could not open that picture. Try another.'); });
  const clear = file.type !== 'image/jpeg';
  for (let size = max; ; size *= 0.75) {
    const k = Math.min(1, size / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    const url = clear ? c.toDataURL('image/webp', 0.88) : c.toDataURL('image/jpeg', 0.86);
    if (url.length < most || size < 300) return url;
  }
}

/** A small square photo for the crew list. Always a JPEG and only 320 dots wide, because hundreds of them sit in the database. */
export async function squarePhoto(file: File): Promise<string> {
  const bmp = await createImageBitmap(file).catch(() => { throw new Error('We could not open that picture. Try another.'); });
  const side = Math.min(bmp.width, bmp.height), c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = c.height = 320; g.fillStyle = '#fff'; g.fillRect(0, 0, 320, 320);
  // Faces are usually in the upper part of a tall photo.
  g.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 3, side, side, 0, 0, 320, 320);
  let url = ''; for (const q of [0.8, 0.6, 0.4]) { url = c.toDataURL('image/jpeg', q); if (url.length < 40_000) break; }
  return url;
}

export const places = (n: number) => `${n.toLocaleString('en-NG')} ${n === 1 ? 'place' : 'places'}`;
export const shortState = (s: string) => (s.startsWith('Abuja') ? 'FCT Abuja' : s);
export const niceDate = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-NG', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
export const dayAfter = (d: string) => new Date(Date.parse(d) + 86400_000).toISOString().slice(0, 10);
export const copy = async (text: string) => { await navigator.clipboard.writeText(text); };
export const stored = {
  get<T>(key: string, fallback: T): T { try { const v = localStorage.getItem(key); return v ? { ...fallback, ...JSON.parse(v) } : fallback; } catch { return fallback; } },
  set(key: string, v: unknown) { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage is optional */ } },
};

/** Readies the builder for a campaign of their own. A half-built one is kept, but one that came from a package is not what "from scratch" means. */
export function startFresh() {
  gifting.stop();
  if (stored.get<{ from?: string }>('gibisbig-spec', {}).from) try { localStorage.removeItem('gibisbig-spec'); } catch { /* storage is optional */ }
}

/** A finished campaign on its way back to the builder. Kept in memory, because its artwork is too big for the browser's small store. */
export const again: { spec?: CampaignSpec; design?: Design } = {};
/** Loads a past campaign so it can be booked again, and returns the page that opens it. Only the date is left to choose. */
export function bookAgain(o: { spec: CampaignSpec; design: Design | null }) {
  const { changed, from, ...spec } = o.spec;
  gifting.stop();
  again.spec = { ...spec, date: '' }; again.design = o.design ?? undefined;
  return spec.pack === 'small' ? 'small' : 'studio';
}

/** Whether this person's next campaign has no no-show cover fee, so the builder shows the price the invoice will have. */
export function useFreeCover(): boolean {
  const { user, settings: { early } } = useApp(), [free, setFree] = useState(false);
  useEffect(() => { setFree(false); if (user && early.offer) api('myEarly').then((r) => setFree(r.free), () => {}); }, [user?.id, early.offer]);
  return free;
}

/** Opens a WhatsApp chat with the team. Hidden when no link is set. The first words are set in the WhatsApp Business app. */
export function WhatsApp({ children, className = 'btn ghost' }: { children?: ReactNode; className?: string }) {
  const link = useApp().settings.company.whatsapp;
  return link ? <a className={className} href={link} target="_blank" rel="noreferrer"><Icon name="whatsapp" size={26} />{children ?? 'Chat on WhatsApp'}</a> : null;
}

/** Shown wherever people first hand over their details. It opens beside the form, so nothing they typed is lost. */
export const PrivacyLink = ({ children }: { children: ReactNode }) => <p className="small">{children} <a href="#privacy" target="_blank">Read how we look after your details</a>.</p>;

/** A campaign photo, fetched on its own so that pages stay light. `gift` is the link of someone looking at their gift without an account. */
export function Photo({ id, alt, gift }: { id: string; alt: string; gift?: string }) {
  const [src, setSrc] = useState('');
  useEffect(() => { let live = true; api<{ data: string }>('photo', { id, gift }).then((r) => live && setSrc(r.data), () => {}); return () => { live = false; }; }, [id]);
  return src ? <img src={src} alt={alt} /> : <span className="photo-wait" />;
}
export const Stars = ({ n }: { n: number }) => <span className="stars" role="img" aria-label={`${n} out of 5 stars`}>{'★'.repeat(n)}<i>{'★'.repeat(5 - n)}</i></span>;
