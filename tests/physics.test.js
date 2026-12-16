import test from 'node:test';
import assert from 'node:assert/strict';
import { createBall, stepPhysics, applyShot, allStopped, legalCuePosition, BALL_R, TABLE_X, TABLE_Z } from '../src/physics.js';

test('shot applies bounded velocity in requested direction', () => {
  const cue = createBall(0, 0, 0, 'cue');
  applyShot(cue, {x:1,z:0}, 0.5);
  assert.ok(cue.vx > 0);
  assert.equal(cue.vz, 0);
  assert.ok(Math.hypot(cue.vx,cue.vz) <= 3.71);
});
test('two balls collide and exchange forward motion', () => {
  const a=createBall(1,-0.08,0), b=createBall(2,0.0,0);
  a.vx=1;
  for(let i=0;i<40;i++) stepPhysics([a,b],1/240);
  assert.ok(b.vx > 0.1, `expected target ball to move, got ${b.vx}`);
});
test('ball rebounds from cushion', () => {
  const b=createBall(1,TABLE_X-BALL_R-.002,0); b.vx=1;
  stepPhysics([b],1/240);
  assert.ok(b.vx <= 0);
});
test('legal cue placement rejects overlaps and out-of-bounds positions', () => {
  const a=createBall(1,0,0);
  assert.equal(legalCuePosition(0.2,0,[a]),true);
  assert.equal(legalCuePosition(0,0,[a]),false);
  assert.equal(legalCuePosition(TABLE_X,0,[a]),false);
});
test('stopped-state recognises stationary balls', () => {
  assert.equal(allStopped([createBall(1,0,0)]),true);
});

test('cue pull power uses locked direction rather than changing aim', async () => {
  const { calculatePullPower } = await import('../src/physics.js');
  const cue = { x: 0, z: 0 };
  const locked = { x: 1, z: 0 };
  const first = calculatePullPower(cue, { x: -0.17, z: 0 }, locked, 1);
  const diagonalDrag = calculatePullPower(cue, { x: -0.17, z: 0.12 }, locked, 1);
  assert.equal(first, diagonalDrag);
  assert.ok(first > 0 && first < 1);
});
test('cue sensitivity changes power response without changing aim vector', async () => {
  const { calculatePullPower } = await import('../src/physics.js');
  const cue = { x: 0, z: 0 };
  const locked = { x: 0, z: -1 };
  const low = calculatePullPower(cue, { x: 0, z: 0.17 }, locked, 0.5);
  const high = calculatePullPower(cue, { x: 0, z: 0.17 }, locked, 1.5);
  assert.ok(high > low);
  assert.deepEqual(locked, { x: 0, z: -1 });
});

test('cue power is zero at pull start and increases only with backward drag', async () => {
  const { calculatePullPower } = await import('../src/physics.js');
  const start = { x: 0.2, z: 0.1 };
  const locked = { x: 1, z: 0 };
  assert.equal(calculatePullPower(start, start, locked, 1), 0);
  assert.ok(calculatePullPower(start, { x: -0.1, z: 0.1 }, locked, 1) > 0);
});

test('break cue placement is restricted to the left kitchen area', async () => {
  const { isInBreakKitchen } = await import('../src/physics.js');
  assert.equal(isInBreakKitchen(-0.86, 0), true);
  assert.equal(isInBreakKitchen(-1.10, 0.30), true);
  assert.equal(isInBreakKitchen(0, 0), false);
  assert.equal(isInBreakKitchen(-0.40, 0), false);
  assert.equal(isInBreakKitchen(-0.86, 0.60), false);
});

test('front-side aim keeps power when the pointer is pulled backwards', async () => {
  const { calculatePullPower } = await import('../src/physics.js');
  const lockedDirection = { x: 1, z: 0 };
  const frontStart = { x: 0.25, z: 0 };
  const shortPull = calculatePullPower(frontStart, { x: 0.15, z: 0 }, lockedDirection);
  const strongPull = calculatePullPower(frontStart, { x: -0.09, z: 0 }, lockedDirection);
  assert.ok(shortPull > 0);
  assert.ok(strongPull > shortPull);
  assert.ok(strongPull <= 1);
});
