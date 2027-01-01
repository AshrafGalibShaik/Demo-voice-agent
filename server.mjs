// Small local server for the GoSahaja voice demo. No packages to install.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { spawn } from 'node:child_process';
import { catalogue } from './catalogue.mjs';
import { token, tool } from './core.mjs';

const PORT = Number(process.env.PORT) || 4620;
const HOSTS = new Set([`localhost:${PORT}`, `127.0.0.1:${PORT}`]);
const PUBLIC = new URL('./public/', import.meta.url);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
};

// key.txt is read on every call, so pasting the key does not need a restart.
async function settings() {
  let file = '';
  try { file = await readFile(new URL('./key.txt', import.meta.url), 'utf8'); } catch { /* not created yet */ }
  const pick = (name) => file.match(new RegExp(`^[ \\t]*${name}[ \\t]*=[ \\t]*(\\S+)`, 'm'))?.[1] ?? '';
  return { key: pick('KEY'), voice: pick('VOICE') };
}

const send = (res, code, body) => {
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
};

async function body(req) {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 20000) throw new Error('Request too large');
  }
  return raw ? JSON.parse(raw) : {};
}

const server = createServer(async (req, res) => {
  try {
    // Only this computer's own page may use the key.
    if (!HOSTS.has(req.headers.host ?? '')) return send(res, 403, { error: 'host' });
    const { pathname } = new URL(req.url, `http://localhost:${PORT}`);

    if (pathname.startsWith('/api/')) {
      const origin = req.headers.origin;
      if (origin && !HOSTS.has(origin.replace(/^http:\/\//, ''))) return send(res, 403, { error: 'origin' });
      if (req.method !== 'POST' || !/^application\/json/.test(req.headers['content-type'] ?? '')) return send(res, 405, { error: 'method' });
      if (pathname === '/api/token') return send(res, ...(await token(await settings(), await body(req))));
      if (pathname === '/api/tool') return send(res, 200, await tool(await body(req)));
      return send(res, 404, { error: 'not_found' });
    }

    const file = pathname === '/' ? 'index.html' : pathname.slice(1);
    if (!/^(?:[\w-]+\/)?[\w-]+\.(?:html|js|css|svg|woff2)$/.test(file)) { res.writeHead(404); return res.end(); }
    const data = await readFile(new URL(file, PUBLIC)).catch(() => null);
    if (!data) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': TYPES[extname(file)], 'cache-control': 'no-cache' });
    res.end(data);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) send(res, 500, { error: 'server' });
  }
});

server.on('error', (err) => {
  console.error(err.code === 'EADDRINUSE' ? `The demo is already running. Open http://localhost:${PORT}` : err);
  process.exit(1);
});
server.listen(PORT, '127.0.0.1', () => {
  console.log(`GoSahaja voice demo: http://localhost:${PORT}\nKeep this window open. Close it to stop the demo.`);
  if (process.argv.includes('--open')) spawn('cmd', ['/c', 'start', '', `http://localhost:${PORT}`], { stdio: 'ignore' }).on('error', () => {});
  catalogue().then((c) => console.log(`${c.items.length} products read from ${c.live ? 'gosahaja.com' : 'the saved copy'}.`), (e) => console.error(e.message));
});
