export interface Spot { lat: number; lng: number }
/** Distance along the ground, in kilometres. */
export function kmBetween(a: Spot, b: Spot) {
  const r = Math.PI / 180, h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
export const ALERT_KM = [5, 10, 25, 50, 100] as const;
