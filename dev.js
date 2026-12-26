// Local copy of the site with an in-memory database: npm run dev
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { createApp, respond } from './lib/app.js';
import { sendPush, vapidKeys } from './lib/push.js';
import { memory } from './lib/redis.js';

const handle = respond(createApp({ redis: memory(), sendPush, vapidKeys }));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const port = process.env.PORT || 3000;
createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  if (pathname === '/api') {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const r = await handle(new Request('http://localhost/api', { method: req.method, body: req.method === 'POST' ? Buffer.concat(chunks) : undefined }));
    res.writeHead(r.status, { 'Content-Type': 'application/json' }).end(await r.text());
    return;
  }
  const file = pathname === '/' ? '/index.html' : pathname;
  if (!/^\/[\w.-]+$/.test(file)) return res.writeHead(404).end();
  try { res.writeHead(200, { 'Content-Type': types[extname(file)] || 'text/plain' }).end(await readFile(new URL('./public' + file, import.meta.url))); }
  catch { res.writeHead(404).end(); }
}).listen(port, () => console.log(`http://localhost:${port}`));
