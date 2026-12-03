// SUNSET GP — the race itself: car physics, lap/checkpoint rules, car-to-car
// bumps, drift/boost, particles, and the countdown. One fixed-step update per
// car; the AI steers through ai.js, the player through input.js.

import { BOOST, CAR, CARS, CHAMP_POINTS, FIELD_SIZE, LAPS, PLAYER_CARS, STEP, TRACK_HALF } from './config.js';
import { buildScenery, CHECKPOINTS, nearestOnTrack, pointAt, trackDef } from './track.js';
import { computeAiControl } from './ai.js';

/** Small deterministic RNG (mulberry32) so a seed replays the same race. */
export function createRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TAU = Math.PI * 2;

function wrapAngle(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Place the cars on the grid: two columns, staggered, behind the start line. */
function gridPose(track, slot) {
  const row = Math.floor(slot / 2);
  const col = slot % 2;
  const s = -40 - row * 80;
  const lateral = col === 0 ? -42 : 42;
  const pt = pointAt(track, s);
  const nx = -pt.ty;
  const ny = pt.tx;
  return {
    x: pt.x + nx * lateral,
    y: pt.y + ny * lateral,
    angle: Math.atan2(pt.ty, pt.tx),
    s: ((s % track.length) + track.length) % track.length,
  };
}

/**
 * A fresh race state for `seed`.
 * opts: { trackIndex (0 Coastal Loop, 1 Ember Ridge), carIndex (0–2 player
 * car), champ (shared championship object, carried across races) }.
 */
export function createRace(seed, opts = {}) {
  const rng = createRandom(seed);
  const def = trackDef(opts.trackIndex ?? 0);
  const track = def.track;
  const scenery = buildScenery(track, rng);
  const playerPick = PLAYER_CARS[opts.carIndex ?? 0] ?? PLAYER_CARS[0];
  const cars = CARS.slice(0, FIELD_SIZE).map((carDef, i) => {
    const pose = gridPose(track, i);
    const picked = i === 0 ? playerPick : null;
    return {
      ...carDef,
      color: picked ? picked.color : carDef.color,
      topMul: picked ? picked.topMul : 1,
      accMul: picked ? picked.accMul : 1,
      gripMul: picked ? picked.gripMul : 1,
      isPlayer: i === 0,
      x: pose.x,
      y: pose.y,
      angle: pose.angle,
      speed: 0,
      steer: 0,
      drifting: false,
      boosting: false,
      boost: i === 0 ? 40 : 0,
      tyre: 100,
      offTrack: false,
      scraping: false,
      s: pose.s,
      trackIndex: 0,
      lateral: 0,
      lap: 1,
      lapStart: 0,
      lapTimes: [],
      bestLap: null,
      checkpoints: [false, false, false],
      totalProgress: pose.s - track.length,
      finished: false,
      finishTime: null,
      place: i + 1,
    };
  });
  return {
    seed,
    rng,
    track,
    trackDef: { id: def.id, name: def.name, sub: def.sub, difficulty: def.difficulty, lengthKm: def.lengthKm, corners: def.corners },
    trackIndex: opts.trackIndex ?? 0,
    carIndex: opts.carIndex ?? 0,
    playerCarName: playerPick.name,
    champ: opts.champ ?? { race: 1, points: {} },
    pointsAwarded: false,
    scenery,
    cars,
    time: 0,
    raceTime: 0,
    countdown: 3.2,
    racing: false,
    over: false,
    winner: null,
    particles: [],
    message: '',
    messageUntil: 0,
    playerLapStart: 0,
  };
}

/** Put every car back on the grid and reset the clock. */
export function resetRace(race, opts = {}) {
  const fresh = createRace(race.seed, {
    trackIndex: opts.trackIndex ?? race.trackIndex ?? 0,
    carIndex: opts.carIndex ?? race.carIndex ?? 0,
    champ: opts.champ ?? race.champ,
  });
  for (const key of Object.keys(fresh)) race[key] = fresh[key];
}

/** Advance the championship to the next race (next track, points carried). */
export function startNextRace(race) {
  const champ = race.champ;
  champ.race += 1;
  const fresh = createRace(race.seed, { trackIndex: race.trackIndex + 1, carIndex: race.carIndex, champ });
  for (const key of Object.keys(fresh)) race[key] = fresh[key];
}

function spawnParticle(race, x, y, vx, vy, life, size, color) {
  if (race.particles.length > 320) return;
  race.particles.push({ x, y, vx, vy, life, maxLife: life, size, color });
}

function updateParticles(race, dt) {
  const parts = race.particles;
  for (let i = parts.length - 1; i >= 0; i -= 1) {
    const p = parts[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 1 - 2.2 * dt;
    p.vy *= 1 - 2.2 * dt;
    if (p.life <= 0) parts.splice(i, 1);
  }
}

/** One car's fixed step. `control` is { throttle, steer, drift, boost }. */
function stepCar(race, car, control, dt) {
  const track = race.track;
  // Tyres: worn rubber grips less. Drifting and off-track running wear them.
  const tyreFactor = 0.86 + 0.14 * ((car.tyre ?? 100) / 100);
  const gripFactor = Math.max(0.8, Math.min(1.15, (car.gripMul ?? 1) * tyreFactor));
  const maxSpeed = CAR.maxSpeed * (car.topMul ?? 1) * (control.boost && car.boost > 0 ? BOOST.multiplier : 1);
  if (control.throttle > 0) car.speed += CAR.accel * (car.accMul ?? 1) * tyreFactor * control.throttle * dt;
  else if (control.throttle < 0) car.speed += CAR.brake * control.throttle * dt;
  if (car.speed > maxSpeed) car.speed = Math.max(maxSpeed, car.speed - 900 * dt);
  if (car.speed < -CAR.reverseMax) car.speed = -CAR.reverseMax;
  if (control.throttle === 0) car.speed -= car.speed * 0.35 * dt;

  const speedFactor = clamp(Math.abs(car.speed) / CAR.maxSpeed, 0, 1);
  const steerAuthority = 1 - speedFactor * 0.55;
  const turn = control.steer * CAR.steerRate * steerAuthority * gripFactor * (car.speed >= 0 ? 1 : -1);
  const slip = control.drift && car.speed > 170 ? 0.45 : 1;
  car.angle += turn * dt * (0.55 + 0.45 * slip) * clamp(Math.abs(car.speed) / 120, 0.25, 1);
  if (control.drift && car.speed > 170) car.angle += control.steer * 0.9 * dt;
  car.steer = control.steer;
  car.drifting = control.drift && car.speed > 170 && Math.abs(control.steer) > 0.25;

  // Velocity follows the heading, eased toward it by grip (drift slides wide).
  const vx = Math.cos(car.angle) * car.speed;
  const vy = Math.sin(car.angle) * car.speed;
  const prevX = car.x;
  const prevY = car.y;
  car.x += vx * dt;
  car.y += vy * dt;

  // Ribbon: where the car sits relative to the centreline.
  const near = nearestOnTrack(track, car.x, car.y, car.trackIndex);
  car.trackIndex = near.index;
  car.lateral = near.lateral;
  const half = TRACK_HALF;
  car.offTrack = Math.abs(near.lateral) > half + 6;
  car.scraping = Math.abs(near.lateral) > half - 14 && Math.abs(near.lateral) <= half + 6;
  if (car.offTrack) {
    car.speed -= car.speed * CAR.offTrackDrag * dt;
    const pt = pointAt(track, near.s);
    const pull = 0.35;
    car.x += (pt.x - car.x) * pull * dt;
    car.y += (pt.y - car.y) * pull * dt;
  } else if (car.scraping) {
    car.speed -= Math.abs(car.speed) * 0.12 * dt;
    if (Math.abs(car.speed) > 120 && race.time * 60 % 3 < 1) {
      spawnParticle(race, car.x - Math.cos(car.angle) * 20, car.y - Math.sin(car.angle) * 20, (race.rng() - 0.5) * 60, (race.rng() - 0.5) * 60, 0.35, 3, '#ffd60a');
    }
  }

  // Tyre wear: drift slides and off-track excursions eat the rubber.
  if (car.drifting) car.tyre = Math.max(0, (car.tyre ?? 100) - 0.55 * dt);
  else if (car.offTrack) car.tyre = Math.max(0, (car.tyre ?? 100) - 0.3 * dt);
  else if (car.scraping) car.tyre = Math.max(0, (car.tyre ?? 100) - 0.12 * dt);

  // Boost meter: drift fills it, boost spends it.
  if (car.drifting) car.boost = Math.min(BOOST.max, car.boost + BOOST.driftGain * dt);
  car.boosting = control.boost && car.boost > 0 && car.speed > 60;
  if (car.boosting) {
    car.boost = Math.max(0, car.boost - BOOST.drain * dt);
    spawnParticle(race, car.x - Math.cos(car.angle) * 28, car.y - Math.sin(car.angle) * 28, -Math.cos(car.angle) * 120, -Math.sin(car.angle) * 120, 0.3, 5, '#ff9a3d');
  }
  if (car.drifting) {
    spawnParticle(race, car.x - Math.cos(car.angle) * 24, car.y - Math.sin(car.angle) * 24, (prevX - car.x) * 0.4, (prevY - car.y) * 0.4, 0.55, 7, 'rgba(240,235,220,0.55)');
  }
  if (car.offTrack && Math.abs(car.speed) > 100) {
    spawnParticle(race, car.x, car.y, 0, 0, 0.4, 6, 'rgba(217,171,94,0.7)');
  }

  // Progress along the lap, with wrap handling.
  const prevS = car.s;
  car.s = near.s;
  let ds = car.s - prevS;
  if (ds < -track.length / 2) ds += track.length;
  if (ds > track.length / 2) ds -= track.length;
  car.totalProgress += ds;
}

/** Lap + checkpoint bookkeeping after every car moved. */
function updateLaps(race) {
  const track = race.track;
  for (const car of race.cars) {
    if (car.finished) continue;
    const frac = car.s / track.length;
    CHECKPOINTS.forEach((cp, i) => {
      if (!car.checkpoints[i] && frac >= cp && car.totalProgress > track.length * cp * 0.5) car.checkpoints[i] = true;
    });
    // Crossing the line with every checkpoint hit completes a lap.
    if (car.totalProgress >= car.lap * track.length && car.checkpoints.every(Boolean)) {
      const lapTime = race.raceTime - car.lapStart;
      car.lapTimes.push(lapTime);
      if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
      car.lapStart = race.raceTime;
      car.checkpoints = [false, false, false];
      car.lap += 1;
      if (car.isPlayer) {
        if (car.lap > LAPS) {
          car.finished = true;
          car.finishTime = race.raceTime;
          race.over = true;
          race.winner = race.cars.filter((c) => c.finished).length === 1 ? car : race.winner;
          race.message = `FINISH — P${car.place}!`;
          race.messageUntil = race.time + 4;
        } else if (car.lap === LAPS) {
          race.message = 'FINAL LAP — make it count!';
          race.messageUntil = race.time + 3;
        } else {
          race.message = `LAP ${car.lap}/${LAPS}`;
          race.messageUntil = race.time + 2;
        }
      }
      if (car.lap > LAPS && !car.finished) {
        car.finished = true;
        car.finishTime = race.raceTime;
      }
    }
  }
  // Places by total progress (finished cars keep their finish order).
  const ordered = [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return (a.finishTime ?? 0) - (b.finishTime ?? 0);
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
  ordered.forEach((car, i) => {
    car.place = i + 1;
  });
  if (race.over && !race.winner) race.winner = ordered[0];
  // Championship points, once, from the order when the player finishes.
  if (race.over && !race.pointsAwarded) {
    race.pointsAwarded = true;
    ordered.forEach((car, i) => {
      const pts = CHAMP_POINTS[i] ?? 0;
      race.champ.points[car.name] = (race.champ.points[car.name] ?? 0) + pts;
    });
  }
}

/** Gentle car-to-car bumps: push overlapping cars apart, bleed a little speed. */
function resolveBumps(race) {
  const cars = race.cars;
  for (let i = 0; i < cars.length; i += 1) {
    for (let j = i + 1; j < cars.length; j += 1) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = CAR.radius * 2 - 6;
      if (dist > 0.01 && dist < min) {
        const push = (min - dist) / 2;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        const avg = (a.speed + b.speed) / 2;
        a.speed = avg * 0.985;
        b.speed = avg * 0.985;
      }
    }
  }
}

/**
 * Advance the race one fixed step. `playerControl` is null during the
 * countdown (cars hold still) and otherwise the player's input.
 */
export function stepRace(race, playerControl) {
  const dt = STEP;
  race.time += dt;
  if (!race.racing) {
    race.countdown -= dt;
    if (race.countdown <= 0) {
      race.racing = true;
      race.message = 'GO!';
      race.messageUntil = race.time + 1.2;
    }
    updateParticles(race, dt);
    return;
  }
  race.raceTime += dt;
  const player = race.cars[0];
  for (let i = 0; i < race.cars.length; i += 1) {
    const car = race.cars[i];
    if (car.finished) continue;
    const control = car.isPlayer
      ? playerControl ?? { throttle: 0, steer: 0, drift: false, boost: false }
      : computeAiControl(race, car);
    stepCar(race, car, control, dt);
  }
  resolveBumps(race);
  updateLaps(race);
  updateParticles(race, dt);
  void player;
}

/** Player car, for the HUD and camera. */
export function playerCar(race) {
  return race.cars[0];
}

/**
 * Live gaps: cars in place order with the gap to the leader in seconds
 * (distance along the track divided by the car's own speed). The leader's
 * gap is null. Used by the standings panel in the HUD.
 */
export function liveGaps(race) {
  const ordered = [...race.cars].sort((a, b) => a.place - b.place);
  const leader = ordered[0];
  return ordered.map((car, i) => {
    if (i === 0) return { car, gap: null };
    const dist = Math.max(0, leader.totalProgress - car.totalProgress);
    return { car, gap: dist / Math.max(240, Math.abs(car.speed)) };
  });
}

/** km/h readout from world speed. */
export function kmh(speed) {
  return Math.round(Math.abs(speed) * 0.36);
}

/** Format seconds as M:SS.cc. */
export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) return '--:--.--';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}
