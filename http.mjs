// Shared checks for the Vercel functions: only this site's own page may call them.
const json = (code, body) => Response.json(body, { status: code, headers: { 'cache-control': 'no-store' } });

export const handler = (work) => async (request) => {
  try {
    const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
    const origin = request.headers.get('origin');
    if (!origin || !URL.canParse(origin) || new URL(origin).host !== host) return json(403, { error: 'origin' });
    if (!/^application\/json/.test(request.headers.get('content-type') ?? '')) return json(415, { error: 'type' });
    const raw = await request.text();
    if (raw.length > 20000) return json(413, { error: 'size' });
    return json(...(await work(raw ? JSON.parse(raw) : {})));
  } catch (err) {
    console.error(err);
    return json(500, { error: 'server' });
  }
};
