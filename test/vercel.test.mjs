import test from 'node:test'; import assert from 'node:assert/strict';
import { POST as tool } from '../api/tool.mjs'; import { POST as token } from '../api/token.mjs';
const ask = (fn, body, origin = 'https://demo.example') => fn(new Request('https://demo.example/api/x', { method: 'POST', headers: { host: 'demo.example', 'content-type': 'application/json', ...(origin && { origin }) }, body: JSON.stringify(body) }));
test('an order carries across separate requests', async () => {
  let r = await (await ask(tool, { name: 'review_order', args: { items: [{ product_id: 505, size: '250 g', quantity: 2 }], name: 'Test', phone: '9876543210', address: 'Main Road, Nellore 524001' } })).json();
  assert.deepEqual(r.result.missing, []);
  r = await (await ask(tool, { name: 'place_order', args: { customer_said_yes: true }, state: r.state })).json();
  assert.equal(r.result.placed, true);
  r = await (await ask(tool, { name: 'check_order', args: { order_number: r.result.order.number }, state: r.state })).json();
  assert.equal(r.result.found, true);
});
test('other sites and missing keys are refused', async () => {
  assert.equal((await ask(token, {}, 'https://evil.example')).status, 403);
  assert.equal((await ask(token, {}, '')).status, 403);
  delete process.env.GEMINI_API_KEY;
  delete process.env.KEY;
  assert.equal((await (await ask(token, {})).json()).error, 'no_key');
});
