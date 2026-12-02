// The cars: one shared physics step for the player and the five rivals,
// plus the rivals' racing-line driving and the bumper-to-bumper nudges.
import { BOOST_COOLDOWN, BOOST_KICK, BOOST_MAX_SPEED, GRID_LANES, GRID_ROWS, LAPS, PHYSICS, TRACK_WALL } from './config.js';
import { nearestOnTrack, pointAt } from './track.js';

const TAU = Math.PI * 2;

function wrapAngle(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** A car on the grid: `row` and `lane` pick its slot behind the line. */
export function createCar(spec, index, track) {
  const row = GRID_ROWS[Math.floor(index / 2)];
  const lane = GRID_LANES[index % 2];
  const at = pointAt(track, -row);
  const nx = Math.cos(at.angle + Math.PI / 2);
  const ny = Math.sin(at.angle + Math.PI / 2);
  return {
    spec,
    index,
    x: at.x + nx * lane,
    y: at.y + ny * lane,
    heading: at.angle,
    speed: 0,
    slip: 0,
    // Distance along the loop, unwrapped; the grid sits `row` behind the line.
    // prevDist starts at the grid's real sample so the first step's delta is
    // small instead of a whole lap.
    trackDist: -row,
    gridAhead: row,
    prevDist: (track.length - row) % track.length,
    hint: at.index,
    lap: 1,
    progress: 0,
    finished: false,
    finishTime: 0,
    lapTimes: [],
    lapStart: 0,
    bestLap: 0,
    boostCooldown: 0,
    scrapeCooldown: 0,
    offTrack: false,
    drifting: false,
    // The rivals each hold their own line through the corners.
    aiOffset: (index - 2.5) * 9,
    aiWobble: index * 1.7,
    position: index + 1,
  };
}

/**
 * One physics step from throttle/brake/steer inputs in [-1, 1]. Returns
 * what happened: a wall scrape, a boost pad, and whether the tail is out.
 */
export function stepCar(car, input, track, dt, raceTime) {
  const events = { scraped: false, boosted: false };
  const spec = car.spec;
  car.boostCooldown = Math.max(0, car.boostCooldown - dt);
  car.scrapeCooldown = Math.max(0, car.scrapeCooldown - dt);

  // Top speed and punch depend on the surface under the tyres.
  const top = car.offTrack ? spec.topSpeed * PHYSICS.grassTop : spec.topSpeed;
  const punch = car.offTrack ? spec.accel * PHYSICS.grassAccel : spec.accel;
  if (input.throttle > 0) {
    car.speed = Math.min(car.speed + punch * input.throttle * dt, top);
  } else if (input.brake > 0) {
    if (car.speed > 12) car.speed = Math.max(0, car.speed - PHYSICS.brake * dt);
    else car.speed = Math.max(-PHYSICS.reverseMax, car.speed - punch * 0.6 * dt);
  } else {
    // Coasting: rolling drag bleeds speed away.
    car.speed -= car.speed * 0.55 * dt;
    if (Math.abs(car.speed) < 4) car.speed = 0;
  }
  // The drag that keeps a straight-line run at its top speed.
  if (car.speed > top) car.speed = Math.max(top, car.speed - 260 * dt);

  // Steering answers less the faster the car goes, and nothing at a standstill.
  const speedFactor = clamp(Math.abs(car.speed) / 55, 0, 1) * (car.speed < 0 ? -1 : 1);
  const steerRate = (PHYSICS.steerBase + (PHYSICS.steerAtTop - PHYSICS.steerBase) * clamp(Math.abs(car.speed) / spec.topSpeed, 0, 1)) * spec.grip / 2.5;
  car.heading += input.steer * steerRate * speedFactor * dt;

  // Drift: hard steering at speed slides the tail out; the velocity points
  // where the car is going, the nose where it is pointing.
  const wantDrift = Math.abs(input.steer) > 0.7 && car.speed > PHYSICS.driftSpeed;
  const slipTarget = wantDrift ? input.steer * PHYSICS.driftSlip : 0;
  const slipRate = wantDrift ? 3.2 : 4.5;
  car.slip += clamp(slipTarget - car.slip, -slipRate * dt, slipRate * dt);
  car.drifting = wantDrift && Math.abs(car.slip) > 0.12 && car.speed > 140;

  const velAngle = car.heading + car.slip;
  car.x += Math.cos(velAngle) * car.speed * dt;
  car.y += Math.sin(velAngle) * car.speed * dt;

  // The track's edge: grass slows the car, the wall stops it with a scrape.
  const near = nearestOnTrack(track, car.x, car.y, car.hint);
  car.hint = near.index;
  car.offTrack = Math.abs(near.lateral) > track.halfWidth;
  const wallAt = track.halfWidth + TRACK_WALL;
  if (Math.abs(near.lateral) > wallAt) {
    const nx = Math.cos(near.angle + Math.PI / 2);
    const ny = Math.sin(near.angle + Math.PI / 2);
    const excess = Math.abs(near.lateral) - wallAt;
    const side = near.lateral > 0 ? 1 : -1;
    car.x -= nx * side * excess;
    car.y -= ny * side * excess;
    if (car.scrapeCooldown <= 0 && Math.abs(car.speed) > 60) {
      car.speed *= PHYSICS.wallSlow;
      car.scrapeCooldown = 0.5;
      events.scraped = true;
    }
  }

  // Lap progress: unwrap the distance along the loop, lap by lap.
  let delta = near.dist - car.prevDist;
  if (delta < -track.length / 2) delta += track.length;
  if (delta > track.length / 2) delta -= track.length;
  car.prevDist = near.dist;
  car.trackDist += delta;
  car.progress = car.trackDist + car.gridAhead;
  const lap = Math.floor(car.progress / track.length) + 1;
  if (lap !== car.lap && lap >= 1 && lap <= LAPS + 1) {
    const lapTime = raceTime - car.lapStart;
    if (car.lap > 0 && lapTime > 2 && car.lap <= LAPS) {
      car.lapTimes.push(lapTime);
      if (!car.bestLap || lapTime < car.bestLap) car.bestLap = lapTime;
    }
    car.lapStart = raceTime;
    car.lap = Math.min(lap, LAPS);
  }
  if (!car.finished && car.progress >= LAPS * track.length) {
    car.finished = true;
    car.finishTime = raceTime;
  }

  // Boost pads: a kick of speed for holding the line through the pad.
  if (car.boostCooldown <= 0) {
    for (const pad of track.pads) {
      const dx = car.x - pad.x;
      const dy = car.y - pad.y;
      if (dx * dx + dy * dy < 38 * 38) {
        car.speed = Math.min(car.speed + BOOST_KICK, BOOST_MAX_SPEED);
        car.boostCooldown = BOOST_COOLDOWN;
        events.boosted = true;
        break;
      }
    }
  }
  return events;
}

/** The rivals' driving: chase a point up the racing line, brake for corners. */
export function aiInput(car, track, playerProgress, dt) {
  const spec = car.spec;
  const lookahead = 55 + car.speed * 0.30;
  const s = car.trackDist + lookahead;
  const wobble = Math.sin(car.progress / 260 + car.aiWobble) * 12;
  const target = pointAt(track, s);
  const nx = Math.cos(target.angle + Math.PI / 2);
  const ny = Math.sin(target.angle + Math.PI / 2);
  const tx = target.x + nx * (car.aiOffset + wobble);
  const ty = target.y + ny * (car.aiOffset + wobble);
  const want = Math.atan2(ty - car.y, tx - car.x);
  const steer = clamp(wrapAngle(want - car.heading) * 2.4, -1, 1);

  // Corners: the tighter the bend ahead, the slower the target speed.
  const ahead1 = pointAt(track, car.trackDist + 45);
  const ahead2 = pointAt(track, car.trackDist + 100);
  const bend = Math.max(Math.abs(ahead1.curve), Math.abs(ahead2.curve));
  let targetSpeed = spec.topSpeed;
  if (bend > 0.001) targetSpeed = Math.min(targetSpeed, Math.sqrt(1250 / bend));
  targetSpeed = Math.max(150, targetSpeed) * (spec.skill ?? 1);

  // Rubber-banding keeps the field close for a whole race.
  if (playerProgress !== null) {
    const gap = car.progress - playerProgress;
    if (gap > PHYSICS.bandNear) targetSpeed *= PHYSICS.bandAhead;
    else if (gap < -PHYSICS.bandNear) targetSpeed *= PHYSICS.bandBehind;
  }
  return {
    throttle: car.speed < targetSpeed ? 1 : 0,
    brake: car.speed > targetSpeed + 12 ? 1 : 0,
    steer,
  };
}

/** Bumper to bumper: push overlapping cars apart, both lose a little speed. */
export function resolveCollisions(cars) {
  for (let i = 0; i < cars.length; i += 1) {
    for (let j = i + 1; j < cars.length; j += 1) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= 26 * 26 || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const push = (26 - d) / 2;
      const ux = dx / d;
      const uy = dy / d;
      a.x -= ux * push;
      a.y -= uy * push;
      b.x += ux * push;
      b.y += uy * push;
      a.speed *= 0.985;
      b.speed *= 0.985;
    }
  }
}
