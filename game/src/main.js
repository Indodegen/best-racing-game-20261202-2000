// SUNSET GP — boot and the one loop: input is read every frame, the race
// advances in fixed 1/60 s steps, and the renderer paints what is there. The
// game moves between four screens: title, play (countdown, then racing),
// paused and results.
//
// ?seed=N fixes the race. ?shot=cover|race|overtake|finish (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.

import { BEST_KEY, STEP } from './config.js';
import { createRace, playerCar, resetRace, stepRace } from './physics.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { drawScreen } from './hud.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 1;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const race = createRace(seed);
const renderer = createRenderer(canvas);
// Debug handle for automated smoke tests (read-only state inspection).
window.__race = race;

function readBest() {
  try {
    return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '') || null;
  } catch {
    return null;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best lap then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, race);
  let painted = 0;
  function paint() {
    renderer.draw(race, scene.screen, scene);
    drawScreen(renderer.ctx, race, scene.screen, readBest());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else {
      document.title = 'ready';
      window.__shotReady = true;
    }
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    resetRace(race);
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Sunset GP. Three laps, eight cars. Go!');
  }

  function endRace() {
    screen = SCREEN_OVER;
    const player = playerCar(race);
    if (player.bestLap !== null && (best === null || player.bestLap < best)) {
      best = player.bestLap;
      saveBest(best);
    }
    announce(`Finished P${player.place}. Best lap ${player.bestLap ?? '—'}. Press R to race again.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_RESTART && (screen === SCREEN_PLAY || screen === SCREEN_OVER || screen === SCREEN_PAUSED)) {
      startRace();
    } else if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startRace();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Racing.');
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE) {
      // The title idles over the live grid: cars sit under the lamps.
      while (accumulator >= STEP) accumulator -= STEP;
    } else if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP) {
        stepRace(race, input.control());
        accumulator -= STEP;
        if (race.over) {
          endRace();
          break;
        }
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(race, screen, { cameraScale: 1.5 });
    drawScreen(renderer.ctx, race, screen, best);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Sunset GP. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
