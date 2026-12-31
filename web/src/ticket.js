// The page of a sealed list of ticket holders. The key and the winners' names are in the link after
// the #, so they are never sent. Every name is checked here against the sealed list.
import { timeOf } from './bowl.js';
import { parseHeld, plain, runs, whose } from './held.js';
import { $, away, count, el, when } from './view.js';

let asked = null;
export function showHeld(meta) {
  const f = parseHeld(meta.sealed), t = timeOf(f.round), past = t < Date.now(), link = new URLSearchParams(location.hash.slice(1)), key = link.get('k');
  if (f.print !== meta.print) throw new Error('The sealed list doesn’t match its fingerprint.');
  document.title = `${f.title} | Glass Bowl`;
  $('pick').hidden = $('families').hidden = $('observer').hidden = true; $('draw').hidden = $('hold').hidden = false;
  $('name').textContent = f.title;
  $('state').textContent = past ? `The draw was set for ${when(t)}.` : `The draw is ${when(t)}, in ${away(t - Date.now())}.`;
  $('print').textContent = f.print;
  $('sealed-at').textContent = `${count(f.sold, 'ticket')}, sealed ${when(meta.at)}, ${away(t - meta.at)} before the time set for the draw.`;
  for (const id of ['random', 'round']) $(id).hidden = $(id).previousElementSibling.hidden = true;
  $('get-sealed').href = `/glass-bowl/api/draw/${meta.number}/sealed.txt`; $('get-stamp').href = `/glass-bowl/api/draw/${meta.number}/sealed.txt.ots`; $('get-stamp').hidden = !meta.stamped;
  const all = f.to - f.from + 1, none = f.lines.flatMap((l, i) => (l === '-' ? [f.from + i] : []));
  $('h-rule').textContent = `${all === f.sold ? `All ${count(all, 'number')}` : `${f.sold.toLocaleString('en-US')} of the ${count(all, 'number')}`} from ${f.from} to ${f.to} ${f.sold === 1 && all > 1 ? 'was' : 'were'} sold. Each has the name of one holder, and none can be changed.`;
  $('h-none').hidden = !none.length; $('h-unsold').textContent = runs(none) + '.';

  const won = [...new Set(link.getAll('w'))].map((w) => /^(\d{1,9})(?: (.+))?$/.exec(w)).filter(Boolean).map(([, n, name]) => {
    const is = whose(f, key, +n, name || '');
    return { n, name, ok: is === 'yes' || (is === 'other' && !name), why: is === 'none' ? 'There’s no such ticket' : is === 'unsold' ? 'Nobody bought this ticket' : 'Sealed to another name' };
  });
  $('h-sold').hidden = !!won.length; $('h-sold').textContent = count(f.sold, 'ticket');
  $('h-won').replaceChildren(...won.map((w) => el('li', {}, el('span', {}, `Ticket ${w.n}`), w.ok ? el('b', {}, w.name || 'Sold') : el('b', { className: 'bad' }, w.name || w.why), !w.ok && w.name ? el('span', {}, w.why) : null)));
  $('h-next').textContent = !won.length ? '' : !past ? 'The time set for the draw hasn’t come yet.' : won.every((w) => w.ok && w.name) ? `${won.length > 1 ? 'These names were' : 'This name was'} sealed to ${won.length > 1 ? 'these tickets' : 'this ticket'} ${away(t - meta.at)} before the time set for the draw.`
    : won.every((w) => w.ok) ? 'The link doesn’t name the holders. Whoever holds the ticket can look it up below.' : '';

  $('h-ask').hidden = !key;
  const mine = (big, small, kind) => $('h-mine').replaceChildren(el('p', { className: `gb-big ${kind || ''}` }, big), el('p', {}, small || ''));
  const tell = past ? 'If it’s right, show this page to whoever ran the raffle.' : `If it’s right, tell whoever runs the raffle before ${when(t)}.`;
  const look = () => {
    const { n, name } = asked, is = whose(f, key, n, name);
    if (is === 'none') return mine(`There’s no ticket ${n}`, `The numbers go from ${f.from} to ${f.to}.`, 'bad');
    if (is === 'unsold') return mine(`Ticket ${n} is sealed as not sold`, `Check the number. ${tell}`, 'bad');
    if (is === 'other') return mine(`Ticket ${n} has another name`, `Check the spelling against your stub. If you gave an email address, try that. ${tell}`, 'bad');
    mine(`Ticket ${n} is ${name}’s`, 'The name was sealed with this number, and it can’t be changed.', 'won');
  };
  if (!key) $('h-mine').replaceChildren(el('p', {}, 'The last part of the link is missing. Use the whole link from whoever runs the raffle.'));
  $('h-ask').onsubmit = (e) => {
    e.preventDefault();
    const n = $('h-number').value.trim(), name = $('h-name').value.trim();
    if (!/^\d{1,9}$/.test(n) || !plain(name)) return mine('Enter the number, and the name or email address you gave', '', 'bad');
    asked = { n: +n, name }; look();
  };
  if (asked && key) look();
}
