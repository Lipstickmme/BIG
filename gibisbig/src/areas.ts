import { feature } from 'topojson-client';
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson';

export interface Area { area: string; state: string; lat: number; lng: number }
export type Lga = Feature<Polygon | MultiPolygon, { n: string; s: string }>;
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
