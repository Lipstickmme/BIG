import { useEffect, useMemo, useRef, useState } from 'react';
import type { PosterSize } from '../../shared/config.ts';
import { cartLine, naira, quoteCart, type CartItem, type Product } from '../../shared/pricing.ts';
import { api } from '../api.ts';
import { loadAreas } from '../AreaMap.tsx';
import { loadImage, paintDesign, type Design } from '../scene.ts';
import { Chips, readPicture, shortState, Stepper, stored, useAction, useApp } from '../ui.tsx';
import { DEFAULT_DESIGN, PALETTE } from './Studio.tsx';

const art = (n: string) => `${import.meta.env.BASE_URL}art/${n}.webp`;
/** Photo, whether the fabric takes the background colour, and where the print sits: x, y, width, height out of 800. */
const MOCK: Partial<Record<Product, { photo: string; mask?: string; panel: boolean; box: [number, number, number, number]; turn?: number }>> = {
  shirt: { photo: 'p_shirt', mask: 'p_shirt_mask', panel: false, box: [272, 250, 256, 210] }, bandana: { photo: 'p_bandana', panel: true, box: [86, 88, 628, 628] },
  flyer: { photo: 'p_flyer', panel: true, box: [213, 148, 366, 500] }, mug: { photo: 'p_mug', panel: false, box: [250, 270, 230, 290] },
};
const NAMES: Record<Product, string> = { shirt: 'Shirt', cap: 'Cap', bandana: 'Bandana', flagSmall: 'Small flag', flagBig: 'Big flag', poster: 'Poster', banner: 'Banner', flyer: 'Flyers', mug: 'Gift mug' };
const BACK: Partial<Record<Product, string>> = { cap: '#6b3df5', flagSmall: '#00b8a9', flagBig: '#1769ff', poster: '#ffc800', banner: '#ff6a00' };

function Mock({ product, design, w = 6, h = 3 }: { product: Product; design: Design; w?: number; h?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let live = true;
    const run = async () => {
      await document.fonts.load('20px "Bagel Fat One"').catch(() => {});
      const mine = design.art.all ? await loadImage(design.art.all).catch(() => null) : null;
      const m = MOCK[product], S = 800;
      const photo = m || product === 'cap' ? await loadImage(art(m?.photo ?? 'cap')) : null;
      const mask = m?.mask ? await loadImage(art(m.mask)) : null;
      if (!live || !ref.current) return;
      const g = ref.current.getContext('2d')!; g.clearRect(0, 0, S, S); g.imageSmoothingQuality = 'high';
      if (m && photo) {
        g.drawImage(photo, 0, 0, S, S); g.globalCompositeOperation = 'multiply';
        if (mask) {
          const c = document.createElement('canvas'); c.width = c.height = S; const l = c.getContext('2d')!;
          l.fillStyle = design.bg; l.fillRect(0, 0, S, S); l.globalCompositeOperation = 'destination-in'; l.drawImage(mask, 0, 0, S, S); g.drawImage(c, 0, 0);
          // The letters go on top of the dyed cloth, so they keep their own colour.
          g.globalCompositeOperation = 'source-over';
        }
        const [x, y, bw, bh] = m.box, d = m.panel || mask ? design : { ...design, ink: design.ink === '#ffffff' ? design.bg : design.ink };
        g.drawImage(paintDesign(d, mine, bw * 1.5, bh * 1.5, m.panel ? 'panel' : 'shirt'), x, y, bw, bh);
        g.globalCompositeOperation = 'source-over';
        return;
      }
      g.fillStyle = BACK[product] ?? '#ff6a00'; g.fillRect(0, 0, S, S);
      if (product === 'cap' && photo) {
        const c = document.createElement('canvas'); c.width = c.height = 620; const l = c.getContext('2d')!;
        l.drawImage(photo, 0, 0, 620, 620); l.globalCompositeOperation = 'multiply'; l.fillStyle = design.bg; l.fillRect(0, 0, 620, 620); l.globalCompositeOperation = 'source-over';
        l.drawImage(paintDesign(design, mine, 460, 260, 'shirt'), 195, 190, 230, 130); l.globalCompositeOperation = 'destination-in'; l.drawImage(photo, 0, 0, 620, 620);
        g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 40; g.shadowOffsetY = 24; g.drawImage(c, 90, 90); g.shadowColor = 'transparent';
        return;
      }
      const [rw, rh] = product === 'poster' ? [1, 1.414] : product === 'banner' ? [w, h] : product === 'flagBig' ? [5, 3] : [3, 2];
      const max = product === 'flagSmall' ? 480 : 640, k = max / Math.max(rw, rh), pw = rw * k, ph = rh * k, x = (S - pw) / 2, y = (S - ph) / 2;
      g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 30; g.shadowOffsetY = 18;
      const im = paintDesign(design, mine, pw * 1.5, ph * 1.5, 'panel');
      if (product.startsWith('flag')) {
        g.fillStyle = '#c79a63'; g.fillRect(x - 14, y - 20, 14, S - y + 20); g.shadowColor = 'transparent';
        const n = 60;
        for (let i = 0; i < n; i++) { const u = i / n, dy = Math.sin(u * 7) * 22 * Math.min(1, u * 2.500), a = Math.cos(u * 7) * 0.22 * Math.min(1, u * 2.5); g.drawImage(im, (i * im.width) / n, 0, im.width / n, im.height, x + (i * pw) / n, y + dy, pw / n + 1, ph); g.fillStyle = a > 0 ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${-a})`; g.fillRect(x + (i * pw) / n, y + dy, pw / n + 1, ph); }
      } else g.drawImage(im, x, y, pw, ph);
      g.shadowColor = 'transparent';
    };
    void run().catch(() => {});
    return () => { live = false; };
  }, [product, design, w, h]);
  return <canvas ref={ref} width={800} height={800} role="img" aria-label={`${NAMES[product]} with your design`} />;
}

export function Shop() {
  const app = useApp(); const [act, busy] = useAction(); const { settings } = app;
  const [design, setDesign] = useState<Design>(() => ({ ...DEFAULT_DESIGN, ...stored.get<Partial<Design>>('gibisbig-design', {}), art: {} }));
  const [qty, setQty] = useState<Partial<Record<Product, number>>>({});
  const [poster, setPoster] = useState<PosterSize>('A2'), [w, setW] = useState(6), [h, setH] = useState(3);
  const [state, setState] = useState('Lagos'), [address, setAddress] = useState(''), [states, setStates] = useState<string[]>(['Lagos']);
  useEffect(() => { loadAreas().then((l) => setStates([...new Set(l.map((f) => f.properties.s))].sort()), () => {}); }, []);
  const onSale = (Object.keys(NAMES) as Product[]).filter((p) => settings.sell[p]);
  const extra = (p: Product) => (p === 'poster' ? { posterSize: poster } : p === 'banner' ? { w, h } : {});
  const items = onSale.filter((p) => qty[p]).map((p): CartItem => ({ product: p, qty: qty[p]!, ...extra(p) }));
  const quote = useMemo(() => quoteCart(items, items.length ? state : '', settings), [qty, poster, w, h, state, settings]);
  const order = () => app.signedIn(() => void act(async () => { const { id } = await api('createShopOrder', { items, address, state, design }); app.go(`invoice-${id}`); }));
  return (
    <main className="shop">
      <section className="shop-head">
        <h1>Print shop</h1>
        {!settings.open.shop && <p className="note">The print shop is closed right now. You can look, but not order.</p>}
        <p>Set your design once. See it on everything.</p>
        <div className="shop-design">
          <label className="field" htmlFor="s-name">Name on the print<input id="s-name" maxLength={60} placeholder="Mama Tee Kitchen" value={design.name} onChange={(e) => setDesign({ ...design, name: e.target.value })} /></label>
          <label className="field" htmlFor="s-line">Short message<input id="s-line" maxLength={80} placeholder="Now open!" value={design.line} onChange={(e) => setDesign({ ...design, line: e.target.value })} /></label>
          <label className="btn dark">Upload my design<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void act(async () => { const all = await readPicture(f); setDesign((d) => ({ ...d, art: { all } })); }, 'Your artwork is on every print.'); }} /></label>
          {design.art.all && <button className="text" onClick={() => setDesign({ ...design, art: {} })}>Remove upload</button>}
        </div>
        <div className="swatches" role="group" aria-label="Colours">{PALETTE.map(([bg, ink]) => <button type="button" key={bg} aria-label={`Colours ${bg} and ${ink}`} aria-pressed={design.bg === bg && design.ink === ink} style={{ background: bg, color: ink }} onClick={() => setDesign({ ...design, bg, ink })}>A</button>)}</div>
      </section>
      <ul className="goods">{onSale.map((p) => (
        <li key={p}>
          <Mock product={p} design={design} w={w} h={h} />
          <div><h2>{NAMES[p]}</h2><strong>{naira(cartLine({ product: p, qty: 1, ...extra(p) }, settings).unit)}</strong></div>
          <p>{p === 'flyer' ? 'Pack of 500, A5' : p === 'flagSmall' ? '3 × 2 ft' : p === 'flagBig' ? '5 × 3 ft' : p === 'mug' ? 'Ceramic, printed on the side' : p === 'poster' || p === 'banner' ? '' : 'Your print on the front'}</p>
          {p === 'poster' && <Chips label="Poster size" value={poster} onChange={setPoster} options={[['A2', 'A2'], ['A1', 'A1'], ['A0', 'A0']]} />}
          {p === 'banner' && <div className="custom"><Stepper label="Width in feet" value={w} min={3} max={60} onChange={setW} />×<Stepper label="Height in feet" value={h} min={2} max={20} onChange={setH} />ft</div>}
          <Stepper label={`${NAMES[p]} quantity`} value={qty[p] ?? 0} max={5000} onChange={(n) => setQty({ ...qty, [p]: n })} />
        </li>
      ))}</ul>
      <section className="basket">
        <h2>Your order</h2>
        {!items.length ? <p className="empty">Nothing here yet. Tap + on a print to add it.</p> : <>
          <table className="bill"><tbody>{quote.lines.map((l) => <tr key={l.label}><td>{l.label}{l.group === 'print' && <small>{l.qty} × {naira(l.unit)}</small>}</td><td>{naira(l.amount)}</td></tr>)}<tr className="total"><td>Total</td><td>{naira(quote.total)}</td></tr></tbody></table>
          <div className="two">
            <label className="field" htmlFor="s-addr">Delivery address<input id="s-addr" maxLength={200} autoComplete="street-address" value={address} onChange={(e) => setAddress(e.target.value)} /></label>
            <label className="field" htmlFor="s-state">State<select id="s-state" value={state} onChange={(e) => setState(e.target.value)}>{states.map((s) => <option key={s} value={s}>{shortState(s)}</option>)}</select></label>
          </div>
          <button className="btn wide" disabled={busy || !settings.open.shop} onClick={order}>{busy ? 'Making your invoice…' : 'Get my invoice'}</button>
        </>}
      </section>
    </main>
  );
}
