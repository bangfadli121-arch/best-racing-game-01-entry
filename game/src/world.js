// The race rules and state, with no drawing and no browser in it: the player's car, the five
// AI rivals, the lap counter, timing and gaps. step() advances one fixed step and returns what
// happened as bit flags, so the caller can react without the world knowing about screens.
//
// THE LAP FIX (the bug this rebuild exists to kill): in the old build a lap was counted the
// moment the car crossed the start/finish line, and the car started ON the line — so the first
// crossing, a few seconds after GO, was counted as a whole lap, which also poisoned the lap
// time and every rival gap. Here a lap is counted by DISTANCE, not by a line crossing: each
// car carries lapStartDist, the distance where its current lap began, and a lap completes
// only when the car has covered a full track length since then. Cars on the grid sit BEHIND
// the line, so crossing it at the start counts for nothing, and a wrap of the progress
// display can never fake a lap. Lap time is the time between two valid completions, so the
// first lap takes tens of seconds, and gaps come from real distance.

import { DRIVERS, PACE, PLAYER, RACE, STEP } from './config.js';
import { segmentAt } from './track.js';

export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;
export const EVENT_GO = 4;

const COUNTDOWN_SECONDS = 3;

function mod(n, m) {
  return ((n % m) + m) % m;
}

function makeCar(driver, pace, dist, x) {
  return {
    name: driver.name,
    color: driver.color,
    number: driver.number,
    skill: driver.skill,
    dist,
    x,
    speed: 0,
    laps: 0,
    /** Distance where the current lap began; a lap ends a full track length later. */
    lapStartDist: 0,
    progress: 0,
    lapStart: 0,
    lapTimes: [],
    lastLap: null,
    finished: false,
    finishTime: null,
    targetSpeed: 0,
    wobble: 0,
    drift: 0,
    offRoad: false,
  };
}

export function createWorld(random, track, options) {
  let pace = PACE[options.pace] ?? PACE.pro;
  const state = {
    track,
    pace: options.pace ?? 'pro',
    time: 0,
    raceState: 'countdown',
    countdown: COUNTDOWN_SECONDS,
    goAt: null,
    bestLap: null,
    banner: null,
    particles: [],
    player: null,
    rivals: [],
    order: [],
    finishedCount: 0,
  };

  function gridCar(driver, slot) {
    // Grid slots stagger behind the line: the player starts last, rivals ahead of it.
    const dist = -slot * 55;
    const x = slot % 2 === 0 ? -0.45 : 0.45;
    return makeCar(driver, pace, dist, x);
  }

  function reset() {
    pace = PACE[options.pace] ?? PACE.pro;
    const livery = options.livery ?? DRIVERS[0].color;
    const number = options.number ?? DRIVERS[0].number;
    state.time = 0;
    state.raceState = 'countdown';
    state.countdown = COUNTDOWN_SECONDS;
    state.goAt = null;
    state.bestLap = null;
    state.banner = null;
    state.particles = [];
    state.finishedCount = 0;
    const playerDriver = { name: 'YOU', color: livery, number, skill: 1 };
    state.player = gridCar(playerDriver, 5);
    state.player.progress = 0;
    state.rivals = [];
    for (let i = 1; i < DRIVERS.length; i += 1) {
      const rival = gridCar(DRIVERS[i], 5 - i);
      rival.progress = mod(rival.dist, track.length);
      state.rivals.push(rival);
    }
    updateOrder();
  }

  /** Total distance covered: the distance coordinate itself. It is continuous and
   * monotonic, so it orders the cars and measures gaps exactly — including the first
   * seconds, when cars still sit behind the line and a wrapped progress would fake a
   * whole lap (that bug showed up as a +265s gap in the first live test). */
  function raceDist(car) {
    return car.dist;
  }

  function updateOrder() {
    const all = [state.player, ...state.rivals];
    all.sort((a, b) => raceDist(b) - raceDist(a));
    state.order = all;
  }

  /** Seconds behind the leader, from real distance over the leader's speed. */
  function gapToLeader(car) {
    const leader = state.order[0];
    if (car === leader) return 0;
    const leaderSpeed = Math.max(leader.speed, 60);
    return (raceDist(leader) - raceDist(car)) / leaderSpeed;
  }

  function positionOf(car) {
    return state.order.indexOf(car) + 1;
  }

  /**
   * Move one car forward and check for a VALID lap completion. Returns 'lap' when the car
   * completes a lap, 'finish' when it completes the race. A car on the grid sits behind
   * the line (negative dist), so its first lap ends a full track length after the line —
   * crossing the line at the start counts for nothing.
   */
  function advance(car, dt) {
    car.dist += car.speed * dt;
    car.progress = mod(car.dist, track.length);
    if (!car.finished && car.dist >= car.lapStartDist + track.length) {
      car.lapStartDist += track.length;
      car.laps += 1;
      const lapTime = state.time - car.lapStart;
      car.lapStart = state.time;
      car.lastLap = lapTime;
      car.lapTimes.push(lapTime);
      if (car.laps >= RACE.laps) {
        car.finished = true;
        car.finishTime = state.time;
        return 'finish';
      }
      return 'lap';
    }
    return null;
  }

  function stepPlayer(dt, input) {
    const p = state.player;
    if (p.finished) {
      p.speed = Math.max(0, p.speed - PLAYER.brake * dt);
      return advance(p, dt);
    }
    const seg = segmentAt(track, p.dist);
    const curve = seg.curve;
    const speedRatio = p.speed / PLAYER.maxSpeed;
    const offRoad = Math.abs(p.x) > 1;
    p.offRoad = offRoad;

    if (input.accel) p.speed += PLAYER.accel * dt;
    if (input.brake) p.speed -= PLAYER.brake * dt;
    if (!input.accel && !input.brake) p.speed -= PLAYER.coast * dt;
    if (input.drift && p.speed > 110) {
      p.speed -= PLAYER.driftDrag * dt;
      p.drift = Math.min(1, p.drift + dt * 6);
      spawnSmoke(p, 2);
    } else {
      p.drift = Math.max(0, p.drift - dt * 4);
    }
    const maxSpeed = offRoad ? PLAYER.offRoadMax : PLAYER.maxSpeed;
    p.speed = Math.max(0, Math.min(maxSpeed, p.speed));

    const steerAuthority = (input.drift && p.speed > 110 ? PLAYER.driftSteer : 1) * PLAYER.steerRate;
    p.x += input.steer * steerAuthority * (0.35 + 0.65 * speedRatio) * dt;
    // A bend pushes the car outwards: hold the line or the grass takes your speed.
    p.x += curve * speedRatio * speedRatio * 0.62 * dt;
    if (p.x < -2.1) p.x = -2.1;
    if (p.x > 2.1) p.x = 2.1;
    if (offRoad && p.speed > 60 && random() < 0.3) spawnSmoke(p, 1);
    return advance(p, dt);
  }

  function stepRival(rival, dt) {
    if (rival.finished) {
      rival.speed = Math.max(0, rival.speed - PLAYER.brake * dt);
      return advance(rival, dt);
    }
    const seg = segmentAt(track, rival.dist);
    const curve = Math.abs(seg.curve);
    // Corners cost speed; the sharper the bend, the more they lift.
    const cornerFactor = 1 - Math.min(0.38, curve * 0.11);
    rival.targetSpeed = PLAYER.maxSpeed * pace.rivals * rival.skill * cornerFactor;
    if (rival.speed < rival.targetSpeed) rival.speed += 130 * dt;
    else rival.speed -= 200 * dt;
    rival.speed = Math.max(0, rival.speed);
    // A lazy weave across the road, plus a push outwards in bends.
    rival.wobble += dt;
    const base = (rival.number % 3 - 1) * 0.45;
    const want = base + Math.sin(rival.wobble * 0.9 + rival.number) * 0.3 + seg.curve * 0.12;
    rival.x += (want - rival.x) * Math.min(1, dt * 1.4);
    return advance(rival, dt);
  }

  function spawnSmoke(car, count) {
    for (let i = 0; i < count; i += 1) {
      if (state.particles.length > 90) return;
      state.particles.push({
        x: car.x + (random() - 0.5) * 0.3,
        z: car.dist - 20 - random() * 30,
        life: 0.7 + random() * 0.5,
        age: 0,
        size: 0.25 + random() * 0.3,
      });
    }
  }

  function stepParticles(dt) {
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const pt = state.particles[i];
      pt.age += dt;
      if (pt.age >= pt.life) state.particles.splice(i, 1);
    }
  }

  function bumpRivals() {
    const p = state.player;
    for (const rival of state.rivals) {
      const dz = Math.abs(rival.dist - p.dist);
      const dx = Math.abs(rival.x - p.x);
      if (dz < 70 && dx < 0.24) {
        // A nudge, not a crash: push the player sideways and scrub a little speed.
        p.x += (p.x < rival.x ? -1 : 1) * 0.09;
        p.speed *= 0.985;
        rival.x += (rival.x < p.x ? -1 : 1) * 0.03;
      }
    }
  }

  /**
   * One fixed step. `input` is { steer, accel, brake, drift } for the player; during the
   * countdown the cars hold still. Returns EVENT_* flags.
   */
  function step(dt, input) {
    let events = 0;
    state.time += dt;
    if (state.banner && state.time > state.banner.until) state.banner = null;

    if (state.raceState === 'countdown') {
      state.countdown -= dt;
      if (state.countdown <= 0) {
        state.raceState = 'racing';
        state.goAt = state.time;
        for (const car of [state.player, ...state.rivals]) car.lapStart = state.time;
        events |= EVENT_GO;
      }
      stepParticles(dt);
      return events;
    }
    if (state.raceState !== 'racing') {
      stepParticles(dt);
      return events;
    }

    const playerResult = stepPlayer(dt, input);
    if (playerResult === 'lap') {
      events |= EVENT_LAP;
      if (state.bestLap === null || state.player.lastLap < state.bestLap) state.bestLap = state.player.lastLap;
      state.banner = {
        title: `LAP ${state.player.laps + 1} / ${RACE.laps}`,
        sub: `LAP TIME ${formatTime(state.player.lastLap)}${state.player.lastLap === state.bestLap ? ' · BEST!' : ''}`,
        until: state.time + 2.6,
      };
    } else if (playerResult === 'finish') {
      events |= EVENT_FINISH;
      state.raceState = 'finished';
      state.finishedCount += 1;
    }
    for (const rival of state.rivals) {
      if (stepRival(rival, dt) === 'finish') state.finishedCount += 1;
    }
    bumpRivals();
    updateOrder();
    stepParticles(dt);
    return events;
  }

  reset();
  // The renderer reads these off the state object directly.
  state.gapToLeader = gapToLeader;
  state.positionOf = positionOf;
  state.raceDist = raceDist;
  return {
    state,
    reset,
    step,
    raceDist,
    gapToLeader,
    positionOf,
    /** Menu choices (pace, livery, number) applied on the next reset. */
    setOptions(next) {
      Object.assign(options, next);
    },
  };
}

/** mm:ss.mmm for lap times and the race clock. */
export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${String(m).padStart(1, '0')}:${s.toFixed(3).padStart(6, '0')}`;
}

/** mm:ss.t for the big race clock. */
export function formatClock(seconds) {
  if (!Number.isFinite(seconds)) return '0:00.0';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

/** +x.xs behind the leader, or LEAD. */
export function formatGap(seconds) {
  if (seconds <= 0.05) return 'LEAD';
  return `+${seconds.toFixed(1)}s`;
}
