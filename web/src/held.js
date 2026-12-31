// Who holds each number in a raffle that somebody else draws. The sealed text has one line for each
// number, in order, so a number can't have two holders. A dash is a number that nobody bought.
import { hash } from './bowl.js';

const FIRST = 'glass-bowl-holders 1';
export const isHeld = (text) => text.startsWith(FIRST + '\n');
// Only letters and digits count in a name, so accents, apostrophes and spaces can't cause a mismatch.
export const plain = (s) => s.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
export const holder = (key, n, name) => hash(`holder ${key} ${n} ${plain(name)}`);

// held: a Map from each number that was sold to a name
export function sealHeld(title, round, from, to, key, held) {
  const out = [FIRST, `title ${title.replace(/\s+/g, ' ').trim().slice(0, 120)}`, `round ${round}`, `numbers ${from} ${to}`];
  for (let n = from; n <= to; n++) out.push(held.has(n) ? holder(key, n, held.get(n)) : '-');
  return out.join('\n') + '\n';
}
export function parseHeld(text) {
  const [, title, round, numbers, ...lines] = text.split('\n'), [from, to] = numbers.slice(8).split(' ').map(Number);
  lines.pop();
  if (lines.length !== to - from + 1) throw new Error('The sealed list is cut short.');
  return { title: title.slice(6), round: +round.slice(6), from, to, lines, sold: lines.filter((l) => l !== '-').length, print: hash(text) };
}
// 'yes', 'other' (sealed to another name), 'unsold' or 'none' (no such number)
export function whose(file, key, n, name) {
  const line = file.lines[n - file.from];
  return !(n >= file.from && n <= file.to) ? 'none' : line === '-' ? 'unsold' : line === holder(key, n, name) ? 'yes' : 'other';
}

// "12 Jane Smith", "13-17, 40 Omar Reyes" or two columns from a spreadsheet
export function readHeld(text, from, to) {
  const held = new Map(), one = '\\d{1,9}(?:\\s*[-–]\\s*\\d{1,9})?', some = `(${one}(?:\\s*[,;]\\s*${one})*)`;
  const columns = new RegExp(`^"?${some}"?\\s*(?:\\t|,(?="))(.+)$`), line = new RegExp(`^${some}[\\s,;:.]+([^\\s,;:.]*[^\\d\\s,;:.–-].*|\\d.*[^\\d\\s,;:.–-].*)$`);
  text.split(/\r?\n/).forEach((raw, i) => {
    const s = raw.replace(/#/g, '').trim(), at = `Line ${i + 1}`;
    // Two kinds of spreadsheet row: the headings, and a number with no name, which nobody bought.
    if (!s || (i === 0 && !/\d/.test(s)) || /^\s*"?\d+"?\s*[\t,][\s"]*$/.test(raw)) return;
    const m = columns.exec(s) || line.exec(s), name = m && m[2].replace(/"/g, '').replace(/\s+/g, ' ').trim();
    if (!name || !plain(name)) throw new Error(/^[^\d"]/.test(s) ? `${at} doesn’t start with a number.` : `${at} has no name.`);
    for (const p of m[1].split(/[,;]/)) {
      const [a, b = a] = p.split(/[-–]/).map(Number);
      if (a < from || b > to || b < a) throw new Error(`${at}: ${p.trim()} isn’t between ${from} and ${to}.`);
      for (let n = a; n <= b; n++) {
        if (held.has(n)) throw new Error(`${at}: ${n} already belongs to ${held.get(n)}.`);
        held.set(n, name);
      }
    }
  });
  return held;
}
// "3, 90-95" from 3, 90, 91, 92, 93, 94, 95
export function runs(numbers) {
  const out = [];
  for (const n of numbers) if (out.length && out.at(-1)[1] === n - 1) out.at(-1)[1] = n; else out.push([n, n]);
  return out.map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`)).join(', ');
}
