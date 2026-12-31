// The counted chances against exact ones: 20 seats, a quarter of them for a group of 40 out of 100.
import { test } from 'node:test';
import assert from 'node:assert';
import { chances } from '../src/bowl.js';

const entries = Array.from({ length: 100 }, (_, i) => ({ code: String(i), child: 1, list: 1, groups: i < 40 ? 'A' : '', slips: 1 }));
const draw = (...stages) => ({ tickets: 'each', waiting: 'groups', groups: [{ letter: 'A', name: 'A' }], lists: [{ name: 'L', seats: 20, stages }] });
const near = (d, group, others) => {
  const [a, b] = chances(d, entries, 20000);
  assert.ok(Math.abs(a.chance - group) < 0.004 && Math.abs(b.chance - others) < 0.004, `${a.chance} ${b.chance}`);
};
// The first pair is exact too, from reading the tickets off one at a time.
test('the share first', () => near(draw({ share: '25%', who: 'A' }, { share: 'all', who: '*' }), 0.2011, 0.1993));
test('the share last', () => near(draw({ share: '15', who: '*' }, { share: 'all', who: 'A' }), 11 / 40, 9 / 60));
