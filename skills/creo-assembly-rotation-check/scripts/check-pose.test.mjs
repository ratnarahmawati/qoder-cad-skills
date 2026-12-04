import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { comparePose } from './check-pose.mjs';

const cli = fileURLToPath(new URL('./check-pose.mjs', import.meta.url));

function run(...args) {
  const result = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', timeout: 3000 });
  assert.ifError(result.error);
  return result;
}

test('matches the synthetic +45 degree pose within tolerance', () => {
  assert.equal(comparePose(45, 44.8, 0.25).withinTolerance, true);
});

test('rejects the opposite side of the same unsigned angle', () => {
  const result = comparePose(45, -45, 0.25);
  assert.equal(result.withinTolerance, false);
  assert.equal(result.signedErrorDeg, -90);
});

test('wraps equivalent directions and chooses the short signed error', () => {
  assert.equal(comparePose(-10, 350, 0).withinTolerance, true);
  assert.equal(comparePose(359, 1, 2).signedErrorDeg, 2);
  assert.equal(comparePose(1, 359, 2).signedErrorDeg, -2);
});

test('includes decimal tolerance boundaries without hiding an actual overrun', () => {
  assert.equal(comparePose(45, 45.1, 0.1).withinTolerance, true);
  assert.equal(comparePose(45, 45.1001, 0.1).withinTolerance, false);
  assert.equal(comparePose(45, 45.000000000001, 0).withinTolerance, false);
});

test('does not assign a direction to an exactly opposite pose', () => {
  const result = comparePose(0, 180, 90);
  assert.equal(result.signedErrorDeg, null);
  assert.equal(result.absoluteErrorDeg, 180);
  assert.equal(result.withinTolerance, false);
});

test('rejects nonfinite values and out-of-range tolerance', () => {
  assert.throws(() => comparePose(Infinity, 45, 1), RangeError);
  assert.throws(() => comparePose(45, 45, -1), RangeError);
  assert.throws(() => comparePose(45, 45, 180), RangeError);
});

test('CLI emits JSON and distinguishes a match from a mismatch', () => {
  for (const [status, measured] of [[0, '44.8'], [2, '-45']]) {
    const result = run('45', measured, '0.25');
    assert.equal(result.status, status, result.stderr);
    assert.equal(JSON.parse(result.stdout).withinTolerance, status === 0);
  }
});

test('CLI requires three plain decimal degree arguments', () => {
  for (const args of [['45', '45'], ['45', '45rad', '0.25'], ['0x2d', '45', '0.25'], ['45', '45', '-1']]) {
    const result = run(...args);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /Usage:|tolerance/);
  }
});
