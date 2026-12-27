import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useEffect, useRef } from 'react';
import { DEMO } from './api.ts';
import { areaAt, centre, loadAreas } from './areas.ts';
import type { MapProps } from './AreaMap.tsx';
import { shortState } from './ui.tsx';

const TINTS = ['#ffe3cc', '#fff0bf', '#ffd9e6', '#d3f3ef', '#e4dcff', '#ffedd9'];
const tint = (s: string) => TINTS[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % TINTS.length];

/** Nigeria's 774 local government areas. Pick mode returns the tapped area; pin mode shows jobs. */
export default function LeafletMap({ value, onPick, pins, onPin, focus }: MapProps) {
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
