// Holders: every number has one line, only the sealed name fits it, and the register takes nothing else.
import { test } from 'node:test';
import assert from 'node:assert';
import { createHash, webcrypto } from 'node:crypto';
import { roundAt } from '../src/bowl.js';
import { isHeld, parseHeld, readHeld, runs, sealHeld, whose } from '../src/held.js';
import register from '../../register/worker.js';

const key = '0123456789ABCDEF', held = readHeld('Number\tName\n12 Jane Smith\n13-17, 40 Omar Reyes\n18\tLi Wei\n\n"19","3 Brothers Pizza"\n', 1, 50);
const text = sealHeld('A raffle', roundAt(Date.now() + 864e5), 1, 50, key, held);

test('the list is read as it was pasted', () => {
  assert.deepEqual([...held.keys()], [12, 13, 14, 15, 16, 17, 40, 18, 19]);
  assert.equal(held.get(40), 'Omar Reyes'); assert.equal(held.get(18), 'Li Wei'); assert.equal(held.get(19), '3 Brothers Pizza');
  assert.throws(() => readHeld('1 A\n1 B', 1, 9), /Line 2: 1 already belongs to A/); assert.throws(() => readHeld('10 A', 1, 9), /isn’t between/);
  assert.throws(() => readHeld('Jane 4', 1, 9), /doesn’t start with a number/); assert.throws(() => readHeld('4', 1, 9), /has no name/); assert.throws(() => readHeld('4, 5', 1, 9), /has no name/); assert.throws(() => readHeld('4, 5, 6-7', 1, 9), /has no name/);
  assert.equal(readHeld('7 2nd Street Club', 1, 9).get(7), '2nd Street Club'); assert.equal(readHeld('7. O’Neil, Áine', 1, 9).get(7), 'O’Neil, Áine'); assert.equal(readHeld('5\t\n6,\n"7",""', 1, 9).size, 0);
  assert.equal(runs([1, 2, 3, 7, 9, 10]), '1–3, 7, 9–10');
});
test('only the sealed name fits a number', () => {
  assert.ok(isHeld(text));
  const f = parseHeld(text);
  assert.equal(f.sold, 9); assert.equal(f.lines.length, 50);
  for (const s of [' jane  SMITH', 'Jane-Smith', 'Jáne Smith.']) assert.equal(whose(f, key, 12, s), 'yes'); assert.equal(whose(f, key, 12, 'Omar Reyes'), 'other'); assert.equal(whose(f, key, 13, 'Jane Smith'), 'other');
  assert.equal(whose(f, key, 11, 'Jane Smith'), 'unsold'); assert.equal(whose(f, key, 51, 'Jane Smith'), 'none'); assert.equal(whose(f, '0123456789ABCDEG', 12, 'Jane Smith'), 'other');
  // The recipe in FORMAT.md, without this program.
  assert.equal(text.split('\n')[4 + 12 - 1], createHash('sha256').update(`holder ${key} 12 janesmith`).digest('hex'));
});

const rows = [], DB = { prepare: (sql) => ({ bind: (...a) => ({ run: async () => {}, first: async () => {
  if (/INTO calls/.test(sql)) return { n: 1 };
  if (/WHERE print/.test(sql)) return rows.find((r) => r.print === a[0]) || null;
  if (/INTO draws/.test(sql)) { const [at, print, round, entries, sealed, k] = a; rows.push({ n: rows.length + 1, at, print, round, entries, sealed, key: k, result: null }); return { n: rows.length }; }
  if (/WHERE n =/.test(sql)) return rows[a[0] - 1] || null;
} }) }) };
globalThis.crypto ??= webcrypto;
const send = async (path, body) => { const a = await register.fetch(new Request('https://x/glass-bowl/api/' + path, { method: 'POST', body }), { DB }, { waitUntil() {} }); return { status: a.status, ...(await a.json()) }; };
test('the register keeps it, and refuses anything else', async () => {
  const a = await send('seal', text);
  assert.equal(a.status, 200); assert.equal(a.print, parseHeld(text).print); assert.equal(rows[0].entries, 9); assert.equal(rows[0].sealed, text);
  const L = text.split('\n'), put = (i, s) => L.map((l, j) => (j === i ? s : l)).join('\n');
  for (const bad of [put(4, 'Jane Smith'), put(3, 'numbers 1 51'), put(3, 'numbers 50 1'), put(1, 'title see https://example.com'), put(2, 'round 1'), text + 'x\n', text.slice(0, -1), L.map((l, i) => (i > 3 && l ? '-' : l)).join('\n')])
    assert.equal((await send('seal', bad)).status, 400, bad.slice(0, 90));
  assert.equal((await send('seal', ['glass-bowl-holders 1', 'title x', L[2], 'numbers 1 20001', ...Array(20001).fill('a'.repeat(64)), ''].join('\n'))).status, 413);
  assert.equal((await send('draw/1/result', JSON.stringify({ key: a.key, result: 'result\n' }))).status, 400);
});
