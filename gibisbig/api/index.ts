import { handle } from '../server/app.ts';
import { serverContext } from '../server/env.ts';

export async function POST(req: Request) {
  // vercel.json sends /api/<operation> here as ?op=<operation>.
  const url = new URL(req.url);
  const op = url.searchParams.get('op');
  if (op) url.pathname = `/api/${op}`;
  return handle(new Request(url, req), await serverContext());
}
