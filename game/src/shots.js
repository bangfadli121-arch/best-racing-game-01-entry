// The screenshot scenes behind ?shot=start|race|duel|finish. Each one plays
// the real race forward from a fresh world for a fixed number of steps, the
// player steered by the same racing-line driver the rivals use, so the frame
// is what a real race looks like and the same seed always gives the same one.
import { STEP } from './config.js';
import { aiInput } from './cars.js';
import { SCREEN_FINISH, SCREEN_RACE, SCREEN_TITLE, createWorld, startRun, stepWorld, toTitle } from './world.js';

/** The autopilot's racing-line input, as the keyboard would give it. */
function autopilotInput(world) {
  const ai = aiInput(world.player, world.track, null, STEP);
  return {
    up: ai.throttle > 0,
    down: ai.brake > 0,
    left: ai.steer < -0.08,
    right: ai.steer > 0.08,
  };
}

function runFor(world, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    stepWorld(world, STEP, autopilotInput(world));
  }
}

/**
 * The busiest moment of a race: probe a fresh world of the same seed and
 * return the time when the most rivals are within two car lengths of the
 * player (later wins ties, so the race has had time to spread and regroup).
 * The caller then replays the same seed to that exact time, so the frame is
 * deterministic.
 */
function busiestTime(seed, minSeconds, maxSeconds) {
  const probe = createWorld(seed);
  startRun(probe);
  let bestTime = minSeconds;
  let bestCount = -1;
  let lastRaceTime = minSeconds;
  const steps = Math.floor(maxSeconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    stepWorld(probe, STEP, autopilotInput(probe));
    const t = (i + 1) * STEP;
    if (probe.screen === SCREEN_RACE) lastRaceTime = t;
    if (t < minSeconds || probe.screen !== SCREEN_RACE) continue;
    let count = 0;
    for (const car of probe.cars) {
      if (car === probe.player) continue;
      const dx = car.x - probe.player.x;
      const dy = car.y - probe.player.y;
      if (dx * dx + dy * dy < 260 * 260) count += 1;
    }
    if (count >= bestCount) {
      bestCount = count;
      bestTime = t;
    }
    if (probe.screen === SCREEN_FINISH) break;
  }
  // If the race ended before the window, fall back to the last racing moment
  // instead of a time past the chequered flag.
  if (bestCount < 0) return lastRaceTime;
  return bestTime;
}

/**
 * Set `world` to the named scene and return the screen to draw and the best
 * lap to show. Any unknown name is the title.
 */
export function stageShot(name, world) {
  if (name === 'race') {
    startRun(world);
    runFor(world, busiestTime(world.seed, 10, 30));
    return { screen: SCREEN_RACE, best: world.player.bestLap };
  }
  if (name === 'duel') {
    startRun(world);
    runFor(world, busiestTime(world.seed, 30, 55));
    return { screen: SCREEN_RACE, best: world.player.bestLap };
  }
  if (name === 'finish') {
    startRun(world);
    const steps = Math.floor(240 / STEP);
    for (let i = 0; i < steps; i += 1) {
      stepWorld(world, STEP, autopilotInput(world));
      if (world.screen === SCREEN_FINISH) break;
    }
    return { screen: SCREEN_FINISH, best: world.player.bestLap };
  }
  // Start: the cars wait on the grid under the title.
  toTitle(world);
  return { screen: SCREEN_TITLE, best: 0 };
}
