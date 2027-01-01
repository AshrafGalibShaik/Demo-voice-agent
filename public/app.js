const $ = (id) => document.getElementById(id);
const body = document.body;
const WS = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained';
const PROBLEM = {
  mic: 'Please allow the microphone in your browser, then try again.',
  no_key: 'The Google key isn’t set yet.',
  bad_key: 'Google didn’t accept the key.',
  limit: 'Today’s free calls are used up, or there were too many in a minute. Wait a minute and try again.',
  server: 'The demo isn’t answering. Reload the page and try again.',
  dropped: 'The call dropped. Please try again.',
  google: 'The call couldn’t connect. Please try again.',
};
let call = null;
let desk; // this visitor's demo orders, kept only in this tab

function paint(state) {
  body.dataset.state = state;
  body.dataset.mode = '';
  $('button').textContent = { idle: 'Talk to us', connecting: 'Calling…', live: 'End call' }[state];
}

const fail = (code, message = code) => Object.assign(new Error(message), { code });

async function post(path, data) {
  const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) }).catch(() => { throw fail('server'); });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw fail(out.error || 'server', out.detail);
  return out;
}

async function start() {
  if (desk) desk.draft = null;
  const c = call = { ready: false, sources: new Set(), playAt: 0, jobs: 0, level: 0, fresh: true, said: '' };
  $('notice').hidden = true;
  $('caption').textContent = '';
  paint('connecting');
  try {
    c.out = new AudioContext({ sampleRate: 24000 });
    c.out.resume();
    c.meter = c.out.createAnalyser();
    c.meter.fftSize = 512;
    c.meter.connect(c.out.destination);
    await microphone(c);
    if (c === call) await connect(c, false);
    else tidy(c);
  } catch (err) {
    console.error(err);
    if (c === call) stop(err.code in PROBLEM ? err.code : 'google');
    else tidy(c);
  }
}

async function microphone(c) {
  try {
    c.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
  } catch (err) { throw fail('mic', err.name); }
  c.mic = new AudioContext();
  await c.mic.audioWorklet.addModule('/mic.js');
  const node = new AudioWorkletNode(c.mic, 'mic', { numberOfOutputs: 0 });
  node.port.onmessage = ({ data }) => {
    if (c.ready && !c.ending && !c.rejoining) say(c, { audio: { data: base64(data), mimeType: 'audio/pcm;rate=16000' } });
  };
  c.mic.createMediaStreamSource(c.stream).connect(node);
}

async function connect(c, plain) {
  const resumed = Boolean(c.ready && c.handle);
  const { token, setup } = await post('/api/token', { plain, handle: resumed ? c.handle : undefined });
  if (c !== call) return;
  const ws = c.ws = new WebSocket(`${WS}?access_token=${encodeURIComponent(token)}`);
  ws.onopen = () => ws.send(JSON.stringify({ setup }));
  let chain = Promise.resolve();
  ws.onmessage = ({ data }) => {
    chain = chain.then(async () => {
      const text = typeof data === 'string' ? data : await data.text();
      if (c === call && ws === c.ws) receive(c, JSON.parse(text), resumed);
    }).catch((err) => console.error(err));
  };
  ws.onclose = async ({ code, reason }) => {
    if (c !== call || ws !== c.ws) return;
    console.warn('Call closed:', code, reason);
    // Google answers 1007 to a voice or accent it can't use. Try once more with a standard voice.
    if (!c.ready && code === 1007 && !plain) {
      try { await connect(c, true); } catch (err) { if (c === call) stop(err.code in PROBLEM ? err.code : 'google'); }
      return;
    }
    const spent = /quota|exhaust|rate limit/i.test(reason);
    // The line dropped mid-call: pick up the same conversation.
    if (c.ready && !c.ending && code !== 1000 && !spent && c.handle && (c.retries = (c.retries ?? 0) + 1) <= 3) {
      if (c.rejoining) await new Promise((r) => setTimeout(r, 1500));
      if (c !== call) return;
      silence(c);
      c.rejoining = true;
      try { await connect(c, plain); } catch (err) { if (c === call) stop('dropped'); }
      return;
    }
    stop(code === 1000 ? '' : spent ? 'limit' : c.ready ? 'dropped' : 'google');
  };
}

const say = (c, input) => { if (c.ws?.readyState === 1) c.ws.send(JSON.stringify({ realtimeInput: input })); };

function receive(c, m, resumed) {
  if (m.sessionResumptionUpdate?.resumable && m.sessionResumptionUpdate.newHandle) c.handle = m.sessionResumptionUpdate.newHandle;
  if (m.setupComplete && resumed) {
    c.rejoining = false;
    c.fresh = true;
    say(c, { text: '[The line dropped for a moment and is back. Say sorry for the break in two or three words, then carry on from where you were.]' });
    return;
  }
  if (m.setupComplete) {
    c.ready = true;
    paint('live');
    say(c, { text: '[The call has just connected. Greet them like a friendly person picking up the phone, in one short line: a Telugu namaskaram, that you are from GoSahaja (nenu GoSahaja nundi), and ask them to tell you what they need. Do not say customer care. Mix Telugu and English the way people do. Do not ask which language they want.]' });
    return;
  }
  if (m.toolCall) tools(c, m.toolCall.functionCalls ?? []);
  const s = m.serverContent;
  if (!s) return;
  if (s.interrupted) { silence(c); c.fresh = true; }
  for (const part of s.modelTurn?.parts ?? []) if (part.inlineData?.data) play(c, part.inlineData.data);
  if (s.outputTranscription?.text) {
    if (c.fresh) { c.said = ''; c.fresh = false; }
    c.said += s.outputTranscription.text;
    // If it writes the hang up instruction instead of using the tool, end the call anyway.
    if (/\[?\b(?:hang_up|end_call)\b/.test(c.said)) c.ending = true;
    caption(c.said);
  }
  if (s.turnComplete) c.fresh = true;
}

// Only the sentence being spoken, so the screen stays calm.
function caption(text) {
  text = text.replace(/\[[^\]]*\]?/g, '');
  const parts = text.trim().match(/[^.?!।]+[.?!।]*/g) ?? [text];
  let line = parts.at(-1).trim();
  if (line.length < 18 && parts.length > 1) line = `${parts.at(-2).trim()} ${line}`;
  $('caption').textContent = line;
}

async function tools(c, list) {
  if (list.some((f) => f.name === 'hang_up')) { c.ending = true; return; }
  c.jobs++;
  try {
    const functionResponses = [];
    for (const { id, name, args } of list) {
      let response;
      try {
        const r = await post('/api/tool', { name, args, state: desk });
        if (c !== call) return;
        desk = r.state;
        response = r.result;
        show(name, response);
      } catch (err) {
        console.error(err);
        response = { error: 'The lookup failed. Say sorry and offer the phone number.' };
      }
      functionResponses.push({ id, name, response });
    }
    if (c === call && c.ws?.readyState === 1) c.ws.send(JSON.stringify({ toolResponse: { functionResponses } }));
  } finally { c.jobs--; }
}

// A card appears only when there is an order or a request to check.
function show(name, r) {
  const el = (tag, text, parent, cls) => {
    const e = document.createElement(tag);
    if (text) e.textContent = text;
    if (cls) e.className = cls;
    parent.append(e);
    return e;
  };
  const money = (n) => `₹${n.toLocaleString('en-IN')}`;
  const o = r.order;
  const box = document.createDocumentFragment();
  if (o?.lines?.length) {
    el('h2', name === 'review_order' ? 'Your order' : r.placed ? `Order ${o.number} placed` : o.status === 'Cancelled' ? `Order ${o.number} cancelled` : `Order ${o.number}`, box);
    const ul = el('ul', '', box);
    for (const l of o.lines) {
      const li = el('li', '', ul), left = el('span', l.name, li);
      el('small', [l.size, `x ${l.quantity}`].filter(Boolean).join(' '), left);
      if (l.amount) el('span', money(l.amount), li);
    }
    if (o.total) { const t = el('div', '', box, 'total'); el('span', 'Total', t); el('span', money(o.total), t); }
    if (o.total && name === 'review_order') el('small', 'Delivery is extra', box);
    const who = [o.name, o.phone, o.address].filter(Boolean).join(', ');
    if (who) el('div', who, box, 'who');
    if (o.status && o.status !== 'Cancelled') el('div', o.status, box, 'who');
  } else if (r.raised) {
    el('h2', `Request ${r.request.number}`, box);
    el('div', r.request.details, box);
  } else return;
  $('card').replaceChildren(box);
  $('card').hidden = false;
}

function play(c, data) {
  const bin = atob(data), n = bin.length >> 1;
  if (!n) return;
  const buf = c.out.createBuffer(1, n, 24000), ch = buf.getChannelData(0);
  for (let i = 0; i < n; i++) {
    const v = bin.charCodeAt(i * 2) | (bin.charCodeAt(i * 2 + 1) << 8);
    ch[i] = (v > 32767 ? v - 65536 : v) / 32768;
  }
  const src = c.out.createBufferSource();
  src.buffer = buf;
  src.connect(c.meter);
  c.playAt = Math.max(c.playAt, c.out.currentTime + 0.06);
  src.start(c.playAt);
  c.playAt += buf.duration;
  c.sources.add(src);
  src.onended = () => c.sources.delete(src);
}

function silence(c) {
  for (const s of c.sources) { s.onended = null; s.stop(); }
  c.sources.clear();
  c.playAt = 0;
}

function base64(int16) {
  let s = '';
  for (const b of new Uint8Array(int16.buffer)) s += String.fromCharCode(b);
  return btoa(s);
}

function tidy(c) {
  silence(c);
  c.stream?.getTracks().forEach((t) => t.stop());
  for (const a of [c.out, c.mic]) if (a && a.state !== 'closed') a.close();
  if (c.ws && c.ws.readyState < 2) c.ws.close(1000);
}

function stop(problem = '') {
  const c = call;
  if (!c) return;
  call = null;
  tidy(c);
  $('card').hidden = true;
  $('notice').textContent = PROBLEM[problem] ?? '';
  $('notice').hidden = !problem;
  paint('idle');
}

// Mouth and eyes follow the real voice.
let open = 0;
const samples = new Uint8Array(512);
(function frame() {
  const c = call;
  let target = 0;
  if (c?.ready) {
    const mode = c.sources.size ? 'speaking' : c.jobs || c.rejoining ? 'checking' : 'listening';
    if (body.dataset.mode !== mode) body.dataset.mode = mode;
    if (mode === 'speaking') {
      c.meter.getByteTimeDomainData(samples);
      let peak = 0;
      for (const v of samples) peak = Math.max(peak, Math.abs(v - 128));
      target = Math.min(1, peak / 62);
    } else if (c.ending && !c.hangup) c.hangup = setTimeout(() => { if (c === call) stop(); }, 700);
  }
  open += (target - open) * (target > open ? 0.5 : 0.25);
  const w = 62 - open * 12, low = 452 + 62 * (1 - open * 0.4) + open * 96;
  $('mouth').setAttribute('d', `M${300 - w} 446Q300 ${446 + 44 * (1 - open)} ${300 + w} 446Q300 ${Math.max(low - 24, 446 + 44 * (1 - open))} ${300 - w} 446Z`);
  requestAnimationFrame(frame);
})();

$('button').onclick = () => (call ? stop() : start());
