import { api, DEMO } from './api.ts';

/** Phone notifications need a real server and a browser that supports them. On iPhone that means the Home Screen app. */
export const canPush = () => !DEMO && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
export const iphoneTab = () => /iPhone|iPad/.test(navigator.userAgent) && !matchMedia('(display-mode: standalone)').matches;

/** Asks permission and links this phone to the signed-in worker. Returns false when the person says no. */
export async function turnOnPush(): Promise<boolean> {
  if (!canPush() || (await Notification.requestPermission()) !== 'granted') return false;
  await navigator.serviceWorker.register('/sw.js');
  const reg = await navigator.serviceWorker.ready, { key } = await api<{ key: string }>('pushKey');
  const raw = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const old = await reg.pushManager.getSubscription();
  const sub = old ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw }));
  const { endpoint, keys } = sub.toJSON();
  await api('savePhone', { endpoint, p256dh: keys?.p256dh, auth: keys?.auth });
  return true;
}
/** Stops this phone's alerts, so the next person to use it does not get them. */
export async function turnOffPush() {
  if (!canPush()) return;
  const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
  if (sub) { await api('forgetPhone', { endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe(); }
}
