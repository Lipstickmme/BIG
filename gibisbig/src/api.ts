import type { Settings } from '../shared/config.ts';

/** True in the browser-only preview build, where the whole server runs inside the page. */
export const DEMO = import.meta.env.MODE === 'demo';

export interface User {
  id: string; phone: string; name: string; ref_code: string; is_admin: boolean;
  alert_area: string | null; alert_lat: number | null; alert_lng: number | null; alert_km: number | null;
  bank_name: string | null; account_name: string | null; account_number: string | null; email: string | null;
  verification: { id_type: string; id_last4: string; status: 'pending' | 'approved' | 'rejected'; note: string | null; adult: number } | null;
}
export interface Boot { settings: Settings; user: User | null; today: string; demo: boolean; emails: 'off' | 'test' | 'on' }

export async function api<T = any>(op: string, body: unknown = {}): Promise<T> {
  if (DEMO) return (await import('./demo.ts')).demoCall(op, body);
  let r: Response;
  const text = JSON.stringify(body);
  try {
    r = await fetch(`/api/${op}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: text,
      // Older phones lack this and simply wait. Pictures can take a while to send on a slow network. Anything else should have answered long before this.
      signal: AbortSignal.timeout?.(text.length > 50_000 ? 120_000 : 30_000) });
  } catch (e) {
    if ((e as Error).name === 'TimeoutError') throw new Error('This is taking too long. Check your network and try again.');
    throw new Error('No connection. Check your network and try again.');
  }
  const data = await r.json().catch(() => ({ error: 'Something went wrong. Please try again.' }));
  if (!r.ok) throw new Error(data.error);
  return data;
}
