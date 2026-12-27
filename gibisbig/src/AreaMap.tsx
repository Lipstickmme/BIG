import L from 'leaflet';
import { useEffect, useRef } from 'react';
import { feature } from 'topojson-client';
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson';
import { DEMO } from './api.ts';
import { shortState } from './ui.tsx';

export interface Area { area: string; state: string; lat: number; lng: number }
type Lga = Feature<Polygon | MultiPolygon, { n: string; s: string }>;
let areas: Promise<Lga[]> | undefined;
export const loadAreas = () => (areas ??= fetch(`${import.meta.env.BASE_URL}lga.topo.json`).then((r) => { if (!r.ok) throw new Error('map'); return r.json(); })
  .then((t: any) => (feature(t, Object.values(t.objects)[0] as any) as unknown as FeatureCollection).features as Lga[]).catch((e) => { areas = undefined; throw e; }));

const rings = (f: Lga) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates);
const inRing = (x: number, y: number, r: number[][]) => {
  let hit = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [a, b] = r[i], [c, d] = r[j]; if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) hit = !hit; }
  return hit;
};
export const areaAt = (list: Lga[], lat: number, lng: number) => list.find((f) => rings(f).some((p) => inRing(lng, lat, p[0]) && !p.slice(1).some((h) => inRing(lng, lat, h))));
export function centre(f: Lga): { lat: number; lng: number } {
  const big = rings(f).map((p) => p[0]).sort((a, b) => b.length - a.length)[0];
  const lng = big.reduce((s, p) => s + p[0], 0) / big.length, lat = big.reduce((s, p) => s + p[1], 0) / big.length;
  return { lat, lng };
}

export interface Pin { id: string; lat: number; lng: number; label: string; on: boolean }
const TINTS = ['#ffe3cc', '#fff0bf', '#ffd9e6', '#d3f3ef', '#e4dcff', '#ffedd9'];
const tint = (s: string) => TINTS[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % TINTS.length];

/** Nigeria's 774 local government areas. Pick mode returns the tapped area; pin mode shows jobs. */
export function AreaMap({ value, onPick, pins, onPin, focus }: { value?: Area | null; onPick?: (a: Area) => void; pins?: Pin[]; onPin?: (id: string) => void; focus?: { lat: number; lng: number; zoom: number } | null }) {
  const box = useRef<HTMLDivElement>(null), map = useRef<L.Map>(null), layers = useRef<{ pins: L.LayerGroup; pick: L.LayerGroup; names: L.LayerGroup }>(null);
  const cb = useRef({ onPick, onPin }); cb.current = { onPick, onPin };

  useEffect(() => {
    const m = L.map(box.current!, { zoomSnap: 0.5, zoomAnimation: false, minZoom: 5, maxZoom: 17, maxBounds: [[1, -1], [17, 18]], attributionControl: true }).setView([6.53, 3.4], 10);
    m.attributionControl.setPrefix('').addAttribution('Boundaries: <a href="https://www.geoboundaries.org">geoBoundaries</a>');
    map.current = m;
    layers.current = { names: L.layerGroup().addTo(m), pick: L.layerGroup().addTo(m), pins: L.layerGroup().addTo(m) };
    if (!DEMO) L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(m);
    let gone = false;
    loadAreas().then((list) => {
      if (gone) return;
      L.geoJSON(list as any, { renderer: L.canvas(), interactive: false, style: (f: any) => ({ color: '#ff6a00', weight: 1, opacity: 0.55, fillColor: tint(f.properties.s), fillOpacity: DEMO ? 1 : 0.28 }) } as any).addTo(m);
      const named = list.map((f) => ({ f, ...centre(f) }));
      const names = () => {
        const g = layers.current!.names; g.clearLayers();
        if (!DEMO) return; // street tiles already carry names
        const z = m.getZoom(), b = m.getBounds();
        if (z < 9) {
          const states = new Map<string, { lat: number; lng: number; n: number }>();
          for (const x of named) { const s = states.get(x.f.properties.s) ?? { lat: 0, lng: 0, n: 0 }; s.lat += x.lat; s.lng += x.lng; s.n++; states.set(x.f.properties.s, s); }
          if (z >= 6) for (const [n, s] of states) L.marker([s.lat / s.n, s.lng / s.n], { interactive: false, keyboard: false, icon: L.divIcon({ className: 'map-name big', html: `<span>${shortState(n)}</span>` }) }).addTo(g);
        } else for (const x of named.filter((x) => b.contains([x.lat, x.lng])).slice(0, 40)) L.marker([x.lat, x.lng], { interactive: false, keyboard: false, icon: L.divIcon({ className: 'map-name', html: `<span>${x.f.properties.n}</span>` }) }).addTo(g);
      };
      names(); m.on('moveend', names);
      m.on('click', (e) => {
        const f = cb.current.onPick && areaAt(list, e.latlng.lat, e.latlng.lng);
        if (f) cb.current.onPick!({ area: f.properties.n, state: f.properties.s, lat: +e.latlng.lat.toFixed(5), lng: +e.latlng.lng.toFixed(5) });
      });
    }, () => {});
    const ro = new ResizeObserver(() => m.invalidateSize()); ro.observe(box.current!);
    return () => { gone = true; ro.disconnect(); m.stop(); m.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    const g = layers.current!.pick; g.clearLayers();
    if (!value) return;
    let live = true;
    loadAreas().then((list) => {
      const f = areaAt(list, value.lat, value.lng);
      if (!live || !map.current) return;
      if (f) L.geoJSON(f as any, { interactive: false, style: { color: '#241037', weight: 3, fillColor: '#ff6a00', fillOpacity: 0.45 } }).addTo(g);
      L.marker([value.lat, value.lng], { interactive: false, icon: L.divIcon({ className: 'map-pin on', html: '<b>Here</b>', iconSize: [0, 0] }) }).addTo(g);
      if (!map.current.getBounds().contains([value.lat, value.lng])) map.current.setView([value.lat, value.lng], 11);
    }, () => {});
    return () => { live = false; };
  }, [value?.lat, value?.lng]);

  useEffect(() => {
    const g = layers.current!.pins; g.clearLayers();
    for (const p of pins ?? []) {
      const el = document.createElement('b'); el.textContent = p.label;
      L.marker([p.lat, p.lng], { title: p.label, alt: `Job paying ${p.label}`, zIndexOffset: p.on ? 1000 : 0, icon: L.divIcon({ className: `map-pin${p.on ? ' on' : ''}`, html: el, iconSize: [0, 0] }) }).on('click', () => cb.current.onPin?.(p.id)).addTo(g);
    }
  }, [pins]);

  useEffect(() => { if (focus) map.current?.setView([focus.lat, focus.lng], focus.zoom); }, [focus]);
  return <div ref={box} className="map" />;
}
