// Small local server for the GoSahaja voice demo. No packages to install.
// It keeps the Gemini key on this computer and gives the page a short-lived, single-use token instead.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { spawn } from 'node:child_process';
import { catalogue, search } from './catalogue.mjs';
import { setup } from './agent.mjs';
import { reviewOrder, placeOrder, checkOrder, cancelOrder, raiseRequest } from './orders.mjs';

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
  return { key: pick('KEY'), voice: pick('VOICE') || 'te-in-csagent-5' };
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

async function token({ plain, handle }) {
  const { key, voice } = await settings();
  if (!key) return [428, { error: 'no_key' }];
  const { items } = await catalogue();
  const config = setup({ voice, items, plain: Boolean(plain) });
  // With a handle, Google continues the same conversation after a dropped connection.
  config.sessionResumption = typeof handle === 'string' && handle.length < 4000 ? { handle } : {};
  const r = await fetch('https://generativelanguage.googleapis.com/v1beta/auth_tokens', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      uses: 1,
      expireTime: new Date(Date.now() + 20 * 60000).toISOString(),
      newSessionExpireTime: new Date(Date.now() + 60000).toISOString(),
      bidiGenerateContentSetup: config,
    }),
    signal: AbortSignal.timeout(15000),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || !data.name) {
    const reason = JSON.stringify(data.error ?? {});
    console.error('Google refused the token:', r.status, data.error?.message ?? '');
    const error = /API_KEY_INVALID|API key not valid/i.test(reason) ? 'bad_key' : r.status === 429 ? 'limit' : 'google';
    return [502, { error, detail: data.error?.message ?? '' }];
  }
  return [200, { token: data.name, setup: config }];
}

async function tool({ name, args = {}, call = '' }) {
  const callId = String(call).slice(0, 60);
  if (name === 'find_products') {
    const { items, at, live } = await catalogue();
    const ids = Array.isArray(args.ids) ? args.ids : [];
    const found = search(items, { ids, query: String(args.query ?? '') }).sort((a, b) => b.inStock - a.inStock);
    // So the agent never suggests a replacement that is also sold out.
    const groups = new Set(found.map((i) => i.group));
    const instead = found.length && found.every((i) => !i.inStock)
      ? items.filter((i) => i.inStock && groups.has(i.group)).slice(0, 3).map((i) => ({ id: i.id, name: i.name, packs: i.packs.filter((p) => p.inStock) })) : undefined;
    return {
      live, checkedAt: at, total: found.length, in_stock_instead: instead,
      products: found.slice(0, 8).map(({ aka, link, group, ...p }) => p),
    };
  }
  if (name === 'review_order') return reviewOrder(callId, args, (await catalogue()).items);
  if (name === 'place_order') return placeOrder(callId, args);
  if (name === 'check_order') return checkOrder(args);
  if (name === 'cancel_order') return cancelOrder(args);
  if (name === 'raise_request') return raiseRequest(callId, args);
  return { error: 'Unknown tool' };
}

const server = createServer(async (req, res) => {
  try {
    // Only this computer's own page may use the key.
    if (!HOSTS.has(req.headers.host ?? '')) return send(res, 403, { error: 'host' });
    const { pathname } = new URL(req.url, `http://localhost:${PORT}`);

    if (pathname.startsWith('/api/')) {
      const origin = req.headers.origin;
      if (origin && !HOSTS.has(origin.replace(/^http:\/\//, ''))) return send(res, 403, { error: 'origin' });
      if (req.method === 'GET' && pathname === '/api/status') {
        const { key } = await settings();
        const c = await catalogue().catch(() => null);
        return send(res, 200, { key: Boolean(key), live: c?.live ?? false, checkedAt: c?.at ?? null, products: c?.items.length ?? 0 });
      }
      if (req.method !== 'POST' || !/^application\/json/.test(req.headers['content-type'] ?? '')) return send(res, 405, { error: 'method' });
      if (pathname === '/api/token') return send(res, ...(await token(await body(req))));
      if (pathname === '/api/tool') {
        // Repeated here because the agent tends to drift back to Telugu after a lookup.
        return send(res, 200, { ...(await tool(await body(req))), reply_language: "Same as the customer's last sentence. All English if they spoke English." });
      }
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
