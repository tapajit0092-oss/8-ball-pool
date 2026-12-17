import test from 'node:test';
import assert from 'node:assert/strict';
import { continueTouchAimPoint } from '../src/touchAim.js';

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
