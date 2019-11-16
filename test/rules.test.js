import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BOX_W,
  PALLET_X,
  PALLET_W,
  PERFECT_TOL,
  FALL_T,
  CRANE_MIN_X,
  CRANE_MAX_X,
  SPEED_BASE,
  SPEED_STEP,
  SPEED_MAX,
  craneSpeed,
  stepCrane,
  landingX,
  evaluateLanding,
  scoreLanding,
} from '../src/rules.js';

test('perfect and normal landings on the pallet', () => {
  assert.deepEqual(evaluateLanding([], PALLET_X).result, 'ok');
  assert.equal(evaluateLanding([], PALLET_X).perfect, true);
  assert.equal(evaluateLanding([], PALLET_X + PERFECT_TOL).perfect, true);
  assert.equal(evaluateLanding([], PALLET_X - PERFECT_TOL - 0.01).perfect, false);
});

test('perfect is judged against the supporting box, not the pallet', () => {
  const stack = [PALLET_X + 20];
  assert.equal(evaluateLanding(stack, PALLET_X + 20).perfect, true);
  assert.equal(evaluateLanding(stack, PALLET_X + 20 + PERFECT_TOL).perfect, true);
  const r = evaluateLanding(stack, PALLET_X);
  assert.equal(r.result, 'ok');
  assert.equal(r.perfect, false);
});

test('slightly off-center box stays and keeps its actual offset', () => {
  const r = evaluateLanding([PALLET_X], PALLET_X + 30);
  assert.equal(r.result, 'ok');
  assert.equal(r.offset, 30);
});

test('no overlap at impact is a miss', () => {
  assert.equal(evaluateLanding([PALLET_X], PALLET_X + BOX_W).result, 'miss');
  assert.equal(evaluateLanding([PALLET_X], PALLET_X - BOX_W - 5).result, 'miss');
  assert.equal(evaluateLanding([], PALLET_X + (BOX_W + PALLET_W) / 2 + 1).result, 'miss');
});

test('overlapping but overhanging past half width topples', () => {
  const r = evaluateLanding([PALLET_X], PALLET_X + BOX_W / 2 + 5);
  assert.equal(r.result, 'unstable');
  assert.equal(r.failIndex, 1);
  assert.equal(r.dir, 1);
  // exactly at the edge is still supported (inclusive)
  assert.equal(evaluateLanding([PALLET_X], PALLET_X + BOX_W / 2).result, 'ok');
});

test('combined center of mass is checked at every contact', () => {
  // Each box is offset 40 from the one below: every single contact is fine on its
  // own, but the boxes above contact 1 eventually lean past it.
  const s = [PALLET_X];
  let x = PALLET_X;
  let r;
  for (let i = 0; i < 6; i++) {
    x += 40;
    r = evaluateLanding(s, x);
    if (r.result !== 'ok') break;
    s.push(x);
  }
  assert.equal(r.result, 'unstable');
  assert.ok(r.failIndex < s.length, 'a lower contact failed, not just the top one');
  assert.equal(r.dir, 1);
});

test('a counterweight can rescue a lean', () => {
  const s = [PALLET_X, PALLET_X + 40];
  // leaning further right would fail lower down; leaning back left is stable
  assert.equal(evaluateLanding(s, PALLET_X + 80).result, 'unstable');
  assert.equal(evaluateLanding(s, PALLET_X + 5).result, 'ok');
});

test('scoring: +1 normal, +2/+3/+4 for successive perfects, normal resets', () => {
  let streak = 0;
  const pts = [];
  for (const p of [false, true, true, true, false, true]) {
    const r = scoreLanding(streak, p);
    streak = r.streak;
    pts.push(r.points);
  }
  assert.deepEqual(pts, [1, 2, 3, 4, 1, 2]);
});

test('crane speeds up every 10 boxes and caps', () => {
  assert.equal(craneSpeed(0), SPEED_BASE);
  assert.equal(craneSpeed(9), SPEED_BASE);
  assert.equal(craneSpeed(10), SPEED_BASE + SPEED_STEP);
  assert.equal(craneSpeed(25), SPEED_BASE + 2 * SPEED_STEP);
  assert.equal(craneSpeed(10000), SPEED_MAX);
});

test('crane bounces between its limits', () => {
  let c = { x: CRANE_MAX_X - 1, dir: 1 };
  c = stepCrane(c.x, c.dir, 100, 0.05);
  assert.equal(c.dir, -1);
  assert.ok(c.x <= CRANE_MAX_X);
  c = stepCrane(CRANE_MIN_X + 1, -1, 100, 0.05);
  assert.equal(c.dir, 1);
  assert.ok(c.x >= CRANE_MIN_X);
});

test('box inherits crane velocity', () => {
  assert.equal(landingX(100, 0), 100);
  assert.ok(Math.abs(landingX(100, 120) - (100 + 120 * FALL_T)) < 1e-9);
});
