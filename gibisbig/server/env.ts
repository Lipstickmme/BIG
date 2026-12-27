import { cleanPhone, type Ctx } from './app.ts';
import { openLibsql } from './libsql.ts';
import { createPusher } from './push.ts';

/** Safe to show to a visitor: it names the settings that are missing, never their values. */
export class SetupError extends Error {}

let ctx: Promise<Ctx> | undefined;
/** Builds the server context from environment variables. See .env.example. */
export function serverContext(env: Record<string, string | undefined> = process.env): Promise<Ctx> {
  return (ctx ??= (async () => {
    const live = env.NODE_ENV === 'production' || !!env.VERCEL;
    const secret = env.APP_SECRET ?? (live ? '' : 'local-development-only');
    const url = env.TURSO_DATABASE_URL ?? (live ? '' : 'file:data/local.db');
    const missing = live ? [secret.length < 32 && 'APP_SECRET (32 characters or more)', !url && 'TURSO_DATABASE_URL', url && !url.startsWith('file:') && !env.TURSO_AUTH_TOKEN && 'TURSO_AUTH_TOKEN'].filter(Boolean) : [];
    if (missing.length) throw new SetupError(`GIBISBIG is not set up yet. Add these in Vercel, then redeploy: ${missing.join(', ')}.`);
    const db = await openLibsql(url, env.TURSO_AUTH_TOKEN);
    return {
      db, push: createPusher(db, secret, `https://${env.VERCEL_PROJECT_PRODUCTION_URL ?? 'example.com'}`), secret, secure: live,
      adminPhones: (env.ADMIN_PHONES ?? '').split(',').filter(Boolean).map(cleanPhone), adminKey: env.ADMIN_SETUP_KEY ?? '',
    };
  })().catch((e) => { ctx = undefined; throw e; }));
}
