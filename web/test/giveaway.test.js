// A giveaway: the same name always gives the same code, a name on the list can be looked up, and the file passes the check.
import { test } from 'node:test';
import assert from 'node:assert';
import { check, find, giveaway, hash, isGiveaway, nameCode, openText, own, parse, resultText, run, seal } from '../src/bowl.js';

const key = '0123456789ABCDEF', people = Array.from({ length: 60 }, (_, i) => ({ name: `person ${i}`, times: 1 + (i % 3) }));
const made = (random) => {
  const { draw, entries } = giveaway('A giveaway', 1000, 4, key, people), f = parse(seal(draw, entries)), r = run(f.draw, entries, f.print, random);
  return { r, file: parse(f.sealed + resultText(r, '') + openText(entries)) };
};
test('how a name is written makes no difference', () => {
  for (const s of ['@Ada_Quill', ' ada_quill ', 'ADA_QUILL', 'ada\u200b_quill']) assert.equal(nameCode(key, s), nameCode(key, 'ada_quill'));
  for (const s of ['O’Neil@example.com', "O'NEIL@example.com ", 'oʼneil@example.com']) assert.equal(nameCode(key, s), nameCode(key, "o'neil@example.com"));
  assert.notEqual(nameCode(key, 'ada quill'), nameCode(key, 'adaquill'));
  assert.notEqual(nameCode('0123456789ABCDEG', 'ada'), nameCode(key, 'ada'));
  assert.match(nameCode(key, 'Zoë 🎉'), /^[0-9A-HJKMNP-TV-Z]{16}$/);
});
test('each name finds its own result, and the whole file passes', () => {
  const { r, file } = made(hash('a number'));
  assert.ok(isGiveaway(file.draw)); assert.equal(check(file), '');
  const won = people.filter((p) => { const e = find(file, nameCode(key, p.name)); assert.equal(e.length, 1); assert.equal(e[0].slips, p.times); return own(file, e)[0].stage !== null; });
  assert.equal(won.length, 4); assert.equal(r.lists[0].offers, 4);
  assert.equal(find(file, nameCode(key, 'somebody else')).length, 0);
});
test('three entries win more often than one, and nobody wins twice', () => {
  const wins = [0, 0, 0];
  for (let i = 0; i < 3000; i++) { const { r } = made(hash('n' + i)); const w = r.entries.filter((e) => e.stage !== null); assert.equal(new Set(w.map((e) => e.code)).size, 4); for (const e of w) wins[e.slips - 1]++; }
  // 4 places for 20 people with one slip, 20 with two and 20 with three: about 1 : 2 : 3, a little flatter.
  assert.ok(wins[1] / wins[0] > 1.75 && wins[1] / wins[0] < 2.15, wins.join()); assert.ok(wins[2] / wins[0] > 2.55 && wins[2] / wins[0] < 3.15, wins.join());
});
