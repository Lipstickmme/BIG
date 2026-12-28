import { cleanPhone, type Ctx } from './app.ts';
import { openPostgres } from './postgres.ts';
import { createPusher } from './push.ts';
import { createMailer } from './mail.ts';
import { openChain } from './chain.ts';

/** Safe to show to a visitor: it names the settings that are missing, never their values. */
export class SetupError extends Error {}

/** Kept out of the production bundle: bundlers do not follow a built path. It starts at the project folder, where `npm run dev` runs. */
const localDb = async (): Promise<Ctx['db']> => (await import(/* @vite-ignore */ `file://${process.cwd()}/server/pglite.ts`)).openLocal('data/pg');

let ctx: Promise<Ctx> | undefined;
/** Builds the server context from environment variables. See .env.example. */
export function serverContext(env: Record<string, string | undefined> = process.env): Promise<Ctx> {
  return (ctx ??= (async () => {
    const live = env.NODE_ENV === 'production' || !!env.VERCEL;
    const secret = env.APP_SECRET ?? (live ? '' : 'local-development-only');
    // DATABASE_URL if you add it by hand, POSTGRES_URL if Vercel's Supabase integration adds it for you.
    const url = env.DATABASE_URL || env.POSTGRES_URL || '';
    const missing = live ? [secret.length < 32 && 'APP_SECRET (32 characters or more)', !/^postgres(ql)?:\/\//.test(url) && 'DATABASE_URL (the Supabase connection string)', !env.ADMIN_PHONES && 'ADMIN_PHONES', !env.ADMIN_SETUP_KEY && 'ADMIN_SETUP_KEY'].filter(Boolean) : [];
    if (missing.length) throw new SetupError(`GIBISBIG is not set up yet. Add these in Vercel, then redeploy: ${missing.join(', ')}.`);
    const db = url ? await openPostgres(url) : await localDb();
    const site = `https://${env.VERCEL_PROJECT_PRODUCTION_URL ?? 'example.com'}`;
    return {
      db, push: createPusher(db, secret, site), mail: env.RESEND_API_KEY ? createMailer(env.RESEND_API_KEY.trim(), (env.EMAIL_FROM ?? '').trim(), site) : undefined,
      chain: openChain(env.SOLANA_RPC_URL?.trim() || undefined), secret, secure: live,
      adminPhones: (env.ADMIN_PHONES ?? '').split(',').filter(Boolean).map(cleanPhone), adminKey: env.ADMIN_SETUP_KEY ?? '',
    };
  })().catch((e) => { ctx = undefined; throw e; }));
}
