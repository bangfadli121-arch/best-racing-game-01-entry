// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between five screens: title,
// countdown, race, paused and finish.
//
// ?seed=N fixes the trackside decoration and the race. ?shot=start|race|duel|
// finish (with &seed=N) stages that scene instead of running the loop, paints
// it twice and sets window.__shotReady for a screenshot.

import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_FINISH, EVENT_LAP, PHASE_COUNTDOWN, PHASE_FINISH, PHASE_RACE } from './world.js';
import { EVENT_BOOST, EVENT_HIT, EVENT_SCRAPE } from './cars.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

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
    // Storage can be off (private windows): the best time then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each lap.
  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    audio.unlock();
    world.startCountdown();
    accumulator = 0;
    screen = SCREEN_COUNTDOWN;
    announce('Lights out in 3, 2, 1.');
  }

  function endRace() {
    screen = SCREEN_OVER;
    const totalMs = Math.round(world.state.player.finishTime * 1000);
    if (best === 0 || totalMs < best) {
      best = totalMs;
      saveBest(best);
    }
    const place = world.state.player.position;
    announce(place === 1 ? `You win the Emberline GP in ${totalMs / 1000} seconds.` : `Finished P${place}. Total ${totalMs / 1000} seconds. Best ${best / 1000}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_PLAY || screen === SCREEN_OVER || screen === SCREEN_PAUSED || screen === SCREEN_COUNTDOWN)) {
      startRace();
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startRace();
    else if (actions & ACTION_PAUSE && (screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN)) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Racing.');
    }
  }

  function step() {
    const drive = {
      throttle: input.throttle(),
      steer: input.steer(),
      drift: input.drifting(),
    };
    const events = world.step(STEP, drive);
    if (world.state.phase === PHASE_RACE && screen === SCREEN_COUNTDOWN) screen = SCREEN_PLAY;
    if (events & EVENT_BOOST) audio.boost(world.state.raceTime);
    if (events & EVENT_SCRAPE) audio.thud(world.state.raceTime, 0.4);
    if (events & EVENT_HIT) audio.thud(world.state.raceTime, 0.8);
    if (events & EVENT_LAP) {
      const player = world.state.player;
      announce(`Lap ${Math.min(player.lap, 5)} of 5.`);
    }
    if (events & EVENT_FINISH) endRace();
    const player = world.state.player;
    audio.update(player.speed, 430, player.drifting, screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_COUNTDOWN || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    if (screen === SCREEN_OVER && world.state.phase === PHASE_FINISH) {
      // The field keeps finishing behind the results panel.
      while (accumulator >= STEP) {
        world.step(STEP, { throttle: 0, steer: 0, drift: false });
        accumulator -= STEP;
      }
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running race rather than letting rivals disappear unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && (screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN)) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // A handle for scripted playtests: the race state, the world and the input.
  window.__emberline = { world, state: world.state, input };
  announce('Emberline GP. Press Enter or click to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
