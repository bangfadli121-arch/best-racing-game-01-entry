// The race itself: player physics, the five AI drivers, lap counting,
// positions and gaps. Everything runs on a fixed 1/60 s step so a race
// replayed from the same inputs is the same race every time.

import {
  TRACK_LEN, ROAD_HALF, LAPS, MAX_SPEED, ACCEL, BRAKE, COAST,
  OFFROAD_DECEL, OFFROAD_LIMIT, CENTRIFUGAL, STEER_RATE, DRIFT_GRIP,
  SEG_LEN, PACE, DRIVERS,
} from './config.js';
import { segmentAt } from './track.js';

const STEP = 1 / 60;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function createWorld(track, opts) {
  const pace = PACE[opts.pace] || PACE.PRO;
  const ai = [];
  for (let i = 1; i < DRIVERS.length; i++) {
    const d = DRIVERS[i];
    ai.push({
      key: d.key,
      name: d.name,
      num: d.num,
      color: d.color,
      z: 12 + (i - 1) * 8, // grid ahead of the player
      x: (i % 2 === 0 ? -1 : 1) * (1.5 + (i % 3)),
      speed: 0,
      lap: 1,
      finished: false,
      finishTime: 0,
      wobble: i * 1.7,
      paceJitter: 0.97 + ((i * 37) % 5) * 0.008,
    });
  }
  return {
    track,
    pace,
    livery: opts.livery || 0,
    state: 'menu', // menu | countdown | race | paused | finish
    countdown: 0,
    raceTime: 0,
    player: {
      z: 0,
      x: 0,
      speed: 0,
      lap: 1,
      lapStart: 0,
      lapTimes: [],
      bestLap: 0,
      finished: false,
      finishTime: 0,
      drifting: false,
      offroad: false,
      offroadTime: 0,
    },
    ai,
    cameraMode: 0,
    soundOn: true,
    flash: null, // {text, sub, until} lap banner
    _attractZ: 260, // menu camera starts past the checkered line
  };
}

function playerProgress(p) {
  return (p.lap - 1) * TRACK_LEN + (p.z % TRACK_LEN);
}

export function driverProgress(d) {
  return (d.lap - 1) * TRACK_LEN + (d.z % TRACK_LEN);
}

// Rank the whole field. Finished drivers first by finish time, then by lap,
// then by distance along the lap.
export function standings(world) {
  const rows = [];
  const p = world.player;
  rows.push({
    key: 'YOU', name: 'YOU', num: 7, color: '#ff7a1a',
    progress: p.finished ? TRACK_LEN * LAPS + (10000 - p.finishTime) : playerProgress(p),
    speed: p.speed, finished: p.finished, isYou: true,
  });
  for (const a of world.ai) {
    rows.push({
      key: a.key, name: a.name, num: a.num, color: a.color,
      progress: a.finished ? TRACK_LEN * LAPS + (10000 - a.finishTime) : driverProgress(a),
      speed: a.speed, finished: a.finished, isYou: false,
    });
  }
  rows.sort((a, b) => b.progress - a.progress);
  return rows;
}

export function gapToLeader(world, row, rows) {
  if (rows[0] === row) return 'LEADER';
  const gap = (rows[0].progress - row.progress) / Math.max(row.speed, 8);
  return '+' + gap.toFixed(1) + 's';
}

function updatePlayer(world, input, dt) {
  const p = world.player;
  const track = world.track;
  const seg = segmentAt(track, p.z);
  const sp = p.speed / MAX_SPEED;

  // --- speed ---
  if (input.up) p.speed += ACCEL * dt;
  else if (input.down) p.speed -= BRAKE * dt;
  else p.speed -= COAST * dt;
  p.offroad = Math.abs(p.x) > ROAD_HALF + 0.6;
  if (p.offroad) {
    p.speed -= OFFROAD_DECEL * dt;
    if (p.speed > OFFROAD_LIMIT) p.speed = OFFROAD_LIMIT;
    p.offroadTime += dt;
  }
  if (p.drifting) p.speed -= 2 * dt;
  p.speed = clamp(p.speed, 0, MAX_SPEED);

  // --- steering ---
  const steer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  p.drifting = input.drift && p.speed > 15;
  const grip = p.drifting ? DRIFT_GRIP : 1;
  const steerRate = STEER_RATE * (p.drifting ? 1.7 : 1) * (0.25 + 0.75 * sp);
  p.x += steer * steerRate * grip * dt * 4;
  // A curve shoves the car outward; hold it with steering or brake early.
  const push = seg.curve * sp * sp * CENTRIFUGAL * 10 * (p.drifting ? 1.4 : 1);
  p.x -= push * dt;
  p.x = clamp(p.x, -(ROAD_HALF + 6), ROAD_HALF + 6);

  // --- advance ---
  p.z += p.speed * dt;
  world.raceTime += dt;

  // --- laps ---
  const lap = Math.floor(p.z / TRACK_LEN) + 1;
  if (lap !== p.lap) {
    const lapTime = world.raceTime - p.lapStart;
    p.lapTimes.push(lapTime);
    if (!p.bestLap || lapTime < p.bestLap) p.bestLap = lapTime;
    p.lapStart = world.raceTime;
    p.lap = lap;
    const isBest = lapTime === p.bestLap && p.lapTimes.length > 1;
    world.flash = {
      text: `LAP ${Math.min(lap, LAPS)} / ${LAPS} · ${fmtTime(lapTime)}${isBest ? ' · BEST!' : ''}`,
      until: world.raceTime + 2.6,
    };
    if (lap > LAPS) {
      p.finished = true;
      p.finishTime = world.raceTime;
      world.state = 'finish';
    }
  }
}

function updateAi(world, dt) {
  const track = world.track;
  for (const a of world.ai) {
    if (a.finished) continue;
    const seg = segmentAt(track, a.z);
    const curveSlow = 1 / (1 + 0.075 * Math.abs(seg.curve));
    const target = MAX_SPEED * world.pace.ai * a.paceJitter * curveSlow;
    if (a.speed < target) a.speed += ACCEL * 0.9 * dt;
    else a.speed -= BRAKE * 0.7 * dt;
    a.speed = clamp(a.speed, 0, MAX_SPEED * 1.05);
    // Gentle weave, always inside the road.
    a.x = Math.sin(world.raceTime * 0.45 + a.wobble) * 2.6;
    a.z += a.speed * dt;
    const lap = Math.floor(a.z / TRACK_LEN) + 1;
    if (lap !== a.lap) {
      a.lap = lap;
      if (lap > LAPS) {
        a.finished = true;
        a.finishTime = world.raceTime;
      }
    }
  }
}

export function updateWorld(world, input, dt) {
  if (world.state !== 'race') return;
  updatePlayer(world, input, dt);
  updateAi(world, dt);
}

// --- autopilot: full throttle, brake for the bend, hold the racing line ---
export function autopilotInput(world) {
  const p = world.player;
  const track = world.track;
  const sp = p.speed / MAX_SPEED;
  let maxCurve = 0;
  let curveAhead = 0;
  for (let i = 1; i <= 12; i++) {
    const seg = segmentAt(track, p.z + i * SEG_LEN * 2);
    const w = 1 - i / 14;
    maxCurve = Math.max(maxCurve, Math.abs(seg.curve) * w);
    if (i === 6) curveAhead = seg.curve;
  }
  const desired = MAX_SPEED * (1 - 0.055 * maxCurve);
  const input = { up: false, down: false, left: false, right: false, drift: false };
  if (p.speed < desired) input.up = true;
  if (p.speed > desired + 3) input.down = true;
  const targetX = clamp(-curveAhead * 1.1, -4, 4);
  const err = targetX - p.x - (segmentAt(track, p.z).curve * sp * sp * 0.6);
  if (err > 0.25) input.right = true;
  else if (err < -0.25) input.left = true;
  return input;
}

// Run the world forward by `seconds` in fixed steps, without rendering.
// Used by the playtest harness.
export function stepWorld(world, inputFn, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    const input = inputFn ? inputFn(world) : { up: true, down: false, left: false, right: false, drift: false };
    updateWorld(world, input, STEP);
    if (world.state === 'finish') break;
  }
}

export function fmtTime(t) {
  if (!t || t <= 0) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}
