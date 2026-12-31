// The front page: a bowl of slips that is really drawn, and the three steps of a school board's rule.
import { hash, newCode, roundAt, run, seal, timeOf } from './bowl.js';
import { genuine } from './beacon.js';
import { $, away, count, svg, ticketLine } from './view.js';

const API = '/glass-bowl/api', still = matchMedia('(prefers-reduced-motion: reduce)');
const DRAW = { title: 'The bowl on the front page', tickets: 'each', waiting: 'groups', groups: [{ letter: 'A', name: 'Brothers and sisters' }],
  lists: [{ name: 'Kindergarten', seats: 20, stages: [{ share: 'all', who: 'A' }, { share: 'all', who: '*' }] }] };
const W = innerWidth < 700 ? 440 : 960, CX = W / 2, CY = 176, R = 148, LINES = [398, 452], L = 24, X = W - 24;
let slips = [], busy = false;

function bowl() {
  const map = $('bowl');
  map.setAttribute('viewBox', `0 78 ${W} 402`);
  slips = Array.from({ length: 56 }, (_, i) => ({ code: newCode(), child: 1, list: 1, groups: i < 9 ? 'A' : '', slips: 1 }));
  // Slips settle in the lower part of the bowl, a random heap.
  const spots = [];
  for (let tries = 0; spots.length < slips.length && tries < 9000; tries++) {
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * (R - 16), x = CX + r * Math.cos(a), y = CY + r * Math.sin(a);
    if (y > CY + 2 && spots.every((p) => Math.hypot(p[0] - x, p[1] - y) > 13.5)) spots.push([x, y]);
  }
  while (spots.length < slips.length) spots.push([CX + (Math.random() - 0.5) * 180, CY + 40 + Math.random() * 70]);
  const rim = CY - 62, half = Math.sqrt(R * R - 62 * 62);
  map.replaceChildren(
    svg('path', { class: 'glass', d: `M${CX - half} ${rim} A${R} ${R} 0 1 0 ${CX + half} ${rim}` }),
    svg('ellipse', { class: 'rim', cx: CX, cy: rim, rx: half, ry: 15 }),
    ...LINES.map((y, i) => svg('g', { class: 'step', id: 'step' + i }, svg('line', { x1: L, x2: X, y1: y, y2: y, class: 'track' }), svg('line', { x1: L, x2: L, y1: y, y2: y, class: 'in' }),
      svg('line', { x1: L, x2: L, y1: y - 11, y2: y + 11, class: 'cut' }), Object.assign(svg('text', { x: L, y: y - 18, class: 'name' }), { textContent: i ? '2. Everyone still waiting' : '1. Brothers and sisters' }))),
    ...slips.map((s, i) => { const c = svg('circle', { r: 6, class: 'dot' + (s.groups ? ' first' : '') }); s.dot = c; c.style.transform = `translate(${spots[i][0]}px, ${spots[i][1]}px)`; return c; }));
  map.classList.remove('drawn');
}

async function go() {
  if (busy) return;
  busy = true; $('go').disabled = true;
  bowl();
  const draw = { ...DRAW, round: roundAt(Date.now() + 3500) }, text = seal(draw, slips), print = hash(text), t = timeOf(draw.round);
  $('fact-print').textContent = print;
  $('fact-number').textContent = 'It doesn’t exist yet.';
  $('say').textContent = `56 names are sealed for 20 seats. The number comes in ${away(t - Date.now())}.`;
  try {
    await new Promise((f) => setTimeout(f, Math.max(0, t - Date.now()) + 1200));
    let a, b;
    for (let i = 0; i < 5; i++) { a = await fetch(`${API}/round/${draw.round}`); b = await a.json(); if (a.ok) break; await new Promise((f) => setTimeout(f, 1500)); }
    if (!a.ok || !genuine(draw.round, b.randomness, b.signature)) throw 0;
    $('fact-number').textContent = b.randomness;
    const r = run(draw, slips, print, b.randomness), at = (h) => L + (parseInt(h.slice(0, 8), 16) / 0x100000000) * (X - L);
    r.entries.forEach((e, i) => {
      const c = slips[i].dot, step = e.groups && e.stage === 0 ? 0 : 1;
      c.style.transitionDelay = still.matches ? '0s' : `${(at(e.ticket) / W) * 0.9}s`;
      c.style.transform = `translate(${at(e.ticket)}px, ${LINES[step]}px)`;
      c.classList.toggle('won', e.stage !== null);
    });
    r.lists[0].cuts.forEach((c, i) => {
      const g = $('step' + i), x = c === 'all' ? X : c === 'none' ? L : at(c), [, inn, cut] = g.children;
      inn.setAttribute('x2', x); cut.setAttribute('x1', x); cut.setAttribute('x2', x);
    });
    $('bowl').classList.add('drawn');
    $('say').textContent = `Every slip left of the mark has a seat: ${r.lists[0].offers} of ${slips.length}.`;
  } catch { $('say').textContent = 'The number couldn’t be fetched. Try again.'; }
  busy = false; $('go').disabled = false; $('go').textContent = 'Draw again';
}

// ---- three steps, as the board describes them ----
const BOARD = { title: 'Three steps', round: 1, tickets: 'each', waiting: 'tickets', groups: [{ letter: 'A', name: 'Indigenous applicants, and brothers and sisters' }, { letter: 'B', name: 'Underrepresented groups' }],
  lists: [{ name: 'One grade', seats: 24, stages: [{ share: 'all', who: 'A' }, { share: '25%', who: 'B' }, { share: 'all', who: '*' }] }] };
function three() {
  const kids = Array.from({ length: 70 }, (_, i) => ({ code: hash('three steps ' + i).slice(0, 16).toUpperCase(), child: 1, list: 1, groups: i < 6 ? 'A' : i < 30 ? 'B' : '', slips: 1 }));
  const print = hash(seal(BOARD, kids)), random = hash('made up'), right = run(BOARD, kids, print, random);
  const tickets = right.entries, first = tickets.filter((e) => e.stage === 0), second = tickets.filter((e) => e.stage === 1);
  // What happened: at step three the children of the second group were left out of the pool.
  const pool = tickets.filter((e) => e.stage === null || e.stage === 2).filter((e) => !e.groups).sort((a, b) => (a.ticket < b.ticket ? -1 : 1));
  const seats = 24 - first.length - second.length, last = pool[seats - 1].ticket;
  const wrong = tickets.map((e) => ({ ...e, stage: first.includes(e) ? 0 : second.includes(e) ? 1 : !e.groups && e.ticket <= last ? 2 : null }));
  const missed = wrong.filter((e) => e.stage === null && e.ticket <= last);
  const cutsWrong = [...right.lists[0].cuts.slice(0, 2), last];
  const draw = (merged) => {
    $('three').replaceChildren(ticketLine(BOARD, 0, merged ? right.lists[0].cuts : cutsWrong, merged ? tickets : wrong.map((e) => ({ ...e, mine: missed.includes(e) })), { label: 'Three steps for 24 seats and 70 made-up children' }));
    $('three-say').textContent = merged ? '24 seats, 70 made-up children. Everyone left of a mark, at a step that is for them, has a seat.'
      : `The same children, with the second group left out of step three. ${count(missed.length, 'child', 'children')} ${missed.length === 1 ? 'has' : 'have'} a ticket below the last mark and no seat. Each of those families would see it on their own page, and the check of the whole draw says no.`;
    $('merged').setAttribute('aria-pressed', merged); $('apart').setAttribute('aria-pressed', !merged);
  };
  $('merged').addEventListener('click', () => draw(true)); $('apart').addEventListener('click', () => draw(false));
  draw(true);
}

$('go').addEventListener('click', go);
$('ask').addEventListener('submit', (e) => { e.preventDefault(); const n = +$('number').value; if (n) location.href = `/glass-bowl/draw/?n=${n}`; });
bowl(); three();
