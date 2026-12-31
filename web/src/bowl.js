// The draw itself: no network, no page. The rule here is the one in ../../lean/GlassBowl.lean, and
// ../test compares the two.
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';

export const hash = (s) => bytesToHex(sha256(utf8ToBytes(s)));

// ---- times: drand's quicknet gives one number every three seconds ----
export const GENESIS = 1692803367, PERIOD = 3;
export const roundAt = (ms) => Math.ceil((ms / 1000 - GENESIS) / PERIOD) + 1;
export const timeOf = (round) => (GENESIS + (round - 1) * PERIOD) * 1000;

// ---- codes: 80 random bits, in letters that are hard to mix up ----
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export function newCode() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(b, (x) => ALPHABET[x & 31]).join('');
}
export const cleanCode = (s) => s.toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1').replace(/[^0-9A-Z]/g, '');
export const showCode = (c) => c.replace(/(.{4})(?=.)/g, '$1-');

// ---- one entry ----
const letters = (g) => (g.length ? [...g].sort().join('') : '-');
export const leafOf = (e) => hash(`entry ${e.code} ${e.child} ${e.list} ${letters(e.groups)} ${e.slips || 1}`);
export function ticketOf(print, random, shared, e) {
  let best = null;
  for (let j = 1; j <= (e.slips || 1); j++) {
    const t = hash(`ticket ${print} ${random} ${e.code} ${shared ? 0 : e.child} ${j}`);
    if (best === null || t < best) best = t;
  }
  return best;
}

// ---- what gets sealed ----
// draw: { title, round, tickets: 'family'|'each', waiting: 'groups'|'tickets',
//         groups: [{ letter, name }], lists: [{ name, seats, stages: [{ share, who }] }] }
// share: 'all', '12', '25%', '25%+' (round up) or '25%-' (round down). who: '*', 'placed' or letters.
const oneLine = (s, n) => String(s).replace(/\s+/g, ' ').trim().slice(0, n);
export function seal(draw, entries) {
  const most = entries.reduce((m, e) => Math.max(m, e.slips || 1), 1);
  const out = ['glass-bowl 1', `title ${oneLine(draw.title, 120)}`, `round ${draw.round}`,
    `tickets ${draw.tickets}`, `waiting ${draw.waiting}`];
  if (most > 1) out.push(`slips ${most}`);
  for (const g of draw.groups) out.push(`group ${g.letter} ${oneLine(g.name, 80)}`);
  for (const l of draw.lists) {
    out.push(`list ${l.seats} ${oneLine(l.name, 80)}`);
    for (const s of l.stages) out.push(`stage ${s.share} ${s.who}`);
  }
  out.push(`entries ${entries.length}`, ...entries.map(leafOf).sort());
  return out.join('\n') + '\n';
}

// ---- the rule ----
export function seatsFor(share, left) {
  if (share === 'all') return left;
  const p = /^(\d+)%([+-]?)$/.exec(share);
  if (p) return Math.min(Math.floor((left * p[1] + { '': 50, '+': 99, '-': 0 }[p[2]]) / 100), left);
  return Math.min(+share, left);
}
export const takes = (who, e, inn) =>
  who === '*' || (who === 'placed' ? inn.has(e.code) : [...who].some((g) => e.groups.includes(g)));

const TOP = 'g'; // sorts after every ticket
const bound = (cut) => (cut === 'all' ? TOP : cut === 'none' ? '' : cut + '!');
const below = (ticket, cut) => ticket < bound(cut);

export function run(draw, entries, print, random) {
  const shared = draw.tickets === 'family';
  return place(draw, random, entries.map((e) => ({ ...e, leaf: leafOf(e), ticket: ticketOf(print, random, shared, e), stage: null })));
}
function place(draw, random, all) {
  const inn = new Set();
  const lists = draw.lists.map((l, k) => {
    const mine = all.filter((e) => e.list === k + 1).sort((a, b) => (a.ticket < b.ticket ? -1 : a.ticket > b.ticket ? 1 : a.leaf < b.leaf ? -1 : 1));
    let left = l.seats, wait = mine;
    const cuts = l.stages.map((s, i) => {
      const q = seatsFor(s.share, left);
      const able = wait.filter((e) => takes(s.who, e, inn));
      const last = able.length <= q ? null : q === 0 ? '' : able[q - 1].ticket;
      const won = able.filter((e) => last === null || e.ticket <= last);
      for (const e of won) e.stage = i;
      wait = wait.filter((e) => e.stage === null);
      left = Math.max(0, left - won.length);
      return won.length === able.length ? 'all' : last === '' ? 'none' : last;
    });
    for (const e of mine) if (e.stage !== null) inn.add(e.code);
    return { cuts, mine, wait };
  });
  return {
    random, entries: all,
    lists: lists.map((r, k) => {
      const key = (e) => {
        if (draw.waiting !== 'groups') return 0;
        const i = draw.lists[k].stages.findIndex((s) => takes(s.who, e, inn));
        return i < 0 ? draw.lists[k].stages.length : i;
      };
      const wait = r.wait.map((e) => [key(e), e]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
      return { cuts: r.cuts, offers: r.mine.length - r.wait.length, waiting: wait.map((e) => e.leaf) };
    }),
  };
}

// ---- raffles ----
// The code of an entry is the number on the ticket. There's nothing secret in it, so anyone can work
// out the whole draw.
const numbered = (n) => ({ code: String(n).padStart(16, '0'), child: 1, list: 1, groups: '', slips: 1 });
export function raffle(title, round, prizes, from, to, unsold = new Set()) {
  const entries = [];
  for (let n = from; n <= to; n++) if (!unsold.has(n)) entries.push(numbered(n));
  return { entries, draw: { title, round, tickets: 'each', waiting: 'tickets', groups: [], lists: [{ name: `Tickets ${from} to ${to}`, seats: prizes, stages: [{ share: 'all', who: '*' }] }] } };
}
// The numbers in a sealed raffle, or null if the draw isn't one.
export function numbersOf({ draw, leaves }) {
  const m = draw.lists.length === 1 && !draw.groups.length && /^Tickets (\d{1,9}) to (\d{1,9})$/.exec(draw.lists[0].name);
  if (!m || m[2] - m[1] >= 200000) return null;
  const sealed = new Set(leaves), out = [];
  for (let n = +m[1]; n <= +m[2]; n++) if (sealed.has(leafOf(numbered(n)))) out.push(n);
  return out.length === leaves.length ? out : null;
}
// First prize first, and then everyone else in line.
export function drawNumbers(file, numbers, random) {
  const entries = numbers.map(numbered), result = run(file.draw, entries, file.print, random);
  return { entries, result, order: result.entries.slice().sort((a, b) => (a.ticket < b.ticket ? -1 : 1)).map((e) => +e.code) };
}

// ---- giveaways ----
// The code of an entrant comes from the name and one key for the whole draw. Whoever has the key can
// look up a name, and nobody can put another name on a code once the list is sealed. Phones type a
// curly apostrophe where a list has a straight one, so the two count as the same.
export const tidy = (s) => s.normalize('NFKC').replace(/\p{Cf}/gu, '').replace(/[‘’ʼ]/g, "'").toLowerCase().replace(/\s+/g, ' ').trim().replace(/^@/, '');
export const nameCode = (key, name) => Array.from(sha256(utf8ToBytes(`name ${key} ${tidy(name)}`)).slice(0, 16), (x) => ALPHABET[x & 31]).join('');
// people: [{ name, times }]. Everyone has one place at most, and a slip for each time they entered.
export const giveaway = (title, round, winners, key, people) => ({
  entries: people.map((p) => ({ code: nameCode(key, p.name), child: 1, list: 1, groups: '', slips: p.times })),
  draw: { title, round, tickets: 'each', waiting: 'tickets', groups: [], lists: [{ name: 'Entrants', seats: winners, stages: [{ share: 'all', who: '*' }] }] },
});
export const isGiveaway = (draw) => draw.lists.length === 1 && draw.lists[0].name === 'Entrants' && !draw.groups.length;

// ---- files ----
// The chance of a place for each kind of entry, counted over many draws of the same list. The tickets
// come from the browser and not from SHA-256, because thousands of draws would take too long.
export function chances(draw, entries, times) {
  const shared = draw.tickets === 'family', kinds = new Map();
  const all = entries.map((e, i) => {
    const key = `${e.list} ${letters(e.groups)}`, kind = kinds.get(key) || { list: e.list, groups: letters(e.groups).replace('-', ''), n: 0, won: 0 };
    kinds.set(key, kind); kind.n++;
    return { ...e, leaf: String(i), kind };
  });
  for (let t = 0; t < times; t++) {
    const dealt = new Map();
    const slip = (k) => { let x = dealt.get(k); if (x === undefined) dealt.set(k, x = Math.random() + 1e-12); return x; };
    for (const e of all) {
      e.stage = null; e.ticket = 2;
      for (let j = 1; j <= (e.slips || 1); j++) e.ticket = Math.min(e.ticket, slip(`${e.code} ${shared ? 0 : e.child} ${j}`));
    }
    place(draw, null, all);
    for (const e of all) if (e.stage !== null) e.kind.won++;
  }
  return [...kinds.values()].map((k) => ({ ...k, chance: k.won / k.n / times }))
    .sort((a, b) => a.list - b.list || b.groups.length - a.groups.length || (a.groups < b.groups ? -1 : 1));
}

export function resultText(result, signature) {
  const out = ['result', `random ${result.random}`, `signature ${signature || '-'}`];
  result.lists.forEach((l, k) => out.push(`cuts ${k + 1} ${l.cuts.join(' ')}`, `offers ${k + 1} ${l.offers}`,
    ['waiting', k + 1, ...l.waiting].join(' ')));
  return out.join('\n') + '\n';
}
export function openText(entries) {
  return ['open', ...entries.map((e) => [leafOf(e), `${e.code} ${e.child} ${e.list} ${letters(e.groups)} ${e.slips || 1}`])
    .sort((a, b) => (a[0] < b[0] ? -1 : 1)).map((x) => x[1])].join('\n') + '\n';
}
export function parse(text) {
  const L = text.replace(/\r/g, '').split('\n');
  if (L[0] !== 'glass-bowl 1') throw new Error('This isn’t a Glass Bowl file.');
  const d = { title: '', round: 0, tickets: 'family', waiting: 'groups', slips: 1, groups: [], lists: [] };
  let i = 1, n = 0;
  for (; i < L.length && !n; i++) {
    const [w, a, ...r] = L[i].split(' '), rest = r.join(' ');
    if (w === 'title') d.title = L[i].slice(6);
    else if (w === 'round' || w === 'slips') d[w] = +a;
    else if (w === 'tickets' || w === 'waiting') d[w] = a;
    else if (w === 'group') d.groups.push({ letter: a, name: rest });
    else if (w === 'list') d.lists.push({ seats: +a, name: rest, stages: [] });
    else if (w === 'stage') d.lists.at(-1).stages.push({ share: a, who: rest });
    else if (w === 'entries') n = +a;
    else throw new Error(`Line ${i + 1} can’t be read.`);
  }
  const leaves = L.slice(i, i + n);
  if (leaves.length !== n || !leaves.every((x) => /^[0-9a-f]{64}$/.test(x))) throw new Error('The list of sealed entries is cut short.');
  const sealed = L.slice(0, i + n).join('\n') + '\n';
  let result = null, entries = null;
  for (i += n; i < L.length; i++) {
    const p = L[i].split(' ');
    if (p[0] === 'result') result = { random: '', signature: '', lists: d.lists.map(() => ({ cuts: [], offers: 0, waiting: [] })) };
    else if (p[0] === 'random' || p[0] === 'signature') result[p[0]] = p[1];
    else if (p[0] === 'cuts' || p[0] === 'waiting') result.lists[p[1] - 1][p[0]] = p.slice(2);
    else if (p[0] === 'offers') result.lists[p[1] - 1].offers = +p[2];
    else if (p[0] === 'open') entries = [];
    else if (p.length === 5 && entries) entries.push({ code: p[0], child: +p[1], list: +p[2], groups: p[3] === '-' ? '' : p[3], slips: +p[4] });
    else if (L[i]) throw new Error(`Line ${i + 1} can’t be read.`);
  }
  return { draw: d, leaves, sealed, print: hash(sealed), result, entries };
}

// ---- what one family can do with only its code ----
// The sealed list holds hashes, so every way the entry could have been written is tried.
export function find(file, code) {
  const { draw, leaves } = file, sealed = new Set(leaves), out = [];
  const sets = [''];
  for (const g of draw.groups) for (const s of sets.slice()) sets.push(s + g.letter);
  for (let child = 1; ; child++) {
    const before = out.length;
    for (let list = 1; list <= draw.lists.length; list++) for (const groups of sets) for (let slips = 1; slips <= draw.slips; slips++) {
      const e = { code, child, list, groups, slips };
      const leaf = leafOf(e);
      if (sealed.has(leaf)) out.push({ ...e, leaf });
    }
    if (out.length === before) return out;
  }
}
// A family's own result, from its ticket and the cut-offs. This is `ownAll` in the Lean file.
export function own(file, mine) {
  const inn = new Set(), { draw, result, print } = file;
  const got = mine.map((e) => ({ ...e, ticket: ticketOf(print, result.random, draw.tickets === 'family', e) })).sort((a, b) => a.list - b.list);
  draw.lists.forEach((l, k) => {
    const here = got.filter((e) => e.list === k + 1);
    for (const e of here) {
      const i = l.stages.findIndex((s, i) => takes(s.who, e, inn) && below(e.ticket, result.lists[k].cuts[i]));
      e.stage = i < 0 ? null : i;
      e.place = e.stage === null ? result.lists[k].waiting.indexOf(e.leaf) + 1 : 0;
    }
    if (here.some((e) => e.stage !== null)) inn.add(here[0].code);
  });
  return got;
}
// Everything, for whoever holds the open file. Returns what's wrong, or nothing.
export function check(file) {
  const { draw, leaves, result, entries, print } = file;
  if (!result) return 'There is no result yet.';
  if (!entries) return 'The entries aren’t in this file.';
  if (entries.map(leafOf).sort().join() !== leaves.join()) return 'The entries aren’t the ones that were sealed.';
  if (new Set(leaves).size !== leaves.length) return 'An entry is there twice.';
  const right = run(draw, entries, print, result.random);
  for (let k = 0; k < draw.lists.length; k++) {
    const a = right.lists[k], b = result.lists[k], name = draw.lists[k].name;
    if (a.offers !== b.offers) return `${name} has ${b.offers} offers and the rule gives ${a.offers}.`;
    if (a.waiting.join() !== b.waiting.join()) return `The waiting list for ${name} isn’t in the rule’s order.`;
    if (a.cuts.join() !== b.cuts.join()) return `The cut-offs for ${name} aren’t the ones the rule gives.`;
  }
  return '';
}
