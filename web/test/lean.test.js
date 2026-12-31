// The rule in JavaScript against the checker proved in Lean, on random draws of every shape.
import { test } from 'node:test';
import assert from 'node:assert';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { check, find, hash, newCode, openText, own, parse, resultText, run, seal } from '../src/bowl.js';

const BIN = new URL('../../lean/.lake/build/bin/bowl-check', import.meta.url).pathname;
const dir = mkdtempSync(join(tmpdir(), 'bowl-'));
const lean = (text) => { const f = join(dir, 'x.txt'); writeFileSync(f, text); return spawnSync(BIN, [f], { encoding: 'utf8' }); };
const rnd = (n) => Math.floor(Math.random() * n), pick = (a) => a[rnd(a.length)];

export function made() {
  const letters = 'ABC'.slice(0, rnd(4));
  const groups = [...letters].map((letter) => ({ letter, name: 'Group ' + letter }));
  const lists = Array.from({ length: 1 + rnd(3) }, (_, i) => ({
    name: 'List ' + (i + 1), seats: rnd(9),
    stages: Array.from({ length: 1 + rnd(4) }, () => ({
      share: pick(['all', 'all', String(rnd(5)), '25%', '10%+', '50%-']),
      who: pick(['*', 'placed', ...(letters ? [pick([...letters]), letters] : [])]),
    })),
  }));
  const entries = [];
  for (let f = 1 + rnd(14); f > 0; f--) {
    const code = newCode(), kids = rnd(3) ? 1 : 1 + rnd(3);
    for (let child = 1; child <= kids; child++)
      entries.push({ code, child, list: 1 + rnd(lists.length), groups: [...letters].filter(() => rnd(3) === 0).join(''), slips: rnd(5) ? 1 : 1 + rnd(3) });
  }
  return [{ title: 'Test', round: 1 + rnd(1e6), tickets: pick(['family', 'each']), waiting: pick(['groups', 'tickets']), groups, lists }, entries];
}
export function whole(draw, entries) {
  const sealed = seal(draw, entries), random = hash(String(Math.random()));
  const r = run(draw, entries, hash(sealed), random);
  return [sealed + resultText(r, '00') + openText(entries), r];
}

test('Lean agrees, and so does each family with only its code', () => {
  for (let i = 0; i < 1500; i++) {
    const [draw, entries] = made(), [text, r] = whole(draw, entries);
    const l = lean(text);
    assert.equal(l.status, 0, l.stderr + text);
    const file = parse(text);
    assert.equal(check(file), '');
    for (const code of new Set(entries.map((e) => e.code))) {
      const mine = find(file, code);
      assert.equal(mine.length, entries.filter((e) => e.code === code).length);
      for (const e of own(file, mine)) assert.equal(e.stage, r.entries.find((x) => x.leaf === e.leaf).stage);
    }
  }
});

test('a changed result is refused by both', () => {
  let seen = 0;
  for (let i = 0; i < 1500; i++) {
    const [draw, entries] = made(), [text] = whole(draw, entries);
    const lines = text.split('\n');
    const at = pick(lines.map((l, i) => [l, i]).filter(([l]) => /^(cuts|offers|waiting \d+ \S+ |random|[0-9A-Z]{16} )/.test(l)))[1];
    const w = lines[at].split(' ');
    if (w[0] === 'cuts') { const j = 2 + rnd(w.length - 2); w[j] = pick(['all', 'none', hash('x' + i)]); }
    else if (w[0] === 'offers') w[2] = String(+w[2] + 1);
    else if (w[0] === 'waiting') w.splice(2, 2, w[3], w[2]);
    else if (w[0] === 'random') w[1] = hash('y' + i);
    else w[3] = w[3] === '-' ? 'A' : '-';
    const was = lines[at]; lines[at] = w.join(' ');
    if (lines[at] === was) continue;
    const bad = lines.join('\n'), js = check(parse(bad)), l = lean(bad);
    // Two cut-offs can split the same people in the same way. Lean accepts either one.
    if (l.status === 0) { assert.match(was, /^(cuts|random)/); continue; }
    assert.notEqual(js, '', bad); seen++;
  }
  assert.ok(seen > 700, String(seen));
});
