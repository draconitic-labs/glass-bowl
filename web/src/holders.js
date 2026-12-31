// Sealing who holds each ticket of a raffle. Only hashes, the numbers, the title and the time are sent.
import qrcode from 'qrcode-generator';
import { hash, newCode, roundAt, timeOf } from './bowl.js';
import { parseHeld, readHeld, runs, sealHeld } from './held.js';
import { $, EMAIL, count, crowded, el, fileName, kinds, save, svg, when } from './view.js';

const API = '/glass-bowl/api', HOME = 'https://draconitic.com/glass-bowl/draw/', MOST = 20000;
const say = (id, text, bad) => { $(id).textContent = text; $(id).classList.toggle('bad', !!bad); };
let S = null, saved = true, winners = [];

function read() {
  const [from, to] = ['from', 'to'].map((id) => ($(id).value === '' ? NaN : Math.floor(+$(id).value)));
  if (!(from >= 0) || !(to >= from)) throw new Error('What are the first and the last number?');
  if (to - from >= MOST) throw new Error(`One list takes up to ${MOST.toLocaleString('en-US')} numbers.`);
  return { from, to, held: readHeld($('names').value, from, to) };
}
const unsoldOf = (from, to, held) => { const out = []; for (let n = from; n <= to; n++) if (!held.has(n)) out.push(n); return out; };
function words() {
  if (!$('names').value.trim() || !$('to').value) return say('in-say', '');
  try {
    const { from, to, held } = read(), none = unsoldOf(from, to, held), list = runs(none);
    // A phone number or an address beside the name would have to be typed too.
    const more = [...held.values()].filter((s) => crowded(s) || (!EMAIL.test(s) && /\d{3}.?\d{4}/.test(s))).length;
    say('in-say', `${count(held.size, 'ticket')} sold. ${none.length ? `Nobody bought ${list.length > 200 ? count(none.length, 'number') : list}.` : 'Every number has a holder.'}${more ? ` ${count(more, 'ticket has', 'tickets have')} more than a name, such as a phone number. Buyers have to type all of it, so leave only the name.` : ''}`, !!more);
  } catch (e) { say('in-say', e.message, true); }
}

async function sealNow() {
  let r;
  try { r = read(); } catch (e) { return say('seal-say', e.message, true); }
  const t = new Date($('at').value).getTime(), title = $('title').value.trim();
  const bad = !r.held.size ? 'Who holds the tickets?' : !title ? 'What is the raffle called?' : /https?:|www\./i.test(title) ? 'Leave web addresses out of the name.' : !t ? 'When is the draw?' : '';
  if (bad) return say('seal-say', bad, true);
  const key = newCode(), text = sealHeld(title, roundAt(t), r.from, r.to, key, r.held);
  $('seal').disabled = true; say('seal-say', 'Sealing…');
  try {
    const a = await fetch(`${API}/seal`, { method: 'POST', body: text }), b = await a.json();
    if (!a.ok) throw new Error(b.error);
    if (b.print !== hash(text)) throw new Error('The register got a different list. Try again.');
    S = { glassBowlHolders: 1, number: b.number, own: b.key, at: b.at, key, sealed: text, held: [...r.held] };
    saved = false; say('seal-say', '');
    done(); scrollTo(0, 0);
  } catch (e) { say('seal-say', e.message || 'The register can’t be reached. Try again.', true); }
  $('seal').disabled = false;
}

const given = () => kinds(S.held.map(([, s]) => s));
const linkOf = (won = []) => `${HOME}?n=${S.number}#${new URLSearchParams([['k', S.key], ...won.map((w) => ['w', w])])}`;
function done() {
  const f = parseHeld(S.sealed), t = timeOf(f.round);
  winners = []; $('named').checked = !S.held.some(([, s]) => EMAIL.test(s));
  $('make').hidden = true; $('done').hidden = $('cert').hidden = false;
  $('done-number').textContent = `List ${S.number}`;
  $('done-title').textContent = f.title;
  $('done-when').textContent = `${count(f.sold, 'ticket')}. The draw is ${when(t)}.`;
  $('open').href = linkOf().replace('https://draconitic.com', '');
  notice(); sheet(f, t);
}
function notice() {
  const f = parseHeld(S.sealed), t = when(timeOf(f.round));
  $('named-label').hidden = !winners.length; $('post-h').textContent = winners.length ? 'To send after the draw' : 'To send before the draw';
  $('notice').value = !winners.length
    ? `${f.title}\n\nThe draw is ${t}. All ${count(f.sold, 'ticket')} sold are on list ${S.number}, which is sealed. Nobody can add a ticket or change a name on it now.\n\nTo see that yours is on the list, open this page and enter its number and the ${given()} you gave. If it isn’t there, tell us before the draw:\n${linkOf()}`
    : `${f.title}: ${winners.length > 1 ? 'the winning tickets are' : 'the winning ticket is'} ${winners.map((w) => ($('named').checked ? `${w.n} (${w.name})` : w.n)).join(', ')}.\n\nWho holds each ticket was sealed on ${when(S.at)}. Check the winners here, or your own ticket:\n${linkOf(winners.map((w) => ($('named').checked ? `${w.n} ${w.name}` : `${w.n}`)))}`;
}

function code(text) {
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(); let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  return svg('svg', { viewBox: `-4 -4 ${n + 8} ${n + 8}`, class: 'gb-qr', role: 'img', 'aria-label': 'The address of the page, as a code to scan', 'shape-rendering': 'crispEdges' }, svg('path', { d }));
}
function sheet(f, t) {
  $('cert-sheet').replaceChildren(
    el('h2', {}, f.title),
    el('p', { className: 'gb-lead' }, `The draw is ${when(t)}.`),
    el('p', {}, `${count(f.sold, 'ticket')} ${f.sold === 1 ? 'was' : 'were'} sold, with numbers from ${f.from} to ${f.to}. A list of who holds each one was sealed ${when(S.at)}. Nobody can add a ticket or change a name on it now, and that includes the people running this raffle.`),
    el('h3', {}, 'Is your ticket on the list?'),
    code(linkOf()),
    el('p', {}, `Scan this, then enter the number of your ticket and the ${given()} you gave. If they aren’t on the list together, tell us before the draw.`),
    el('p', {}, 'After the draw, the same page shows whether the winners named are the ones who held those tickets.'),
    el('p', { className: 'gb-small' }, linkOf()),
    el('p', { className: 'gb-small' }, `List ${S.number} at draconitic.com/glass-bowl. Fingerprint: ${f.print}`));
}

function show(e) {
  e.preventDefault();
  const f = parseHeld(S.sealed), held = new Map(S.held), asked = $('drawn').value.split(/[\s,;]+/).filter(Boolean);
  $('won-names').replaceChildren(); winners = [];
  const bad = !asked.length ? 'Enter a number.' : asked.map((s) => (!/^\d{1,9}$/.test(s) || +s < f.from || +s > f.to ? `${s} isn’t a number from ${f.from} to ${f.to}.` : !held.has(+s) ? `Nobody bought ${+s}.` : '')).find(Boolean);
  if (!bad) winners = asked.map((s) => ({ n: +s, name: held.get(+s) }));
  say('won-say', bad || '', true);
  $('won-names').replaceChildren(...winners.map((w) => el('li', {}, el('b', {}, w.name), el('span', {}, `Ticket ${w.n}`))));
  notice();
}

for (const id of ['from', 'to', 'names']) $(id).addEventListener('input', words);
$('seal').addEventListener('click', sealNow);
$('draw').addEventListener('submit', show);
$('named').addEventListener('change', notice);
$('get-keep').addEventListener('click', () => { save(`${fileName(parseHeld(S.sealed).title)}-KEEP-PRIVATE.json`, JSON.stringify(S, null, 1), 'application/json'); saved = true; });
$('old').addEventListener('change', async (e) => {
  try { const d = JSON.parse(await e.target.files[0].text()); if (d.glassBowlHolders !== 1) throw 0; S = d; saved = true; done(); } catch { say('seal-say', 'This isn’t the private file of a sealed list.', true); }
  e.target.value = '';
});
$('cert-print').addEventListener('click', () => { document.documentElement.classList.add('gb-printing'); print(); document.documentElement.classList.remove('gb-printing'); });
$('copy').addEventListener('click', async () => { await navigator.clipboard.writeText($('notice').value); $('copy').textContent = 'Copied'; setTimeout(() => { $('copy').textContent = 'Copy'; }, 1500); });
const next = new Date(); next.setDate(next.getDate() + ((6 - next.getDay() + 7) % 7 || 7)); next.setHours(20, 0, 0, 0);
$('at').value = new Date(next - next.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
addEventListener('beforeunload', (e) => { if (!saved) e.preventDefault(); });
