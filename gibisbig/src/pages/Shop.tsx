import { VEHICLE_NOTE } from '../../shared/config.ts';
import { useEffect, useMemo, useState } from 'react';
import type { PosterSize } from '../../shared/config.ts';
import { cartLine, naira, quoteCart, type CartItem, type Product } from '../../shared/pricing.ts';
import { api } from '../api.ts';
import { loadAreas } from '../areas.ts';
import { art, DEFAULT_DESIGN, PALETTE } from '../design.ts';
import { loadImage, paintDesign, type Design, vehicle } from '../scene.ts';
import { drawPrint } from '../prints.ts';
import { Chips, Contact, Count, readPicture, shortState, Stepper, stored, useAction, useApp, useNear } from '../ui.tsx';

/** Photo, whether the fabric takes the background colour, and where the print sits: x, y, width, height out of 800. */
const MOCK: Partial<Record<Product, { photo: string; mask?: string; panel: boolean; box: [number, number, number, number]; turn?: number }>> = {
  shirt: { photo: 'p_shirt', mask: 'p_shirt_mask', panel: false, box: [272, 250, 256, 210] }, bandana: { photo: 'p_bandana', panel: true, box: [86, 88, 628, 628] },
  flyer: { photo: 'p_flyer', panel: true, box: [213, 148, 366, 500] }, mug: { photo: 'p_mug', panel: false, box: [250, 270, 230, 290] },
};
const NAMES: Record<Product, string> = { shirt: 'Shirt', cap: 'Cap', bandana: 'Bandana', flagSmall: 'Small flag', flagBig: 'Big flag', poster: 'Poster', banner: 'Banner', flyer: 'Flyers', mug: 'Gift mug', polo: 'Polo shirt', hoodie: 'Hoodie', tote: 'Tote bag', apron: 'Apron', fan: 'Hand fan', umbrella: 'Umbrella', bottle: 'Water bottle', stickers: 'Stickers', wristbands: 'Wristbands', rollup: 'Roll-up stand', vest: 'Reflective vest', lanyard: 'Lanyards', feather: 'Feather flag', tent: 'Canopy tent', tablecloth: 'Table cloth', cards: 'Business cards', pens: 'Pens', notebooks: 'Notebooks', calendar: 'Desk calendar', paperbags: 'Paper bags', keyrings: 'Key rings', cups: 'Paper cups', car: 'Car branding', supercar: 'Supercar branding', truck: 'Truck branding', bus: 'Bus branding' };
const ABOUT: Partial<Record<Product, string>> = { flyer: 'Pack of 500, A5', flagSmall: '3 × 2 ft', flagBig: '5 × 3 ft', mug: 'Ceramic, printed on the side', poster: '', banner: '', stickers: 'Pack of 100', wristbands: 'Pack of 50', rollup: 'About 3 × 6.5 ft, with its stand', fan: 'Card on a stick, great for events', bottle: 'Metal, printed on the front', vest: 'Bright, for crews and wardens', lanyard: 'Pack of 20', feather: 'About 8 ft tall, with its stand', tent: 'About 10 × 10 ft, with its frame', tablecloth: 'For a 6 ft table', cards: 'Pack of 100', pens: 'Pack of 100', notebooks: 'Pack of 20, A5', calendar: 'Stands on a desk', paperbags: 'Pack of 100', keyrings: 'Pack of 20', cups: 'Pack of 100', umbrella: 'Large, printed on a panel', car: `${VEHICLE_NOTE}. Per car`, supercar: `${VEHICLE_NOTE}. Per car`, truck: `${VEHICLE_NOTE}. Per truck`, bus: `${VEHICLE_NOTE}. Per bus` };
const GROUPS: Record<string, Product[]> = { Wear: ['shirt', 'polo', 'hoodie', 'cap', 'bandana', 'apron', 'vest', 'lanyard', 'wristbands'], Signs: ['banner', 'rollup', 'feather', 'tent', 'tablecloth', 'flagSmall', 'flagBig', 'poster', 'flyer', 'stickers'], Vehicles: ['car', 'supercar', 'truck', 'bus'], Gifts: ['mug', 'bottle', 'tote', 'umbrella', 'fan', 'keyrings', 'cups'], Office: ['cards', 'pens', 'notebooks', 'calendar', 'paperbags'] };
/** Plain white cutouts that take the design's colour: where the print sits, out of 800. */
const DYE: Partial<Record<Product, [number, number, number, number]>> = { polo: [292, 330, 216, 180], hoodie: [298, 374, 204, 116], tote: [240, 370, 320, 300], apron: [288, 262, 224, 230], umbrella: [306, 212, 188, 122], bottle: [314, 330, 172, 250] };
const BACK: Partial<Record<Product, string>> = { cap: '#6b3df5', flagSmall: '#00b8a9', flagBig: '#1769ff', poster: '#ffc800', banner: '#ff6a00', polo: '#ffc800', hoodie: '#00b8a9', tote: '#ff86b3', apron: '#6b3df5', fan: '#ff6a00', umbrella: '#1769ff', bottle: '#ffc800', stickers: '#00b8a9', wristbands: '#ff86b3', rollup: '#eadfd5', vest: '#6b3df5', lanyard: '#ffc800', feather: '#00b8a9', tent: '#8fd3ff', tablecloth: '#eadfd5', cards: '#1769ff', pens: '#ffc800', notebooks: '#ff86b3', calendar: '#00b8a9', paperbags: '#ffc800', keyrings: '#6b3df5', cups: '#ff86b3', car: '#ffc800', supercar: '#00b8a9', truck: '#ff86b3', bus: '#6b3df5' };

function Mock({ product, design, w = 6, h = 3 }: { product: Product; design: Design; w?: number; h?: number }) {
  const [ref, near] = useNear<HTMLCanvasElement>();
  useEffect(() => {
    if (!near) return;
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
      if (product === 'car' || product === 'supercar' || product === 'truck' || product === 'bus') {
        const c = await vehicle(product, design, mine); if (!live || !ref.current) return;
        const vw = 740, vh = (vw * c.height) / c.width, top = (S - vh) / 2;
        g.fillStyle = 'rgba(20,10,0,.28)'; g.beginPath(); g.ellipse(S / 2, top + vh - 4, vw * 0.48, 16, 0, 0, 7); g.fill(); g.drawImage(c, (S - vw) / 2, top, vw, vh);
        return;
      }
      const box = DYE[product];
      if (box || product === 'fan') {
        const im = await loadImage(art(`p_${product}`)); if (!live || !ref.current) return;
        const c = document.createElement('canvas'); c.width = c.height = S; const l = c.getContext('2d')!;
        l.drawImage(im, 0, 0, S, S); l.globalCompositeOperation = 'multiply';
        // The fan's card takes the whole design. Its wooden handle stays as it is.
        if (box) { l.fillStyle = design.bg; l.fillRect(0, 0, S, S); l.globalCompositeOperation = 'source-over'; l.drawImage(paintDesign(design, mine, box[2] * 1.5, box[3] * 1.5, 'shirt'), ...box); }
        else l.drawImage(paintDesign(design, mine, 620, 680, 'panel'), 194, 58, 412, 442);
        l.globalCompositeOperation = 'destination-in'; l.drawImage(im, 0, 0, S, S);
        g.shadowColor = 'rgba(0,0,0,.3)'; g.shadowBlur = 34; g.shadowOffsetY = 20; g.drawImage(c, 0, 0); g.shadowColor = 'transparent';
        return;
      }
      if (drawPrint(g, product, design, mine)) return;
      if (product === 'stickers') {
        const im = paintDesign(design, mine, 420, 420, 'panel');
        for (const [x, y, r, turn] of [[250, 270, 150, -0.2], [545, 250, 130, 0.18], [280, 560, 130, 0.12], [560, 545, 165, -0.1]]) {
          g.save(); g.translate(x, y); g.rotate(turn); g.shadowColor = 'rgba(0,0,0,.3)'; g.shadowBlur = 18; g.shadowOffsetY = 8;
          g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.shadowColor = 'transparent';
          g.beginPath(); g.arc(0, 0, r * 0.92, 0, 7); g.clip(); g.fillStyle = design.bg; g.fillRect(-r, -r, r * 2, r * 2); g.drawImage(im, -r * 0.72, -r * 0.72, r * 1.44, r * 1.44); g.restore();
        }
        return;
      }
      if (product === 'wristbands') {
        for (const [y, turn, flip] of [[215, -0.06, false], [400, 0.05, true], [585, -0.04, false]] as const) {
          const [bg, ink] = flip ? [design.ink, design.bg] : [design.bg, design.ink];
          g.save(); g.translate(400, y); g.rotate(turn); g.lineWidth = 78; g.shadowColor = 'rgba(0,0,0,.3)'; g.shadowBlur = 20; g.shadowOffsetY = 12;
          g.strokeStyle = bg; g.beginPath(); g.ellipse(0, -18, 250, 46, 0, Math.PI, Math.PI * 2); g.stroke(); g.shadowColor = 'transparent';
          g.strokeStyle = 'rgba(0,0,0,.35)'; g.stroke();
          g.fillStyle = bg; g.beginPath(); g.moveTo(-289, -18); g.quadraticCurveTo(0, 40, 289, -18); g.lineTo(289, 50); g.quadraticCurveTo(0, 116, -289, 50); g.closePath(); g.fill();
          g.drawImage(paintDesign({ ...design, bg, ink, art: {} }, null, 800, 120, 'shirt'), -200, 15, 400, 60); g.restore();
        }
        return;
      }
      if (product === 'rollup') {
        g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 30; g.shadowOffsetY = 14;
        g.drawImage(paintDesign(design, mine, 560, 1240, 'panel'), 256, 60, 288, 640);
        g.fillStyle = '#b9bcc2'; g.fillRect(238, 696, 324, 34); g.fillStyle = '#8b8f97'; g.fillRect(256, 52, 288, 12); g.fillRect(262, 730, 60, 12); g.fillRect(478, 730, 60, 12); g.shadowColor = 'transparent';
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
  }, [product, design, w, h, near]);
  return <canvas ref={ref} width={800} height={800} role="img" aria-label={`${NAMES[product]} with your design`} />;
}

export function Shop() {
  const app = useApp(); const [act, busy] = useAction(); const { settings } = app;
  const [design, setDesign] = useState<Design>(() => ({ ...DEFAULT_DESIGN, ...stored.get<Partial<Design>>('gibisbig-design', {}), art: {} }));
  const [qty, setQty] = useState<Partial<Record<Product, number>>>({});
  const [poster, setPoster] = useState<PosterSize>('A2'), [w, setW] = useState(6), [h, setH] = useState(3);
  const [state, setState] = useState('Lagos'), [address, setAddress] = useState(''), [states, setStates] = useState<string[]>(['Lagos']);
  const [basket, near] = useNear<HTMLElement>();
  useEffect(() => { if (near) loadAreas().then((l) => setStates([...new Set(l.map((f) => f.properties.s))].sort()), () => {}); }, [near]);
  const [group, setGroup] = useState('Wear');
  const onSale = (Object.keys(NAMES) as Product[]).filter((p) => settings.sell[p]);
  const extra = (p: Product) => (p === 'poster' ? { posterSize: poster } : p === 'banner' ? { w, h } : {});
  const items = onSale.filter((p) => qty[p]).map((p): CartItem => ({ product: p, qty: qty[p]!, ...extra(p) }));
  const quote = useMemo(() => quoteCart(items, items.length ? state : '', settings), [qty, poster, w, h, state, settings]);
  // The total stays on screen while they pick, and steps aside once the order itself is in view.
  const [reached, setReached] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setReached(e.isIntersecting || e.boundingClientRect.top < 0), { rootMargin: '0px 0px -140px' });
    io.observe(basket.current!);
    return () => io.disconnect();
  }, []);
  const count = items.reduce((n, i) => n + i.qty, 0);
  const order = () => app.signedIn(() => void act(async () => { const { id } = await api('createShopOrder', { items, address, state, design }); app.go(`invoice-${id}`); }));
  return (
    <main className="shop">
      <section className="shop-head">
        <h1>Print shop</h1>
        {!settings.open.shop && <p className="note">The print shop is closed right now. You can look, but not order.</p>}
        <p>Set your design once. See it on everything. Delivery starts at {naira(settings.delivery.lagos)} in Lagos or {naira(settings.delivery.other)} elsewhere, and goes up with the size of your order.</p>
        <div className="shop-design">
          <label className="field" htmlFor="s-name">Name on the print<input id="s-name" maxLength={60} placeholder="Mama Tee Kitchen" value={design.name} onChange={(e) => setDesign({ ...design, name: e.target.value })} /></label>
          <label className="field" htmlFor="s-line">Short message<input id="s-line" maxLength={80} placeholder="Now open!" value={design.line} onChange={(e) => setDesign({ ...design, line: e.target.value })} /></label>
          <Contact id="s-contact" value={design.contact} onChange={(contact) => setDesign({ ...design, contact })} />
          <label className="btn dark">Upload my design<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void act(async () => { const all = await readPicture(f); setDesign((d) => ({ ...d, art: { all } })); }, 'Your artwork is on every print.'); }} /></label>
          {design.art.all && <button className="text" onClick={() => setDesign({ ...design, art: {} })}>Remove upload</button>}
        </div>
        <div className="swatches" role="group" aria-label="Colours">{PALETTE.map(([bg, ink]) => <button type="button" key={bg} aria-label={`Colours ${bg} and ${ink}`} aria-pressed={design.bg === bg && design.ink === ink} style={{ background: bg, color: ink }} onClick={() => setDesign({ ...design, bg, ink })}>A</button>)}</div>
      </section>
      <div className="shop-groups"><Chips label="Kind of print" value={group} onChange={setGroup} options={[...Object.keys(GROUPS), 'All'].map((k) => [k, k])} /></div>
      <ul className="goods">{(group === 'All' ? onSale : GROUPS[group].filter((p) => settings.sell[p])).map((p) => (
        <li key={p}>
          <Mock product={p} design={design} w={w} h={h} />
          <div><h2>{NAMES[p]}</h2><strong>{naira(cartLine({ product: p, qty: 1, ...extra(p) }, settings).unit)}</strong></div>
          <p>{ABOUT[p] ?? 'Your print on the front'}</p>
          {p === 'poster' && <Chips label="Poster size" value={poster} onChange={setPoster} options={[['A2', 'A2'], ['A1', 'A1'], ['A0', 'A0']]} />}
          {p === 'banner' && <div className="custom"><Stepper label="Width in feet" value={w} min={3} max={60} onChange={setW} />×<Stepper label="Height in feet" value={h} min={2} max={20} onChange={setH} />ft</div>}
          <Stepper label={`${NAMES[p]} quantity`} value={qty[p] ?? 0} max={5000} onChange={(n) => setQty({ ...qty, [p]: n })} />
        </li>
      ))}</ul>
      <section className="basket" ref={basket}>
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
      {count > 0 && !reached && <div className="paybar full">
        <div><small>{count} {count === 1 ? 'item' : 'items'}, with delivery</small><strong><Count value={quote.total} format={naira} /></strong></div>
        <button className="btn" onClick={() => basket.current?.scrollIntoView({ behavior: 'smooth' })}>See my order</button>
      </div>}
    </main>
  );
}
