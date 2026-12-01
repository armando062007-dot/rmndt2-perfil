const profileDocument = null; // Replaced with the trusted HTML by build-counter.mjs.

// Do not block the host's rotating inline security challenge. Script execution
// needs a provider-managed nonce before a strict script-src can be enforced.
const securityHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Content-Security-Policy': "object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; script-src-attr 'none'",
};
const responseHeaders = { ...securityHeaders, 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8' };
const cookieName = '__Host-rmndt2-visitor';
const validVisitor = token => /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(token || '');

// A new owner-managed epoch starts a fresh round without a public reset API or
// destructive deletion. The same uniqueness guarantees apply inside each round.
function counterEpoch(env) {
  if (!env.COUNTER_EPOCH) return 'legacy';
  if (!/^[a-zA-Z0-9-]{1,64}$/.test(env.COUNTER_EPOCH)) throw new Error('Invalid counter epoch');
  return env.COUNTER_EPOCH;
}

const scopeKey = (hash, epoch) => epoch === 'legacy' ? hash : `${epoch}:${hash}`;

function visitTotal(db, epoch) {
  return epoch === 'legacy'
    ? db.prepare('SELECT COUNT(*) AS total FROM profile_visitors WHERE length(visitor_hash) = 64')
    : db.prepare('SELECT COUNT(*) AS total FROM profile_visitors WHERE visitor_hash GLOB ?').bind(`${epoch}:*`);
}

function voteTotals(db, epoch) {
  return epoch === 'legacy'
    ? db.prepare("SELECT COALESCE(SUM(choice = 'up'), 0) AS positive, COALESCE(SUM(choice = 'down'), 0) AS negative FROM profile_votes WHERE length(ip_hash) = 64")
    : db.prepare("SELECT COALESCE(SUM(choice = 'up'), 0) AS positive, COALESCE(SUM(choice = 'down'), 0) AS negative FROM profile_votes WHERE ip_hash GLOB ?").bind(`${epoch}:*`);
}

function clientAddress(request) {
  // Cloudflare supplies this header; never trust X-Forwarded-For or a browser ID.
  const ip = (request.headers.get('CF-Connecting-IP') || '').trim();
  if (ip.includes(':')) {
    try {
      const canonical = new URL(`http://[${ip}]/`).hostname.slice(1, -1);
      const mapped = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(canonical);
      if (mapped) {
        const a = parseInt(mapped[1], 16), b = parseInt(mapped[2], 16);
        return `${a >> 8}.${a & 255}.${b >> 8}.${b & 255}`;
      }
      return canonical;
    } catch { return null; }
  }
  const parts = ip.split('.');
  return parts.length === 4 && parts.every(part => /^\d{1,3}$/.test(part) && Number(part) <= 255)
    ? parts.map(Number).join('.') : null;
}

async function voteKey(db, ip) {
  // Persist a random server-only HMAC key, not an IP or a secret in source control.
  await db.prepare('INSERT OR IGNORE INTO vote_security (singleton, secret) VALUES (1, ?)')
    .bind(crypto.randomUUID() + crypto.randomUUID()).run();
  const row = await db.prepare('SELECT secret FROM vote_security WHERE singleton = 1').first();
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(row.secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode('rmndt2-vote:' + ip));
  return Array.from(new Uint8Array(signature), b => b.toString(16).padStart(2, '0')).join('');
}

async function readJsonBody(request) {
  const reader = request.body?.getReader();
  if (!reader) return {}; // Empty visit requests remain backwards-compatible.
  let text = '', size = 0;
  const decoder = new TextDecoder();
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 1024) { await reader.cancel(); throw new Error('Invalid body'); }
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } finally { reader.releaseLock(); }
}

async function limitWrites(request, env) {
  const ip = clientAddress(request);
  if (!ip || !env.DB) return new Response(null, { status: 503, headers: responseHeaders });
  // One atomic persistent bucket per HMAC address; no raw IPs or memory-only
  // counters that could be bypassed by switching Worker instances.
  const key = await voteKey(env.DB, ip);
  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare('DELETE FROM request_limits WHERE address_hash IN (SELECT address_hash FROM request_limits WHERE window_start < ? LIMIT 16)').bind(now - 86400).run();
  const row = await env.DB.prepare(`INSERT INTO request_limits (address_hash, window_start, hits) VALUES (?, ?, 1)
    ON CONFLICT(address_hash) DO UPDATE SET
      hits = CASE WHEN window_start <= ? THEN 1 ELSE MIN(hits + 1, 31) END,
      window_start = CASE WHEN window_start <= ? THEN excluded.window_start ELSE window_start END
    RETURNING hits, window_start`).bind(key, now, now - 60, now - 60).first();
  if (row.hits > 30) return Response.json({ error: 'Demasiadas solicitudes. Espera un momento.' }, {
    status: 429, headers: { ...responseHeaders, 'Retry-After': String(Math.max(1, row.window_start + 60 - now)) },
  });
  return null;
}

async function handleVotes(request, env, data) {
  try {
    if (!env.DB) throw new Error('Unavailable');
    const epoch = counterEpoch(env);
    const ip = clientAddress(request);
    const key = ip ? scopeKey(await voteKey(env.DB, ip), epoch) : null;
    let added = null;
    if (request.method === 'POST') {
      if (!key) return Response.json({ error: 'No se pudo comprobar tu conexión. Inténtalo más tarde.' }, { status: 503, headers: responseHeaders });
      const result = await env.DB.prepare('INSERT OR IGNORE INTO profile_votes (ip_hash, choice) VALUES (?, ?)').bind(key, data.vote).run();
      added = result.meta.changes === 1;
    }
    const results = await env.DB.batch([
      voteTotals(env.DB, epoch),
      env.DB.prepare('SELECT choice FROM profile_votes WHERE ip_hash = ?').bind(key || ''),
    ]);
    const totals = results[0].results[0];
    return Response.json({ positive: Number(totals.positive), negative: Number(totals.negative), mine: results[1].results[0]?.choice || null, canVote: Boolean(key), ...(added === null ? {} : { added }) }, {
      status: added === false ? 409 : 200, headers: responseHeaders,
    });
  } catch {
    return Response.json({ error: 'Votaciones temporalmente no disponibles' }, { status: 503, headers: responseHeaders });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (profileDocument !== null && ['/', '/index.html'].includes(url.pathname)) {
      if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405, headers: { ...securityHeaders, Allow: 'GET, HEAD' } });
      return new Response(request.method === 'HEAD' ? null : profileDocument, {
        headers: { ...securityHeaders, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' },
      });
    }
    if (!['/api/visits', '/api/votes'].includes(url.pathname)) {
      const asset = await env.ASSETS.fetch(request);
      const type = url.pathname === '/nuruxion-holiday-icons.woff2' ? 'font/woff2' : url.pathname === '/nuruxion-holiday-icons.ttf' ? 'font/ttf' : null;
      const headers = new Headers(asset.headers);
      if (type && asset.ok) headers.set('Content-Type', type);
      for (const [name, value] of Object.entries(securityHeaders)) headers.set(name, value);
      return new Response(asset.body, { status: asset.status, statusText: asset.statusText, headers });
    }
    if (!['GET', 'POST'].includes(request.method)) {
      return new Response(null, { status: 405, headers: { ...responseHeaders, Allow: 'GET, POST' } });
    }
    let data;
    if (request.method === 'POST') {
      if (Number(request.headers.get('Content-Length') || 0) > 1024) {
        return new Response(null, { status: 413, headers: responseHeaders });
      }
      const origin = request.headers.get('Origin');
      const allowed = new Set([url.origin, 'https://rmndt2.freeddns.org', 'https://nuruxion-perfil.armandoggz09a.chatgpt.site']);
      if ((origin && !allowed.has(origin)) || request.headers.get('Sec-Fetch-Site') === 'cross-site') {
        return new Response('{"error":"Solicitud no permitida"}', { status: 403, headers: responseHeaders });
      }
      if (request.headers.get('Content-Type')?.split(';', 1)[0].trim().toLowerCase() !== 'application/json') {
        return new Response(null, { status: 415, headers: responseHeaders });
      }
      try { data = await readJsonBody(request); }
      catch { return Response.json({ error: 'Solicitud inválida' }, { status: 400, headers: responseHeaders }); }
      const isObject = data && typeof data === 'object' && !Array.isArray(data);
      if (!isObject || (url.pathname === '/api/visits'
        ? Object.keys(data).length !== 0
        : Object.keys(data).length !== 1 || !Object.hasOwn(data, 'vote') || !['up', 'down'].includes(data.vote))) {
        return Response.json({ error: 'Solicitud inválida' }, { status: 400, headers: responseHeaders });
      }
      try {
        const limited = await limitWrites(request, env);
        if (limited) return limited;
      } catch { return new Response(null, { status: 503, headers: responseHeaders }); }
    }
    if (url.pathname === '/api/votes') return handleVotes(request, env, data);
    try {
      if (!env.DB) throw new Error('Missing DB');
      const epoch = counterEpoch(env);
      const headers = new Headers(responseHeaders);
      if (request.method === 'POST' && !/bot|crawler|spider|headless/i.test(request.headers.get('User-Agent') || '')) {
        const cookie = request.headers.get('Cookie') || '';
        const saved = cookie.split(';').map(part => part.trim()).find(part => part.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
        const client = request.headers.get('X-Visitor-Id');
        // Prefer the server cookie: changing browser storage alone must not add a visit.
        const token = (validVisitor(saved) ? saved : validVisitor(client) ? client : crypto.randomUUID()).toLowerCase();
        headers.set('Set-Cookie', `${cookieName}=${token}; Path=/; Max-Age=31536000; Secure; HttpOnly; SameSite=Lax`);
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
        const key = scopeKey(Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join(''), epoch);
        const results = await env.DB.batch([
          env.DB.prepare('INSERT OR IGNORE INTO profile_visitors (visitor_hash) VALUES (?)').bind(key),
          visitTotal(env.DB, epoch),
        ]);
        // This anonymous ID grants no access and is returned only to its own caller.
        return Response.json({ total: Number(results[1].results[0].total), visitorId: token }, { headers });
      }
      const row = await visitTotal(env.DB, epoch).first();
      return Response.json({ total: Number(row.total) }, { headers });
    } catch {
      return Response.json({ error: 'Contador temporalmente no disponible' }, { status: 503, headers: responseHeaders });
    }
  },
};
