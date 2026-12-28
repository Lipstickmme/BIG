import type { Product } from '../shared/pricing.ts';
import { paintDesign, type Design } from './scene.ts';

type G = CanvasRenderingContext2D;
type Pt = [number, number];

const path = (g: G, pts: Pt[]) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
const fill = (g: G, color: string, pts: Pt[]) => { g.fillStyle = color; path(g, pts); g.fill(); };
const round = (g: G, color: string, x: number, y: number, w: number, h: number, r: number) => { g.fillStyle = color; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
const shade = (g: G, on: boolean) => { g.shadowColor = on ? 'rgba(0,0,0,.3)' : 'transparent'; g.shadowBlur = on ? 26 : 0; g.shadowOffsetY = on ? 14 : 0; };
/** Draws something moved and turned, then puts the canvas back. */
const at = (g: G, x: number, y: number, turn: number, draw: () => void) => { g.save(); g.translate(x, y); g.rotate(turn); draw(); g.restore(); };
/** A soft light or dark band that makes a flat shape look round. */
const glow = (g: G, x: number, w: number, y: number, h: number, stops: [number, string][]) => { const l = g.createLinearGradient(x, 0, x + w, 0); stops.forEach(([a, c]) => l.addColorStop(a, c)); g.fillStyle = l; g.fillRect(x, y, w, h); };
const TUBE: [number, string][] = [[0, 'rgba(0,0,0,.22)'], [0.25, 'rgba(255,255,255,.28)'], [0.6, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.28)']];

/** Prints that are drawn in code instead of from a photo, on an 800 by 800 canvas. Returns false for any other product. */
export function drawPrint(g: G, product: Product, design: Design, mine: HTMLImageElement | null): boolean {
  const { bg, ink } = design;
  const panel = (w: number, h: number) => paintDesign(design, mine, w * 1.5, h * 1.5, 'panel');
  /** The name alone, in the letters' colour, with nothing behind it. */
  const letters = (w: number, h: number, color = ink) => paintDesign({ ...design, ink: color }, mine, w * 1.5, h * 1.5, 'shirt');
  const onWhite = ink === '#ffffff' ? bg : ink;
  const draw: Partial<Record<Product, () => void>> = {
    vest() {
      const body: Pt[] = [[262, 130], [335, 112], [400, 190], [465, 112], [538, 130], [560, 300], [588, 360], [588, 690], [212, 690], [212, 360], [240, 300]];
      shade(g, true); fill(g, '#d6f22b', body); shade(g, false);
      g.save(); path(g, body); g.clip();
      for (const [x, y, w, h] of [[270, 100, 44, 320], [486, 100, 44, 320], [200, 420, 400, 46], [200, 600, 400, 46]]) { g.fillStyle = '#eef0f2'; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(0,0,0,.09)'; for (let i = 0; i < Math.max(w, h); i += 12) if (w > h) g.fillRect(x + i, y, 4, h); else g.fillRect(x, y + i, w, 4); }
      round(g, bg, 322, 224, 156, 172, 12); g.drawImage(letters(132, 140), 334, 240, 132, 140);
      g.drawImage(letters(300, 100, '#241037'), 250, 483, 300, 100); g.restore();
      g.strokeStyle = '#ff6a00'; g.lineWidth = 8; path(g, body); g.stroke();
    },
    lanyard() {
      for (const s of [-1, 1]) {
        shade(g, true); fill(g, bg, [[400 + s * 170, 0], [400 + s * 226, 0], [400 + s * 28, 420], [400 - s * 14, 392]]); shade(g, false);
        const text = letters(230, 36);
        at(g, 400 + s * 116, 188, s * -1.13, () => g.drawImage(text, -120, -19, 240, 38));
      }
      round(g, '#c5c9cf', 386, 392, 28, 58, 8); round(g, '#8b8f97', 378, 440, 44, 26, 10);
      shade(g, true); round(g, '#ffffff', 278, 462, 244, 296, 20); shade(g, false);
      round(g, '#d9dce1', 366, 474, 68, 12, 6); g.drawImage(panel(212, 236), 294, 500, 212, 240);
    },
    feather() {
      g.fillStyle = 'rgba(20,10,0,.2)'; g.beginPath(); g.ellipse(330, 742, 130, 16, 0, 0, 7); g.fill();
      const blade = () => { g.beginPath(); g.moveTo(322, 640); g.lineTo(322, 150); g.quadraticCurveTo(326, 40, 420, 36); g.quadraticCurveTo(530, 46, 520, 210); g.quadraticCurveTo(505, 470, 470, 600); g.quadraticCurveTo(420, 654, 322, 640); g.closePath(); };
      shade(g, true); g.fillStyle = bg; blade(); g.fill(); shade(g, false);
      g.save(); blade(); g.clip(); const im = letters(440, 150);
      at(g, 416, 372, -Math.PI / 2, () => g.drawImage(im, -220, -75, 440, 150));
      glow(g, 322, 200, 30, 630, [[0, 'rgba(255,255,255,.25)'], [0.4, 'rgba(0,0,0,0)'], [0.8, 'rgba(0,0,0,.12)'], [1, 'rgba(255,255,255,.12)']]); g.restore();
      g.strokeStyle = '#4b4f57'; g.lineWidth = 10; g.lineCap = 'round'; g.beginPath(); g.moveTo(318, 738); g.lineTo(318, 150); g.quadraticCurveTo(322, 34, 420, 31); g.stroke();
      g.lineWidth = 12; g.beginPath(); g.moveTo(232, 744); g.lineTo(318, 716); g.lineTo(404, 744); g.stroke();
    },
    tent() {
      g.fillStyle = '#cfe8c9'; g.fillRect(0, 640, 800, 160);
      for (const x of [118, 262, 526, 670]) { g.fillStyle = x === 118 || x === 670 ? '#e6e8ec' : '#b9bcc2'; g.fillRect(x, 330, 14, x === 118 || x === 670 ? 400 : 330); }
      shade(g, true); fill(g, bg, [[400, 92], [716, 290], [84, 290]]); shade(g, false);
      fill(g, 'rgba(255,255,255,.18)', [[400, 92], [290, 290], [84, 290]]); fill(g, 'rgba(0,0,0,.14)', [[400, 92], [716, 290], [540, 290]]);
      g.drawImage(letters(180, 76), 316, 196, 180, 76);
      g.fillStyle = bg; g.fillRect(84, 290, 632, 96); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(84, 290, 632, 8);
      g.fillStyle = bg; for (let i = 0; i < 8; i++) { g.beginPath(); g.arc(84 + 39.5 + i * 79, 386, 39.5, 0, Math.PI); g.fill(); }
      g.drawImage(letters(520, 76), 140, 304, 520, 76);
    },
    tablecloth() {
      g.fillStyle = '#c9b8a6'; g.fillRect(0, 650, 800, 150);
      shade(g, true); fill(g, bg, [[150, 236], [650, 236], [728, 330], [728, 690], [72, 690], [72, 330]]); shade(g, false);
      fill(g, 'rgba(255,255,255,.3)', [[150, 236], [650, 236], [728, 330], [72, 330]]);
      g.drawImage(panel(520, 300), 140, 352, 520, 300);
      for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? 'rgba(0,0,0,.1)' : 'rgba(255,255,255,.1)'; g.fillRect(72 + i * 76, 330, 22, 360); }
      round(g, '#fff', 330, 176, 110, 84, 8); g.drawImage(panel(94, 66), 338, 184, 94, 66); round(g, '#4b2e1c', 480, 190, 44, 74, 12); round(g, '#e6e8ec', 488, 176, 28, 18, 5);
    },
    cards() {
      const im = panel(400, 230), back = letters(300, 110, onWhite);
      for (let i = 5; i >= 0; i--) at(g, 420 + i * 3, 520 + i * 7, 0.12, () => { shade(g, i === 5); round(g, i ? '#ece7e2' : '#fff', -210, -122, 420, 244, 12); shade(g, false); if (!i) g.drawImage(back, -150, -58, 300, 116); });
      at(g, 372, 268, -0.14, () => { shade(g, true); round(g, '#fff', -214, -126, 428, 252, 12); shade(g, false); g.drawImage(im, -204, -116, 408, 232); });
    },
    pens() {
      const im = letters(210, 40), other = letters(210, 40, onWhite);
      [[250, -0.5, bg], [400, -0.5, '#ffffff'], [550, -0.5, bg]].forEach(([x, turn, color], i) => at(g, x as number, 400, turn as number, () => {
        shade(g, true); round(g, color as string, -30, -270, 60, 440, 16); shade(g, false);
        fill(g, '#c5c9cf', [[-30, 170], [30, 170], [9, 258], [-9, 258]]); fill(g, '#24262b', [[-9, 258], [9, 258], [0, 286]]);
        round(g, '#24262b', -17, -308, 34, 44, 8); glow(g, -30, 60, -270, 440, TUBE); round(g, '#d9dce1', 18, -262, 14, 150, 7);
        at(g, -4, 40, -Math.PI / 2, () => g.drawImage(i === 1 ? other : im, -115, -21, 230, 42));
      }));
    },
    notebooks() {
      const im = panel(330, 460);
      at(g, 470, 420, 0.16, () => { shade(g, true); round(g, ink === '#ffffff' ? '#24262b' : ink, -175, -245, 350, 490, 16); shade(g, false); });
      at(g, 370, 400, -0.06, () => {
        shade(g, true); round(g, '#f4efe8', -172, -240, 364, 494, 14); shade(g, false); round(g, bg, -180, -250, 360, 494, 16);
        g.drawImage(im, -140, -232, 304, 458); g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(-150, -250, 5, 494);
        for (let i = 0; i < 12; i++) { round(g, '#24262b', -194, -222 + i * 40, 34, 10, 5); g.fillStyle = '#fff'; g.beginPath(); g.arc(-160, -217 + i * 40, 6, 0, 7); g.fill(); }
      });
    },
    calendar() {
      fill(g, '#24262b', [[150, 650], [650, 650], [716, 706], [84, 706]]);
      shade(g, true); round(g, '#fff', 120, 150, 560, 520, 14); shade(g, false);
      g.drawImage(panel(530, 230), 135, 176, 530, 230);
      g.fillStyle = bg; g.fillRect(135, 420, 530, 34);
      g.fillStyle = '#241037'; g.font = '600 24px "Outfit Variable", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (let d = 1; d <= 28; d++) g.fillText(String(d), 172 + ((d - 1) % 7) * 76, 482 + Math.floor((d - 1) / 7) * 46);
      for (let i = 0; i < 14; i++) round(g, '#8b8f97', 146 + i * 38, 134, 12, 38, 6);
      g.textAlign = 'start'; g.textBaseline = 'alphabetic';
    },
    paperbags() {
      const bag = (x: number, y: number, w: number, h: number, color: string, im: HTMLCanvasElement) => {
        g.strokeStyle = '#8a6a48'; g.lineWidth = 9; g.beginPath(); g.moveTo(x + w * 0.3, y + 4); g.bezierCurveTo(x + w * 0.3, y - 100, x + w * 0.7, y - 100, x + w * 0.7, y + 4); g.stroke();
        shade(g, true); g.fillStyle = color; g.fillRect(x, y, w, h); shade(g, false); fill(g, color, [[x + w, y], [x + w + 52, y - 26], [x + w + 52, y + h - 34], [x + w, y + h]]);
        fill(g, 'rgba(0,0,0,.24)', [[x + w, y], [x + w + 52, y - 26], [x + w + 52, y + h - 34], [x + w, y + h]]); g.drawImage(im, x + 18, y + 24, w - 36, h - 48);
      };
      bag(400, 250, 250, 330, '#ffffff', letters(214, 282, onWhite)); bag(130, 300, 310, 400, bg, panel(274, 352));
    },
    keyrings() {
      const im = letters(150, 150), other = letters(150, 150, onWhite);
      [[250, 220, 0.1, bg], [540, 260, -0.12, '#ffffff']].forEach(([x, y, turn, color], i) => at(g, x as number, y as number, turn as number, () => {
        g.strokeStyle = '#d9dce1'; g.lineWidth = 15; g.beginPath(); g.arc(0, -50, 62, 0, 7); g.stroke(); g.lineWidth = 11; g.beginPath(); g.ellipse(0, 48, 13, 34, 0, 0, 7); g.stroke();
        shade(g, true); round(g, color as string, -112, 84, 224, 290, 44); shade(g, false); g.fillStyle = '#c5c9cf'; g.beginPath(); g.arc(0, 112, 15, 0, 7); g.fill();
        g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 7; g.beginPath(); g.roundRect(-101, 95, 202, 268, 36); g.stroke(); g.drawImage(i ? other : im, -82, 150, 164, 176);
      }));
    },
    cups() {
      const cup = (x: number, y: number, k: number, color: string, im: HTMLCanvasElement) => at(g, x, y, 0, () => {
        g.scale(k, k); shade(g, true); fill(g, color, [[-130, -170], [130, -170], [92, 190], [-92, 190]]); shade(g, false);
        g.save(); path(g, [[-130, -170], [130, -170], [92, 190], [-92, 190]]); g.clip(); g.drawImage(im, -92, -92, 184, 190); glow(g, -130, 260, -170, 360, TUBE); g.restore();
        round(g, '#f4efe8', -142, -190, 284, 28, 14); round(g, '#fff', -126, -220, 252, 36, 12);
      });
      cup(540, 350, 0.95, '#ffffff', letters(184, 190, onWhite)); cup(290, 440, 1.25, bg, letters(184, 190));
    },
  };
  const one = draw[product];
  if (!one) return false;
  one();
  return true;
}
