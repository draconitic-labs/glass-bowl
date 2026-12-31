// The register: it keeps a sealed list and the time it arrived, and later the result. It only ever
// sees hashes, a rule and a title.
const CHAIN = '52db9ba70e0cc0f6eaf7803dd07447a1f5477735fd3f661792ba94600c84e971';
const RELAYS = ['https://api.drand.sh', 'https://drand.cloudflare.com', 'https://api2.drand.sh', 'https://api3.drand.sh'];
const CALENDARS = ['https://a.pool.opentimestamps.org', 'https://b.pool.opentimestamps.org', 'https://finney.calendar.eternitywall.com'];
const timeOf = (round) => (1692803367 + (round - 1) * 3) * 1000;
const MOST = 20000, SOON = 120e3, LATE = 3 * 366 * 864e5;

const json = (o, status = 200, more = {}) => new Response(JSON.stringify(o), { status, headers: {
  'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*', 'cache-control': 'no-store', ...more } });
const no = (why, status = 400) => json({ error: why }, status);
const bytes = async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', typeof s === 'string' ? new TextEncoder().encode(s) : s));
const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

// The sealed text has a fixed layout, so nothing else can be stored here.
function read(text) {
  const L = text.split('\n');
  if (L[0] === 'glass-bowl-holders 1') return holders(L);
  if (L[0] !== 'glass-bowl 1' || L.at(-1) !== '') return null;
  const at = L.findIndex((l) => l.startsWith('entries '));
  if (at < 0 || at > 1200) return null;
  const fine = /^(title .{0,120}|round \d{1,12}|tickets (family|each)|waiting (groups|tickets)|slips \d{1,4}|group [A-Z] .{0,80}|list \d{1,6} .{0,80}|stage (all|\d{1,6}|\d{1,3}%[+-]?) (\*|placed|[A-Z]{1,26}))$/;
  if (!L.slice(1, at).every((l) => fine.test(l) && !/https?:|www\./i.test(l))) return null;
  const n = +L[at].slice(8), leaves = L.slice(at + 1, -1);
  if (!(n > 0) || leaves.length !== n) return null;
  for (let i = 0; i < n; i++) if (!/^[0-9a-f]{64}$/.test(leaves[i]) || (i && leaves[i] <= leaves[i - 1])) return null;
  const round = L.filter((l) => l.startsWith('round '));
  return round.length === 1 ? { n, round: +round[0].slice(6), lists: L.slice(1, at).filter((l) => l.startsWith('list ')).length } : null;
}

// Who holds each number of a raffle that is drawn elsewhere: a hash for each number, or a dash.
function holders(L) {
  const round = /^round (\d{1,12})$/.exec(L[2]), m = /^numbers (\d{1,9}) (\d{1,9})$/.exec(L[3]), lines = L.slice(4, -1);
  if (L.at(-1) !== '' || !/^title .{0,120}$/.test(L[1]) || /https?:|www\./i.test(L[1]) || !round || !m || lines.length !== m[2] - m[1] + 1) return null;
  if (!lines.every((l) => l === '-' || /^[0-9a-f]{64}$/.test(l))) return null;
  const sold = lines.filter((l) => l !== '-').length;
  return sold ? { n: sold, all: lines.length, round: +round[1], lists: 0 } : null;
}

async function beacon(round) {
  for (const r of RELAYS) try {
    const a = await fetch(`${r}/${CHAIN}/public/${round}`, { signal: AbortSignal.timeout(6000), cf: { cacheTtl: 0 } });
    if (a.ok) { const { randomness, signature } = await a.json(); if (randomness && signature) return { round, randomness, signature }; }
  } catch {}
  return null;
}

// An .ots file for the sealed text, which any OpenTimestamps program can check without us.
async function stamp(print) {
  const digest = Uint8Array.from(print.match(/../g), (x) => parseInt(x, 16));
  const magic = [0x00, ...new TextEncoder().encode('OpenTimestamps'), 0x00, 0x00, ...new TextEncoder().encode('Proof'), 0x00, 0xbf, 0x89, 0xe2, 0xe8, 0x84, 0xe8, 0x92, 0x94, 0x01, 0x08];
  for (const c of CALENDARS) try {
    const a = await fetch(`${c}/digest`, { method: 'POST', body: digest, signal: AbortSignal.timeout(8000),
      headers: { accept: 'application/vnd.opentimestamps.v1', 'user-agent': 'glass-bowl' } });
    if (a.ok) return new Uint8Array([...magic, ...digest, ...new Uint8Array(await a.arrayBuffer())]);
  } catch {}
  return null;
}

async function allowed(env, req, cost, most) {
  const day = new Date().toISOString().slice(0, 10);
  const who = hex(await bytes(day + (req.headers.get('x-visitor') || req.headers.get('cf-connecting-ip') || ''))).slice(0, 20);
  // Kept for the day it's needed, in its own table, with nothing that ties it to a draw.
  await env.DB.prepare('DELETE FROM calls WHERE day < ?').bind(day).run();
  const r = await env.DB.prepare('INSERT INTO calls VALUES (?1, ?2, ?3) ON CONFLICT DO UPDATE SET n = n + ?3 RETURNING n').bind(day, who, cost).first();
  return r.n <= most;
}

export default {
  async fetch(req, env, ctx) {
    const { pathname } = new URL(req.url), p = pathname.replace(/^\/glass-bowl/, '');
    if (req.method === 'OPTIONS') return new Response(null, { headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET, POST' } });
    let m;
    if (req.method === 'GET' && (m = /^\/api\/round\/(\d{1,12})$/.exec(p))) {
      const wait = timeOf(+m[1]) - Date.now();
      if (wait > 0) return json({ wait }, 425);
      const b = await beacon(+m[1]);
      return b ? json(b, 200, { 'cache-control': 'public, max-age=31536000, immutable' }) : no('The number isn’t out yet.', 503);
    }
    if (req.method === 'GET' && (m = /^\/api\/draw\/(\d{1,9})(?:\/(sealed\.txt|sealed\.txt\.ots))?$/.exec(p))) {
      const d = await env.DB.prepare('SELECT * FROM draws WHERE n = ?').bind(+m[1]).first();
      if (!d) return no('There’s no draw with that number.', 404);
      const file = (body, name) => new Response(body, { headers: { 'content-type': name.endsWith('.ots') ? 'application/octet-stream' : 'text/plain; charset=utf-8',
        'content-disposition': `attachment; filename="${name}"`, 'access-control-allow-origin': '*' } });
      if (m[2] === 'sealed.txt') return file(d.sealed, `draw-${d.n}.txt`);
      if (m[2]) return d.stamp ? file(new Uint8Array(d.stamp), `draw-${d.n}.txt.ots`) : no('No timestamp was made for this one.', 404);
      return json({ number: d.n, at: d.at, print: d.print, sealed: d.sealed, result: d.result, resultAt: d.result_at, stamped: !!d.stamp });
    }
    if (req.method === 'GET' && p === '/api/log') {
      const { results } = await env.DB.prepare('SELECT n, at, print, round, entries, result_at FROM draws ORDER BY n DESC LIMIT 200').all();
      return json(results);
    }
    if (req.method === 'POST' && p === '/api/seal') {
      if (+(req.headers.get('content-length') || 0) > 1.6e6) return no(`The register takes up to ${MOST.toLocaleString('en-US')} entries.`, 413);
      const text = await req.text(), r = read(text);
      if (!r) return no('This isn’t a sealed list.');
      if ((r.all || r.n) > MOST) return no(`The register takes up to ${MOST.toLocaleString('en-US')} entries.`, 413);
      const wait = timeOf(r.round) - Date.now();
      if (wait < SOON) return no('The draw has to be at least two minutes away.');
      if (wait > LATE) return no('The draw has to be within three years.');
      if (!(await allowed(env, req, 1, 60))) return no('That’s a lot of draws for one day. Try again tomorrow.', 429);
      const print = hex(await bytes(text)), key = hex(crypto.getRandomValues(new Uint8Array(20))), at = Date.now();
      const old = await env.DB.prepare('SELECT n FROM draws WHERE print = ?').bind(print).first();
      if (old) return no(`This list is already sealed, as number ${old.n}.`, 409);
      const { n } = await env.DB.prepare('INSERT INTO draws (at, print, round, entries, sealed, key) VALUES (?, ?, ?, ?, ?, ?) RETURNING n')
        .bind(at, print, r.round, r.n, text, hex(await bytes(key))).first();
      ctx.waitUntil(stamp(print).then((s) => s && env.DB.prepare('UPDATE draws SET stamp = ? WHERE n = ?').bind(s, n).run()));
      return json({ number: n, key, at, print });
    }
    if (req.method === 'POST' && (m = /^\/api\/draw\/(\d{1,9})\/result$/.exec(p))) {
      const { key, result } = await req.json().catch(() => ({}));
      const d = await env.DB.prepare('SELECT * FROM draws WHERE n = ?').bind(+m[1]).first();
      if (!d || typeof key !== 'string' || hex(await bytes(key)) !== d.key) return no('That key doesn’t belong to this draw.', 403);
      if (d.result) return d.result === result ? json({ number: d.n, at: d.result_at }) : no('This draw already has its result.', 409);
      const { lists } = read(d.sealed);
      if (!lists) return no('This raffle is drawn somewhere else.');
      const L = typeof result === 'string' && result.length < 1.6e6 ? result.split('\n') : [];
      const shape = L.length === 4 + 3 * lists && L[0] === 'result' && L.at(-1) === '' && /^random [0-9a-f]{64}$/.test(L[1]) && /^signature [0-9a-f]{96}$/.test(L[2])
        && L.slice(3, -1).every((l, i) => [/^cuts \d+( (all|none|[0-9a-f]{64}))*$/, /^offers \d+ \d+$/, /^waiting \d+( [0-9a-f]{64})*$/][i % 3].test(l) && +l.split(' ')[1] === 1 + Math.floor(i / 3));
      if (!shape) return no('This isn’t a result.');
      const b = await beacon(d.round);
      if (!b) return no('The number isn’t out yet.', 503);
      if (L[1] !== `random ${b.randomness}` || L[2] !== `signature ${b.signature}`) return no('That isn’t the number for this draw.');
      const at = Date.now();
      await env.DB.prepare('UPDATE draws SET result = ?, result_at = ? WHERE n = ? AND result IS NULL').bind(result, at, d.n).run();
      return json({ number: d.n, at });
    }
    return p === '/' || p === '' ? Response.redirect('https://draconitic.com/glass-bowl/', 302) : no('Not found.', 404);
  },
};
