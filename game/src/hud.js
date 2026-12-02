// SUNSET GP — the interface: lap + position + speed + times + minimap +
// countdown lights, title and results screens. Dense but laid out on a grid
// so no panel ever covers the road ahead of the player.

import { BOOST, FONT, LAPS, PALETTE, VIEW } from './config.js';
import { formatTime, kmh } from './physics.js';
import { SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { WORLD } from './track.js';

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.panel;
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
}

function text(ctx, str, x, y, size, color, weight = 700, align = 'left') {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, x, y);
}

/** Minimap: the whole Coastal Loop with a dot per car. */
export function drawMinimap(ctx, race) {
  const x = VIEW.width - 258;
  const y = VIEW.height - 178;
  const w = 238;
  const h = 158;
  panel(ctx, x, y, w, h);
  text(ctx, 'COASTAL LOOP', x + 12, y + 20, 12, PALETTE.muted, 700);
  const sx = (w - 24) / (WORLD.maxX - WORLD.minX);
  const sy = (h - 36) / (WORLD.maxY - WORLD.minY);
  const s = Math.min(sx, sy);
  const ox = x + 12 + ((w - 24) - (WORLD.maxX - WORLD.minX) * s) / 2;
  const oy = y + 28 + ((h - 36) - (WORLD.maxY - WORLD.minY) * s) / 2;
  const mapX = (wx) => ox + (wx - WORLD.minX) * s;
  const mapY = (wy) => oy + (wy - WORLD.minY) * s;
  ctx.strokeStyle = '#8d8a9e';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  const samples = race.track.samples;
  ctx.moveTo(mapX(samples[0][0]), mapY(samples[0][1]));
  for (let i = 1; i < samples.length; i += 1) ctx.lineTo(mapX(samples[i][0]), mapY(samples[i][1]));
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = PALETTE.lineWhite;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Start line tick.
  const p0 = samples[0];
  ctx.strokeStyle = PALETTE.accent;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(mapX(p0[0]) - 5, mapY(p0[1]));
  ctx.lineTo(mapX(p0[0]) + 5, mapY(p0[1]));
  ctx.stroke();
  for (const car of race.cars) {
    ctx.fillStyle = car.isPlayer ? '#ffffff' : car.color;
    ctx.beginPath();
    ctx.arc(mapX(car.x), mapY(car.y), car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#14141c';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
}

/** Countdown lights: three lamps over the road, green on GO. */
export function drawCountdownLights(ctx, race) {
  const cx = VIEW.width / 2;
  const cy = 150;
  const lit = race.racing ? 3 : Math.max(0, Math.min(3, Math.ceil(3.2 - race.countdown)));
  for (let i = 0; i < 3; i += 1) {
    const x = cx + (i - 1) * 56;
    ctx.fillStyle = 'rgba(20, 16, 32, 0.85)';
    ctx.beginPath();
    ctx.arc(x, cy, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = i < lit ? (race.racing ? PALETTE.go : PALETTE.danger) : '#4a3f35';
    ctx.beginPath();
    ctx.arc(x, cy, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 247, 230, 0.8)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  if (race.racing) {
    text(ctx, 'GO!', cx, cy + 62, 34, PALETTE.go, 800, 'center');
  } else {
    text(ctx, 'GET READY', cx, cy + 62, 22, PALETTE.text, 800, 'center');
  }
}

/** The in-race HUD: lap, position, times, speed, boost, minimap. */
export function drawHud(ctx, race, bestLap) {
  const player = race.cars[0];
  // Top-left: lap + lap times.
  panel(ctx, 16, 14, 250, 96);
  text(ctx, `LAP ${Math.min(player.lap, LAPS)}/${LAPS}`, 32, 52, 30, PALETTE.text, 800);
  text(ctx, `LAP ${formatTime(race.raceTime - player.lapStart)}`, 32, 78, 15, PALETTE.muted, 600);
  text(ctx, `BEST ${formatTime(player.bestLap ?? bestLap)}`, 32, 98, 15, PALETTE.muted, 600);
  // Top-centre: position.
  panel(ctx, VIEW.width / 2 - 92, 14, 184, 96);
  text(ctx, `P${player.place}`, VIEW.width / 2, 62, 40, PALETTE.accent, 800, 'center');
  text(ctx, `OF ${race.cars.length}  •  ${formatTime(race.raceTime)}`, VIEW.width / 2, 92, 14, PALETTE.muted, 600, 'center');
  // Bottom-left: speed + boost.
  panel(ctx, 16, VIEW.height - 118, 250, 102);
  text(ctx, 'BOOST — DRIFT TO CHARGE', 32, VIEW.height - 98, 11, PALETTE.muted, 600);
  text(ctx, String(kmh(player.speed)), 32, VIEW.height - 46, 52, PALETTE.text, 800);
  text(ctx, 'km/h', 126, VIEW.height - 46, 18, PALETTE.muted, 600);
  const boostW = 218;
  ctx.fillStyle = 'rgba(255, 247, 230, 0.18)';
  ctx.beginPath();
  ctx.roundRect(32, VIEW.height - 34, boostW, 12, 6);
  ctx.fill();
  ctx.fillStyle = player.boost > 92 ? PALETTE.go : PALETTE.accent;
  ctx.beginPath();
  ctx.roundRect(32, VIEW.height - 34, boostW * (player.boost / BOOST.max), 12, 6);
  ctx.fill();
  if (player.boost > 92) text(ctx, 'BOOST READY — SHIFT', 32, VIEW.height - 40, 11, PALETTE.go, 700);
  if (player.drifting) text(ctx, 'DRIFT!', 196, VIEW.height - 46, 20, PALETTE.accent, 800);
  drawMinimap(ctx, race);
  // Centre message (final lap, finish, ...); hidden while the lamps show.
  if (race.message && race.time < race.messageUntil && (race.racing && race.raceTime > 1.2)) {
    ctx.font = `800 34px ${FONT}`;
    const w = ctx.measureText(race.message).width + 44;
    panel(ctx, VIEW.width / 2 - w / 2, 150, w, 52);
    text(ctx, race.message, VIEW.width / 2, 186, 30, PALETTE.accent, 800, 'center');
  }
}

/** Title screen over a staged grid. */
export function drawTitle(ctx, race, bestLap) {
  ctx.fillStyle = 'rgba(20, 16, 32, 0.45)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  text(ctx, 'SUNSET GP', VIEW.width / 2, 190, 84, PALETTE.accent, 800, 'center');
  text(ctx, 'COASTAL LOOP  •  3 LAPS  •  8 CARS  •  GOLDEN HOUR', VIEW.width / 2, 232, 20, PALETTE.text, 700, 'center');
  panel(ctx, VIEW.width / 2 - 330, 280, 660, 150);
  text(ctx, 'HOW TO RACE', VIEW.width / 2, 316, 18, PALETTE.accent, 800, 'center');
  text(ctx, '↑ / W  accelerate      ↓ / S  brake & reverse', VIEW.width / 2, 348, 17, PALETTE.text, 600, 'center');
  text(ctx, '← → / A D  steer      SPACE  drift (charges boost)', VIEW.width / 2, 376, 17, PALETTE.text, 600, 'center');
  text(ctx, 'SHIFT  boost when the meter is full      P  pause', VIEW.width / 2, 404, 17, PALETTE.text, 600, 'center');
  text(ctx, 'Brake early for the hairpin. Drift the corners. Win the sunset.', VIEW.width / 2, 468, 18, PALETTE.muted, 600, 'center');
  text(ctx, 'PRESS SPACE OR CLICK TO START', VIEW.width / 2, 530, 24, PALETTE.text, 800, 'center');
  if (bestLap) text(ctx, `Best lap: ${formatTime(bestLap)}`, VIEW.width / 2, 566, 16, PALETTE.muted, 600, 'center');
}

/** Results screen: final places, lap times, best lap. */
export function drawResults(ctx, race, bestLap) {
  ctx.fillStyle = 'rgba(20, 16, 32, 0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const player = race.cars[0];
  const ordered = [...race.cars].sort((a, b) => (a.finishTime ?? 9999) - (b.finishTime ?? 9999));
  panel(ctx, VIEW.width / 2 - 300, 110, 600, 460);
  text(ctx, player.place === 1 ? 'YOU WIN THE SUNSET!' : `FINISH — P${player.place} OF ${race.cars.length}`, VIEW.width / 2, 168, 34, PALETTE.accent, 800, 'center');
  text(ctx, `Your time ${formatTime(player.finishTime)}   •   Best lap ${formatTime(player.bestLap ?? bestLap)}`, VIEW.width / 2, 200, 16, PALETTE.muted, 600, 'center');
  let y = 244;
  for (let i = 0; i < ordered.length; i += 1) {
    const car = ordered[i];
    const row = i === player.place - 1;
    text(ctx, `P${i + 1}`, VIEW.width / 2 - 260, y, 18, row ? PALETTE.accent : PALETTE.text, 800);
    text(ctx, car.name, VIEW.width / 2 - 210, y, 18, row ? PALETTE.accent : PALETTE.text, 700);
    text(ctx, formatTime(car.finishTime), VIEW.width / 2 + 260, y, 18, row ? PALETTE.accent : PALETTE.muted, 600, 'right');
    y += 30;
  }
  text(ctx, 'PRESS R TO RACE AGAIN', VIEW.width / 2, 528, 20, PALETTE.text, 800, 'center');
}

/** Paused overlay. */
export function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(20, 16, 32, 0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  text(ctx, 'PAUSED', VIEW.width / 2, 340, 56, PALETTE.text, 800, 'center');
  text(ctx, 'P to resume  •  R to restart', VIEW.width / 2, 384, 18, PALETTE.muted, 600, 'center');
}

/** Route one frame's interface by screen. */
export function drawScreen(ctx, race, screen, bestLap) {
  if (screen === SCREEN_TITLE) drawTitle(ctx, race, bestLap);
  else if (screen === SCREEN_OVER) drawResults(ctx, race, bestLap);
  else if (screen === SCREEN_PAUSED) {
    drawHud(ctx, race, bestLap);
    drawPaused(ctx);
  } else if (screen === SCREEN_PLAY) {
    drawHud(ctx, race, bestLap);
    if (!race.racing || race.raceTime < 1.2) drawCountdownLights(ctx, race);
  }
}
