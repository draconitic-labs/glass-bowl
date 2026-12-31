// Running a raffle: the tickets already have numbers, so there are no names, no codes and nothing to keep.
import { hash, raffle, roundAt, seal, timeOf } from './bowl.js';
import { $, away, count, when } from './view.js';

const API = '/glass-bowl/api', HOME = 'https://draconitic.com/glass-bowl/draw/', MOST = 20000;
const say = (id, text, bad) => { $(id).textContent = text; $(id).classList.toggle('bad', !!bad); };

// "41, 300-320" becomes the numbers it stands for.
function unsold(text, from, to) {
  const out = new Set();
  for (const part of text.split(/[,;\s]+(?![-–])/).filter(Boolean)) {
    const m = /^(\d{1,9})(?:\s*[-–]\s*(\d{1,9}))?$/.exec(part);
    if (!m) throw new Error(`“${part}” isn’t a number, or two numbers with a dash.`);
    const a = +m[1], b = +(m[2] ?? a);
    if (a < from || b > to || b < a) throw new Error(`${part} isn’t between ${from} and ${to}.`);
    for (let n = a; n <= b; n++) out.add(n);
  }
  return out;
}
function read() {
  const [from, to, prizes] = ['from', 'to', 'prizes'].map((id) => ($(id).value === '' ? NaN : Math.floor(+$(id).value)));
  if (!(from >= 0) || !(to >= from)) throw new Error('What are the first and the last number?');
  if (to - from >= 200000) throw new Error('That’s more numbers than one draw can take.');
  const out = unsold($('unsold').value, from, to), sold = to - from + 1 - out.size;
  if (sold > MOST) throw new Error(`One draw takes up to ${MOST.toLocaleString('en-US')} tickets.`);
  if (sold < 2) throw new Error('There have to be two tickets or more.');
  if (!(prizes >= 1) || prizes > sold) throw new Error('How many prizes are there?');
  return { from, to, prizes, out, sold };
}
function words() {
  if (!$('to').value) return say('in-say', '');
  try { const r = read(); say('in-say', `${count(r.sold, 'ticket')}, ${count(r.prizes, 'prize')}.`); } catch (e) { say('in-say', e.message, true); }
}

async function sealNow() {
  let r;
  try { r = read(); } catch (e) { return say('seal-say', e.message, true); }
  const t = new Date($('at').value).getTime(), title = $('title').value.trim();
  if (!title) return say('seal-say', 'What is the raffle called?', true);
  if (!t) return say('seal-say', 'When is the draw?', true);
  const { draw, entries } = raffle(title, roundAt(t), r.prizes, r.from, r.to, r.out), text = seal(draw, entries);
  $('seal').disabled = true; say('seal-say', 'Sealing…');
  try {
    const a = await fetch(`${API}/seal`, { method: 'POST', body: text }), b = await a.json();
    if (!a.ok) throw new Error(b.error);
    if (b.print !== hash(text)) throw new Error('The register got a different list. Try again.');
    say('seal-say', '');
    done(b.number, draw, r);
  } catch (e) { say('seal-say', e.message || 'The register can’t be reached. Try again.', true); }
  $('seal').disabled = false;
}
function done(n, draw, r) {
  const t = timeOf(draw.round), link = `${HOME}?n=${n}`;
  $('make').hidden = true; $('done').hidden = false;
  $('done-number').textContent = `Draw ${n}`;
  $('done-title').textContent = draw.title;
  $('done-when').textContent = when(t);
  $('done-link').textContent = link; $('done-link').href = $('open').href = `/glass-bowl/draw/?n=${n}`;
  $('notice').value = `${draw.title}\n\nThe draw is on ${when(t)}: ${count(r.prizes, 'prize')}, ${count(r.sold, 'ticket')}. The winning numbers come out on this page at that time, and nobody can know them before, including us:\n${link}\n\nKeep your ticket. You can enter its number there now to see that it’s in the draw.`;
  const tick = () => { const left = t - Date.now(); $('done-left').textContent = left > 0 ? `In ${away(left)}.` : 'The numbers are out.'; };
  tick(); setInterval(tick, 1000);
  scrollTo(0, 0);
}

for (const id of ['from', 'to', 'prizes', 'unsold']) $(id).addEventListener('input', words);
$('seal').addEventListener('click', sealNow);
$('copy').addEventListener('click', async () => { await navigator.clipboard.writeText($('notice').value); $('copy').textContent = 'Copied'; setTimeout(() => { $('copy').textContent = 'Copy'; }, 1500); });
const next = new Date(); next.setDate(next.getDate() + ((6 - next.getDay() + 7) % 7 || 7)); next.setHours(20, 0, 0, 0);
$('at').value = new Date(next - next.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
