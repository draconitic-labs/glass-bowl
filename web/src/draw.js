// The page of one draw. A family needs its code, and everything is worked out here.
import { check, cleanCode, find, isGiveaway, numbersOf, own, parse, showCode, takes, timeOf } from './bowl.js';
import { genuine } from './beacon.js';
import { certificate } from './certificate.js';
import { isHeld } from './held.js';
import { showGiveaway } from './names.js';
import { showRaffle } from './numbers.js';
import { showHeld } from './ticket.js';
import { $, away, count, el, stageWords, ticketLine, when, whoWords } from './view.js';

const API = '/glass-bowl/api', n = +(new URLSearchParams(location.search).get('n') || 0);
let file = null, meta = {};
const say = (text, bad) => { $('say').textContent = text; $('say').classList.toggle('bad', !!bad); };

async function open() {
  if (!n) return say('Enter the number of the draw, or open its file.');
  $('number').value = n;
  try {
    const a = await fetch(`${API}/draw/${n}`), b = await a.json();
    if (!a.ok) throw new Error(b.error);
    meta = b;
    if (isHeld(b.sealed)) { say(''); return showHeld(b); }
    file = parse(b.sealed + (b.result || ''));
    if (file.print !== b.print) throw new Error('The sealed list doesn’t match its fingerprint.');
    page();
  } catch (e) { say(e.message || 'The register can’t be reached. Try again.', true); }
}

function page() {
  const { draw, result } = file, t = timeOf(draw.round), past = t < Date.now();
  document.title = `${draw.title} | Glass Bowl`;
  $('pick').hidden = true; $('draw').hidden = false; say('');
  $('name').textContent = draw.title;
  $('state').textContent = result ? `Drawn ${when(t)}.` : past ? `The number came out ${when(t)}. The result isn’t in yet.` : `The draw is ${when(t)}, in ${away(t - Date.now())}.`;
  $('lists').replaceChildren(...draw.lists.map((l, k) => el('li', {}, el('b', {}, l.name), el('span', {}, result ? `${count(result.lists[k].offers, 'place')} given, ${result.lists[k].waiting.length} waiting` : count(l.seats, 'seat')))));
  const same = draw.lists.every((l) => JSON.stringify(l.stages) === JSON.stringify(draw.lists[0].stages));
  $('steps').replaceChildren(...draw.lists.filter((_, k) => k === 0 || !same).flatMap((l) => [same || el('li', { className: 'gb-of' }, l.name), ...l.stages.map((s, i) => el('li', {}, stageWords(s, draw.groups, i === 0)))].filter((x) => x !== true)));
  $('ties').textContent = draw.tickets === 'family' ? 'Brothers and sisters share one ticket. Those on the same list get in together, even if that takes one seat more.' : 'Everyone has a ticket of their own.';
  $('print').textContent = file.print;
  $('sealed-at').textContent = count(file.leaves.length, 'entry', 'entries') + (meta.at ? `, sealed ${when(meta.at)}, ${away(t - meta.at)} before the draw.` : '.');
  for (const id of ['get-sealed', 'get-stamp']) $(id).hidden = !meta.number || (id === 'get-stamp' && !meta.stamped);
  $('get-sealed').href = `${API}/draw/${meta.number}/sealed.txt`;
  $('get-stamp').href = `${API}/draw/${meta.number}/sealed.txt.ots`;
  $('random').textContent = result ? result.random : 'It doesn’t exist yet.';
  $('round').textContent = `Round ${draw.round.toLocaleString('en-US')} of drand’s quicknet`;
  const numbers = numbersOf(file);
  if (numbers) return showRaffle(file, meta, numbers);
  if (isGiveaway(draw)) return showGiveaway(file, meta, open);
  $('ask-h').textContent = result ? 'Your result' : 'Are you in it?';
  if (location.hash.length > 1) { $('code').value = showCode(cleanCode(decodeURIComponent(location.hash.slice(1)))); look(); }
}

const tick = (ok, text) => el('li', { className: ok ? 'yes' : 'no' }, text);
function look() {
  const code = cleanCode($('code').value), box = $('mine'), { draw, result } = file, t = timeOf(draw.round);
  if (code.length !== 16) { box.replaceChildren(el('p', { className: 'bad' }, 'A code has 16 letters and numbers.')); return; }
  const mine = find(file, code);
  if (!mine.length) {
    box.replaceChildren(el('p', { className: 'gb-big bad' }, 'This code isn’t in the sealed list.'),
      el('p', {}, result || t < Date.now() ? 'Check the letters first. If they’re right, this entry wasn’t in the draw. Show this page to whoever ran it.' : `Check the letters first. If they’re right, tell whoever runs the draw before ${when(t)}, because it can’t be added afterwards.`));
    return;
  }
  const which = (e) => (mine.length > 1 ? `, entry ${e.child}` : '');
  const names = (e) => [...e.groups].map((g) => draw.groups.find((x) => x.letter === g)?.name || g);
  if (!result) {
    box.replaceChildren(...mine.map((e) => el('section', {}, el('p', { className: 'gb-big' }, `In the sealed list${which(e)}`),
      el('dl', {}, el('dt', {}, 'List'), el('dd', {}, draw.lists[e.list - 1].name), el('dt', {}, 'Groups'), el('dd', {}, names(e).join(', ') || 'None'), ...(e.slips > 1 ? [el('dt', {}, 'Slips'), el('dd', {}, String(e.slips))] : [])))),
    el('p', {}, `Is the list right, and every group? If not, tell whoever runs the draw before ${when(t)}. After that it can’t be changed.`));
    return;
  }
  const real = genuine(draw.round, result.random, result.signature), got = own(file, mine);
  box.replaceChildren(...got.map((e) => {
    const l = draw.lists[e.list - 1], cuts = result.lists[e.list - 1].cuts;
    const inn = new Set(got.filter((x) => x.stage !== null && x.list < e.list).map((x) => x.code));
    const first = l.stages.findIndex((s) => takes(s.who, e, inn));
    const why = e.stage !== null
      ? `Your ticket is below the mark at step ${e.stage + 1}, for ${whoWords(l.stages[e.stage].who, draw.groups)}.`
      : first < 0 ? 'No step of the rule was for this entry.' : 'Your ticket is above the mark at every step that was for you.';
    return el('section', {}, el('p', { className: 'gb-big' + (e.stage !== null ? ' won' : '') }, e.stage !== null ? `${l.name}${which(e)}: a place` : `${l.name}${which(e)}: waiting list${e.place ? `, number ${e.place}` : ''}`),
      el('p', {}, why, names(e).length ? ` Groups: ${names(e).join(', ')}.` : ''),
      ticketLine(draw, e.list - 1, cuts, [{ ...e, mine: true, inn }], { r: 9, label: why, steps: l.stages.map((s, i) => i).filter((i) => takes(l.stages[i].who, e, inn) && (e.stage === null || i <= e.stage)) }));
  }),
  el('ul', { className: 'gb-checks' }, tick(!!meta.at && meta.at < t, meta.at ? `Your entry was in the list ${away(t - meta.at)} before the number existed.` : 'This file doesn’t say when the list was sealed. The register does.'),
    tick(real, real ? 'The number is the beacon’s own, for the time that was set beforehand.' : 'The number doesn’t carry the beacon’s signature.'),
    tick(true, 'Your ticket was worked out here, from your code and that number.')));
}

$('ask').addEventListener('submit', (e) => { e.preventDefault(); history.replaceState(null, '', location.pathname + location.search + '#' + cleanCode($('code').value)); look(); });
$('pick').addEventListener('submit', (e) => { e.preventDefault(); const v = +$('number').value; if (v) location.search = '?n=' + v; });
addEventListener('hashchange', () => (file ? page() : meta.sealed && showHeld(meta)));
$('file').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  const out = $('whole');
  $('cert').hidden = true;
  try {
    const it = parse(await f.text());
    if (!file) { file = it; meta = {}; page(); }
    if (it.print !== file.print) throw new Error('This file belongs to another draw.');
    const real = it.result && genuine(it.draw.round, it.result.random, it.result.signature);
    const wrong = !it.result ? 'There’s no result in this file yet.' : !real ? 'The number doesn’t carry the beacon’s signature.' : check(it)
      || (file.result && JSON.stringify(file.result) !== JSON.stringify(it.result) ? 'The result in this file isn’t the one that was published.' : '');
    out.className = wrong ? 'bad' : 'won';
    out.textContent = wrong || `Every one of the ${count(it.entries.length, 'entry', 'entries')} is where the rule puts it.`;
    if (!wrong && meta.at < timeOf(it.draw.round)) certificate(it, meta);
    else if (!wrong) out.textContent += ' For a certificate, open the page of the draw by its number first, because the register knows when the list was sealed.';
  } catch (x) { out.className = 'bad'; out.textContent = x.message; }
  e.target.value = '';
});
open();
