// Screenshot and playtest hooks. `?shot=start|play|turn|duel|end` puts the
// game in a fixed, deterministic state so a screenshot is a render of the
// game itself, never a lucky frame. `?auto=1` hands the wheel to the
// autopilot so the whole race can be playtested hands-free.

import { TRACK_LEN, SEG_LEN, LAPS } from './config.js';
import { createWorld, autopilotInput, stepWorld } from './world.js';

export function readQuery() {
  const q = new URLSearchParams(window.location.search);
  return {
    shot: q.get('shot') || '',
    auto: q.get('auto') === '1',
    seed: Number(q.get('seed') || 1),
  };
}

// The four shots the entry ships: menu, the checkered start, a bend with a
// rival ahead, and the finish screen.
export function applyShot(world, name) {
  const p = world.player;
  if (name === 'start') {
    world.state = 'menu';
    world.livery = 0;
    world._attractZ = 260;
    return;
  }
  if (name === 'play') {
    // v1's race shot: 1.458 s in, on the checkered line, P6, 96 km/h.
    // The field is just ahead of the player, gaps of a second or two.
    world.state = 'race';
    p.z = 26;
    p.x = 0.5;
    p.speed = 26.7;
    p.lap = 1;
    p.lapStart = 0;
    world.raceTime = 1.458;
    const ahead = [38, 14, 67, 53, 26]; // VEGA, REYES, TANAKA, LINDQVIST, OKAFOR
    world.ai.forEach((a, i) => {
      a.z = 26 + ahead[i];
      a.speed = 24;
      a.x = (i % 2 === 0 ? -1 : 1) * 2;
    });
    return;
  }
  if (name === 'turn') {
    // Mid left sweeper (segment 40, lap 2), 142 km/h, VEGA just ahead.
    world.state = 'race';
    p.z = TRACK_LEN + 40 * SEG_LEN + 6;
    p.x = -1.2;
    p.speed = 39.4;
    p.lap = 2;
    p.lapStart = 0;
    world.raceTime = 74.2;
    p.lapTimes = [62.4];
    p.bestLap = 62.4;
    const ahead = [34, -50, -120, -180, -260]; // VEGA just ahead, rest chasing
    world.ai.forEach((a, i) => {
      a.z = p.z + ahead[i];
      a.x = i === 0 ? -0.8 : (i % 2 === 0 ? -1 : 1) * 2;
      a.speed = 38;
      a.lap = 2;
    });
    return;
  }
  if (name === 'end') {
    world.state = 'finish';
    p.z = LAPS * TRACK_LEN;
    p.lap = LAPS + 1;
    p.finished = true;
    p.finishTime = 312.75;
    p.bestLap = 62.15;
    p.lapTimes = [62.4, 63.1, 62.15, 62.9, 62.2];
    world.raceTime = 312.75;
    world.ai[0].z = LAPS * TRACK_LEN - 30;
    world.ai[0].finished = true;
    world.ai[0].finishTime = 314.1;
    world.ai[0].lap = LAPS + 1;
    world.ai[1].z = LAPS * TRACK_LEN - 70;
    world.ai[1].finished = true;
    world.ai[1].finishTime = 315.6;
    world.ai[1].lap = LAPS + 1;
    world.ai[2].z = LAPS * TRACK_LEN - 150;
    world.ai[2].lap = LAPS;
    world.ai[3].z = LAPS * TRACK_LEN - 220;
    world.ai[3].lap = LAPS;
    world.ai[4].z = LAPS * TRACK_LEN - 300;
    world.ai[4].lap = LAPS;
    return;
  }
}

// Fast-forward playtest: start a fresh race and drive it with the autopilot.
// Returns the numbers the brief asks for, so the harness can check them.
export function playtest(track, pace) {
  const world = createWorld(track, { livery: 0, pace: pace || 'PRO' });
  world.state = 'race';
  const snap = () => ({
    lap: world.player.lap,
    time: world.raceTime,
    speed: world.player.speed,
    x: world.player.x,
    z: world.player.z,
    finished: world.player.finished,
    lapTimes: [...world.player.lapTimes],
    offroadTime: world.player.offroadTime,
  });
  stepWorld(world, autopilotInput, 10);
  const at10 = snap();
  stepWorld(world, autopilotInput, 600);
  const end = snap();
  return { at10, end, world };
}
