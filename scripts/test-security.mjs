import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import worker from '../worker/index.mjs';

// No network: every attack below targets an ephemeral database, never visitors.
function fixture() {
  const sql = new DatabaseSync(':memory:');
  for (const file of readdirSync('drizzle').filter(f => f.endsWith('.sql')).sort()) sql.exec(readFileSync('drizzle/' + file, 'utf8'));
  const prepare = query => {
    let values = [];
    return {
      bind(...args) { values = args; return this; },
      first() { return sql.prepare(query).get(...values); },
      run() { return /^SELECT/.test(query) ? { results: sql.prepare(query).all(...values) } : { meta: { changes: Number(sql.prepare(query).run(...values).changes) } }; },
    };
  };
  const env = { DB: { prepare, async batch(statements) {
    sql.exec('BEGIN');
    try { const result = statements.map(s => s.run()); sql.exec('COMMIT'); return result; }
    catch (e) { sql.exec('ROLLBACK'); throw e; }
  } }, ASSETS: { fetch: () => new Response('<!doctype html><title>Profile</title>', { headers: { 'Content-Type': 'text/html' } }) } };
  return { env, sql };
}
function request(path = '/api/visits', body = '{}', headers = {}, method = 'POST') {
  return new Request('https://rmndt2.freeddns.org' + path, {
    method, headers: { Origin: 'https://rmndt2.freeddns.org', 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.90', 'User-Agent': 'Mozilla/5.0', ...headers },
    ...(['GET', 'HEAD'].includes(method) ? {} : { body }),
  });
}
const cases = [
  ['cross-site request', request('/api/visits', '{}', { Origin: 'https://evil.example' }), 403],
  ['same-site sibling request', request('/api/visits', '{}', { Origin: 'https://evil.freeddns.org', 'Sec-Fetch-Site': 'same-site' }), 403],
  ['origin suffix trick', request('/api/visits', '{}', { Origin: 'https://rmndt2.freeddns.org.evil.example' }), 403],
  ['opaque origin', request('/api/visits', '{}', { Origin: 'null' }), 403],
  ['fake JSON MIME', request('/api/visits', '{}', { 'Content-Type': 'application/json-evil' }), 415],
  ['malformed JSON', request('/api/visits', '{bad'), 400],
  ['unexpected visitor payload', request('/api/visits', '{"admin":true}'), 400],
  ['oversized undeclared visitor body', request('/api/visits', JSON.stringify({ x: 'x'.repeat(2000) })), 400],
  ['SQL injection vote', request('/api/votes', JSON.stringify({ vote: "up'); DROP TABLE profile_votes;--" })), 400],
  ['HTML injection vote', request('/api/votes', JSON.stringify({ vote: '<img src=x onerror=alert(1)>' })), 400],
  ['prototype payload', request('/api/votes', '{"vote":"up","__proto__":{"admin":true}}'), 400],
  ['unsupported method', request('/api/votes', undefined, {}, 'DELETE'), 405],
];
for (const [name, req, expected] of cases) {
  const { env, sql } = fixture();
  const result = await worker.fetch(req, env);
  if (process.argv.includes('--baseline')) console.log(`${name}: ${result.status}, expected ${expected}`);
  else {
    assert.equal(result.status, expected, name);
    assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM profile_visitors').get().n, 0, name + ': no visitor writes');
    assert.equal(sql.prepare('SELECT COUNT(*) AS n FROM profile_votes').get().n, 0, name + ': no vote writes');
  }
  sql.close();
}
if (process.argv.includes('--baseline')) process.exit(0);

const { env, sql } = fixture();
const burst = await Promise.all(Array.from({ length: 35 }, () => worker.fetch(request(), env)));
assert.equal(burst.filter(r => r.status === 200).length, 30);
assert.equal(burst.filter(r => r.status === 429).length, 5);
assert.ok(burst.filter(r => r.status === 429).every(r => Number(r.headers.get('Retry-After')) > 0));
assert.equal((await worker.fetch(request('/api/visits', undefined, {}, 'GET'), env)).status, 200);
assert.equal((await worker.fetch(request('/api/visits', '{}', { 'CF-Connecting-IP': '198.51.100.91' }), env)).status, 200);
assert.equal((await worker.fetch(request('/api/visits', '{}', { 'CF-Connecting-IP': '' }), env)).status, 503);
// Expired buckets recover, are bounded per address, and contain no raw IPs.
sql.exec('UPDATE request_limits SET window_start = 0');
assert.equal((await worker.fetch(request(), env)).status, 200);
assert.ok(sql.prepare('SELECT address_hash FROM request_limits').all().every(r => /^[a-f0-9]{64}$/.test(r.address_hash)));
const asset = await worker.fetch(request('/', undefined, {}, 'GET'), env);
assert.equal(asset.headers.get('X-Frame-Options'), 'DENY');
assert.match(asset.headers.get('Content-Security-Policy'), /frame-ancestors 'none'/);
// Source checks supplement API tests; these are not an actual browser exploit.
const client = readFileSync('dist/profile.js', 'utf8');
assert.doesNotMatch(client, /innerHTML|outerHTML|insertAdjacentHTML|document\.write\(|\beval\(|new Function\(/);
assert.match(readFileSync('dist/_headers', 'utf8'), /X-Frame-Options: DENY/);
const built = (await import('../dist/server/index.js')).default;
for (const path of ['/', '/index.html']) {
  const document = await built.fetch(request(path, undefined, {}, 'GET'), {});
  assert.equal(document.status, 200);
  assert.equal(document.headers.get('X-Frame-Options'), 'DENY');
  assert.match(await document.text(), /Hola, personita/);
  const head = await built.fetch(request(path, undefined, {}, 'HEAD'), {});
  assert.equal(await head.text(), '');
  assert.equal((await built.fetch(request(path), {})).status, 405);
}
sql.close();
console.log('Security: 12 adversarial payloads, zero rejected writes, atomic 30/min throttling, recovery, privacy, static hardening: OK');
