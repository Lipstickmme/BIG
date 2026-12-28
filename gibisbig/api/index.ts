import { TOO_BUSY, handle, overloaded } from '../server/app.ts';
import { serverContext, SetupError } from '../server/env.ts';

export async function POST(req: Request) {
  // vercel.json sends /api/<operation> here as ?op=<operation>.
  const url = new URL(req.url);
  const op = url.searchParams.get('op');
  if (op) url.pathname = `/api/${op}`;
  try {
    return await handle(new Request(url, req), await serverContext());
  } catch (e) {
    console.error(e);
    const error = e instanceof SetupError ? e.message : overloaded(e) ? TOO_BUSY : 'GIBISBIG cannot reach its database. Check DATABASE_URL in Vercel, including the password in it.';
    return Response.json({ error }, { status: 503 });
  }
}
