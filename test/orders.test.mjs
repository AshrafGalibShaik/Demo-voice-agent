import test from 'node:test'; import assert from 'node:assert/strict';
import { desk, reviewOrder, placeOrder, checkOrder, cancelOrder, raiseRequest } from '../orders.mjs';
const items = [
  { id: 1, name: 'Rice', packs: [{ size: '2 kg', price: 399, inStock: true }, { size: '5 kg', price: 999, inStock: true }] },
  { id: 2, name: 'Pickle', packs: [{ size: '500 g', price: 699, inStock: false }] },
  { id: 3, name: 'Ghee', packs: [{ size: '500 ml', price: 1799, inStock: true }, { size: '1 litre', price: 3499, inStock: true }] },
  { id: 4, name: 'Podi', packs: [{ size: '', price: 199, inStock: true }] },
];
let S = desk();
test.beforeEach(() => { S = desk(); });
const who = { name: 'Test Person', phone: '+91 98765 43210', address: '1 Main Road, Nellore 524001' };
test('totals, sizes said in different ways', () => {
  const r = reviewOrder(S, { items: [{ product_id: 1, size: '2 kilos', quantity: 2 }, { product_id: 3, size: 'half litre', quantity: 1 }, { product_id: 4, size: 'pack', quantity: 1 }], ...who }, items);
  assert.deepEqual(r.problems, []); assert.deepEqual(r.missing, []); assert.equal(r.order.total, 399 * 2 + 1799 + 199); assert.equal(r.order.phone, '9876543210');
});
test('asks for a missing size, refuses out of stock, unknown items and odd quantities', () => {
  assert.match(reviewOrder(S, { items: [{ product_id: 1, quantity: 1 }] }, items).problems[0], /2 kg, 5 kg/);
  assert.match(reviewOrder(S, { items: [{ product_id: 2, quantity: 1 }] }, items).problems[0], /out of stock/);
  for (const q of [0, -3, 1.5, 999]) assert.equal(reviewOrder(S, { items: [{ product_id: 1, size: '2 kg', quantity: q }] }, items).order.lines.length, 0);
  assert.equal(reviewOrder(S, { items: [{ product_id: 99, quantity: 1 }] }, items).problems.length, 1);
});
test('checks phone and PIN code', () => {
  const r = reviewOrder(S, { items: [{ product_id: 1, size: '2 kg', quantity: 1 }], name: 'T', phone: '98765', address: 'Main Road, Nellore' }, items);
  assert.deepEqual(r.missing, ['phone', 'PIN code']);
});
test('only a complete, confirmed order is placed, once, and can be tracked and cancelled', () => {
  assert.equal(placeOrder(S, { customer_said_yes: true }).placed, false);
  reviewOrder(S, { items: [{ product_id: 1, size: '5 kg', quantity: 1 }], ...who }, items);
  assert.equal(placeOrder(S, { customer_said_yes: false }).placed, false);
  const p = placeOrder(S, { customer_said_yes: true }); assert.equal(p.placed, true);
  assert.equal(placeOrder(S, { customer_said_yes: true }).placed, false);
  const order_number = p.order.number;
  assert.equal(checkOrder(S, { order_number }).order.total, 999);
  assert.equal(cancelOrder(S, { order_number, customer_said_yes: false }).cancelled, false);
  assert.equal(cancelOrder(S, { order_number, customer_said_yes: true }).cancelled, true);
  assert.equal(checkOrder(S, { order_number }).order.status, 'Cancelled');
  assert.equal(cancelOrder(S, { order_number: '1043', customer_said_yes: true }).cancelled, false);
  assert.equal(checkOrder(S, { order_number: '9' }).found, false);
});
test('a request needs details and a phone, and keeps one number per order', () => {
  const phone = '9876543210', order_number = '1043';
  assert.equal(raiseRequest(S, { type: 'refund', phone }).raised, false);
  assert.match(raiseRequest(S, { type: 'refund', details: 'Broken jar' }).error, /phone/);
  const a = raiseRequest(S, { type: 'complaint', details: 'Broken jar', phone, order_number });
  const b = raiseRequest(S, { type: 'refund', details: 'Wants a refund', phone, order_number });
  assert.match(a.request.number, /^R\d+$/); assert.equal(a.request.number, b.request.number);
  assert.equal(raiseRequest(desk(), { type: 'refund', details: 'x', phone, order_number }).request.number, a.request.number);
});
test('state survives the trip to the browser and ignores rubbish', () => {
  reviewOrder(S, { items: [{ product_id: 1, size: '5 kg', quantity: 1 }], ...who }, items);
  S = desk(JSON.parse(JSON.stringify(S)));
  assert.equal(placeOrder(S, { customer_said_yes: true }).placed, true);
  for (const bad of [null, 'x', [], { orders: [], nextOrder: 'x', draft: 3 }]) assert.equal(checkOrder(desk(bad), { order_number: '1042' }).found, true);
  assert.equal(checkOrder(S, { order_number: '__proto__' }).found, false);
});
