// The page of a raffle: a clock, then the winning numbers. Everything is worked out here, because the
// numbers on the tickets are the codes.
import { drawNumbers, openText, resultText, timeOf } from './bowl.js';
import { genuine } from './beacon.js';
import { $, away, count, el, fileName, save, when } from './view.js';

const API = '/glass-bowl/api', still = matchMedia('(prefers-reduced-motion: reduce)');
const two = (n) => String(n).padStart(2, '0');
function left(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000)), d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60;
  return (d ? `${count(d, 'day')} ` : '') + (d || h ? `${two(h)}:` : '') + `${two(m)}:${two(s % 60)}`;
}

export function showRaffle(file, meta, numbers) {
  const { draw } = file, t = timeOf(draw.round), prizes = draw.lists[0].seats, held = new Set(numbers);
  let out = null, real = false, asked = null;
  $('families').hidden = $('observer').hidden = true; $('raffle').hidden = false;
  $('r-rule').textContent = `${count(prizes, 'prize')} for ${count(numbers.length, 'ticket')}, ${draw.lists[0].name.replace('Tickets', 'numbered')}${numbers.length < numbers.at(-1) - numbers[0] + 1 || !draw.lists[0].name.endsWith(` to ${numbers.at(-1)}`) ? ' with gaps' : ''}. The first number out gets the first prize, and a ticket can win once.`;
  const mine = () => {
    if (asked === null) return;
    const w = `Ticket ${asked}`, i = out ? out.indexOf(asked) : -1, good = out && i >= 0 && i < prizes;
    $('r-mine').replaceChildren(el('p', { className: 'gb-big' + (good ? ' won' : held.has(asked) ? '' : ' bad') },
      !held.has(asked) ? `${w} isn’t in this draw` : !out ? `${w} is in the draw` : good ? `${w} wins prize ${i + 1}` : `${w} didn’t win`),
    el('p', {}, !held.has(asked) ? (out ? 'Show this page to whoever ran it.' : `If you hold this ticket, tell whoever runs the draw before ${when(t)}. It can’t be added afterwards.`)
      : good || !out ? '' : `It’s number ${i + 1 - prizes} in line if a prize isn’t claimed.`));
  };
  $('r-ask').addEventListener('submit', (e) => { e.preventDefault(); const v = $('r-number').value.trim(); if (/^\d{1,9}$/.test(v)) { asked = +v; mine(); } });

  const reveal = async (b) => {
    real = genuine(draw.round, b.randomness, b.signature);
    const r = drawNumbers(file, numbers, b.randomness), slow = !still.matches && Date.now() - t < 60e3 && prizes <= 20;
    $('r-clock').hidden = true;
    $('random').textContent = b.randomness;
    $('state').textContent = `Drawn ${when(t)}.`;
    for (let i = 0; i < prizes; i++) {
      $('r-won').append(el('li', {}, el('span', {}, `Prize ${i + 1}`), el('b', {}, String(r.order[i]))));
      if (slow) await new Promise((f) => setTimeout(f, 1400));
    }
    out = r.order; mine();
    const next = out.slice(prizes, prizes + 8);
    $('r-next').textContent = next.length ? `Next in line, if a prize isn’t claimed: ${next.join(', ')}${out.length > prizes + 8 ? ' …' : '.'}` : '';
    $('r-checks').replaceChildren(...[[!!meta.at && meta.at < t, meta.at ? `The tickets were sealed ${away(t - meta.at)} before the number existed.` : 'This file doesn’t say when the tickets were sealed. The register does.'],
      [real, real ? 'The number is the beacon’s own, for the time that was set beforehand.' : 'The number doesn’t carry the beacon’s signature.'],
      [true, 'The winners were worked out here, from the tickets and that number.']].map(([ok, s]) => el('li', { className: ok ? 'yes' : 'no' }, s)));
    $('r-file').hidden = false;
    $('r-file').addEventListener('click', () => save(`${fileName(draw.title)}-whole-draw.txt`, file.sealed + resultText(r.result, b.signature) + openText(r.entries)));
  };
  const get = async () => {
    for (let i = 0; i < 20; i++) {
      try { const a = await fetch(`${API}/round/${draw.round}`); if (a.ok) return reveal(await a.json()); } catch {}
      await new Promise((f) => setTimeout(f, 1500));
    }
    $('r-clock').textContent = '…'; $('state').textContent = 'The number is out, but it couldn’t be fetched. Open the page again.';
  };
  if (t < Date.now()) { $('r-clock').textContent = '…'; get(); return; }
  $('state').textContent = `The draw is ${when(t)}.`;
  const tick = setInterval(() => {
    const ms = t - Date.now();
    $('r-clock').textContent = left(ms);
    if (ms <= -800) { clearInterval(tick); get(); }
  }, 200);
}
