// Emberline GP — Sunset Circuit: the race itself. Screens, the start lights,
// the clock, skid marks, particles, and the standings. The rules live here;
// the pixels live in render.js, the driving in cars.js.
import { CAR_SPECS, FINISH_HOLD_SECONDS, LAPS, LIGHTS_SECONDS } from './config.js';
import { aiInput, createCar, resolveCollisions, stepCar } from './cars.js';
import { buildTrack } from './track.js';
import { makeRng } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_LIGHTS = 'lights';
export const SCREEN_RACE = 'race';
export const SCREEN_FINISH = 'finish';

export const EVENT_GO = 1;
export const EVENT_LAP = 2;
export const EVENT_FINISH = 4;
export const EVENT_BOOST = 8;
export const EVENT_SCRAPE = 16;
export const EVENT_BEST_LAP = 32;

export function createWorld(seed) {
  const track = buildTrack();
  const world = {
    seed,
    rng: makeRng(seed),
    track,
    cars: [],
    player: null,
    screen: SCREEN_TITLE,
    lightsTimer: 0,
    lightsOn: 0,
    raceTime: 0,
    finishHold: 0,
    particles: [],
    skids: [],
    banner: null,
    best: 0,
    playerLap: 1,
    over: false,
  };
  resetGrid(world);
  return world;
}

/** Put all six cars back on the grid, fresh. */
export function resetGrid(world) {
  world.cars = CAR_SPECS.map((spec, i) => createCar(spec, i, world.track));
  world.player = world.cars[0];
  world.particles = [];
  world.skids = [];
  world.raceTime = 0;
  world.finishHold = 0;
  world.banner = null;
  world.playerLap = 1;
  world.over = false;
  updatePositions(world);
}

/** Back to the title screen, cars waiting on the grid. */
export function toTitle(world) {
  resetGrid(world);
  world.screen = SCREEN_TITLE;
  world.lightsTimer = 0;
  world.lightsOn = 0;
}

/** A new race: the lights, then green. */
export function startRun(world) {
  resetGrid(world);
  world.screen = SCREEN_LIGHTS;
  world.lightsTimer = 0;
  world.lightsOn = 0;
}

/** Rank the field: finished cars by time, the rest by distance covered. */
export function updatePositions(world) {
  const order = [...world.cars].sort((a, b) => {
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    if (a.finished) return a.finishTime - b.finishTime;
    return b.progress - a.progress;
  });
  order.forEach((car, i) => {
    car.position = i + 1;
  });
  return order;
}

function spawnParticle(world, x, y, vx, vy, life, color, size) {
  if (world.particles.length > 320) world.particles.shift();
  world.particles.push({ x, y, vx, vy, life, maxLife: life, color, size });
}

function dust(world, car) {
  const a = car.heading + Math.PI + (world.rng() - 0.5) * 1.2;
  spawnParticle(world, car.x, car.y, Math.cos(a) * 40, Math.sin(a) * 40, 0.7, '#b9a06a', 5 + world.rng() * 5);
}

function smoke(world, car) {
  const bx = car.x - Math.cos(car.heading) * 12;
  const by = car.y - Math.sin(car.heading) * 12;
  spawnParticle(world, bx, by, (world.rng() - 0.5) * 30, -20 - world.rng() * 20, 0.9, '#e8e8e8', 4 + world.rng() * 4);
}

function sparks(world, car) {
  for (let i = 0; i < 10; i += 1) {
    const a = world.rng() * Math.PI * 2;
    const sp = 120 + world.rng() * 160;
    spawnParticle(world, car.x, car.y, Math.cos(a) * sp, Math.sin(a) * sp, 0.35, '#ffb347', 2 + world.rng() * 2);
  }
}

function flames(world, car) {
  for (let i = 0; i < 12; i += 1) {
    const a = car.heading + Math.PI + (world.rng() - 0.5) * 0.9;
    const sp = 90 + world.rng() * 130;
    spawnParticle(world, car.x, car.y, Math.cos(a) * sp, Math.sin(a) * sp, 0.4, i % 2 ? '#37e0ff' : '#ff9a3d', 3 + world.rng() * 3);
  }
}

function addSkid(world, car) {
  // The two rear tyres leave a pair of dark marks while the tail is out.
  const back = 11;
  const side = 7;
  const hx = Math.cos(car.heading);
  const hy = Math.sin(car.heading);
  const px = -hy;
  const py = hx;
  for (const s of [-1, 1]) {
    const x = car.x - hx * back + px * side * s;
    const y = car.y - hy * back + py * side * s;
    const prev = car.skidPrev?.[s < 0 ? 0 : 1];
    if (prev) {
      world.skids.push({ x1: prev.x, y1: prev.y, x2: x, y2: y, life: 6 });
      if (world.skids.length > 500) world.skids.shift();
    }
    if (!car.skidPrev) car.skidPrev = [{}, {}];
    car.skidPrev[s < 0 ? 0 : 1] = { x, y };
  }
}

function stepParticles(world, dt) {
  for (let i = world.particles.length - 1; i >= 0; i -= 1) {
    const p = world.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 1 - 1.6 * dt;
    p.vy *= 1 - 1.6 * dt;
    p.life -= dt;
    if (p.life <= 0) world.particles.splice(i, 1);
  }
  for (let i = world.skids.length - 1; i >= 0; i -= 1) {
    world.skids[i].life -= dt;
    if (world.skids[i].life <= 0) world.skids.splice(i, 1);
  }
}

/**
 * One fixed step of the race. `input` is { throttle, brake, steer } in
 * [-1, 1] plus the raw keys the screens need. Returns an event bitmask.
 */
export function stepWorld(world, dt, input) {
  let events = 0;
  const s = world;
  if (s.screen === SCREEN_TITLE) {
    stepParticles(s, dt);
    return events;
  }
  if (s.screen === SCREEN_LIGHTS) {
    s.lightsTimer += dt;
    s.lightsOn = Math.min(3, Math.floor(s.lightsTimer / LIGHTS_SECONDS) + 1);
    if (s.lightsTimer >= 3 * LIGHTS_SECONDS) {
      s.screen = SCREEN_RACE;
      s.raceTime = 0;
      for (const car of s.cars) car.lapStart = 0;
      s.banner = { text: 'GO!', until: 1.0 };
      events |= EVENT_GO;
    }
    stepParticles(s, dt);
    return events;
  }
  if (s.screen === SCREEN_FINISH) {
    stepParticles(s, dt);
    return events;
  }

  // RACE
  s.raceTime += dt;
  const player = s.player;
  const pev = stepCar(player, {
    throttle: input.up ? 1 : 0,
    brake: input.down ? 1 : 0,
    steer: (input.left ? -1 : 0) + (input.right ? 1 : 0),
  }, s.track, dt, s.raceTime);
  if (pev.boosted) {
    events |= EVENT_BOOST;
    flames(s, player);
  }
  if (pev.scraped) {
    events |= EVENT_SCRAPE;
    sparks(s, player);
  }
  for (const car of s.cars) {
    if (car === player) continue;
    const ai = aiInput(car, s.track, player.progress, dt);
    const ev = stepCar(car, ai, s.track, dt, s.raceTime);
    if (ev.boosted) flames(s, car);
    if (ev.scraped) sparks(s, car);
  }
  resolveCollisions(s.cars);
  for (const car of s.cars) {
    if (car.drifting) {
      addSkid(s, car);
      if (car === player || s.rng() < 0.5) smoke(s, car);
    } else {
      car.skidPrev = null;
    }
    if (car.offTrack && Math.abs(car.speed) > 110 && s.rng() < 0.6) dust(s, car);
  }
  updatePositions(s);
  stepParticles(s, dt);

  // The player crossed the line: a lap, a best lap, or the chequered flag.
  if (player.lap !== s.playerLap) {
    s.playerLap = player.lap;
    events |= EVENT_LAP;
    const lastLap = player.lapTimes[player.lapTimes.length - 1];
    if (lastLap && (!player.bestLap || lastLap <= player.bestLap + 0.001)) {
      events |= EVENT_BEST_LAP;
      if (!s.best || lastLap < s.best) s.best = lastLap;
    }
    if (player.lap === LAPS) s.banner = { text: 'FINAL LAP', until: s.raceTime + 2.2 };
  }
  if (s.banner && s.raceTime > s.banner.until) s.banner = null;

  if (player.finished && !s.over) {
    s.over = true;
    s.finishHold = FINISH_HOLD_SECONDS;
    events |= EVENT_FINISH;
  }
  if (s.over) {
    s.finishHold -= dt;
    if (s.finishHold <= 0) s.screen = SCREEN_FINISH;
  }
  return events;
}
