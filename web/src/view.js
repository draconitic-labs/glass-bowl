// Shared pieces of the pages: small DOM helpers, the rule in words, and the ticket line.
import { takes } from './bowl.js';

export const $ = (id) => document.getElementById(id);
export function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'on') for (const [n, f] of Object.entries(v)) e.addEventListener(n, f);
    else if (k in e && k !== 'list') e[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...kids.filter((x) => x !== null && x !== undefined && x !== false));
  return e;
}
const NS = 'http://www.w3.org/2000/svg';
export function svg(tag, attrs = {}, ...kids) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  e.append(...kids);
  return e;
}

export const count = (n, one, many = one + 's') => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
export const when = (ms, short) => new Date(ms).toLocaleString(undefined, short
  ? { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }
  : { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
export function away(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 90) return count(s, 'second');
  if (s < 5400) return count(Math.round(s / 60), 'minute');
  if (s < 129600) return count(Math.round(s / 3600), 'hour');
  return count(Math.round(s / 86400), 'day');
}

export function save(name, text, type = 'text/plain') {
  const a = el('a', { href: URL.createObjectURL(new Blob([text], { type: type + ';charset=utf-8' })), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1e4);
}
export const fileName = (s) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'draw';

// ---- what people typed when they entered: a name, a username or an email address ----
export const EMAIL = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;
const kindOf = (s) => (EMAIL.test(s) ? 'email address' : s.startsWith('@') ? 'username' : 'name');
export const kinds = (all) => ['name', 'username', 'email address'].filter((k) => all.some((s) => kindOf(s) === k)).join(', ').replace(/, ([^,]*)$/, ' or $1');
// An address with something else beside it. Nobody would type that to find themselves.
export const crowded = (s) => !EMAIL.test(s.replace(/^@/, '')) && /[^\s@]@[^\s@]+\.[^\s@]/.test(s);

// ---- the rule in words ----
export function whoWords(who, groups) {
  if (who === '*') return 'everyone still waiting';
  if (who === 'placed') return 'anyone whose brother or sister just got a place on an earlier list';
  const names = [...who].map((g) => groups.find((x) => x.letter === g)?.name || g);
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names.at(-1)}` : names[0];
}
export function shareWords(share, left = 'the seats that are left') {
  if (share === 'all') return `all ${left}`;
  const p = /^(\d+)%([+-]?)$/.exec(share);
  if (p) return `${p[1]}% of ${left}${{ '+': ', rounded up', '-': ', rounded down', '': '' }[p[2]]}`;
  return `up to ${share} of ${left}`;
}
export const stageWords = (s, groups, first) => `For ${whoWords(s.who, groups)}: ${shareWords(s.share, first ? 'the seats' : 'the seats that are left')}.`;

// ---- the ticket line ----
// Tickets run from the lowest on the left to the highest on the right. Each step has its own line,
// with a mark at its cut-off. Whoever is left of the mark is in.
const at = (hex) => parseInt(hex.slice(0, 8), 16) / 0x100000000;
export function ticketLine(draw, k, cuts, dots, opts = {}) {
  const slim = innerWidth < 700, all = draw.lists[k].stages, show = opts.steps || all.map((_, i) => i), W = slim ? 440 : 960, H = slim ? 72 : 58, L = 8, R = 8, w = W - L - R;
  const root = svg('svg', { viewBox: `0 0 ${W} ${show.length * H + 6}`, class: 'gb-line', role: 'img', 'aria-label': opts.label || '' });
  show.forEach((i, row) => {
    const s = all[i], y = row * H + 38, c = cuts?.[i];
    const x = c === undefined || c === 'none' ? L : c === 'all' ? W - R : L + at(c) * w;
    const g = svg('g', { class: 'step' });
    const label = svg('text', { x: L, y: y - 20, class: 'name' });
    const words = `${i + 1}. ${whoWords(s.who, draw.groups)}`.replace(/^(\d+\. )(.)/, (_, a, b) => a + b.toUpperCase());
    label.textContent = slim && words.length > 56 ? words.slice(0, 54).trimEnd() + '…' : words;
    g.append(label, svg('line', { x1: L, x2: W - R, y1: y, y2: y, class: 'track' }));
    if (c !== undefined) {
      if (c !== 'none') g.append(svg('line', { x1: L, x2: x, y1: y, y2: y, class: 'in' }));
      g.append(svg('line', { x1: x, x2: x, y1: y - 11, y2: y + 11, class: 'cut' }));
      const t = svg('text', { x: W - R, y: slim ? y + 25 : y - 20, class: 'end', 'text-anchor': 'end' });
      t.textContent = opts.known && !dots.some((d) => (d.stage === null || d.stage >= i) && takes(s.who, d, d.inn || new Set())) ? 'nobody at this step' : c === 'all' ? 'everyone gets in' : c === 'none' ? 'no seats left' : '';
      g.append(t);
    }
    for (const d of dots) {
      if (d.stage !== null && d.stage < i) continue;
      if (!takes(s.who, d, d.inn || new Set())) continue;
      g.append(svg('circle', { cx: L + at(d.ticket) * w, cy: y, r: opts.r || 5, class: `dot${d.stage === i ? ' won' : ''}${d.mine ? ' mine' : ''}` }));
    }
    root.append(g);
  });
  return root;
}
