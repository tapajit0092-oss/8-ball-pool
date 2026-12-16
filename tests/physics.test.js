import test from 'node:test';
import assert from 'node:assert/strict';
import { createBall, stepPhysics, applyShot, allStopped, legalCuePosition, BALL_R, TABLE_X, TABLE_Z, TABLE_EDGE_X, TABLE_EDGE_Z, POCKET_R, POCKET_OUTER_R, POCKET_X, POCKET_Z, POCKETS, CUSHION_THICKNESS, POCKET_JAW_CLEARANCE, CORNER_POCKET_JAW_CLEARANCE, POCKET_JAW_REACH, BREAK_LINE_X, isInBreakKitchen, pocketJawCurvePoints } from '../src/physics.js';

test('shot applies bounded velocity in requested direction', () => {
  const cue = createBall(0, 0, 0, 'cue');
  applyShot(cue, {x:1,z:0}, 1);
  assert.ok(cue.vx > 0);
  assert.equal(cue.vz, 0);
  assert.ok(Math.abs(Math.hypot(cue.vx,cue.vz) - 9) < 0.001);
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
  assert.equal(isInBreakKitchen(-0.86, 0), true);
  assert.equal(isInBreakKitchen(-1.10, 0.30), true);
  assert.equal(isInBreakKitchen(BREAK_LINE_X, 0), true);
  assert.equal(isInBreakKitchen(BREAK_LINE_X + 0.001, 0), false);
  assert.equal(isInBreakKitchen(0, 0), false);
  assert.equal(isInBreakKitchen(-0.40, 0), false);
  assert.equal(isInBreakKitchen(-0.86, 0.62), false);
});

test('cushions stop balls at their visible inner face', () => {
  const beforeCushion = createBall(1, TABLE_X - BALL_R * 2 - 0.002, 0);
  beforeCushion.vx = 1;
  stepPhysics([beforeCushion]);
  assert.ok(beforeCushion.vx > 0);

  const atCushion = createBall(2, TABLE_X - BALL_R - 0.002, 0);
  atCushion.vx = 1;
  stepPhysics([atCushion]);
  assert.ok(atCushion.vx < 0);
});

test('angled corner and middle-pocket jaws deflect glancing balls', () => {
  const jawSegments = [];
  for (const sideZ of [-1, 1]) {
    for (const sideX of [-1, 1]) {
      const pocket = { x: sideX * POCKET_X, z: sideZ * POCKET_Z };
      for (const points of [
        pocketJawCurvePoints(
          { x: sideX * (POCKET_X - CORNER_POCKET_JAW_CLEARANCE), z: sideZ * TABLE_Z },
          { x: sideX * (POCKET_X - CORNER_POCKET_JAW_CLEARANCE + POCKET_JAW_REACH), z: sideZ * (TABLE_Z + CUSHION_THICKNESS) },
          pocket
        ),
        pocketJawCurvePoints(
          { x: sideX * TABLE_X, z: sideZ * (POCKET_Z - CORNER_POCKET_JAW_CLEARANCE) },
          { x: sideX * (TABLE_X + CUSHION_THICKNESS), z: sideZ * (POCKET_Z - CORNER_POCKET_JAW_CLEARANCE + POCKET_JAW_REACH) },
          pocket
        )
      ]) {
        for (let i = 0; i < points.length - 1; i++) jawSegments.push([points[i], points[i + 1]]);
      }
      jawSegments.push([
        { x: sideX * POCKET_JAW_CLEARANCE, z: sideZ * TABLE_Z },
        { x: sideX * (POCKET_JAW_CLEARANCE - POCKET_JAW_REACH), z: sideZ * (TABLE_Z + CUSHION_THICKNESS) }
      ]);
    }
  }
  for (const [segmentIndex, [start, end]] of jawSegments.entries()) {
    const dx = end.x - start.x, dz = end.z - start.z;
    const length = Math.hypot(dx, dz);
    let nx = -dz / length, nz = dx / length;
    const midX = (start.x + end.x) / 2, midZ = (start.z + end.z) / 2;
    if (-midX * nx - midZ * nz < 0) { nx = -nx; nz = -nz; }
    const ball = createBall(1, midX + nx * (BALL_R + 0.001), midZ + nz * (BALL_R + 0.001));
    ball.vx = -nx;
    ball.vz = -nz;
    const events = stepPhysics([ball]);
    if (events.pocketed.length > 0) continue;
    assert.equal(events.railHits, 1, `jaw segment ${segmentIndex} should deflect the ball`);
    assert.ok(ball.vx * nx + ball.vz * nz > 0);
  }
});

test('curved corner jaws retain their opening endpoints and bow toward the pocket', () => {
  const pocket = { x: POCKET_X, z: POCKET_Z };
  const start = { x: POCKET_X - CORNER_POCKET_JAW_CLEARANCE, z: TABLE_Z };
  const end = { x: POCKET_X - CORNER_POCKET_JAW_CLEARANCE + POCKET_JAW_REACH, z: TABLE_Z + CUSHION_THICKNESS };
  const points = pocketJawCurvePoints(start, end, pocket);
  assert.deepEqual(points[0], start);
  assert.deepEqual(points[points.length - 1], end);
  const middle = points[Math.floor(points.length / 2)];
  const straightMiddle = { x: (start.x + end.x) / 2, z: (start.z + end.z) / 2 };
  const awayX = straightMiddle.x - pocket.x, awayZ = straightMiddle.z - pocket.z;
  assert.ok((middle.x - straightMiddle.x) * awayX + (middle.z - straightMiddle.z) * awayZ < 0);
});

test('balls can still enter all six pocket openings through the angled jaws', () => {
  for (const [index, [pocketX, pocketZ]] of POCKETS.entries()) {
    const sideX = Math.sign(pocketX), sideZ = Math.sign(pocketZ);
    const startX = sideX === 0 ? 0 : pocketX - sideX * 0.3;
    const startZ = pocketZ - sideZ * 0.3;
    const ball = createBall(index + 1, startX, startZ);
    ball.vx = sideX;
    ball.vz = sideZ;
    let pocketed = false;
    for (let tick = 0; tick < 240 && !pocketed; tick++) {
      pocketed = stepPhysics([ball]).pocketed.length > 0;
    }
    assert.ok(pocketed, `ball should enter pocket ${index}`);
  }
});

test('pocket opening is larger than a ball, capped at twice its diameter, and flush to the corner', () => {
  assert.ok(POCKET_R > BALL_R);
  assert.ok(POCKET_OUTER_R <= BALL_R * 2);
  assert.equal(Math.abs(POCKETS[0][0]), TABLE_EDGE_X);
  assert.equal(Math.abs(POCKETS[0][1]), TABLE_EDGE_Z);
  assert.ok(CORNER_POCKET_JAW_CLEARANCE > POCKET_JAW_CLEARANCE);
  assert.ok(CORNER_POCKET_JAW_CLEARANCE - POCKET_JAW_CLEARANCE < BALL_R * 0.3);
});

test('cue spin follows the shot direction and changes its path', () => {
  const direction = {x: 0, z: 1};
  const plain = createBall(0, 0.5, -0.5, 'cue');
  const topSpin = createBall(0, 0.5, -0.5, 'cue');
  const sideSpin = createBall(0, 0.5, -0.5, 'cue');
  applyShot(plain, direction, 0.8);
  applyShot(topSpin, direction, 0.8, {x: 0, y: 1});
  applyShot(sideSpin, direction, 0.8, {x: 1, y: 0});
  for (let i = 0; i < 30; i++) {
    stepPhysics([plain]);
    stepPhysics([topSpin]);
    stepPhysics([sideSpin]);
  }
  assert.ok(topSpin.vz > plain.vz + 0.04);
  assert.ok(sideSpin.vx < -0.02);
});

test('a full-power straight break reaches the legal-break rail threshold', () => {
  const balls = [createBall(0, -0.86, 0, 'cue')];
  const rack = [
    [1, 'solid'], [9, 'stripe'], [2, 'solid'], [10, 'stripe'], [8, 'eight'],
    [3, 'solid'], [4, 'solid'], [11, 'stripe'], [5, 'solid'], [12, 'stripe'],
    [13, 'stripe'], [6, 'solid'], [14, 'stripe'], [7, 'solid'], [15, 'stripe']
  ];
  const spacing = BALL_R * 2.015;
  let index = 0;
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col <= row; col++) {
      const [id, kind] = rack[index++];
      balls.push(createBall(id, 0.43 + row * spacing * 0.866, (col - row / 2) * spacing, kind));
    }
  }
  applyShot(balls[0], {x: 1, z: 0}, 1);
  let railHits = 0, pocketed = 0, ticks = 0;
  while (!allStopped(balls) && ticks < 5000) {
    const events = stepPhysics(balls);
    railHits += events.railHits;
    pocketed += events.pocketed.filter(ball => ball.id !== 0).length;
    ticks++;
  }
  assert.ok(ticks < 5000, 'break simulation should settle');
  assert.ok(pocketed > 0 || railHits >= 4, `expected a legal break, got ${railHits} rail contacts`);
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
