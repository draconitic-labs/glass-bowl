// One page for the person who watched the draw to sign. It says only what this page has checked.
import { timeOf } from './bowl.js';
import { $, away, count, el, stageWords, when } from './view.js';

export function certificate(file, meta) {
  const { draw, result, print, leaves } = file, t = timeOf(draw.round);
  const n = (k) => result.lists[k].offers + result.lists[k].waiting.length;
  const same = draw.lists.every((l) => JSON.stringify(l.stages) === JSON.stringify(draw.lists[0].stages));
  const line = (label) => el('p', { className: 'gb-sign' }, el('span', {}, label));
  $('cert-sheet').replaceChildren(
    el('h2', {}, 'Certificate of a draw'),
    el('p', {}, el('b', {}, draw.title), meta.number ? `, draw ${meta.number} at draconitic.com/glass-bowl` : ''),
    el('p', {}, `Drawn ${when(t)}.`),
    el('h3', {}, 'What was checked'),
    el('ol', {},
      el('li', {}, `The list held ${count(leaves.length, 'entry', 'entries')}. ${meta.at ? `It was sealed ${when(meta.at)}, ${away(t - meta.at)} before the draw, and hasn’t changed since.` : 'It hasn’t changed since it was sealed.'}`),
      el('li', {}, `The draw was decided by round ${draw.round.toLocaleString('en-US')} of drand’s quicknet, a public random number. The round was set when the list was sealed. The number came out at the time of the draw and carries the network’s signature.`),
      el('li', {}, 'Every place and every waiting list is the one that the rule below gives for that list and that number.')),
    el('h3', {}, 'The rule'),
    ...draw.lists.filter((_, k) => k === 0 || !same).flatMap((l) => [...(same ? [] : [el('p', {}, el('b', {}, l.name))]), el('ol', {}, ...l.stages.map((s, i) => el('li', {}, stageWords(s, draw.groups, i === 0))))]),
    el('p', {}, `The lowest ticket goes first at every step. ${draw.tickets === 'family' ? 'Brothers and sisters share a ticket.' : 'Every entry has a ticket of its own.'}`),
    el('h3', {}, 'The result'),
    el('table', {}, el('thead', {}, el('tr', {}, ...['List', 'Seats', 'Entries', 'Places', 'Waiting'].map((x) => el('th', { scope: 'col' }, x)))),
      el('tbody', {}, ...draw.lists.map((l, k) => el('tr', {}, ...[l.name, l.seats, n(k), result.lists[k].offers, result.lists[k].waiting.length].map((x) => el('td', {}, typeof x === 'number' ? x.toLocaleString('en-US') : x)))))),
    el('p', {}, 'Not checked: whether each entry was put on the right list and in the right groups, and whether any was left out.'),
    el('h3', {}, 'Statement'),
    el('p', { className: 'gb-write', contentEditable: 'true', ariaLabel: 'Statement, which you can change' }, 'I have no child or relative in this draw and nothing to gain from its result. I certify that the process was fair and that the selection was random.'),
    line('Name'), line('Organisation'), line('Signature and date'),
    el('p', { className: 'gb-small' }, `Fingerprint of the sealed list: ${print}`), el('p', { className: 'gb-small' }, `Random number: ${result.random}`));
  $('cert').hidden = false;
}
$('cert-print').addEventListener('click', () => { document.documentElement.classList.add('gb-printing'); print(); document.documentElement.classList.remove('gb-printing'); });
