// The two things the page asks for, shared by the laptop version (server.mjs) and Vercel (api/).
import { catalogue, search } from './catalogue.mjs';
import { setup } from './agent.mjs';
import { desk, reviewOrder, placeOrder, checkOrder, cancelOrder, raiseRequest } from './orders.mjs';

// The Gemini key stays on the server. The page gets a short-lived, single-use token instead.
export async function token({ key, voice }, { plain, handle } = {}) {
  if (!key) return [428, { error: 'no_key' }];
  const { items } = await catalogue();
  const config = setup({ voice: voice || 'te-in-csagent-5', items, plain: Boolean(plain) });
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

async function run(name, args, state) {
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
  if (name === 'review_order') return reviewOrder(state, args, (await catalogue()).items);
  if (name === 'place_order') return placeOrder(state, args);
  if (name === 'check_order') return checkOrder(state, args);
  if (name === 'cancel_order') return cancelOrder(state, args);
  if (name === 'raise_request') return raiseRequest(state, args);
  return { error: 'Unknown tool' };
}

export async function tool({ name, args, state } = {}) {
  const d = desk(state);
  const result = await run(name, args && typeof args === 'object' ? args : {}, d);
  // The language reminder is repeated here because the agent tends to drift back to Telugu after a lookup.
  return { result: { ...result, reply_language: "Same as the customer's last sentence. All English if they spoke English." }, state: d };
}
