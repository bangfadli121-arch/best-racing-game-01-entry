// The race itself, with no drawing and no browser in it: the cars on the
// grid, the countdown, lap and gate logic, live positions, car-to-car
// collisions, and the skid-mark, smoke and spark pools the renderer paints.
// step() advances one fixed step and returns what happened as bit flags, so
// the caller can react (sounds, announcements) without the world knowing
// about screens or audio. Nothing here allocates after createWorld returns.

import { CAR_COUNT, LAPS, STEP, DRIVERS } from './config.js';
import { buildTrack } from './track.js';
import { createCar, stepCar, aiDrive, angleDiff, CAR_RADIUS, EVENT_BOOST, EVENT_SCRAPE, EVENT_HIT } from './cars.js';

export const EVENT_LAP = 8;
export const EVENT_FINISH = 16;
export const EVENT_COUNTDOWN_GO = 32;

export const PHASE_TITLE = 'title';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACE = 'race';
export const PHASE_FINISH = 'finish';

/** Laps only count after the car has passed all three gates in order. */
const GATE_FRACTIONS = [0.25, 0.5, 0.75];
const MAX_SMOKE = 220;
const MAX_SPARKS = 120;
const MAX_SKIDS = 700;

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function createWorld(random) {
  const track = buildTrack(random);
  const gates = GATE_FRACTIONS.map((f) => Math.floor(f * track.count));

  const cars = [];
  for (let i = 0; i < CAR_COUNT; i += 1) {
    cars.push(createCar(i, DRIVERS[i], track, i === 0));
  }
  const player = cars[0];

  const smoke = [];
  const sparks = [];
  const skids = [];

  const state = {
    track,
    cars,
    player,
    phase: PHASE_TITLE,
    countdown: 0,
    raceTime: 0,
    positions: cars.map((car) => car.index),
    finishedCount: 0,
    smoke,
    sparks,
    skids,
  };

  const fx = {
    skid(x1, y1, x2, y2) {
      if (skids.length >= MAX_SKIDS) skids.shift();
      skids.push({ x1, y1, x2, y2, life: 14 });
    },
    smoke(x, y) {
      if (smoke.length >= MAX_SMOKE) return;
      smoke.push({ x: x + (random() - 0.5) * 10, y: y + (random() - 0.5) * 10, vx: (random() - 0.5) * 14, vy: -12 - random() * 10, life: 0.9, maxLife: 0.9, size: 5 + random() * 5 });
    },
    spark(x, y) {
      if (sparks.length >= MAX_SPARKS) return;
      for (let i = 0; i < 3; i += 1) {
        sparks.push({ x, y, vx: (random() - 0.5) * 220, vy: (random() - 0.5) * 220, life: 0.28 });
      }
    },
  };

  function reset() {
    for (let i = 0; i < cars.length; i += 1) {
      const fresh = createCar(i, DRIVERS[i], track, i === 0);
      Object.assign(cars[i], fresh);
    }
    smoke.length = 0;
    sparks.length = 0;
    skids.length = 0;
    state.phase = PHASE_TITLE;
    state.countdown = 0;
    state.raceTime = 0;
    state.finishedCount = 0;
    updatePositions();
  }

  function startCountdown() {
    reset();
    state.phase = PHASE_COUNTDOWN;
    state.countdown = 3.2;
  }

  /** Cars ranked: finished first by finish time, the rest by race progress. */
  function updatePositions() {
    const order = [...cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    state.positions = order.map((car) => car.index);
    for (let rank = 0; rank < order.length; rank += 1) order[rank].position = rank + 1;
  }

  function crossGate(car) {
    for (let g = 0; g < gates.length; g += 1) {
      if ((car.gates & (1 << g)) === 0 && car.seg >= gates[g] && car.seg < gates[g] + 30) {
        car.gates |= 1 << g;
      }
    }
  }

  /** Lap bookkeeping after a car's segment moved: returns EVENT_LAP / EVENT_FINISH. */
  function lapCheck(car, prevSeg) {
    let events = 0;
    const count = track.count;
    let delta = car.seg - prevSeg;
    if (delta > count / 2) delta -= count;
    if (delta < -count / 2) delta += count;
    car.progress += delta;
    // A finished car keeps circulating for the scene, but its result stands.
    if (car.finished) return events;

    crossGate(car);
    // Crossed the start/finish line forward.
    if (prevSeg > count - 30 && car.seg < 30 && delta > 0) {
      if (car.gates === 0b111) {
        const lapTime = state.raceTime - car.lapStart;
        car.lapTimes.push(lapTime);
        if (car.bestLap === 0 || lapTime < car.bestLap) car.bestLap = lapTime;
        car.lap += 1;
        car.lapStart = state.raceTime;
        car.gates = 0;
        if (car.isPlayer) events |= EVENT_LAP;
        if (car.lap > LAPS) {
          car.finished = true;
          car.finishTime = state.raceTime;
          car.finishProgress = car.progress;
          state.finishedCount += 1;
          if (car.isPlayer) events |= EVENT_FINISH;
        }
      } else {
        // Crossed without the gates (the start of the race): no lap, but the
        // gates arm from here.
        car.gates = 0;
      }
    }
    return events;
  }

  function collideCars() {
    let hit = false;
    for (let i = 0; i < cars.length; i += 1) {
      for (let j = i + 1; j < cars.length; j += 1) {
        const a = cars[i];
        const b = cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const min = CAR_RADIUS * 2 - 2;
        if (dist >= min || dist === 0) continue;
        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = (min - dist) / 2;
        a.x -= nx * overlap;
        a.y -= ny * overlap;
        b.x += nx * overlap;
        b.y += ny * overlap;
        // Exchange the velocity along the impact normal, damped.
        const aAlong = a.vx * nx + a.vy * ny;
        const bAlong = b.vx * nx + b.vy * ny;
        const swap = (aAlong - bAlong) * 0.55;
        a.vx -= nx * swap;
        a.vy -= ny * swap;
        b.vx += nx * swap;
        b.vy += ny * swap;
        a.speed = Math.hypot(a.vx, a.vy);
        b.speed = Math.hypot(b.vx, b.vy);
        fx.spark((a.x + b.x) / 2, (a.y + b.y) / 2);
        hit = true;
      }
    }
    return hit;
  }

  function updateParticles(dt) {
    for (let i = smoke.length - 1; i >= 0; i -= 1) {
      const p = smoke[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) smoke.splice(i, 1);
    }
    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const p = sparks[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) sparks.splice(i, 1);
    }
    for (let i = skids.length - 1; i >= 0; i -= 1) {
      skids[i].life -= dt;
      if (skids[i].life <= 0) skids.splice(i, 1);
    }
  }

  /**
   * One fixed step. `drive` is the player's { throttle, steer, drift }.
   * During the countdown and after the player finishes, the player car runs
   * on the same autopilot as the AI, so the scene behind a panel stays alive.
   */
  function step(dt, drive) {
    let events = 0;
    if (state.phase === PHASE_COUNTDOWN) {
      state.countdown -= dt;
      if (state.countdown <= 0) {
        state.phase = PHASE_RACE;
        events |= EVENT_COUNTDOWN_GO;
      }
      updateParticles(dt);
      return events;
    }
    if (state.phase !== PHASE_RACE && state.phase !== PHASE_FINISH) return events;

    state.raceTime += dt;
    const racing = state.phase === PHASE_RACE;

    for (const car of cars) {
      const prevSeg = car.seg;
      let carDrive;
      if (car.isPlayer && racing && !car.finished) carDrive = drive;
      else carDrive = aiDrive(car, track, player.progress, cars);
      const carEvents = stepCar(car, carDrive, dt, track, fx);
      if (car.isPlayer) {
        if (carEvents & EVENT_BOOST) events |= EVENT_BOOST;
        if (carEvents & EVENT_SCRAPE) events |= EVENT_SCRAPE;
      }
      // Laps count in the race and while the field finishes behind the winner.
      events |= lapCheck(car, prevSeg);
    }

    if (collideCars()) events |= EVENT_HIT;
    updatePositions();
    updateParticles(dt);

    if (player.finished && state.phase === PHASE_RACE) {
      state.phase = PHASE_FINISH;
    }
    return events;
  }

  reset();
  return { state, track, reset, startCountdown, step };
}
