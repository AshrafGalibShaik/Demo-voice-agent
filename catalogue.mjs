// Live product list from gosahaja.com, cleaned up so the agent can say it out loud.
// Prices, sizes and stock always come from the site. Only the spoken names live here.
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const SITE = 'https://gosahaja.com/wp-json/wc/store/v1/products';
const SAVED = new URL('./data/last-products.json', import.meta.url);
const FRESH_MS = 3 * 60 * 1000;

// id: [spoken name, other names people use, group, shape world, one fact from the site]
const NAMES = {
  509: ['Navara rice', 'నవర బియ్యం navarra njavara red rice', 'rice', 'rice', 'A red rice, rested 12 months.'],
  508: ['Kujipataliya rice', 'కుజి పటాలియా kuji patalia white rice', 'rice', 'rice', 'A thin white native rice, rested more than 6 months.'],
  507: ['Mysore Malliga rice', 'మైసూర్ మల్లిగ malliga mallige white rice', 'rice', 'rice', 'A thin white native rice, rested more than 6 months.'],
  4733: ['Navara atukulu (rice flakes)', 'అటుకులు poha flattened rice', 'rice flakes', 'rice', 'Flakes made from Navara rice.'],
  4740: ['Foxtail millet', 'కొర్రలు korralu', 'millets', 'rice', 'Works in place of rice, or in upma, dosa and pongal.'],
  4736: ['Little millet', 'సామలు samalu', 'millets', 'rice', 'Works in place of rice, or in upma, dosa and pongal.'],
  4875: ['Kodo millet', 'అరికెలు arikelu', 'millets', 'rice', ''],
  5026: ['Sprouted pearl millet', 'సజ్జలు sajjalu bajra', 'millets', 'rice', ''],
  4549: ['Sprouted ragi flour', 'రాగి పిండి finger millet ragi pindi', 'flour', 'rice', 'The ragi is soaked and sprouted before grinding.'],
  4788: ['Khapli wheat', 'గోధుమలు kapli emmer godhumalu', 'wheat', 'rice', 'An old wheat variety, also called emmer.'],
  4791: ['Khapli wheat flour', 'గోధుమ పిండి kapli atta godhuma pindi', 'flour', 'rice', 'An old wheat variety, also called emmer.'],
  4794: ['Khapli wheat upma ravva', 'రవ్వ kapli rava', 'wheat', 'rice', 'Made from khapli wheat, for upma.'],
  501: ['A2 desi cow ghee', 'నెయ్యి neyyi bilona', 'ghee', 'ghee', 'Churned from curd by the Bilona method. The site says it uses Gir cow milk.'],
  392: ['Wood pressed groundnut oil', 'వేరుశెనగ నూనె peanut oil palli nune', 'oil', 'ghee', 'Pressed from native groundnuts and filtered once.'],
  394: ['Wood pressed sesame oil', 'నువ్వుల నూనె nuvvula nune gingelly', 'oil', 'ghee', ''],
  3845: ['Premium wood pressed sesame oil', 'నువ్వుల నూనె nuvvula nune gingelly', 'oil', 'ghee', ''],
  483: ['Wood pressed coconut oil', 'కొబ్బరి నూనె kobbari nune', 'oil', 'ghee', 'Pressed from dried coconut.'],
  505: ['Wild raw honey', 'తేనె tene araku', 'honey', 'honey', 'From the Araku Valley.'],
  506: ['Natural jaggery', 'బెల్లం bellam natu', 'jaggery', 'jaggery', 'Made from sugarcane juice. The site says no chemicals are added.'],
  4722: ['Jaggery powder', 'బెల్లం పొడి bellam podi', 'jaggery', 'jaggery', ''],
  3713: ['Dry fruit laddoo', 'లడ్డు laddu', 'laddoo snacks sweets', 'jaggery', 'Hand rolled with dates, dry fruits and cow ghee.'],
  3705: ['Moringa and sesame laddoo', 'మునగాకు నువ్వుల లడ్డు laddu', 'laddoo snacks sweets', 'jaggery', 'Hand rolled with jaggery and cow ghee.'],
  4540: ['Flax seed laddoo with dates and almonds', 'అవిసె గింజల లడ్డు laddu', 'laddoo snacks sweets', 'jaggery', ''],
  497: ['Mango pickle (avakaya)', 'ఆవకాయ మామిడికాయ పచ్చడి mamidikaya', 'pickles', 'leaf', ''],
  499: ['Gongura pickle', 'గోంగూర పచ్చడి', 'pickles', 'leaf', ''],
  495: ['Tomato pickle', 'టమాటా పచ్చడి', 'pickles', 'leaf', ''],
  496: ['Red chilli pickle', 'పండు మిర్చి పచ్చడి mirchi', 'pickles', 'leaf', ''],
  503: ['Lemon pickle', 'నిమ్మకాయ పచ్చడి nimmakaya', 'pickles', 'leaf', ''],
  502: ['Citron pickle (dabbakaya)', 'దబ్బకాయ పచ్చడి', 'pickles', 'leaf', ''],
  500: ['Forest amla pickle', 'ఉసిరికాయ పచ్చడి usirikaya gooseberry', 'pickles', 'leaf', ''],
  4924: ['Chinta tokku', 'చింత తొక్కు tamarind', 'pickles', 'leaf', ''],
  494: ['Turmeric powder', 'పసుపు pasupu', 'powders', 'leaf', ''],
  510: ['Red chilli powder', 'కారం మిర్చి పొడి karam mirchi', 'powders', 'leaf', ''],
  4551: ['Sambar powder', 'సాంబార్ పొడి', 'powders', 'leaf', ''],
  4016: ['Pulihora mix', 'పులిహోర', 'powders', 'leaf', ''],
  4543: ['Moringa powder', 'మునగాకు పొడి munagaku', 'powders', 'leaf', ''],
  4550: ['Dry fruit karam podi', 'కారం పొడి', 'podi', 'leaf', ''],
  4539: ['Sesame karam podi', 'నువ్వుల కారం పొడి nuvvula', 'podi', 'leaf', ''],
  4088: ['Bitter gourd karam podi', 'కాకరకాయ కారం పొడి kakarakaya', 'podi', 'leaf', ''],
  4065: ['Groundnut karam podi', 'పల్లీ కారం పొడి peanut palli', 'podi', 'leaf', ''],
  4062: ['Flax seed karam podi', 'అవిసె గింజల కారం పొడి avise', 'podi', 'leaf', ''],
  3819: ['Curry leaf karam podi', 'కరివేపాకు కారం పొడి karivepaku', 'podi', 'leaf', ''],
  3784: ['Moringa karam podi', 'మునగాకు కారం పొడి munagaku', 'podi', 'leaf', ''],
  4634: ['Toor dal (kandipappu)', 'కందిపప్పు kandi', 'dal pulses', 'leaf', ''],
  3783: ['Moong dal (pesara pappu)', 'పెసరపప్పు', 'dal pulses', 'leaf', 'Split and unpolished.'],
  3795: ['Urad dal', 'మినపప్పు minapappu black gram', 'dal pulses', 'leaf', ''],
  5001: ['Green gram', 'పెసలు pesalu', 'dal pulses', 'leaf', ''],
  4606: ['Groundnuts', 'వేరుశెనగలు పల్లీలు peanuts palli', 'pulses', 'leaf', ''],
  3720: ['White sesame', 'తెల్ల నువ్వులు nuvvulu', 'seeds', 'leaf', ''],
  4541: ['Masala cashews', 'మసాలా జీడిపప్పు kaju jeedipappu', 'snacks', 'leaf', ''],
  4079: ['Premium masala kaju', 'మసాలా జీడిపప్పు cashew jeedipappu', 'snacks', 'leaf', ''],
  4083: ['Ragi karam boondi', 'రాగి కారం బూందీ', 'snacks', 'leaf', ''],
  4068: ['Karam boondi', 'కారం బూందీ', 'snacks', 'leaf', ''],
  3735: ['Mysore Malliga murukulu', 'మురుకులు murukku jantikalu', 'snacks', 'leaf', ''],
  4512: ['Natural hair colour kit (henna and indigo)', 'జుట్టు రంగు hair dye', 'hair care', 'leaf', ''],
  491: ['Henna leaf powder', 'గోరింటాకు పొడి gorintaku', 'hair care', 'leaf', ''],
  490: ['Indigo leaf powder', 'నీలి ఆకు పొడి', 'hair care', 'leaf', ''],
  487: ['Hair oil', 'జుట్టు నూనె', 'hair care', 'leaf', ''],
  485: ['Hair cleanser', 'జుట్టు hair wash', 'hair care', 'leaf', ''],
};

// The site lists two different sizes for this one, so the agent must not guess.
const UNCLEAR_SIZE = new Set([3795]);
// Written in the product's name or description on the site, not in its size field.
const SIZE = { 4512: '2 x 250 g', 3720: '1 kg' };

const text = (s = '') =>
  s.replace(/<[^>]+>/g, ' ').replace(/&#0?38;|&amp;/g, '&').replace(/&#8211;/g, '-').replace(/&[#a-z0-9]+;/gi, ' ')
    .replace(/\s+/g, ' ').trim();

// A product added after this demo was made has no spoken name yet, so health claims are cut from the raw one.
const plainName = (raw) =>
  text(raw).replace(/\((?:[^)]*(?:diabet|cure|immun|medicin|children)[^)]*)\)/gi, '').replace(/\b(?:anti-?diabetic|miracle)\b/gi, '')
    .replace(/[:|,\s]+$/, '').replace(/\s+/g, ' ').trim();

const size = (raw = '') => {
  const v = raw.split(':').pop().replace(/,/g, '').trim();
  const m = v.match(/^([\d.]+)\s*(kg|gr|gm|g|ml|l)$/i);
  if (!m) return v;
  const unit = { kg: 'kg', gr: 'g', gm: 'g', g: 'g', ml: 'ml', l: 'litre' }[m[2].toLowerCase()];
  return `${m[1]} ${unit}`;
};
const rupees = (p) => Number(p.price) / 10 ** p.currency_minor_unit;

export function shape(products, variations) {
  const out = [];
  for (const p of products) {
    const price = rupees(p.prices);
    const raw = text(p.name);
    if (!price || !raw || /no title/i.test(raw)) continue; // unfinished listings on the site
    const [name, aka, group, world, fact] =
      NAMES[p.id] ?? [plainName(raw), '', p.categories.map((c) => text(c.name)).join(' ').toLowerCase(), 'leaf', ''];
    const own = variations.filter((v) => v.parent === p.id);
    const only = own.length === 1 ? p.attributes?.[0]?.terms?.[0]?.name : '';
    let packs = own.map((v) => ({ size: size(v.variation || only), price: rupees(v.prices), inStock: v.is_in_stock }));
    if (!packs.length) {
      const attr = p.attributes?.[0]?.terms?.[0]?.name ?? '';
      const named = raw.match(/(\d+)\s*(kg|gr|g)\b/i)?.[0] ?? '';
      packs = [{ size: UNCLEAR_SIZE.has(p.id) ? '' : SIZE[p.id] ?? size(attr || named), price, inStock: p.is_in_stock }];
    }
    packs.sort((a, b) => a.price - b.price);
    out.push({
      id: p.id, name, aka, group, world, fact, packs,
      inStock: packs.some((k) => k.inStock),
      link: p.permalink,
    });
  }
  return out;
}

let cache = null; // { at, items }
let pending = null;

async function pull() {
  const get = async (q) => {
    const r = await fetch(`${SITE}?per_page=100${q}`, { signal: AbortSignal.timeout(12000) });
    if (!r.ok) throw new Error(`gosahaja.com answered ${r.status}`);
    return r.json();
  };
  const [products, variations] = await Promise.all([get(''), get('&type=variation')]);
  const items = shape(products, variations);
  if (items.length < 5) throw new Error('gosahaja.com returned too few products');
  const fresh = { at: Date.now(), items };
  // Vercel's disk is read-only, so saving is optional.
  await mkdir(new URL('./data/', import.meta.url), { recursive: true }).then(() => writeFile(SAVED, JSON.stringify(fresh))).catch(() => {});
  return fresh;
}

// live: true means the prices were read from the site within the last few minutes.
export async function catalogue() {
  if (cache && Date.now() - cache.at < FRESH_MS) return { ...cache, live: true };
  try {
    pending ??= pull().finally(() => { pending = null; });
    cache = await pending;
    return { ...cache, live: true };
  } catch (err) {
    console.warn('Live prices unavailable:', err.message);
    if (!cache) {
      const saved = await readFile(SAVED, 'utf8').catch(() => readFile(new URL('./saved-products.json', import.meta.url), 'utf8'));
      return { ...JSON.parse(saved), live: false };
    }
    return { ...cache, live: false };
  }
}

const words = (s) => s.toLowerCase().normalize('NFC').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim().split(' ').filter(Boolean);
const same = (a, b) => a === b || a === `${b}s` || b === `${a}s`;
const SKIP = new Set(['the', 'a', 'of', 'and', 'is', 'how', 'much', 'price', 'cost', 'in', 'stock', 'natural', 'do', 'you', 'have', 'for', 'kg', 'ధర', 'ఎంత']);

export function search(items, { ids = [], query = '' } = {}) {
  if (ids.length) {
    const wanted = new Set(ids.map(Number));
    const hit = items.filter((i) => wanted.has(i.id));
    if (hit.length) return hit;
  }
  const q = words(query).filter((w) => !SKIP.has(w));
  if (!q.length) return [];
  const exact = items.filter((i) => { const n = words(i.name); return n.length === q.length && n.every((w) => q.some((x) => same(x, w))); });
  if (exact.length) return exact;
  const scored = items.map((i) => {
    const name = words(i.name), aka = words(i.aka), group = words(i.group);
    let hits = 0, score = 0;
    for (const w of q) {
      const s = name.some((n) => same(n, w)) ? 3 : aka.some((n) => same(n, w)) ? 2 : group.some((n) => same(n, w)) ? 1.5 : 0;
      if (s) hits++;
      score += s;
    }
    return { i, score, hits };
  }).filter((s) => s.score > 0);
  const best = Math.max(0, ...scored.map((s) => s.hits));
  return scored.filter((s) => s.hits === best).sort((a, b) => b.score - a.score).map((s) => s.i);
}
