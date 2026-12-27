import * as webpush from 'web-push';
import { seal, unseal } from './crypto.ts';
import type { Db } from './db.ts';

export interface PushTarget { endpoint: string; p256dh: string; auth: string }
export interface Pusher {
  publicKey(): Promise<string>;
  /** Sends to every phone and returns the addresses that no longer exist. Never throws for one bad phone. */
  send(to: PushTarget[], message: { title: string; body: string; url: string }): Promise<string[]>;
}

/** Phone notifications. The key pair is made on first use and kept, sealed, in the database, so there is nothing to set up. */
export function createPusher(db: Db, secret: string, site: string): Pusher {
  let keys: Promise<{ publicKey: string; privateKey: string }> | undefined;
  const load = () => (keys ??= (async () => {
    const read = async () => (await db.all(`select value from settings where key='push-keys'`))[0]?.value as string | undefined;
    if (!(await read())) await db.run(`insert into settings(key,value) values('push-keys',?) on conflict(key) do nothing`, [await seal(JSON.stringify(webpush.generateVAPIDKeys()), secret)]);
    return JSON.parse(await unseal((await read())!, secret));
  })().catch((e) => { keys = undefined; throw e; }));
  return {
    publicKey: async () => (await load()).publicKey,
    async send(to, message) {
      const vapid = await load(), gone: string[] = [], body = JSON.stringify(message);
      for (let i = 0; i < to.length; i += 50) await Promise.all(to.slice(i, i + 50).map(async (t) => {
        try {
          await webpush.sendNotification({ endpoint: t.endpoint, keys: { p256dh: t.p256dh, auth: t.auth } }, body,
            { vapidDetails: { subject: site, ...vapid }, TTL: 86400, timeout: 8000 });
        } catch (e) {
          const status = (e as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) gone.push(t.endpoint);
          else console.error('push failed', status ?? (e as Error).message);
        }
      }));
      return gone;
    },
  };
}
