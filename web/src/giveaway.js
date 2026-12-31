// Picking winners from a list of names. Only hashes, the title and the time are sent.
import { giveaway, hash, leafOf, newCode, openText, parse, resultText, roundAt, run, seal, tidy, timeOf } from './bowl.js';
import { genuine } from './beacon.js';
import { clock } from './names.js';
import { $, away, count, el, fileName, save, when } from './view.js';

const API = '/glass-bowl/api', HOME = 'https://draconitic.com/glass-bowl/draw/', MOST = 20000;
const EMAIL = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/, HAS = /[^\s@]@[^\s@]+\.[^\s@]/;
const say = (id, text, bad) => { $(id).textContent = text; $(id).classList.toggle('bad', !!bad); };
let S = null, ticking, order = [], saved = true;

function read() {
  const by = new Map();
  let lines = 0;
  for (const raw of $('names').value.split(/\r?\n/)) {
    const name = raw.replace(/\s+/g, ' ').trim(), id = tidy(name);
    if (!id) continue;
    lines++;
    const p = by.get(id);
    if (!p) by.set(id, { name, times: 1 }); else if ($('twice').value === 'each') p.times = Math.min(999, p.times + 1);
  }
  return { people: [...by.values()], lines };
}
function words() {
  const { people, lines } = read();
  const more = people.filter((p) => HAS.test(tidy(p.name)) && !EMAIL.test(tidy(p.name))).length;
  say('in-say', !lines ? '' : `${count(people.length, 'entrant')}.${people.length < lines ? ` ${count(lines - people.length, 'line')} had a name that was already there.` : ''}${more ? ` ${count(more, 'line has', 'lines have')} more than an email address. People look themselves up by the whole line, so leave only the address.` : ''}`, !!more);
}
const setTime = () => { $('at-label').hidden = $('soon').value !== 'at'; };

async function sealNow() {
  const { people } = read(), winners = Math.floor(+$('winners').value), title = $('title').value.trim(), soon = $('soon').value;
  const t = soon === 'at' ? new Date($('at').value).getTime() : Date.now() + soon * 60e3;
  const bad = people.length < 2 ? 'Paste two names or more.' : people.length > MOST ? `One draw takes up to ${MOST.toLocaleString('en-US')} entrants.`
    : !(winners >= 1) || winners >= people.length ? 'How many winners are there?' : !title ? 'What is the giveaway called?'
      : /https?:|www\./i.test(title) ? 'Leave web addresses out of the name.' : !t ? 'When is the draw?' : '';
  if (bad) return say('seal-say', bad, true);
  const key = newCode(), { draw, entries } = giveaway(title, roundAt(t), winners, key, people), text = seal(draw, entries);
  $('seal').disabled = true; say('seal-say', 'Sealing…');
  try {
    const a = await fetch(`${API}/seal`, { method: 'POST', body: text }), b = await a.json();
    if (!a.ok) throw new Error(b.error);
    if (b.print !== hash(text)) throw new Error('The register got a different list. Try again.');
    S = { glassBowlGiveaway: 1, number: b.number, own: b.key, at: b.at, key, sealed: text, people, result: '' };
    saved = false; say('seal-say', '');
    sealed(); scrollTo(0, 0);
  } catch (e) { say('seal-say', e.message || 'The register can’t be reached. Try again.', true); }
  $('seal').disabled = false;
}

const linkOf = (won = []) => `${HOME}?n=${S.number}#${new URLSearchParams([['k', S.key], ...won.map((w) => ['w', w])])}`;
// What people have to type to find themselves.
const mails = () => S.people.filter((p) => EMAIL.test(p.name)).length;
const typed = (name, mail, either) => (!mails() ? name : mails() === S.people.length ? mail : either);
const entriesOf = () => giveaway('', 0, 1, S.key, S.people).entries;
function sealed() {
  const { draw } = parse(S.sealed), t = timeOf(draw.round);
  $('make').hidden = true; $('done').hidden = false;
  $('done-number').textContent = `Draw ${S.number}`;
  $('done-title').textContent = draw.title;
  $('done-when').textContent = when(t);
  if (S.result) return finished();
  $('post-h').textContent = mails() ? 'Send this to everyone who entered' : 'Post this now';
  $('notice').value = `${draw.title}: ${count(draw.lists[0].seats, 'winner')} from ${count(S.people.length, 'entrant')}, drawn ${when(t)}.\n\nThe list is closed. Type ${typed('your name', 'the email address you entered with', 'the name or email address you entered with')} here to see that you’re in, and come back for the result:\n${linkOf()}`;
  clearInterval(ticking);
  ticking = setInterval(() => { const ms = t - Date.now(); $('clock').textContent = clock(ms); if (ms < -1500) { clearInterval(ticking); drawNow(); } }, 250);
}

async function drawNow() {
  const f = parse(S.sealed);
  $('retry').hidden = true; say('draw-say', '');
  try {
    let b = null;
    for (let i = 0; i < 15 && !b; i++) {
      const a = await fetch(`${API}/round/${f.draw.round}`).catch(() => null);
      if (a?.ok) b = await a.json(); else await new Promise((r) => setTimeout(r, 2000));
    }
    if (!b) throw new Error('The number is out, but it couldn’t be fetched.');
    if (!genuine(f.draw.round, b.randomness, b.signature)) throw new Error('This number isn’t signed by the beacon, so it wasn’t used.');
    const text = resultText(run(f.draw, entriesOf(), f.print, b.randomness), b.signature);
    const c = await fetch(`${API}/draw/${S.number}/result`, { method: 'POST', body: JSON.stringify({ key: S.own, result: text }) }), d = await c.json();
    if (!c.ok) throw new Error(d.error);
    S.result = text;
    finished();
  } catch (e) { say('draw-say', e.message || 'The register can’t be reached.', true); $('retry').hidden = false; }
}

function finished() {
  const f = parse(S.sealed + S.result), r = run(f.draw, entriesOf(), f.print, f.result.random), who = new Map(entriesOf().map((e, i) => [leafOf(e), S.people[i]])), seats = f.draw.lists[0].seats;
  order = r.entries.slice().sort((a, b) => (a.ticket < b.ticket ? -1 : 1)).map((e) => ({ ...who.get(e.leaf), code: e.code, won: e.stage !== null }));
  $('clock').hidden = $('retry').hidden = true;
  $('won').replaceChildren(...order.slice(0, seats).map((p, i) => el('li', {}, el('span', {}, seats > 1 ? `Winner ${i + 1}` : 'Winner'), el('b', {}, p.name))));
  say('draw-say', order.length > seats ? `Next in line, if a prize isn’t claimed: ${order.slice(seats, seats + 5).map((p) => p.name).join(', ')}${order.length > seats + 5 ? ' …' : '.'}` : '');
  $('named').checked = !mails();
  $('named-label').hidden = $('after').hidden = false; $('post-h').textContent = mails() ? 'Send the result' : 'Post the result';
  $('get-open').onclick = () => save(`draw-${S.number}-for-the-observer.txt`, S.sealed + S.result + openText(entriesOf()));
  $('get-record').onclick = () => { save(`${fileName(f.draw.title)}-record.txt`, record(f, order, seats)); saved = true; };
  notice(); sheet(f, order, seats);
}
// One page about the draw, for the client or whoever asks.
function sheet(f, all, seats) {
  const t = timeOf(f.draw.round), won = all.slice(0, seats), next = all.slice(seats, seats + 5), few = won.length <= 60;
  const line = (label) => el('p', { className: 'gb-sign' }, el('span', {}, label));
  $('cert-sheet').replaceChildren(
    el('h2', {}, 'Record of a draw'),
    el('p', {}, el('b', {}, f.draw.title), `, draw ${S.number} at draconitic.com/glass-bowl`),
    el('p', { id: 'cert-for' }), el('p', { id: 'cert-by' }),
    el('p', {}, `Drawn ${when(t)}.`),
    el('h3', {}, 'How the winners were found'),
    el('ol', {},
      el('li', {}, `The list of ${count(all.length, 'entrant')} was sealed ${when(S.at)}, ${away(t - S.at)} before the draw. A public register has kept its fingerprint since then.`),
      el('li', {}, `The draw was decided by round ${f.draw.round.toLocaleString('en-US')} of drand’s quicknet, a public random number. The round was sealed with the list. The number came out at the time of the draw and carries the network’s signature.`),
      el('li', {}, `The list and that number together give every entrant a ticket. The lowest ${seats > 1 ? `${seats.toLocaleString('en-US')} win` : 'one wins'}. ${all.some((p) => p.times > 1) ? 'Someone who entered more than once has that many chances' : 'Everyone has the same chance'}, and nobody can win twice.`)),
    el('h3', {}, won.length > 1 ? 'The winners' : 'The winner'),
    few ? el('ol', { className: won.length > 8 ? 'gb-cols' : '' }, ...won.map((p) => el('li', {}, p.name))) : el('p', {}, `${count(won.length, 'winner')}, named in the full record.`),
    ...(next.length ? [el('p', {}, `Next in line: ${next.map((p) => p.name).join(', ')}${all.length > seats + 5 ? ' …' : '.'}`)] : []),
    el('h3', {}, 'To check it'),
    el('p', {}, `Open this address and type ${typed('a name', 'an entrant’s email address', 'an entrant’s name or email address')}. The page shows whether it was on the sealed list and whether it won.`),
    el('p', { className: 'gb-small' }, linkOf()),
    el('p', {}, 'This can’t show whether every entry that came in was put on the list.'),
    el('h3', {}, 'Statement'),
    el('p', { className: 'gb-write', contentEditable: 'true', ariaLabel: 'Statement, which you can change' }, 'The list has every valid entry that was received. The winners were selected from it by a computer process, in accordance with the laws of chance.'),
    line('Name'), line('Signature and date'),
    el('p', { className: 'gb-small' }, `Fingerprint of the sealed list: ${f.print}`), el('p', { className: 'gb-small' }, `Random number: ${f.result.random}`));
  $('cert').hidden = false; named();
}
function named() {
  for (const [id, to, say] of [['for', 'cert-for', 'For'], ['by', 'cert-by', 'Run by']]) { const v = $(id).value.trim(); $(to).hidden = !v; $(to).textContent = `${say}: ${v}`; }
}
function notice() {
  const f = parse(S.sealed + S.result), won = order.filter((p) => p.won).map((p) => p.name), named = $('named').checked;
  $('notice').value = `${f.draw.title}: ${named ? `${won.length > 1 ? 'the winners are' : 'the winner is'} ${won.join(', ')}.` : 'the winners are drawn.'}\n\nThe list was sealed before the number that decided it existed. Check it here, and type ${typed('your own name', 'the email address you entered with', 'the name or email address you entered with')} to see your result:\n${linkOf(named ? won : [])}`;
}
const utc = (ms) => new Date(ms).toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
function record(f, all, seats) {
  const t = timeOf(f.draw.round);
  return `${f.draw.title}
Draw ${S.number}: ${linkOf()}

THE RULE
${count(seats, 'winner')} from ${count(all.length, 'entrant')}. ${all.some((p) => p.times > 1) ? 'Someone who entered more than once has that many chances.' : 'Everyone has the same chance.'} Nobody can win twice.

WHAT HAPPENED
${utc(S.at)}  The list of entrants was sealed. A public register has kept its fingerprint since then.
${utc(t)}  The number that decided the draw came out, ${away(t - S.at)} later.

Fingerprint of the list: ${f.print}
Number: ${f.result.random}
Where it comes from: round ${f.draw.round} of drand's quicknet, a public random number made by a network of organisations. The round was sealed with the list.
Signature: ${f.result.signature}

HOW A WINNER IS FOUND
Every name has a ticket: the SHA-256 of the fingerprint, the number and the name's code.${all.some((p) => p.times > 1) ? ' Someone with several entries has that many tickets, and the lowest counts.' : ''} The lowest ticket wins, and the next lowest is next.
A code is made from the name and the key ${S.key}, so a name can't be exchanged after the list is sealed. The steps are written out at
https://github.com/draconitic-labs/glass-bowl/blob/main/FORMAT.md
Anyone with the link above can type ${typed('a name', 'an email address', 'a name or an email address')} and see whether it was in the draw and whether it won.

IN THE ORDER DRAWN
${all.map((p, i) => `${String(i + 1).padStart(5)}  ${p.won ? 'winner ' : 'reserve'}  ${p.code}  ${p.name}${p.times > 1 ? `  (${p.times} entries)` : ''}`).join('\n')}
`;
}

for (const id of ['names', 'twice']) $(id).addEventListener('input', words);
$('soon').addEventListener('change', setTime);
$('seal').addEventListener('click', sealNow);
$('retry').addEventListener('click', drawNow);
for (const id of ['for', 'by']) $(id).addEventListener('input', named);
$('cert-print').addEventListener('click', () => { document.documentElement.classList.add('gb-printing'); print(); document.documentElement.classList.remove('gb-printing'); });
$('named').addEventListener('change', notice);
$('get-keep').addEventListener('click', () => { save(`${fileName(parse(S.sealed).draw.title)}-KEEP-PRIVATE.json`, JSON.stringify(S, null, 1), 'application/json'); saved = true; });
$('old').addEventListener('change', async (e) => {
  try { const d = JSON.parse(await e.target.files[0].text()); if (d.glassBowlGiveaway !== 1) throw 0; S = d; saved = true; sealed(); } catch { say('seal-say', 'This isn’t the private file of a giveaway.', true); }
  e.target.value = '';
});
$('copy').addEventListener('click', async () => { await navigator.clipboard.writeText($('notice').value); $('copy').textContent = 'Copied'; setTimeout(() => { $('copy').textContent = 'Copy'; }, 1500); });
const next = new Date(Date.now() + 864e5); next.setHours(20, 0, 0, 0);
$('at').value = new Date(next - next.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
setTime();
addEventListener('beforeunload', (e) => { if (!saved) e.preventDefault(); });
