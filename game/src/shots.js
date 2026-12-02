// The screenshot scenes behind ?shot=start|race|duel|finish. Each one plays
// the real rules forward from a fresh world for a fixed number of steps, the
// player car steered by the same autopilot the AI uses, so the frame is what
// a short race really looks like and the same seed always gives the same
// frame. The duel scene runs until the player is on the final lap and tucked
// up behind the leader; the finish scene runs until the player takes the
// chequered flag.

import { STEP } from './config.js';
import { PHASE_TITLE } from './world.js';
import { aiDrive } from './cars.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const RACE_SECONDS = 20;
const DUEL_LIMIT_SECONDS = 150;
const FINISH_LIMIT_SECONDS = 180;
const DUEL_GAP = 220;

/** The autopilot's drive for the player car this step. */
function autopilot(world) {
  const state = world.state;
  return aiDrive(state.player, state.track, state.player.progress, state.cars);
}

/** Run the countdown through, then race with the autopilot for `seconds`. */
function raceFor(world, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (world.state.phase === 'countdown' || world.state.phase === 'race' || world.state.phase === 'finish') {
      world.step(STEP, autopilot(world));
    }
    if (world.state.player.finished) break;
  }
}

/**
 * Set `world` to the named scene (start, race, duel or finish; any other name
 * is start) and return the screen to draw over it and the best time to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'race' && name !== 'duel' && name !== 'finish') {
    // Title: a few seconds of attract-mode racing behind the panel.
    world.startCountdown();
    raceFor(world, 4);
    world.state.phase = PHASE_TITLE;
    return { screen: SCREEN_TITLE, best: 0 };
  }

  world.startCountdown();
  if (name === 'race') {
    raceFor(world, RACE_SECONDS);
    return { screen: SCREEN_PLAY, best: 0 };
  }

  if (name === 'duel') {
    const limit = Math.floor(DUEL_LIMIT_SECONDS / STEP);
    for (let i = 0; i < limit; i += 1) {
      world.step(STEP, autopilot(world));
      const player = world.state.player;
      // The duel is against the nearest rival, not the leader when that is us.
      const rivalIndex = world.state.positions[0] === 0 ? world.state.positions[1] : world.state.positions[0];
      const rival = world.state.cars[rivalIndex];
      const gap = Math.abs(rival.progress - player.progress);
      const near = Math.hypot(rival.x - player.x, rival.y - player.y);
      if (player.lap >= 5 && gap < 35 && near < 160) break;
      if (player.finished) break;
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }

  // Finish: race to the flag, then let the field settle behind the panel.
  const limit = Math.floor(FINISH_LIMIT_SECONDS / STEP);
  for (let i = 0; i < limit; i += 1) {
    world.step(STEP, autopilot(world));
    if (world.state.player.finished) break;
  }
  raceFor(world, 2);
  return { screen: SCREEN_OVER, best: 0 };
}
