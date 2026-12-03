// The screenshot scenes behind ?shot=start|play|duel|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot
// (hold the centre of the road, lift for sharp bends, dodge a rival right ahead), so the
// frame is what a short game really looks like and the same seed always gives the same frame.

import { PLAYER, STEP } from './config.js';
import { EVENT_FINISH } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { segmentAt } from './track.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 16;
const DUEL_SECONDS = 16;
const END_LIMIT_SECONDS = 420;

/** Steer toward the racing line, lift off for a sharp bend, dodge a rival right ahead. */
export function autopilot(state) {
  const p = state.player;
  const seg = segmentAt(state.track, p.dist);
  let steer = -p.x * 2.0 - seg.curve * 0.35;
  let brake = false;
  if (Math.abs(seg.curve) > 2.2 && p.speed > 235) brake = true;
  for (const rival of state.rivals) {
    const dz = rival.dist - p.dist;
    if (dz > 0 && dz < 130 && Math.abs(rival.x - p.x) < 0.35) {
      steer += p.x < rival.x ? -1.2 : 1.2;
    }
  }
  return {
    steer: Math.max(-1, Math.min(1, steer)),
    accel: !brake,
    brake,
    drift: false,
  };
}

/**
 * Set `world` to the named scene and return the screen to draw over it. The title scene
 * drives itself as an attract mode; play/duel drive the race; end drives to the finish.
 */
export function stageShot(name, world) {
  const state = world.state;
  world.reset();
  if (name !== 'play' && name !== 'duel' && name !== 'end') {
    // Attract mode: the race runs behind the menu, nobody counts the laps.
    state.raceState = 'racing';
    state.goAt = 0;
    for (const car of [state.player, ...state.rivals]) car.lapStart = 0;
    for (let i = 0; i < START_SECONDS / STEP; i += 1) world.step(STEP, autopilot(state));
    state.banner = null;
    return { screen: SCREEN_TITLE };
  }
  if (name === 'duel') {
    state.raceState = 'racing';
    state.goAt = 0;
    for (const car of [state.player, ...state.rivals]) car.lapStart = 0;
    // Put the nearest rival well ahead and alongside, so the frame shows a duel: the
    // player gains on it during the staging drive but does not catch it.
    const rival = state.rivals[0];
    rival.dist = state.player.dist + 1400;
    rival.x = 0.55;
    rival.speed = state.player.speed;
    for (let i = 0; i < DUEL_SECONDS / STEP; i += 1) {
      world.step(STEP, autopilot(state));
      if (state.raceState === 'finished') break;
    }
    state.banner = null;
    return { screen: SCREEN_PLAY };
  }
  state.raceState = 'racing';
  state.goAt = 0;
  for (const car of [state.player, ...state.rivals]) car.lapStart = 0;
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  for (let i = 0; i < limit / STEP; i += 1) {
    const events = world.step(STEP, autopilot(state));
    if (events & EVENT_FINISH) break;
    if (name === 'play') continue;
  }
  state.banner = null;
  if (name === 'end') return { screen: state.raceState === 'finished' ? SCREEN_OVER : SCREEN_PLAY };
  return { screen: SCREEN_PLAY };
}
