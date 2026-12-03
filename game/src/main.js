// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The
// game moves between four screens: title, play, paused and race over, with a 3-2-1 countdown
// between the menu and the green light.
//
// ?seed=N fixes the track and the field. ?shot=start|play|duel|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot. ?autodrive=1 plays the race with the autopilot (for headless playtests).

import { BEST_KEY, CAMERAS, LIVERIES, PACE, STEP } from './config.js';
import { createRandom } from './random.js';
import { buildTrack } from './track.js';
import { createWorld, EVENT_FINISH, EVENT_GO, EVENT_LAP } from './world.js';
import { ACTION_CAMERA, ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESET, ACTION_SOUND, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { autopilot, stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const autodrive = params.get('autodrive') === '1';
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 20261203;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const track = buildTrack(createRandom(seed));
const world = createWorld(createRandom(seed + 101), track, { pace: 'pro', livery: LIVERIES[0], number: 7 });
const renderer = createRenderer(canvas, createRandom(seed + 202));

let audioModule = null;
import('./audio.js').then((mod) => {
  audioModule = mod.createAudio();
}).catch(() => {
  audioModule = null;
});

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts this visit only.
  }
}

// Menu choices, kept in one place so the renderer and the race agree.
const ui = {
  liveryIndex: 0,
  number: 7,
  pace: 'pro',
  camera: 0,
  muted: false,
  best: readBest(),
};

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, ui, 0);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = ui.best;
  let accumulator = 0;
  let last = performance.now();
  let attractTime = 0;

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function applyMenuToWorld() {
    world.setOptions({ pace: ui.pace, livery: LIVERIES[ui.liveryIndex], number: ui.number });
    world.reset();
  }

  function startRace() {
    applyMenuToWorld();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Race starting. Three, two, one, go.');
    if (audioModule) audioModule.start();
  }

  function endRace() {
    screen = SCREEN_OVER;
    const lapMs = world.state.bestLap === null ? 0 : Math.round(world.state.bestLap * 1000);
    if (lapMs > 0 && (best === 0 || lapMs < best)) {
      best = lapMs;
      ui.best = best;
      saveBest(best);
    }
    announce(`Race over. You finished P${world.positionOf(world.state.player)} of 6.`);
  }

  function handleClick(click) {
    if (!click) return;
    const zones = renderer.getHitZones();
    for (const zone of zones) {
      if (click.x >= zone.x && click.x <= zone.x + zone.w && click.y >= zone.y && click.y <= zone.y + zone.h) {
        const [kind, arg] = zone.id.split(':');
        if (kind === 'livery') {
          ui.liveryIndex = Number(arg);
          world.state.player.color = LIVERIES[ui.liveryIndex];
        } else if (kind === 'num-down') ui.number = ui.number <= 1 ? 99 : ui.number - 1;
        else if (kind === 'num-up') ui.number = ui.number >= 99 ? 1 : ui.number + 1;
        else if (kind === 'pace') ui.pace = arg;
        else if (kind === 'start') startRace();
        else if (kind === 'sound') {
          ui.muted = audioModule ? audioModule.toggleMute() : !ui.muted;
        } else if (kind === 'pause' && screen === SCREEN_PLAY) screen = SCREEN_PAUSED;
        return;
      }
    }
    // A click anywhere on the title screen that is not a button starts the race too.
    if (screen === SCREEN_TITLE) startRace();
  }

  function handleActions() {
    const actions = input.takeActions();
    const click = input.takeClick();
    if (click) handleClick(click);
    if (actions & ACTION_SOUND) {
      ui.muted = audioModule ? audioModule.toggleMute() : !ui.muted;
    }
    if (actions & ACTION_CAMERA) {
      ui.camera = (ui.camera + 1) % CAMERAS.length;
    }
    if (actions & ACTION_RESET && screen === SCREEN_PLAY) {
      world.state.player.x = 0;
      world.state.player.speed = 0;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startRace();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    const state = world.state;
    if (screen === SCREEN_TITLE) {
      // Attract mode: the race runs itself behind the menu.
      attractTime += STEP;
      if (state.raceState !== 'racing') {
        state.raceState = 'racing';
        state.goAt = state.time;
        for (const car of [state.player, ...state.rivals]) car.lapStart = state.time;
      }
      world.step(STEP, autopilot(state));
      state.banner = null;
      return;
    }
    if (screen === SCREEN_PAUSED || screen === SCREEN_OVER) return;
    const drive = autodrive
      ? autopilot(state)
      : {
          steer: input.steer(),
          accel: input.accel() || input.drift(),
          brake: input.brake(),
          drift: input.drift(),
        };
    state.braking = drive.brake;
    state.player.steerVisual = drive.steer;
    const events = world.step(STEP, drive);
    if (events & EVENT_GO) announce('Go!');
    if (events & EVENT_LAP) announce(`Lap ${state.player.laps + 1} of 5.`);
    if (events & EVENT_FINISH) endRace();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      accumulator += dt;
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    const state = world.state;
    renderer.draw(state, screen, ui, dt);
    if (audioModule) {
      const racing = screen === SCREEN_PLAY && state.raceState === 'racing';
      audioModule.update(state.player.speed / 300, state.player.drift > 0.4, racing);
    }
  }

  // Leaving the tab pauses a running game rather than letting the race run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // For headless playtests: the live state, readable from the console.
  window.__emberline = { world, ui, get screen() { return screen; } };

  announce('Emberline GP. Press Enter or click Start Race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
