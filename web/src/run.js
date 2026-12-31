// Running a draw. The names stay in this page: only hashes, the rule and a title are sent.
import { chances, hash, leafOf, newCode, openText, parse, resultText, roundAt, run, seal, showCode, timeOf } from './bowl.js';
import { genuine } from './beacon.js';
import { $, away, count, el, fileName, save, stageWords, ticketLine, when } from './view.js';

const API = '/glass-bowl/api', HOME = location.origin + '/glass-bowl/draw/';
const S = { rows: [], head: [], use: [], groups: [], lists: [], steps: [], entries: [], people: [], number: 0, key: '', sealed: '', result: null, signature: '', saved: true };

const say = (id, text, bad) => { const p = $(id); p.textContent = text; p.classList.toggle('bad', !!bad); };

// ---------------------------------------------------------------- 1. who is in it
function table(text) {
  text = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trimEnd();
  const first = text.split('\n')[0], sep = first.includes('\t') ? '\t' : (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : ',';
  const out = [[]];
  let cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"' && !cell) quoted = true;
    else if (c === sep) { out.at(-1).push(cell.trim()); cell = ''; }
    else if (c === '\n') { out.at(-1).push(cell.trim()); cell = ''; out.push([]); }
    else cell += c;
  }
  out.at(-1).push(cell.trim());
  return out.filter((r) => r.some(Boolean));
}
const USES = [['', 'Not used'], ['name', 'Name'], ['list', 'List, such as a grade'], ['family', 'Family'], ['flag', 'Group (yes or empty)'], ['groups', 'Names of groups'], ['slips', 'Number of slips']];
const YES = /^(y|yes|x|true|1|✓|si|sí|oui)$/i, NO = /^(n|no|false|0|-|)$/i;

function guess(head, body) {
  const seen = new Set();
  return head.map((h, i) => {
    const col = body.map((r) => r[i] || '');
    const once = (u) => (seen.has(u) ? '' : (seen.add(u), u));
    if (/famil|household|guardian|parent|surname/i.test(h) && !/e-?mail|phone/i.test(h)) return once('family');
    if (/^(grade|year|list|class|level|program(me)?|school|unit|prize)\b/i.test(h)) return once('list');
    if (/slips|entries|tickets|weight/i.test(h) && col.every((v) => /^\d*$/.test(v))) return once('slips');
    if (col.some((v) => YES.test(v)) && col.every((v) => YES.test(v) || NO.test(v))) return 'flag';
    if (/group|priorit|prefer|categor/i.test(h)) return once('groups');
    if (/name|child|student|applicant|entrant|person/i.test(h)) return once('name');
    return '';
  });
}

function load(text) {
  const all = table(text);
  if (!all.length) return;
  const body1 = all.slice(1);
  const headed = all.length > 1 && !all[0].some((c) => /^\d+$/.test(c)) && all[0].every(Boolean) && (all[0].length > 1 || /name|child|entr/i.test(all[0][0]));
  S.head = headed ? all[0] : all[0].map((_, i) => (all[0].length === 1 ? 'Name' : `Column ${i + 1}`));
  S.rows = headed ? body1 : all;
  const wide = Math.max(S.head.length, ...S.rows.map((r) => r.length));
  while (S.head.length < wide) S.head.push(`Column ${S.head.length + 1}`);
  S.use = guess(S.head, S.rows);
  if (!S.use.includes('name')) S.use[S.use.indexOf('') < 0 ? 0 : S.use.indexOf('')] = 'name';
  S.steps = [];
  columns(); shape();
}

function columns() {
  const heads = S.head.map((h, i) => el('th', { scope: 'col' }, el('span', {}, h), el('select', {
    ariaLabel: `What the column ${h} is`,
    on: { change: (e) => { const u = e.target.value; if (u && u !== 'flag') S.use = S.use.map((x) => (x === u ? '' : x)); S.use[i] = u; S.steps = []; columns(); shape(); } },
  }, ...USES.map(([v, t]) => el('option', { value: v, selected: S.use[i] === v }, t)))));
  $('columns').replaceChildren(el('table', {}, el('thead', {}, el('tr', {}, ...heads)),
    el('tbody', {}, ...S.rows.slice(0, 5).map((r) => el('tr', {}, ...S.head.map((_, i) => el('td', {}, r[i] || '')))))));
}

const rank = (t) => { const s = t.replace(/^(grade|year|class|level|list) /i, ''); return (/^(tk|transitional)/i.test(s) ? -2 : /^(pre-?k|jk|junior k)/i.test(s) ? -3 : /^(k|kg|sk|kinder|senior k)/i.test(s) ? -1 : +(/\d+/.exec(s)?.[0] ?? 1e6)); };
function shape() {
  const col = (u) => S.use.indexOf(u), of = (r, u) => (col(u) < 0 ? '' : r[col(u)] || '');
  const flags = S.use.map((u, i) => (u === 'flag' ? i : -1)).filter((i) => i >= 0);
  const names = [...flags.map((i) => S.head[i]), ...new Set(S.rows.flatMap((r) => of(r, 'groups').split(/[;|/]/).map((x) => x.trim()).filter((x) => x && !NO.test(x))))].slice(0, 12);
  S.groups = names.map((name, i) => ({ letter: String.fromCharCode(65 + i), name }));
  // A bare "3" in a column called Grade becomes "Grade 3".
  const listOf = (r) => { const v = of(r, 'list'); return !v ? 'Everyone' : /^\w{1,2}$/.test(v) && !/^column/i.test(S.head[col('list')]) ? `${S.head[col('list')]} ${v}` : v; };
  const listNames = [...new Set(S.rows.map(listOf))].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
  const had = new Map(S.lists.map((l) => [l.name, l.seats]));
  S.lists = listNames.map((name) => ({ name, seats: had.get(name) ?? '' }));
  const families = new Map();
  S.people = S.rows.map((r, i) => {
    const fam = of(r, 'family').toLowerCase() || `row ${i}`, groups = [];
    flags.forEach((f, k) => YES.test(r[f] || '') && groups.push(S.groups[k].letter));
    const own = of(r, 'groups').split(/[;|/]/).map((x) => x.trim());
    S.groups.slice(flags.length).forEach((g) => own.includes(g.name) && groups.push(g.letter));
    const f = families.get(fam) || { code: newCode(), n: 0 };
    families.set(fam, f);
    f.n++;
    return { row: i, name: of(r, 'name') || `Entry ${i + 1}`, code: f.code, child: f.n, list: listNames.indexOf(listOf(r)) + 1,
      groups: groups.join(''), slips: Math.min(999, Math.max(1, +of(r, 'slips') || 1)) };
  });
  S.families = families.size;
  $('tickets').value = col('family') >= 0 ? 'family' : 'each';
  if (!S.steps.length) {
    S.steps = S.groups.map((g) => ({ share: 'all', who: g.letter }));
    if (col('family') >= 0 && S.lists.length > 1) S.steps.push({ share: 'all', who: 'placed' });
    S.steps.push({ share: 'all', who: '*' });
  }
  $('rule').hidden = $('time').hidden = false;
  say('in-say', `${count(S.people.length, 'entry', 'entries')}${col('family') >= 0 ? ` from ${count(S.families, 'family', 'families')}` : ''}${S.lists.length > 1 ? ` on ${S.lists.length} lists` : ''}.`);
  seats(); steps();
}

// ---------------------------------------------------------------- 2. seats and steps
function seats() {
  $('seats').replaceChildren(...S.lists.map((l, k) => el('label', {}, el('span', {}, l.name), el('small', {}, count(S.people.filter((p) => p.list === k + 1).length, 'entry', 'entries')),
    el('input', { type: 'number', min: 0, max: 999999, inputMode: 'numeric', value: l.seats, placeholder: 'seats', on: { input: (e) => { l.seats = e.target.value === '' ? '' : Math.max(0, Math.floor(+e.target.value)); words(); } } }))));
}
function steps() {
  const whos = [...S.groups.map((g) => [g.letter, g.name]), ...(S.use.includes('family') && S.lists.length > 1 ? [['placed', 'Brothers and sisters of anyone placed on an earlier list']] : []),
    ...(S.groups.length > 1 ? [[S.groups.map((g) => g.letter).join(''), 'Anyone in a group']] : []), ['*', 'Everyone still waiting']];
  $('steps').replaceChildren(...S.steps.map((s, i) => {
    const kind = s.share === 'all' ? 'all' : /%/.test(s.share) ? '%' : 'n', num = parseInt(s.share) || 0;
    const set = (k, n) => { s.share = k === 'all' ? 'all' : k === '%' ? `${Math.min(100, n)}%${/[+-]$/.exec(s.share)?.[0] || ''}` : String(n); steps(); };
    const move = (d) => { const [x] = S.steps.splice(i, 1); S.steps.splice(i + d, 0, x); steps(); };
    return el('li', {},
      el('select', { ariaLabel: `Step ${i + 1}, who it is for`, on: { change: (e) => { s.who = e.target.value; steps(); } } }, ...whos.map(([v, t]) => el('option', { value: v, selected: s.who === v }, t))),
      el('span', {}, i ? 'may fill, of the seats that are left,' : 'may fill, of the seats,'),
      el('select', { ariaLabel: `Step ${i + 1}, how many seats`, on: { change: (e) => set(e.target.value, e.target.value === '%' ? 25 : 1) } }, ...[['all', 'all'], ['%', 'a percentage'], ['n', 'a number']].map(([v, t]) => el('option', { value: v, selected: kind === v }, t))),
      kind !== 'all' && el('input', { type: 'number', min: 0, value: num, ariaLabel: kind === '%' ? 'Percent' : 'Seats', on: { change: (e) => set(kind, Math.max(0, Math.floor(+e.target.value))) } }),
      kind === '%' && el('select', { ariaLabel: 'Rounding', on: { change: (e) => { s.share = `${num}%${e.target.value}`; steps(); } } }, ...[['', '% to the nearest seat'], ['+', '% rounded up'], ['-', '% rounded down']].map(([v, t]) => el('option', { value: v, selected: s.share.endsWith(v || '%') }, t))),
      el('span', { className: 'gb-move' },
        el('button', { type: 'button', className: 'gb-mini', disabled: i === 0, ariaLabel: `Move step ${i + 1} up`, on: { click: () => move(-1) } }, '↑'),
        el('button', { type: 'button', className: 'gb-mini', disabled: i === S.steps.length - 1, ariaLabel: `Move step ${i + 1} down`, on: { click: () => move(1) } }, '↓'),
        el('button', { type: 'button', className: 'gb-mini', disabled: S.steps.length === 1, ariaLabel: `Remove step ${i + 1}`, on: { click: () => { S.steps.splice(i, 1); steps(); } } }, '×')));
  }));
  words();
}
const drawOf = (round) => ({ title: $('title').value.trim() || 'Untitled draw', round, tickets: $('tickets').value, waiting: $('waiting').value, groups: S.groups,
  lists: S.lists.map((l) => ({ name: l.name, seats: +l.seats || 0, stages: S.steps.map((s) => ({ ...s })) })) });

function missing() {
  if (!S.people.length) return 'Add the entries first.';
  const l = S.lists.find((x) => x.seats === '');
  if (l) return `How many seats are there for ${l.name}?`;
  if (!S.steps.some((s) => s.who === '*')) return '';
  return '';
}
function words() {
  const left = S.people.filter((p) => !S.steps.some((s) => s.who === '*' || (s.who !== 'placed' && [...s.who].some((g) => p.groups.includes(g))))).length;
  say('rule-say', left && !S.steps.some((s) => s.who === '*') ? `${count(left, 'entry', 'entries')} can’t get a place, because no step is for them.` : '', true);
  $('practice').disabled = !!missing();
}

// ---------------------------------------------------------------- a practice run, with a number that is already out
async function practice() {
  $('practice').disabled = true;
  try {
    const round = roundAt(Date.now() - 60e3 - Math.random() * 864e5), draw = drawOf(round), entries = S.people.map(plain);
    const a = await fetch(`${API}/round/${round}`), b = await a.json();
    if (!a.ok) throw new Error(b.error || 'The number couldn’t be fetched.');
    const r = run(draw, entries, hash(seal(draw, entries)), b.randomness);
    show($('practice-out'), draw, r, true);
    $('practice-out').firstChild.after(odds(draw, entries));
  } catch (e) { say('rule-say', e.message, true); }
  $('practice').disabled = false;
}
// What each kind of entry can expect from these steps, before anybody is told about them.
function odds(draw, entries) {
  const times = Math.max(100, Math.min(4000, Math.round(1.2e6 / entries.length))), rows = chances(draw, entries, times);
  const pc = (x) => (x >= 0.9995 ? '100%' : `${(x * 100).toFixed(x < 0.1 ? 1 : 0)}%`);
  const name = (g) => [...g].map((c) => draw.groups.find((x) => x.letter === c)?.name || c).join(' and ') || 'No group';
  return el('section', {}, el('h3', {}, 'Chance of a place'),
    el('div', { className: 'gb-table', tabIndex: 0, ariaLabel: 'Chance of a place' }, el('table', {},
      el('thead', {}, el('tr', {}, ...['List', 'Groups', 'Entries', 'With these steps', 'If all were equal'].map((t) => el('th', { scope: 'col' }, t)))),
      el('tbody', {}, ...rows.slice(0, 200).map((r) => el('tr', {}, el('td', {}, draw.lists[r.list - 1].name), el('td', {}, name(r.groups)), el('td', {}, r.n.toLocaleString('en-US')), el('td', {}, el('b', {}, pc(r.chance))),
        el('td', {}, pc(Math.min(1, draw.lists[r.list - 1].seats / entries.filter((e) => e.list === r.list).length)))))))),
    el('p', { className: 'gb-hint' }, `Counted over ${times.toLocaleString('en-US')} practice draws.${draw.lists.some((l) => l.stages.some((s) => s.share !== 'all')) ? ' If a group with a share of the seats does hardly better than the rest, put everyone’s step before its share.' : ''}`));
}
const plain = ({ code, child, list, groups, slips }) => ({ code, child, list, groups, slips });

function show(box, draw, r, trial) {
  const who = new Map(S.people.map((p) => [leafOf(p), p.name]));
  box.replaceChildren(...(trial ? [el('p', { className: 'gb-tag' }, 'Practice')] : []), ...draw.lists.map((l, k) => {
    const mine = r.entries.filter((e) => e.list === k + 1).sort((a, b) => (a.ticket < b.ticket ? -1 : 1));
    const inn = new Set(r.entries.filter((e) => e.list < k + 1 && e.stage !== null).map((e) => e.code));
    const won = mine.filter((e) => e.stage !== null).sort((a, b) => a.stage - b.stage);
    return el('section', {}, el('h3', {}, l.name, el('small', {}, `${count(won.length, 'place')} of ${l.seats}, ${r.lists[k].waiting.length} waiting`)),
      ticketLine(draw, k, r.lists[k].cuts, mine.map((e) => ({ ...e, inn })), { known: true, r: mine.length > 200 ? 3 : 5, label: `${l.name}: who got a place at each step` }),
      el('div', { className: 'gb-two' }, el('div', {}, el('h4', {}, 'Places'), el('ol', {}, ...won.slice(0, 400).map((e) => el('li', {}, who.get(e.leaf))))),
        el('div', {}, el('h4', {}, 'Waiting list'), el('ol', {}, ...r.lists[k].waiting.slice(0, 400).map((h) => el('li', {}, who.get(h)))))));
  }));
  box.hidden = false;
}

// ---------------------------------------------------------------- 3. seal
const kept = () => JSON.stringify({ glassBowl: 1, number: S.number, key: S.key, sealed: S.sealed, head: S.head, rows: S.rows, people: S.people, result: S.result, signature: S.signature }, null, 1);
const linkOf = (code) => `${HOME}?n=${S.number}#${code}`;
// A cell that starts like a formula gets an apostrophe, so a spreadsheet shows it and doesn't run it.
const cell = (c) => { const s = String(c).replace(/^(?=[=+\-@\t])/, "'"); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const csv = (rows) => '\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';

function keep() { save(`${fileName(parse(S.sealed).draw.title)}-KEEP-PRIVATE.json`, kept(), 'application/json'); S.saved = true; $('keep-note').hidden = true; }
function codes() { save(`${fileName(parse(S.sealed).draw.title)}-codes.csv`, csv([[...S.head, 'Code', 'Entry', 'Link'], ...S.rows.map((r, i) => [...S.head.map((_, k) => r[k] || ''), showCode(S.people[i].code), S.people[i].child, linkOf(S.people[i].code)])]), 'text/csv'); }

async function sealNow() {
  const bad = missing(), t = new Date($('at').value).getTime();
  if (bad) return say('seal-say', bad, true);
  if (!t) return say('seal-say', 'When is the draw?', true);
  const draw = drawOf(roundAt(t)), entries = S.people.map(plain), text = seal(draw, entries);
  $('seal').disabled = true; say('seal-say', 'Sealing…');
  try {
    const a = await fetch(`${API}/seal`, { method: 'POST', body: text }), b = await a.json();
    if (!a.ok) throw new Error(b.error);
    if (b.print !== hash(text)) throw new Error('The register got a different list. Try again.');
    Object.assign(S, { number: b.number, key: b.key, sealed: text, saved: false });
    say('seal-say', '');
    sealedView();
  } catch (e) { say('seal-say', e.message || 'The register can’t be reached. Try again.', true); }
  $('seal').disabled = false;
}

let clock;
function sealedView() {
  const f = parse(S.sealed), t = timeOf(f.draw.round);
  for (const id of ['who', 'rule', 'time', 'open-old']) $(id).hidden = true;
  $('done').hidden = false;
  $('done-title').textContent = f.draw.title;
  $('done-number').textContent = `Draw ${S.number}`;
  $('done-when').textContent = when(t);
  $('done-print').textContent = f.print;
  $('done-link').href = $('done-link').textContent = `${HOME}?n=${S.number}`;
  $('keep-note').hidden = S.saved;
  const names = f.draw.lists.length > 1 ? 'your child’s list and groups' : 'your entry';
  $('notice').value = `${f.draw.title}\n\nThe draw is on ${when(t)}. The list is sealed, and nobody can know the number that decides it before then.\n\nYour code is in your letter. Open ${HOME}?n=${S.number} and enter it before the draw to see that ${names} ${f.draw.lists.length > 1 ? 'are' : 'is'} right. If something is wrong, tell us before the draw. Afterwards the same page shows your result.\n\nIf you lose your code, ask us. Nobody else can look it up.`;
  clearInterval(clock);
  if (S.result) return finished();
  const tick = () => { const left = t - Date.now(); $('draw').disabled = left > -2000; $('done-left').textContent = left > 0 ? `In ${away(left)}.` : 'The number is out.'; };
  tick(); clock = setInterval(tick, 1000);
}

// ---------------------------------------------------------------- 4. draw
async function drawNow() {
  $('draw').disabled = true; clearInterval(clock); say('draw-say', 'Fetching the number…');
  try {
    const f = parse(S.sealed), a = await fetch(`${API}/round/${f.draw.round}`), b = await a.json();
    if (!a.ok) throw new Error(b.error || 'The number isn’t out yet. Try again in a few seconds.');
    if (!genuine(f.draw.round, b.randomness, b.signature)) throw new Error('This number isn’t signed by the beacon, so it wasn’t used.');
    const r = run(f.draw, S.people.map(plain), f.print, b.randomness), text = resultText(r, b.signature);
    const c = await fetch(`${API}/draw/${S.number}/result`, { method: 'POST', body: JSON.stringify({ key: S.key, result: text }) }), d = await c.json();
    if (!c.ok) throw new Error(d.error);
    S.result = text; S.signature = b.signature; S.saved = false;
    $('keep-note').hidden = false;
    finished();
  } catch (e) { say('draw-say', e.message || 'The register can’t be reached. Try again.', true); $('draw').disabled = false; }
}
function finished() {
  const f = parse(S.sealed + S.result), r = run(f.draw, S.people.map(plain), f.print, f.result.random);
  $('draw').hidden = $('done-left').hidden = $('before').hidden = true;
  $('after').hidden = false;
  say('draw-say', `The number was ${f.result.random}.`);
  show($('results'), f.draw, r);
  const by = new Map(r.entries.map((e) => [e.leaf, e])), order = new Map();
  f.draw.lists.forEach((_, k) => r.entries.filter((e) => e.list === k + 1).sort((a, b) => (a.ticket < b.ticket ? -1 : a.ticket > b.ticket ? 1 : a.leaf < b.leaf ? -1 : 1)).forEach((e, i) => order.set(e.leaf, i + 1)));
  $('get-results').onclick = () => save(`${fileName(f.draw.title)}-results.csv`, csv([[...S.head, 'Result', 'Waiting list place', 'Order drawn', 'Code', 'Entry', 'Link'], ...S.rows.map((row, i) => {
    const p = S.people[i], e = by.get(leafOf(p)), w = r.lists[p.list - 1].waiting.indexOf(e.leaf) + 1;
    return [...S.head.map((_, k) => row[k] || ''), e.stage === null ? 'Waiting list' : 'Place', w || '', order.get(e.leaf), showCode(p.code), p.child, linkOf(p.code)];
  })]), 'text/csv');
  $('get-open').onclick = () => save(`draw-${S.number}-for-the-observer.txt`, S.sealed + S.result + openText(S.people));
}

// ---------------------------------------------------------------- start
function reopen(text) {
  try {
    const d = JSON.parse(text);
    if (d.glassBowl !== 1) throw 0;
    Object.assign(S, d, { saved: true });
    sealedView();
  } catch { say('old-say', 'This isn’t the private file of a draw.', true); }
}
const read = (input, then) => input.addEventListener('change', async () => { if (input.files[0]) then(await input.files[0].text()); input.value = ''; });
read($('file'), (t) => { $('text').value = t.length < 2e5 ? t : ''; load(t); });
read($('old'), reopen);
let typing;
$('text').addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(() => load($('text').value), 350); });
$('sample').addEventListener('click', () => { $('text').value = SAMPLE; load(SAMPLE); S.lists.forEach((l, i) => { l.seats = [4, 3, 2][i] ?? 2; }); seats(); words(); });
$('add-step').addEventListener('click', () => { S.steps.push({ share: 'all', who: '*' }); steps(); });
$('practice').addEventListener('click', practice);
$('seal').addEventListener('click', sealNow);
$('draw').addEventListener('click', drawNow);
$('get-keep').addEventListener('click', keep);
$('get-codes').addEventListener('click', codes);
$('get-sealed').addEventListener('click', () => save(`draw-${S.number}.txt`, S.sealed));
$('copy').addEventListener('click', async () => { await navigator.clipboard.writeText($('notice').value); $('copy').textContent = 'Copied'; setTimeout(() => { $('copy').textContent = 'Copy'; }, 1500); });
const next = new Date(Date.now() + 7 * 864e5); next.setHours(10, 0, 0, 0);
$('at').value = new Date(next - next.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
addEventListener('beforeunload', (e) => { if (!S.saved) e.preventDefault(); });

const SAMPLE = `Name,Grade,Family,Brother or sister here,Child of staff
Ada Quill,K,Quill,yes,
Ben Quill,2,Quill,yes,
Cleo Marsh,K,Marsh,,
Dev Rao,K,Rao,,yes
Eli Stone,K,Stone,,
Fay Stone,1,Stone,,
Gus Lind,K,Lind,,
Hana Mori,K,Mori,,
Ivo Petrov,K,Petrov,,
Jun Park,1,Park,,
Kit Osei,1,Osei,yes,
Lea Osei,1,Osei,yes,
Max Vale,1,Vale,,
Nia Vale,2,Vale,,
Oto Brand,2,Brand,,
Pia Costa,2,Costa,,
Rex Hahn,K,Hahn,,
Sol Diaz,1,Diaz,,`;
