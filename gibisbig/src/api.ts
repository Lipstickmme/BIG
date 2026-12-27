import type { Settings } from '../shared/config.ts';

/** True in the browser-only preview build, where the whole server runs inside the page. */
export const DEMO = import.meta.env.MODE === 'demo';

export interface User {
  id: string; phone: string; name: string; ref_code: string; is_admin: boolean;
  alert_area: string | null; alert_lat: number | null; alert_lng: number | null; alert_km: number | null;
  bank_name: string | null; account_name: string | null; account_number: string | null; email: string | null;
  verification: { id_type: string; id_last4: string; status: 'pending' | 'approved' | 'rejected'; note: string | null } | null;
}
export interface Boot { settings: Settings; user: User | null; today: string; demo: boolean; emails: 'off' | 'test' | 'on' }

export async function api<T = any>(op: string, body: unknown = {}): Promise<T> {
  if (DEMO) return (await import('./demo.ts')).demoCall(op, body);
  let r: Response;
  try {
    r = await fetch(`/api/${op}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  } catch { throw new Error('No connection. Check your network and try again.'); }
  const data = await r.json().catch(() => ({ error: 'Something went wrong. Please try again.' }));
  if (!r.ok) throw new Error(data.error);
  return data;
}
