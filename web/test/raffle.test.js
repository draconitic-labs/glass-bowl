// A raffle: every ticket has the same chance at every prize, and the file of one passes the whole check.
import { test } from 'node:test';
import assert from 'node:assert';
import { check, drawNumbers, hash, numbersOf, openText, parse, raffle, resultText, seal } from '../src/bowl.js';

const make = (prizes, from, to, unsold) => { const { draw, entries } = raffle('A raffle', 1000, prizes, from, to, new Set(unsold)); return parse(seal(draw, entries)); };
test('the numbers are read back', () => {
  assert.deepEqual(numbersOf(make(1, 5, 12, [7, 8])), [5, 6, 9, 10, 11, 12]);
  assert.equal(numbersOf(parse(seal({ title: 'x', round: 1, tickets: 'each', waiting: 'tickets', groups: [], lists: [{ name: 'Tickets 1 to 3', seats: 1, stages: [{ share: 'all', who: '*' }] }] }, [{ code: 'AAAAAAAAAAAAAAAA', child: 1, list: 1, groups: '', slips: 1 }]))), null);
});
test('the whole file passes', () => {
  const f = make(3, 1, 200, [41]), r = drawNumbers(f, numbersOf(f), hash('a number'));
  assert.equal(new Set(r.order).size, 199); assert.ok(!r.order.includes(41));
  const whole = f.sealed + resultText(r.result, '') + openText(r.entries);
  assert.equal(check(parse(whole)), '');
  assert.deepEqual(r.result.entries.filter((e) => e.stage === 0).map((e) => +e.code).sort((a, b) => a - b), r.order.slice(0, 3).sort((a, b) => a - b));
});
test('every ticket has the same chance at every prize', () => {
  const f = make(2, 1, 10), n = numbersOf(f), first = Array(11).fill(0), second = Array(11).fill(0), N = 20000;
  for (let i = 0; i < N; i++) { const { order } = drawNumbers(f, n, hash('n' + i)); first[order[0]]++; second[order[1]]++; }
  for (const c of [first, second]) assert.ok(c.slice(1).reduce((s, x) => s + (x - N / 10) ** 2 / (N / 10), 0) < 27.9);
});
