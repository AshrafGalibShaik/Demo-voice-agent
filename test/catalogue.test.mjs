import test from 'node:test'; import assert from 'node:assert/strict';
import { catalogue, search } from '../catalogue.mjs'; import { setup } from '../agent.mjs';
const c = await catalogue(); const n = (o) => search(c.items, o).map((i) => i.name);
test('live list, every price real, no claims in names', () => {
  assert.equal(c.live, true); assert.ok(c.items.length > 50);
  for (const i of c.items) { assert.ok(i.packs.every((p) => p.price > 0), i.name); assert.doesNotMatch(i.name + i.fact, /diabet|miracle|immun|cure|medicin/i); }
});
test('searches customers will make', () => {
  assert.deepEqual(n({ query: 'Navara rice' }), ['Navara rice']);
  assert.ok(n({ query: 'rice' }).slice(0, 3).every((x) => /rice/.test(x)));
  assert.equal(n({ query: 'pickles' }).length, 8);
  assert.match(n({ query: 'mango pickle' })[0], /Mango/);
  assert.match(n({ query: 'తేనె' })[0], /honey/);
  assert.match(n({ query: 'నెయ్యి ధర ఎంత' })[0], /ghee/);
  assert.match(n({ query: 'ghee' })[0], /ghee/);
  assert.deepEqual(n({ ids: [505] }), ['Wild raw honey']);
  assert.deepEqual(n({ query: 'laptop' }), []);
});
test('setup falls back to a standard voice', () => {
  const s = (plain) => setup({ plain, voice: 'te-in-csagent-5', items: c.items }).generationConfig.speechConfig;
  assert.equal(s(false).languageCode, 'te-IN'); assert.equal(s(true).languageCode, undefined); assert.equal(s(true).voiceConfig.prebuiltVoiceConfig.voiceName, 'Sulafat');
});
