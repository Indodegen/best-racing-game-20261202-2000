// SUNSET GP — the screenshot scenes behind ?shot=cover|race|overtake|finish.
// Each one plays the real rules forward from a fresh race with a fixed seed,
// the player's car steered by the same autopilot the AI uses, and keeps the
// most dramatic frame it finds — so every shot is what a real race looks
// like, and the same seed always gives the same frame.

import { STEP } from './config.js';
import { autopilotControl } from './ai.js';
import { kmh, resetRace, stepRace } from './physics.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const SAMPLE = STEP;

/** Deep copy of the mutable race state (track and scenery are static). */
function snapshot(race) {
  return JSON.parse(JSON.stringify({
    cars: race.cars,
    particles: race.particles,
    time: race.time,
    raceTime: race.raceTime,
    countdown: race.countdown,
    racing: race.racing,
    over: race.over,
    winner: race.winner ? race.winner.name : null,
    message: race.message,
    messageUntil: race.messageUntil,
  }));
}

function restore(race, snap) {
  race.cars = snap.cars;
  race.particles = snap.particles;
  race.time = snap.time;
  race.raceTime = snap.raceTime;
  race.countdown = snap.countdown;
  race.racing = snap.racing;
  race.over = snap.over;
  race.message = snap.message;
  race.messageUntil = snap.messageUntil;
  race.winner = snap.winner ? race.cars.find((c) => c.name === snap.winner) ?? null : null;
}

/** Step the race `seconds` forward under the autopilot. */
function playForward(race, seconds) {
  const steps = Math.round(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    stepRace(race, autopilotControl(race));
    if (race.over && race.cars.every((c) => c.finished)) break;
  }
}

function stageCover(race) {
  resetRace(race);
  // The menu over the whole circuit: zoomed out so the full Coastal Loop
  // reads at a glance, with both tracks and all three cars on show.
  race.menu = { track: 0, car: 0 };
  return { screen: SCREEN_TITLE, cameraScale: 0.5, cameraCenter: [1410, 870], best: 0 };
}

function stageRace(race) {
  resetRace(race);
  // Mid-race pack: hunt the tightest frame in seconds 30–75 (lap 2, so
  // LAST/BEST are filled in) — player with a rival right ahead and one
  // right behind, ideally mid-drift. Skip the start straight: the
  // grandstands there clutter the frame.
  let bestSnap = null;
  let bestScore = -Infinity;
  const steps = Math.round(75 / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    stepRace(race, autopilotControl(race));
    if (i < Math.round(30 / SAMPLE) || i % 30 !== 0) continue;
    const player = race.cars[0];
    if (!race.racing || player.finished) continue;
    const gaps = race.cars
      .filter((c) => c !== player)
      .map((c) => Math.abs(c.totalProgress - player.totalProgress))
      .sort((a, b) => a - b);
    let score = -(gaps[0] + gaps[1]);
    if (player.drifting) score += 120;
    if (player.place >= 2 && player.place <= 4) score += 60;
    if (player.lap >= 2) score += 150;
    score += kmh(player.speed) * 0.25;
    if (player.s < 800) score -= 150;
    if (score > bestScore) {
      bestScore = score;
      bestSnap = snapshot(race);
    }
  }
  if (bestSnap) restore(race, bestSnap);
  race.message = '';
  race.messageUntil = 0;
  // Frame the whole pack, not just the player: centre the camera on the cars
  // clustered around the player, so the pack sits mid-frame instead of
  // sliding down-right under the minimap (bottom-right) / speed panel.
  const player = race.cars[0];
  const near = race.cars.filter((c) => Math.hypot(c.x - player.x, c.y - player.y) < 400);
  const pack = near.length ? near : race.cars;
  const cx = pack.reduce((sum, c) => sum + c.x, 0) / pack.length;
  const cy = pack.reduce((sum, c) => sum + c.y, 0) / pack.length;
  return { screen: SCREEN_PLAY, cameraScale: 1.5, cameraCenter: [cx, cy], best: 0 };
}

function stageOvertake(race) {
  resetRace(race);
  // Hunt the best overtake frame: player right behind the leader, late lap,
  // near the finish line. Score each half-second and keep the best.
  let bestSnap = null;
  let bestScore = -Infinity;
  const total = 150;
  const steps = Math.round(total / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    stepRace(race, autopilotControl(race));
    if (i % 30 !== 0) continue;
    const player = race.cars[0];
    if (player.finished || !race.racing) continue;
    const leader = [...race.cars].sort((a, b) => b.totalProgress - a.totalProgress)[0];
    const gap = leader.totalProgress - player.totalProgress;
    const frac = player.s / race.track.length;
    let score = -gap;
    if (player.place === 2) score += 400;
    if (player.lap >= 2) score += 200;
    if (player.lap >= 3) score += 200;
    if (frac > 0.75) score += 300;
    if (player.drifting) score += 80;
    if (score > bestScore) {
      bestScore = score;
      bestSnap = snapshot(race);
    }
    if (race.over) break;
  }
  if (bestSnap) restore(race, bestSnap);
  else playForward(race, 60);
  race.message = 'P2 — DIVE FOR THE LEAD!';
  race.messageUntil = race.time + 30;
  return { screen: SCREEN_PLAY, cameraScale: 1.5, best: 0 };
}

function stageFinish(race) {
  resetRace(race);
  // Race it out: player across the line, then let the field finish behind.
  const cap = Math.round(240 / SAMPLE);
  for (let i = 0; i < cap; i += 1) {
    stepRace(race, autopilotControl(race));
    if (race.cars[0].finished) break;
  }
  playForward(race, 18);
  return { screen: SCREEN_OVER, cameraScale: 1.2, best: 0 };
}

/**
 * Set `race` to the named scene (cover, race, overtake or finish; any other
 * name is the cover) and return the screen to draw over it.
 */
export function stageShot(name, race) {
  if (name === 'race') return stageRace(race);
  if (name === 'overtake') return stageOvertake(race);
  if (name === 'finish') return stageFinish(race);
  return stageCover(race);
}
