// The cars: one player car and five AI rivals, all on the same physics.
// A car keeps a velocity vector split into forward speed and sideways slide:
// steering turns the nose, grip bleeds the slide away, and holding Space
// drops the grip so the tail steps out — a drift — leaving skid marks behind.
// AI rivals steer at a point up the centreline and brake for the turn they
// can see coming; rubber banding keeps them honest against the player.

import { PLAYER, RUBBER, TRACK } from './config.js';
import { nearestSeg, lateralAt, pointAhead, padAt, turnAhead } from './track.js';

export const EVENT_BOOST = 1;
export const EVENT_SCRAPE = 2;
export const EVENT_HIT = 4;

/** Car body: 34 long, 18 wide — small against a 68-wide ribbon of asphalt. */
export const CAR_LENGTH = 34;
export const CAR_WIDTH = 18;
export const CAR_RADIUS = 13;

export function angleDiff(from, to) {
  const d = to - from;
  return Math.atan2(Math.sin(d), Math.cos(d));
}

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function createCar(index, driver, track, isPlayer) {
  const slot = track.grid[index];
  const p = track.points[slot.seg];
  const x = p.x + -p.ty * slot.lateral;
  const y = p.y + p.tx * slot.lateral;
  return {
    index,
    name: driver.name,
    color: driver.color,
    accent: driver.accent,
    isPlayer,
    maxSpeed: driver.maxSpeed,
    accel: driver.accel,
    grip: driver.grip,
    lookahead: driver.lookahead,
    x,
    y,
    angle: Math.atan2(p.ty, p.tx),
    vx: 0,
    vy: 0,
    speed: 0,
    seg: slot.seg,
    lateral: slot.lateral,
    lap: 1,
    progress: slot.seg - track.count,
    gates: 0,
    lapStart: 0,
    lapTimes: [],
    bestLap: 0,
    finishTime: 0,
    finishProgress: 0,
    finished: false,
    boostTimer: 0,
    drifting: false,
    offTrack: false,
    stuckTime: 0,
    avoidSide: index % 2 === 0 ? 1 : -1,
    raceTime: 0,
  };
}

/**
 * One physics step for one car. `drive` is { throttle (-1..1), steer (-1..1),
 * drift (bool) }. `fx` is the effects sink the world owns (skid/smoke/spark).
 * Returns event flags for the caller (boost, scrape).
 */
export function stepCar(car, drive, dt, track, fx) {
  let events = 0;
  const fxDir = Math.cos(car.angle);
  const fyDir = Math.sin(car.angle);
  const rxDir = -Math.sin(car.angle);
  const ryDir = Math.cos(car.angle);

  // Split velocity into forward speed and sideways slide.
  let vf = car.vx * fxDir + car.vy * fyDir;
  let vl = car.vx * rxDir + car.vy * ryDir;

  const boosting = car.boostTimer > 0;
  if (car.boostTimer > 0) car.boostTimer -= dt;

  // Throttle, brake and reverse.
  if (drive.throttle > 0) {
    const top = boosting ? PLAYER.boostMaxSpeed : car.maxSpeed;
    const push = boosting ? PLAYER.boostAccel : car.accel;
    if (vf < top) vf += push * drive.throttle * dt;
  } else if (drive.throttle < 0) {
    if (vf > 25) vf -= PLAYER.brake * dt;
    else vf = Math.max(-85, vf + PLAYER.reverseAccel * dt);
  }

  // Steering: no turn at a standstill, stronger with speed, sharper in a drift.
  const speedFactor = clamp(vf / 130, -1, 1);
  const wantDrift = drive.drift && vf > PLAYER.driftMinSpeed && drive.steer !== 0;
  car.drifting = wantDrift;
  const turnRate = drive.steer * PLAYER.steerRate * speedFactor * (wantDrift ? 1.5 : 1);
  car.angle += turnRate * dt;

  // Grip: the slide decays fast on asphalt, slowly in a drift, slower still
  // in the rough. A drift also scrubs a little forward speed.
  const grip = car.offTrack ? PLAYER.gripRough : wantDrift ? PLAYER.gripDrift : car.grip;
  vl *= Math.exp(-grip * dt);
  if (wantDrift) vf *= 1 - 0.12 * dt;

  // Rolling drag, and the rough's speed cap.
  vf *= 1 - 0.22 * dt;
  if (car.offTrack) vf = Math.min(vf, car.maxSpeed * PLAYER.roughSpeed);

  // Rebuild the velocity vector from the (possibly turned) heading.
  const nxDir = Math.cos(car.angle);
  const nyDir = Math.sin(car.angle);
  const nrx = -Math.sin(car.angle);
  const nry = Math.cos(car.angle);
  car.vx = nxDir * vf + nrx * vl;
  car.vy = nyDir * vf + nry * vl;
  car.speed = Math.hypot(car.vx, car.vy);
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Where am I on the circuit, and am I on the asphalt?
  const near = nearestSeg(track, car.x, car.y, car.seg);
  car.seg = near.seg;
  car.lateral = lateralAt(track, near.seg, car.x, car.y);
  car.offTrack = near.dist > TRACK.halfWidth + 6;

  // The wall: push the car back onto the ribbon, kill the outward slide,
  // scrub speed and throw sparks.
  const wallAt = TRACK.halfWidth + TRACK.wallGive;
  if (near.dist > wallAt) {
    const p = track.points[near.seg];
    let ox = car.x - p.x;
    let oy = car.y - p.y;
    const len = Math.hypot(ox, oy) || 1;
    ox /= len;
    oy /= len;
    car.x = p.x + ox * wallAt;
    car.y = p.y + oy * wallAt;
    const outward = car.vx * ox + car.vy * oy;
    if (outward > 0) {
      car.vx -= ox * outward * 1.4;
      car.vy -= oy * outward * 1.4;
    }
    car.speed *= 0.82;
    events |= EVENT_SCRAPE;
    if (fx) fx.spark(car.x + ox * 8, car.y + oy * 8);
  }

  // Boost pads: crossing one lights the push, with a whoosh.
  if (car.boostTimer <= 0 && padAt(track, car.seg) !== null && Math.abs(car.lateral) < TRACK.halfWidth) {
    car.boostTimer = PLAYER.boostTime;
    events |= EVENT_BOOST;
  }

  // Drift marks and smoke from the rear wheels.
  if (wantDrift && fx) {
    const bx = car.x - nxDir * 12;
    const by = car.y - nyDir * 12;
    fx.skid(bx - nrx * 7, by - nry * 7, bx - nrx * 7 - car.vx * dt, by - nry * 7 - car.vy * dt);
    fx.skid(bx + nrx * 7, by + nry * 7, bx + nrx * 7 - car.vx * dt, by + nry * 7 - car.vy * dt);
    fx.smoke(bx, by);
  } else if (car.offTrack && car.speed > 60 && fx) {
    fx.smoke(car.x, car.y);
  }

  // Stuck (wedged against a wall, spun around): respawn on the centreline.
  if (car.speed < 8 && drive.throttle !== 0) car.stuckTime += dt;
  else car.stuckTime = 0;
  if (car.stuckTime > 3) {
    const p = track.points[car.seg];
    car.x = p.x;
    car.y = p.y;
    car.angle = Math.atan2(p.ty, p.tx);
    car.vx = 0;
    car.vy = 0;
    car.speed = 0;
    car.stuckTime = 0;
  }

  return events;
}

/**
 * The AI's drive for this step: steer at a lookahead point on the racing
 * line, brake for the corner it can see coming, and let rubber banding pull
 * its target speed toward the player's progress. `others` are the other cars,
 * for a nudge around a slower car ahead.
 */
export function aiDrive(car, track, playerProgress, others) {
  const look = car.lookahead + car.speed * 0.32;
  let target = pointAhead(track, car.seg, Math.max(6, Math.round(look / 4.2)));

  // Nudge around a car directly ahead instead of ramming it.
  for (const other of others) {
    if (other === car) continue;
    const dx = other.x - car.x;
    const dy = other.y - car.y;
    const forward = dx * Math.cos(car.angle) + dy * Math.sin(car.angle);
    const side = dx * -Math.sin(car.angle) + dy * Math.cos(car.angle);
    if (forward > 0 && forward < 52 && Math.abs(side) < 24) {
      const p = track.points[car.seg];
      target = {
        x: target.x + -p.ty * 22 * car.avoidSide,
        y: target.y + p.tx * 22 * car.avoidSide,
      };
      break;
    }
  }

  const want = Math.atan2(target.y - car.y, target.x - car.x);
  const steer = clamp(angleDiff(car.angle, want) * 2.4, -1, 1);

  // Brake for the corner ahead, then rubber-band the target speed.
  const turn = Math.abs(turnAhead(track, car.seg, 70));
  let targetSpeed = car.maxSpeed;
  if (turn > 0.45) targetSpeed *= 0.86;
  if (turn > 0.85) targetSpeed *= 0.74;
  const gap = playerProgress - car.progress;
  targetSpeed += clamp(gap * RUBBER.perPixel, -RUBBER.maxSlow, RUBBER.maxPush);

  let throttle = 1;
  if (car.speed > targetSpeed + 45) throttle = turn > 0.45 ? -0.6 : 0;
  else if (car.speed > targetSpeed) throttle = 0;

  const drift = turn > 0.6 && car.speed > 170 && Math.abs(steer) > 0.5;
  return { throttle, steer, drift };
}
