// SUNSET GP — the AI drivers and the player's autopilot (used by the
// deterministic screenshot scenes). Each driver steers toward a point ahead on
// the centreline, brakes early for corners that are coming, and rubber-bands
// its target speed so the field stays close for the whole race.

import { AI_SKILL, CAR, RUBBER, TRACK_HALF } from './config.js';
import { pointAt } from './track.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Sharpest curvature in the next `ahead` units of track from `s`. */
function maxCurvatureAhead(track, s, ahead) {
  let worst = 0;
  const steps = 14;
  for (let i = 0; i <= steps; i += 1) {
    const pt = pointAt(track, s + (ahead * i) / steps);
    const c = Math.abs(track.curvature[pt.index]);
    if (c > worst) worst = c;
  }
  return worst;
}

/**
 * One control decision for `car`: { throttle, steer, drift, boost }.
 * `skill` scales top speed; `player` is the race leader's progress for
 * rubber-banding (AI only — the autopilot passes the field instead).
 */
export function driveCar(race, car, skill, rubberTarget) {
  const track = race.track;
  const speed = Math.abs(car.speed);
  const lookAhead = 130 + speed * 0.42;
  const target = pointAt(track, car.s + lookAhead);
  // Each driver holds its own line through the corner.
  const lane = car.lane ?? 0;
  const nx = -target.ty;
  const ny = target.tx;
  const tx = target.x + nx * lane;
  const ty = target.y + ny * lane;
  const wantAngle = Math.atan2(ty - car.y, tx - car.x);
  const angleError = wrapAngle(wantAngle - car.angle);
  const steer = clamp(angleError * 2.4, -1, 1);

  // Brake early: the tighter the corner ahead, the lower the target speed.
  const curve = maxCurvatureAhead(track, car.s + 60, 260);
  const cornerSpeed = curve > 0.0004 ? Math.sqrt(2.6 / curve) : CAR.maxSpeed;
  let targetSpeed = Math.min(CAR.maxSpeed * skill, cornerSpeed);
  if (rubberTarget !== null && rubberTarget !== undefined) {
    targetSpeed += clamp((rubberTarget - car.totalProgress) * RUBBER.perUnit, -RUBBER.max, RUBBER.max);
  }
  targetSpeed = clamp(targetSpeed, 150, CAR.maxSpeed * 1.05);

  let throttle = 0;
  if (car.speed < targetSpeed) throttle = 1;
  else if (car.speed > targetSpeed + 25) throttle = -0.9;
  if (car.speed < -20) throttle = 1;

  // Drift the tight corners: steer hard, slide, build boost.
  const drift = curve > 0.0016 && speed > 300 && Math.abs(steer) > 0.55;
  const boost = car.boost > 92 && curve < 0.0006 && speed > 200;
  return { throttle, steer, drift, boost };
}

/** AI control for one car: its skill, its lane, rubber-banded to the player. */
export function computeAiControl(race, car) {
  const idx = race.cars.indexOf(car);
  if (car.lane === undefined) {
    // Lanes are fixed per car so rivals hold recognisably different lines.
    car.lane = [-48, 48, -20, 20, -62, 62, 0, -34][idx] ?? 0;
    if (car.lane > TRACK_HALF - 40) car.lane = TRACK_HALF - 40;
    if (car.lane < -TRACK_HALF + 40) car.lane = -TRACK_HALF + 40;
  }
  const player = race.cars[0];
  return driveCar(race, car, AI_SKILL[idx] ?? 0.9, player.totalProgress);
}

/** Autopilot for the player's car in screenshot scenes: same brain, top skill. */
export function autopilotControl(race) {
  const player = race.cars[0];
  if (player.lane === undefined) player.lane = -18;
  return driveCar(race, player, 0.985, null);
}
