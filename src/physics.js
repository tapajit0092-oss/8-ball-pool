// Deterministic fixed-step pool physics in table-plane coordinates (x, z).
export const BALL_R = 0.029;
export const TABLE_X = 1.2325;
export const TABLE_Z = 0.6425;
export const TABLE_EDGE_X = 1.24;
export const TABLE_EDGE_Z = 0.645;
export const POCKET_R = BALL_R * 1.5;
export const POCKET_OUTER_R = BALL_R * 1.8;
export const CUSHION_THICKNESS = 0.105;
export const POCKET_CAPTURE_RADIUS = POCKET_OUTER_R + BALL_R;
const POCKET_EDGE_CENTER_OFFSET = BALL_R + TABLE_EDGE_Z - TABLE_Z;
export const POCKET_JAW_CLEARANCE = Math.sqrt(POCKET_CAPTURE_RADIUS ** 2 - POCKET_EDGE_CENTER_OFFSET ** 2);
export const CORNER_POCKET_JAW_CLEARANCE = POCKET_JAW_CLEARANCE + 0.008;
export const POCKET_JAW_REACH = 0.04;
export const POCKET_X = TABLE_EDGE_X;
export const POCKET_Z = TABLE_EDGE_Z;
export const BREAK_LINE_X = -0.52;
export const POCKETS = [
  [-POCKET_X, -POCKET_Z], [0, -POCKET_Z], [POCKET_X, -POCKET_Z],
  [-POCKET_X, POCKET_Z], [0, POCKET_Z], [POCKET_X, POCKET_Z]
];

export function isInBreakKitchen(x, z) {
  return x >= -TABLE_X + BALL_R && x <= BREAK_LINE_X && Math.abs(z) <= TABLE_Z - BALL_R;
}
export const FIXED_DT = 1 / 240;
const ROLL_FRICTION = 0.82;
const CUSHION_RESTITUTION = 0.86;
const BALL_RESTITUTION = 0.97;
const STOP_SPEED = 0.012;
const RAIL_SEGMENTS = [];

function createRailSegment(start, end, axis = 'jaw', side = 0) {
  const dx = end.x - start.x, dz = end.z - start.z;
  const length = Math.hypot(dx, dz) || 1;
  let nx = -dz / length, nz = dx / length;
  const midX = (start.x + end.x) / 2, midZ = (start.z + end.z) / 2;
  if (-midX * nx - midZ * nz < 0) { nx = -nx; nz = -nz; }
  return { start, end, nx, nz, axis, side };
}

export function pocketJawCurvePoints(start, end, pocket) {
  const segmentCount = 6;
  const midX = (start.x + end.x) / 2, midZ = (start.z + end.z) / 2;
  const awayX = midX - pocket.x, awayZ = midZ - pocket.z;
  const awayLength = Math.hypot(awayX, awayZ) || 1;
  const controlX = midX - awayX / awayLength * 0.04;
  const controlZ = midZ - awayZ / awayLength * 0.04;
  return Array.from({ length: segmentCount + 1 }, (_, index) => {
    const t = index / segmentCount, inverseT = 1 - t;
    return {
      x: inverseT * inverseT * start.x + 2 * inverseT * t * controlX + t * t * end.x,
      z: inverseT * inverseT * start.z + 2 * inverseT * t * controlZ + t * t * end.z
    };
  });
}

function addCurvedJawSegments(start, end, pocket) {
  const points = pocketJawCurvePoints(start, end, pocket);
  for (let i = 0; i < points.length - 1; i++) {
    RAIL_SEGMENTS.push(createRailSegment(points[i], points[i + 1]));
  }
}

for (const sideZ of [-1, 1]) {
  for (const sideX of [-1, 1]) {
    RAIL_SEGMENTS.push(createRailSegment(
      { x: sideX * POCKET_JAW_CLEARANCE, z: sideZ * TABLE_Z },
      { x: sideX * (POCKET_X - CORNER_POCKET_JAW_CLEARANCE), z: sideZ * TABLE_Z },
      'horizontal',
      sideZ
    ));
    addCurvedJawSegments(
      { x: sideX * (POCKET_X - CORNER_POCKET_JAW_CLEARANCE), z: sideZ * TABLE_Z },
      { x: sideX * (POCKET_X - CORNER_POCKET_JAW_CLEARANCE + POCKET_JAW_REACH), z: sideZ * (TABLE_Z + CUSHION_THICKNESS) },
      { x: sideX * POCKET_X, z: sideZ * POCKET_Z }
    );
    addCurvedJawSegments(
      { x: sideX * TABLE_X, z: sideZ * (POCKET_Z - CORNER_POCKET_JAW_CLEARANCE) },
      { x: sideX * (TABLE_X + CUSHION_THICKNESS), z: sideZ * (POCKET_Z - CORNER_POCKET_JAW_CLEARANCE + POCKET_JAW_REACH) },
      { x: sideX * POCKET_X, z: sideZ * POCKET_Z }
    );
  }
}
for (const sideZ of [-1, 1]) {
  for (const sideX of [-1, 1]) {
    RAIL_SEGMENTS.push(createRailSegment(
      { x: sideX * POCKET_JAW_CLEARANCE, z: sideZ * TABLE_Z },
      { x: sideX * (POCKET_JAW_CLEARANCE - POCKET_JAW_REACH), z: sideZ * (TABLE_Z + CUSHION_THICKNESS) }
    ));
  }
}
for (const sideX of [-1, 1]) {
  RAIL_SEGMENTS.push(createRailSegment(
    { x: sideX * TABLE_X, z: -(POCKET_Z - CORNER_POCKET_JAW_CLEARANCE) },
    { x: sideX * TABLE_X, z: POCKET_Z - CORNER_POCKET_JAW_CLEARANCE },
    'vertical',
    sideX
  ));
}
export function createBall(id, x, z, kind = 'solid') {
  return { id, x, z, vx: 0, vz: 0, spinX: 0, spinZ: 0, spinDirX: 1, spinDirZ: 0, active: true, kind, pocketed: false };
}
export function allStopped(balls) {
  return balls.every(b => !b.active || (Math.hypot(b.vx, b.vz) < 0.035 && Math.hypot(b.spinX, b.spinZ) < 0.035));
}
export function nearestPocket(x, z) {
  let best = null, bestD = Infinity;
  for (const [px, pz] of POCKETS) {
    const d = Math.hypot(x - px, z - pz);
    if (d < bestD) { bestD = d; best = [px, pz]; }
  }
  return { point: best, distance: bestD };
}
function pocketCapture(ball, events) {
  for (let i = 0; i < POCKETS.length; i++) {
    const [px, pz] = POCKETS[i];
    const dx = px - ball.x, dz = pz - ball.z;
    const d = Math.hypot(dx, dz);
    // Slightly generous capture radius makes pocket entry reliable at fixed timestep.
    if (d < POCKET_CAPTURE_RADIUS) {
      ball.active = false; ball.pocketed = true; ball.vx = 0; ball.vz = 0;
      events.pocketed.push({ id: ball.id, kind: ball.kind, pocket: i });
      return true;
    }
  }
  return false;
}
function getRailContact(ball, rail) {
  const dx = rail.end.x - rail.start.x, dz = rail.end.z - rail.start.z;
  const lengthSq = dx * dx + dz * dz;
  const projection = Math.max(0, Math.min(1,
    ((ball.x - rail.start.x) * dx + (ball.z - rail.start.z) * dz) / lengthSq
  ));
  const closestX = rail.start.x + projection * dx;
  const closestZ = rail.start.z + projection * dz;
  const offsetX = ball.x - closestX, offsetZ = ball.z - closestZ;
  const distanceSq = offsetX * offsetX + offsetZ * offsetZ;
  if (distanceSq >= BALL_R * BALL_R) return null;
  const inwardDistance = offsetX * rail.nx + offsetZ * rail.nz;
  if (inwardDistance < -0.0005) return null;
  const distance = Math.sqrt(distanceSq);
  const nx = distance > 1e-8 ? offsetX / distance : rail.nx;
  const nz = distance > 1e-8 ? offsetZ / distance : rail.nz;
  const normalVelocity = ball.vx * nx + ball.vz * nz;
  if (normalVelocity >= 0) return null;
  return { distanceSq, closestX, closestZ, nx, nz, normalVelocity, rail };
}
function cushion(ball, events) {
  let contact = null;
  for (const rail of RAIL_SEGMENTS) {
    const candidate = getRailContact(ball, rail);
    if (candidate && (!contact || candidate.distanceSq < contact.distanceSq)) contact = candidate;
  }
  if (!contact) return;
  ball.x = contact.closestX + contact.nx * BALL_R;
  ball.z = contact.closestZ + contact.nz * BALL_R;
  ball.vx -= (1 + CUSHION_RESTITUTION) * contact.normalVelocity * contact.nx;
  ball.vz -= (1 + CUSHION_RESTITUTION) * contact.normalVelocity * contact.nz;
  if (contact.rail.axis === 'horizontal') {
    ball.vx -= contact.rail.side * ball.spinX * 0.08;
  } else if (contact.rail.axis === 'vertical') {
    ball.vz += contact.rail.side * ball.spinX * 0.08;
  }
  events.railHits++;
}
function collidePair(a, b, events) {
  if (!a.active || !b.active) return;
  let dx = b.x - a.x, dz = b.z - a.z;
  let d2 = dx * dx + dz * dz;
  const minD = BALL_R * 2;
  if (d2 >= minD * minD) return;
  let d = Math.sqrt(d2);
  if (d < 1e-9) { dx = 1e-5; dz = 0; d = 1e-5; }
  const nx = dx / d, nz = dz / d;
  const overlap = minD - d;
  // Positional correction is split equally to prevent persistent overlap.
  a.x -= nx * overlap * 0.505; a.z -= nz * overlap * 0.505;
  b.x += nx * overlap * 0.505; b.z += nz * overlap * 0.505;
  const rvx = b.vx - a.vx, rvz = b.vz - a.vz;
  const vn = rvx * nx + rvz * nz;
  if (vn < 0) {
    const impulse = -(1 + BALL_RESTITUTION) * vn / 2;
    a.vx -= impulse * nx; a.vz -= impulse * nz;
    b.vx += impulse * nx; b.vz += impulse * nz;
    // Small tangential impulse approximates throw/english transfer.
    const tx = -nz, tz = nx;
    const vt = rvx * tx + rvz * tz;
    const tangential = Math.max(-0.035, Math.min(0.035, vt * 0.035 + (a.spinX + b.spinX) * 0.018));
    a.vx += tangential * tx; a.vz += tangential * tz;
    b.vx -= tangential * tx; b.vz -= tangential * tz;
    events.ballHits++;
    events.contacts.push({ a: a.id, b: b.id });
  }
}
function stepPhysicsSubstep(balls, dt) {
  const events = { pocketed: [], railHits: 0, ballHits: 0, contacts: [] };
  for (const b of balls) {
    if (!b.active) continue;
    b.x += b.vx * dt; b.z += b.vz * dt;
    // Exponential rolling resistance behaves consistently across frame rates.
    const damping = Math.exp(-ROLL_FRICTION * dt);
    b.vx *= damping; b.vz *= damping;
    b.spinX *= Math.exp(-2.2 * dt); b.spinZ *= Math.exp(-2.2 * dt);
    const speed = Math.hypot(b.vx, b.vz);
    if (speed > 0.001) {
      const directionX = b.vx / speed, directionZ = b.vz / speed;
      const sideSpin = b.spinX * speed * 0.08 * dt;
      b.vx -= directionZ * sideSpin;
      b.vz += directionX * sideSpin;
    }
    const followSpin = b.spinZ * 0.65 * dt;
    b.vx += b.spinDirX * followSpin;
    b.vz += b.spinDirZ * followSpin;
    if (Math.hypot(b.vx, b.vz) < STOP_SPEED && Math.hypot(b.spinX, b.spinZ) < 0.035) { b.vx = 0; b.vz = 0; }
    // Pocket test before cushions so corner/side openings do not act as walls.
    if (pocketCapture(b, events)) continue;
    cushion(b, events);
  }
  // Multiple solver passes improve stability in dense racks.
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < balls.length; i++)
      for (let j = i + 1; j < balls.length; j++)
        collidePair(balls[i], balls[j], events);
  }
  return events;
}
export function stepPhysics(balls, dt = FIXED_DT) {
  const maxSpeed = balls.reduce((max, ball) => ball.active ? Math.max(max, Math.hypot(ball.vx, ball.vz)) : max, 0);
  const substepCount = Math.max(1, Math.ceil(maxSpeed * dt / (BALL_R * 0.5)));
  const substepDt = dt / substepCount;
  const events = { pocketed: [], railHits: 0, ballHits: 0, contacts: [] };
  for (let i = 0; i < substepCount; i++) {
    const substepEvents = stepPhysicsSubstep(balls, substepDt);
    events.pocketed.push(...substepEvents.pocketed);
    events.railHits += substepEvents.railHits;
    events.ballHits += substepEvents.ballHits;
    events.contacts.push(...substepEvents.contacts);
  }
  return events;
}
export function applyShot(cueBall, direction, power, spin = { x: 0, y: 0 }) {
  const p = Math.max(0, Math.min(1, power));
  const speed = (0.35 + p * 4.65) * 1.8;
  cueBall.vx = direction.x * speed;
  cueBall.vz = direction.z * speed;
  cueBall.spinX = Math.max(-1, Math.min(1, spin.x)) * p;
  cueBall.spinZ = Math.max(-1, Math.min(1, spin.y)) * p;
  const directionLength = Math.hypot(direction.x, direction.z) || 1;
  cueBall.spinDirX = direction.x / directionLength;
  cueBall.spinDirZ = direction.z / directionLength;
  cueBall.active = true;
  cueBall.pocketed = false;
}
export function legalCuePosition(x, z, balls, cueId = 0) {
  if (x < -TABLE_X + BALL_R || x > TABLE_X - BALL_R || z < -TABLE_Z + BALL_R || z > TABLE_Z - BALL_R) return false;
  for (const b of balls) {
    if (!b.active || b.id === cueId) continue;
    if (Math.hypot(x - b.x, z - b.z) < BALL_R * 2.08) return false;
  }
  return true;
}

/**
 * Converts a backwards cue drag into power while preserving the captured aim.
 * The locked direction is supplied by the pointer-down event and is never
 * recalculated during the drag gesture.
 */
export function calculatePullPower(pullOrigin, point, lockedDirection, sensitivity = 1) {
  const pullX = point.x - pullOrigin.x;
  const pullZ = point.z - pullOrigin.z;
  const projectedPull = Math.max(0, -(pullX * lockedDirection.x + pullZ * lockedDirection.z));
  const safeSensitivity = Math.max(0.1, Number(sensitivity) || 1);
  return Math.max(0, Math.min(1, projectedPull * safeSensitivity / 0.34));
}
