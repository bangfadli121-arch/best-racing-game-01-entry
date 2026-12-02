// Emberline GP — Sunset Circuit: bootstrap, the frame loop, and the
// ?shot= scenes. The race rules live in world.js, the pixels in render.js.
import { HEIGHT, LAPS, STEP, WIDTH } from './config.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { draw } from './render.js';
import { stageShot } from './shots.js';
import { EVENT_BEST_LAP, EVENT_BOOST, EVENT_FINISH, EVENT_GO, EVENT_LAP, EVENT_SCRAPE, SCREEN_FINISH, SCREEN_LIGHTS, SCREEN_RACE, SCREEN_TITLE, createWorld, startRun, stepWorld, toTitle } from './world.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
canvas.width = WIDTH;
canvas.height = HEIGHT;

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isFinite(seedParam) ? seedParam : 20261202;

const world = createWorld(seed);
const input = new Input(canvas);
const sound = new Sound();
// A handle for play-testing: the live world, readable from the console.
window.__emberline = world;

try {
  const saved = Number.parseFloat(window.localStorage.getItem('emberline-gp-best') ?? '');
  if (Number.isFinite(saved) && saved > 0) world.best = saved;
} catch {
  // Private browsing or a file:// page: the game still plays, best is 0.
}

function setStatus(text) {
  if (statusEl) statusEl.textContent = text;
}

function playEvents(events) {
  if (events & EVENT_GO) sound.go();
  if (events & EVENT_LAP) sound.lap();
  if (events & EVENT_BOOST) sound.boost();
  if (events & EVENT_SCRAPE) sound.scrape();
  if (events & EVENT_FINISH) sound.finish();
}

/** One fixed step of live play, from the current input. */
function liveStep(dt) {
  const s = world;
  if (s.screen === SCREEN_TITLE) {
    if (input.wasClicked() || input.wasPressed('Enter') || input.wasPressed(' ')) {
      sound.unlock();
      startRun(s);
      setStatus('The lights are out soon. Hold the throttle on green.');
    }
    stepWorld(s, dt, { up: false, down: false, left: false, right: false });
    return;
  }
  if (s.screen === SCREEN_FINISH) {
    if (input.wasClicked() || input.wasPressed('r') || input.wasPressed('R') || input.wasPressed('Enter') || input.wasPressed(' ')) {
      sound.unlock();
      startRun(s);
      setStatus('Back on the grid. The lights are out soon.');
    }
    stepWorld(s, dt, { up: false, down: false, left: false, right: false });
    return;
  }
  if (input.wasPressed('m') || input.wasPressed('M')) {
    const muted = sound.toggleMute();
    setStatus(muted ? 'Sound off.' : 'Sound on.');
  }
  if (input.wasPressed('r') || input.wasPressed('R')) {
    startRun(s);
    setStatus('Back on the grid.');
    return;
  }
  const events = stepWorld(s, dt, {
    up: input.up,
    down: input.down,
    left: input.left,
    right: input.right,
  });
  playEvents(events);
  sound.setEngine(s.player.speed, s.screen === SCREEN_RACE);
  if (events & EVENT_LAP) {
    const lap = s.player.lapTimes[s.player.lapTimes.length - 1];
    setStatus(lap ? `Lap ${s.player.lap} of ${LAPS}, last lap ${lap.toFixed(2)} seconds.` : 'Lap complete.');
  }
  if (events & EVENT_FINISH) {
    try {
      if (s.player.bestLap > 0) window.localStorage.setItem('emberline-gp-best', String(s.player.bestLap));
    } catch {
      // Best lap is kept in memory only.
    }
    setStatus(`Race complete. You finished P${s.player.position} in ${s.player.finishTime.toFixed(2)} seconds. Press R to race again.`);
  }
}

let acc = 0;
let last = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000 || STEP);
  last = now;
  acc += dt;
  while (acc >= STEP) {
    liveStep(STEP);
    acc -= STEP;
  }
  draw(ctx, world, now / 1000);
  window.requestAnimationFrame(frame);
}

if (shotName) {
  // A screenshot scene: stage the world, draw one frame, and stop. The
  // canvas is already the frame the screenshot takes.
  const staged = stageShot(shotName, world);
  world.best = Math.max(world.best, staged.best || 0);
  draw(ctx, world, 0);
  window.__shotReady = true;
  document.title = `Emberline GP — ${shotName}`;
} else {
  setStatus('Emberline GP, Sunset Circuit. Click or press Enter to race.');
  last = performance.now();
  window.requestAnimationFrame(frame);
}
