// Demo order desk. Totals use live prices from gosahaja.com, but nothing is sent to their shop.
// Everything lives in memory and is gone when the demo closes, so no customer details are kept.
const orders = new Map([
  ['1042', { number: '1042', lines: [{ name: 'Navara rice', size: '5 kg', quantity: 1 }], status: 'Packed at the farm. It goes to the courier tomorrow.', canCancel: true }],
  ['1043', { number: '1043', lines: [{ name: 'Wild raw honey', size: '700 g', quantity: 1 }], status: 'With the courier. It should arrive in two days.', canCancel: false }],
]);
const drafts = new Map(); // one unfinished order per call
let nextOrder = 1044;
let nextTicket = 301;

const clean = (v, max = 200) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const unit = (s) => clean(s, 40).toLowerCase().replace(/\s+/g, '')
  .replace(/(kilograms?|kilos?|kgs)$/, 'kg').replace(/(grams?|gms?|gr)$/, 'g').replace(/(millilit(re|er)s?|mls)$/, 'ml').replace(/(?<!m)(lit(re|er)s?|lt|l)$/, 'litre')
  .replace(/^1000g$/, '1kg').replace(/^0?\.5kg$|^halfkg$/, '500g').replace(/^1000ml$/, '1litre').replace(/^0?\.5litre$|^halflitre$/, '500ml');

const digits = (v) => {
  const d = String(v ?? '').replace(/\D/g, '');
  return d.length === 12 && d.startsWith('91') ? d.slice(2) : d.length === 11 && d.startsWith('0') ? d.slice(1) : d;
};

const open = (o) => { const { canCancel, ...rest } = o; return rest; };

export function reviewOrder(callId, args, catalogueItems) {
  const problems = [];
  const lines = [];
  for (const want of Array.isArray(args.items) ? args.items.slice(0, 20) : []) {
    const product = catalogueItems.find((i) => i.id === Number(want.product_id));
    if (!product) { problems.push(`No product with id ${Number(want.product_id)}. Use find_products.`); continue; }
    const sizes = product.packs.map((p) => p.size || 'one size').join(', ');
    const pack = product.packs.length === 1 && !want.size ? product.packs[0]
      : product.packs.find((p) => unit(p.size) === unit(want.size)) ?? (product.packs.length === 1 && !product.packs[0].size ? product.packs[0] : null);
    if (!pack) { problems.push(`${product.name} comes in: ${sizes}. Ask which one.`); continue; }
    if (!pack.inStock) { problems.push(`${product.name} ${pack.size} is out of stock. Not added.`); continue; }
    const quantity = Number(want.quantity ?? 1);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 50) { problems.push(`Quantity for ${product.name} must be 1 to 50. Bigger orders go to the team.`); continue; }
    lines.push({ name: product.name, size: pack.size, quantity, price: pack.price, amount: pack.price * quantity });
  }
  const phone = digits(args.phone);
  const draft = { lines, total: lines.reduce((t, l) => t + l.amount, 0), name: clean(args.name, 80), phone, address: clean(args.address, 300) };
  const missing = [];
  if (!lines.length) missing.push('items');
  if (!draft.name) missing.push('name');
  if (!phone) missing.push('phone');
  else if (!/^[6-9]\d{9}$/.test(phone)) { missing.push('phone'); problems.push('The phone number must have 10 digits and start with 6, 7, 8 or 9. Ask again.'); draft.phone = ''; }
  if (!draft.address) missing.push('address');
  else if (!/\b\d{3}\s?\d{3}\b/.test(draft.address)) { missing.push('PIN code'); }
  drafts.set(callId, { draft, ready: !missing.length && !problems.length });
  return { order: draft, missing, problems, next: missing.length || problems.length ? 'Ask for what is missing, one thing at a time.' : 'Read back items, total, phone and address. Ask for a clear yes. Then call place_order.' };
}

export function placeOrder(callId, args) {
  const saved = drafts.get(callId);
  if (!saved?.ready) return { placed: false, error: 'The order is not complete. Call review_order with every detail first.' };
  if (args.customer_said_yes !== true) return { placed: false, error: 'Ask the customer to confirm first.' };
  const number = String(nextOrder++);
  const order = { number, ...saved.draft, status: 'Order received. The team will call to confirm the delivery charge and payment.', canCancel: true };
  orders.set(number, order);
  drafts.delete(callId);
  return { placed: true, order: open(order) };
}

export function checkOrder(args) {
  const o = orders.get(String(args.order_number ?? '').replace(/\D/g, ''));
  return o ? { found: true, order: open(o) } : { found: false, error: 'No order with that number. Ask them to check it once.' };
}

export function cancelOrder(args) {
  const o = orders.get(String(args.order_number ?? '').replace(/\D/g, ''));
  if (!o) return { cancelled: false, error: 'No order with that number.' };
  if (args.customer_said_yes !== true) return { cancelled: false, error: 'Ask the customer to confirm first.' };
  if (o.status === 'Cancelled') return { cancelled: true, order: open(o) };
  if (!o.canCancel) return { cancelled: false, error: 'It is already with the courier. Offer to raise a request for the team.' };
  o.status = 'Cancelled';
  o.canCancel = false;
  return { cancelled: true, order: open(o) };
}

const requests = new Map();
export function raiseRequest(callId, args) {
  if (!clean(args.details)) return { raised: false, error: 'Ask what the problem is.' };
  const phone = digits(args.phone);
  if (!/^[6-9]\d{9}$/.test(phone)) return { raised: false, error: 'Ask for their 10 digit phone number, so the team can call. Then raise it.' };
  const order = String(args.order_number ?? '').replace(/\D/g, '');
  // The same problem in the same call keeps one request number.
  const key = `${callId}/${order}`;
  const number = (order && requests.get(key)) || `R${nextTicket++}`;
  requests.set(key, number);
  return { raised: true, request: { number, type: clean(args.type, 40), order, details: clean(args.details, 300), phone } };
}
