import { useEffect, useRef, useState } from 'react';
import { Scene, type Design, type Place, type SceneSpec } from './scene.ts';

export function Stage({ spec, design, place, label, hero }: { spec: SceneSpec; design: Design; place: Place; label: string; hero?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const scene = useRef<Scene>(null!);
  scene.current ??= new Scene();
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [hidden, setHidden] = useState(0);

  useEffect(() => {
    let live = true;
    scene.current.set(spec, design, place).then((won) => { if (live && won) { setState('ready'); setHidden(scene.current.hidden); } }, () => live && setState('error'));
    return () => { live = false; };
  }, [spec, design, place]);

  useEffect(() => {
    const c = ref.current!, g = c.getContext('2d')!;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let id = 0, last = 0, seen = true;
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; }); io.observe(c);
    const frame = (t: number) => {
      id = requestAnimationFrame(frame);
      if (!seen || t - last < (still ? 200 : 30)) return;
      last = t;
      const dpr = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight;
      if (!w) return;
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
      if (hero) { scene.current.measure = false; scene.current.focus = w > 900 ? { x: 0.67, w: 0.6 } : { x: 0.5, w: 0.97 }; }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      scene.current.draw(g, w, h, still ? 1.2 : t / 1000, !still);
    };
    id = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(id); io.disconnect(); };
  }, []);

  return (
    <div className="stage">
      <canvas ref={ref} role="img" aria-label={label} />
      {state !== 'ready' && <p className="stage-note">{state === 'loading' ? 'Getting your crew ready…' : 'The preview could not load. Check your connection and refresh.'}</p>}
      {hidden > 0 && <p className="stage-more">+ {hidden} more people in your crew</p>}
    </div>
  );
}
