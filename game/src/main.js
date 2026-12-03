// Emberline GP — Sunset Circuit. Wires the track, the world, the renderer
// and the input together: title screen, countdown, race, pause, finish.
// Shot mode (?shot=...) freezes a fixed state for screenshots; auto mode
// (?auto=1) hands the wheel to the autopilot for playtests.

import { VIEW_W, VIEW_H, LIVERIES, PACE } from './config.js';
import { buildTrack } from './track.js';
import { createWorld, updateWorld, autopilotInput, standings } from './world.js';
import { renderWorld, renderMenu, renderFinish, getMenuHits, getHudHits } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { readQuery, applyShot, playtest } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const statusEl = document.getElementById('status');

const track = buildTrack();
let world = createWorld(track, { livery: 0, pace: 'PRO' });
let ui = { pace: 'PRO' };
const input = createInput();
const audio = createAudio();
input.attachCanvas(canvas, (x, y, rect) => ({
  x: (x * VIEW_W) / rect.width,
  y: (y * VIEW_H) / rect.height,
}));

const query = readQuery();
const shotMode = query.shot !== '';
const autoMode = query.auto;
if (shotMode) applyShot(world, query.shot);

function startRace() {
  const livery = world.livery;
  world = createWorld(track, { livery, pace: ui.pace });
  world.state = 'countdown';
  world.countdown = 3.0;
  world._lastCount = 4;
  audio.unlock();
}

function backToMenu() {
  const livery = world.livery;
  world = createWorld(track, { livery, pace: ui.pace });
  world.state = 'menu';
}

function hitTest(hits, x, y) {
  for (const h of hits) {
    if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h;
  }
  return null;
}

function menuKeys() {
  const pressed = input.state.pressed;
  if (pressed.has('ArrowLeft') || pressed.has('KeyA')) {
    world.livery = (world.livery + LIVERIES.length - 1) % LIVERIES.length;
  }
  if (pressed.has('ArrowRight') || pressed.has('KeyD')) {
    world.livery = (world.livery + 1) % LIVERIES.length;
  }
  if (pressed.has('ArrowUp') || pressed.has('KeyW')) {
    const order = ['ROOKIE', 'PRO', 'LEGEND'];
    ui.pace = order[(order.indexOf(ui.pace) + 2) % 3];
  }
  if (pressed.has('ArrowDown') || pressed.has('KeyS')) {
    const order = ['ROOKIE', 'PRO', 'LEGEND'];
    ui.pace = order[(order.indexOf(ui.pace) + 1) % 3];
  }
  if (pressed.has('Enter')) startRace();
}

function menuClick() {
  if (!input.state.mouse.clicked) return;
  const h = hitTest(getMenuHits(), input.state.mouse.x, input.state.mouse.y);
  if (!h) return;
  audio.unlock();
  if (h.action === 'livery') world.livery = h.data;
  else if (h.action === 'pace') ui.pace = h.data;
  else if (h.action === 'start') startRace();
  else if (h.action === 'sound') {
    world.soundOn = !world.soundOn;
    audio.setEnabled(world.soundOn);
  }
}

function raceKeys() {
  const pressed = input.state.pressed;
  if (pressed.has('KeyP')) {
    world.state = world.state === 'paused' ? 'race' : 'paused';
  }
  if (pressed.has('KeyC')) {
    world.cameraMode = (world.cameraMode + 1) % 3;
  }
  if (pressed.has('KeyR')) {
    world.player.x = 0;
    world.player.speed = Math.min(world.player.speed, 10);
  }
  if (pressed.has('KeyM')) {
    world.soundOn = !world.soundOn;
    audio.setEnabled(world.soundOn);
  }
}

function raceClick() {
  if (!input.state.mouse.clicked) return;
  const h = hitTest(getHudHits(), input.state.mouse.x, input.state.mouse.y);
  if (!h) return;
  if (h.action === 'sound') {
    world.soundOn = !world.soundOn;
    audio.setEnabled(world.soundOn);
  } else if (h.action === 'cam') {
    world.cameraMode = (world.cameraMode + 1) % 3;
  } else if (h.action === 'pause') {
    world.state = world.state === 'paused' ? 'race' : 'paused';
  } else if (h.action === 'reset') {
    world.player.x = 0;
    world.player.speed = Math.min(world.player.speed, 10);
  }
}

let last = performance.now();
let lastStatusSecond = -1;

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const st = input.state;

  if (!shotMode) {
    if (world.state === 'menu') {
      world._attractZ = (world._attractZ || 0) + 9 * dt;
      menuKeys();
      menuClick();
      if (autoMode) startRace();
    } else if (world.state === 'countdown') {
      world.countdown -= dt;
      const n = Math.ceil(world.countdown);
      if (n !== world._lastCount && n > 0) {
        world._lastCount = n;
        audio.countBeep(false);
      }
      if (world.countdown <= 0) {
        world.state = 'race';
        world.raceTime = 0;
        world.flash = { text: 'GO!', until: 0.9 };
        audio.countBeep(true);
      }
    } else if (world.state === 'race') {
      raceKeys();
      raceClick();
      world._steer = (st.right ? 1 : 0) - (st.left ? 1 : 0);
      const drive = autoMode ? autopilotInput(world) : st;
      updateWorld(world, drive, dt);
      audio.engine(world.player.speed / 66, world.player.drifting);
      const sec = Math.floor(world.raceTime);
      if (sec !== lastStatusSecond) {
        lastStatusSecond = sec;
        const pos = standings(world).findIndex((r) => r.isYou) + 1;
        statusEl.textContent = `Lap ${Math.min(world.player.lap, 5)} of 5, position ${pos} of 6, ${Math.round(world.player.speed * 3.6)} kilometres per hour.`;
      }
      if (world.state === 'finish') audio.finishJingle();
    } else if (world.state === 'paused') {
      raceKeys();
      raceClick();
    } else if (world.state === 'finish') {
      if (st.pressed.has('Enter')) backToMenu();
    }
  }

  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  if (world.state === 'menu') renderMenu(ctx, world, ui);
  else if (world.state === 'finish') renderFinish(ctx, world);
  else renderWorld(ctx, world);

  input.endFrame();
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);

// Test hooks: the playtest harness and the screenshot tool drive the game
// through these instead of poking at internals.
window.__game = {
  get world() {
    return world;
  },
  get state() {
    return world.state;
  },
  startRace,
  backToMenu,
  playtest: (pace) => playtest(track, pace || ui.pace),
  snapshot() {
    const p = world.player;
    return {
      state: world.state,
      lap: p.lap,
      time: world.raceTime,
      speed: p.speed,
      x: p.x,
      z: p.z,
      finished: p.finished,
      lapTimes: [...p.lapTimes],
      bestLap: p.bestLap,
      offroadTime: p.offroadTime,
      position: standings(world).findIndex((r) => r.isYou) + 1,
    };
  },
};
