import { test } from 'node:test';
import assert from 'node:assert';
import { genuine } from '../src/beacon.js';
import { roundAt, timeOf } from '../src/bowl.js';

const R = 35299064, V = '5b1bf3354c097b01e74264565738a5839906a2d499903524ecb6e507c24784a1',
  S = 'ab1fc72c4d64e421d30775b526fd850a487a3a681fd7a73847b101e52f60628c5b2c56e7f9a6070d0ce179be9c5f0714';
test('a published number is genuine, and only for its own round', () => {
  assert.ok(genuine(R, V, S));
  assert.ok(!genuine(R + 1, V, S));
  assert.ok(!genuine(R, V.replace('5b', '5c'), S));
  assert.ok(!genuine(R, V, S.replace('ab1f', 'ab1e')));
});
test('rounds and times', () => {
  assert.equal(new Date(timeOf(1)).toISOString(), '2023-08-23T15:09:27.000Z');
  assert.equal(roundAt(timeOf(R)), R);
  assert.equal(roundAt(timeOf(R) + 1), R + 1);
});
