import test from 'node:test';
import assert from 'node:assert/strict';
import { continueTouchAimPoint, getTouchAimDirection } from '../src/touchAim.js';

test('resumed touch aim starts at the saved aim point regardless of new touch position', () => {
  const savedAimPoint = { x: 0.4, z: -0.2 };
  const touchStartPoint = { x: -0.6, z: 0.8 };

  const point = continueTouchAimPoint(touchStartPoint, touchStartPoint, savedAimPoint);
  assert.ok(Math.abs(point.x - savedAimPoint.x) < 1e-12);
  assert.ok(Math.abs(point.z - savedAimPoint.z) < 1e-12);
});

test('resumed touch aim applies only the new drag movement to the saved aim point', () => {
  const savedAimPoint = { x: 0.4, z: -0.2 };
  const touchStartPoint = { x: -0.6, z: 0.8 };
  const pointerPoint = { x: -0.3, z: 0.6 };

  const point = continueTouchAimPoint(pointerPoint, touchStartPoint, savedAimPoint);
  assert.ok(Math.abs(point.x - 0.7) < 1e-12);
  assert.ok(Math.abs(point.z + 0.4) < 1e-12);
});

test('touch cue sensitivity scales the aim angle change', () => {
  const startDirection = { x: 1, z: 0 };
  const startPoint = { x: 1, z: 0 };
  const pointerPoint = { x: 0, z: 1 };
  const cuePoint = { x: 0, z: 0 };
  const low = getTouchAimDirection(startDirection, startPoint, pointerPoint, cuePoint, 0.5);
  const normal = getTouchAimDirection(startDirection, startPoint, pointerPoint, cuePoint, 1);
  const high = getTouchAimDirection(startDirection, startPoint, pointerPoint, cuePoint, 1.5);

  assert.ok(Math.abs(Math.atan2(low.z, low.x) - Math.PI / 4) < 1e-12);
  assert.ok(Math.abs(Math.atan2(normal.z, normal.x) - Math.PI / 2) < 1e-12);
  assert.ok(Math.abs(Math.atan2(high.z, high.x) - (3 * Math.PI) / 4) < 1e-12);
});

test('touch aiming remains responsive when a drag starts near the cue ball', () => {
  const direction = getTouchAimDirection(
    { x: 1, z: 0 },
    { x: 0.01, z: 0 },
    { x: 0, z: 1 },
    { x: 0, z: 0 },
    1
  );

  assert.ok(Math.abs(direction.x) < 1e-12);
  assert.ok(Math.abs(direction.z - 1) < 1e-12);
});
