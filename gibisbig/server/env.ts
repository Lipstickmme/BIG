import { cleanPhone, type Ctx } from './app.ts';
import { openLibsql } from './libsql.ts';

let ctx: Promise<Ctx> | undefined;
/** Builds the server context from environment variables. See .env.example. */
export function serverContext(env: Record<string, string | undefined> = process.env): Promise<Ctx> {
  return (ctx ??= (async () => {
    const live = env.NODE_ENV === 'production' || !!env.VERCEL;
    const secret = env.APP_SECRET ?? (live ? '' : 'local-development-only');
    const url = env.TURSO_DATABASE_URL ?? (live ? '' : 'file:data/local.db');
    if (live && (secret.length < 32 || !url)) throw new Error('Set APP_SECRET (32+ characters) and TURSO_DATABASE_URL.');
    return {
      db: await openLibsql(url, env.TURSO_AUTH_TOKEN), secret, secure: live,
      adminPhones: (env.ADMIN_PHONES ?? '').split(',').filter(Boolean).map(cleanPhone), adminKey: env.ADMIN_SETUP_KEY ?? '',
    };
  })().catch((e) => { ctx = undefined; throw e; }));
}
