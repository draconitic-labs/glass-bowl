// The page of a giveaway. The link carries the key, and later the winners' names, after the #, so
// neither is ever sent. Every name is checked here against the sealed list.
import { find, nameCode, own, tidy, timeOf } from './bowl.js';
import { genuine } from './beacon.js';
import { $, away, count, el, when } from './view.js';

let asked = '', tick, asks = 0;
export const clock = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000)), two = (n) => String(n).padStart(2, '0'), d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24;
  return (d ? `${count(d, 'day')} ` : '') + (d || h ? `${two(h)}:` : '') + `${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
};

export function showGiveaway(file, meta, again) {
  const { draw, result } = file, t = timeOf(draw.round), link = new URLSearchParams(location.hash.slice(1)), key = link.get('k'), seats = draw.lists[0].seats;
  clearInterval(tick);
  $('families').hidden = true; $('give').hidden = false;
  const people = count(file.leaves.length, 'entrant');
  $('g-rule').textContent = `${count(seats, 'winner')} from ${people}. The first name out is the first winner, and nobody can win twice.${draw.slips > 1 ? ' Some entered more than once, up to ' + draw.slips + ' times, and have that many chances.' : ' Everyone has the same chance.'}`;
  const look = (name) => {
    const e = find(file, nameCode(key, name))[0];
    if (!e || !result) return e;
    const [mine] = own(file, [e]);
    return { ...mine, won: mine.stage !== null };
  };
  const mine = () => {
    if (!tidy(asked)) return $('g-mine').replaceChildren();
    const e = look(asked), more = e?.slips > 1 ? ` ${count(e.slips, 'entry', 'entries')}.` : '';
    $('g-mine').replaceChildren(el('p', { className: 'gb-big' + (!e ? ' bad' : e.won ? ' won' : '') }, !e ? `${asked} isn’t in this draw` : !result ? `${asked} is in the draw` : e.won ? `${asked} won` : `${asked} didn’t win`),
      el('p', {}, !e ? (result || t < Date.now() ? 'Check the spelling, and type what you entered with: your name, your username or your email address. If it still isn’t found, it wasn’t in the draw.' : `Check the spelling, and type what you entered with: your name, your username or your email address. If it still isn’t found, tell whoever runs the draw before ${when(t)}. It can’t be added afterwards.`)
        : !result || e.won ? more : `It’s number ${e.place} in line if a prize isn’t claimed.${more}`));
  };
  $('g-ask').hidden = !key;
  if (!key) $('g-mine').replaceChildren(el('p', {}, 'The last part of the link is missing. Use the whole link from whoever ran the draw.'));
  $('g-ask').onsubmit = (e) => { e.preventDefault(); asked = $('g-name').value.trim(); mine(); };
  if (key) mine();

  if (result) {
    $('g-clock').hidden = true;
    const real = genuine(draw.round, result.random, result.signature), offers = result.lists[0].offers;
    const named = key ? [...new Map(link.getAll('w').map((w) => [tidy(w), w])).values()].map((name) => ({ name, e: look(name) })) : [];
    const won = named.filter((x) => x.e?.won).sort((a, b) => (a.e.ticket < b.e.ticket ? -1 : 1)), wrong = named.filter((x) => !x.e?.won);
    const all = won.length === offers;
    $('g-won').replaceChildren(...won.map((x, i) => el('li', {}, el('span', {}, all && offers > 1 ? `Winner ${i + 1}` : 'Winner'), el('b', {}, x.name))),
      ...wrong.map((x) => el('li', {}, el('span', {}, 'Named in this link, and didn’t win'), el('b', { className: 'bad' }, x.name))));
    if (!named.length) { $('g-clock').hidden = false; $('g-clock').textContent = count(offers, 'winner'); }
    $('g-next').textContent = named.length && !all ? `${count(offers - won.length, 'winner')} not named in this link.` : !named.length ? 'Type what you entered with to see whether you’re one.' : '';
    $('g-h').textContent = 'Did you win?';
    $('g-checks').replaceChildren(...[[!!meta.at && meta.at < t, meta.at ? `The names were sealed ${away(t - meta.at)} before the number existed.` : 'This file doesn’t say when the names were sealed. The register does.'],
      [real, real ? 'The number is the beacon’s own, for the time that was set beforehand.' : 'The number doesn’t carry the beacon’s signature.'],
      ...(won.length ? [[true, `${won.length > 1 ? 'These names were' : 'This name was'} on the sealed list, and ${won.length > 1 ? 'their tickets win' : 'its ticket wins'}. That was worked out here.`]] : [])].map(([ok, s]) => el('li', { className: ok ? 'yes' : 'no' }, s)));
    return;
  }
  // The winners need the private list, so the page waits for whoever has it.
  const run = () => {
    const ms = t - Date.now();
    $('g-clock').textContent = clock(ms);
    if (ms > 0) return;
    clearInterval(tick);
    $('state').textContent = `The number came out ${when(t)}. The winners aren’t in yet.`;
    tick = setInterval(() => (++asks > 200 ? clearInterval(tick) : again()), 4000);
  };
  tick = setInterval(run, 250); run();
}
