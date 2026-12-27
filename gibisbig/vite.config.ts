import react from '@vitejs/plugin-react';
import { mkdirSync } from 'node:fs';
import { defineConfig, loadEnv, type Plugin } from 'vite';

/** Runs the same API as production inside the dev server, on a local database file. */
const localApi = (env: Record<string, string>): Plugin => ({
  name: 'local-api',
  configureServer(server) {
    server.middlewares.use('/api', async (req, res) => {
      mkdirSync('data', { recursive: true });
      const [{ handle }, { serverContext }] = await Promise.all([import('./server/app.ts'), import('./server/env.ts')]);
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      const headers = new Headers(Object.entries(req.headers).filter((e): e is [string, string] => typeof e[1] === 'string'));
      const out = await handle(new Request(`http://${req.headers.host}/api${req.url}`, { method: req.method, headers, body: chunks.length ? Buffer.concat(chunks) : undefined }), await serverContext(env));
      res.statusCode = out.status;
      out.headers.forEach((v, k) => res.setHeader(k, v));
      res.end(await out.text());
    });
  },
});

export default defineConfig(({ mode }) => ({
  base: mode === 'demo' ? './' : '/',
  plugins: [react(), localApi({ ...loadEnv(mode, process.cwd(), ''), NODE_ENV: 'development' })],
  build: { chunkSizeWarningLimit: 1600 },
}));
