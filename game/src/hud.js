// SUNSET GP — the interface: lap + position + speed + times + minimap +
// countdown lights, title and results screens. Dense but laid out on a grid
// so no panel ever covers the road ahead of the player.

import { BOOST, CHAMP_RACES, FONT, LAPS, PALETTE, PLAYER_CARS, VIEW } from './config.js';
import { formatTime, kmh, liveGaps } from './physics.js';
import { SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { buildTrack, TRACKS, WORLD } from './track.js';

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

/** Standings: all eight cars in place order with the live gap to the leader. */
export function drawStandings(ctx, race) {
  const gaps = liveGaps(race);
  const x = VIEW.width - 232;
  const y = 14;
  const w = 216;
  const h = 34 + gaps.length * 21;
  panel(ctx, x, y, w, h);
  text(ctx, 'STANDINGS', x + 12, y + 22, 12, PALETTE.accent, 800);
  text(ctx, 'GAP', x + w - 12, y + 22, 12, PALETTE.muted, 700, 'right');
  gaps.forEach((row, i) => {
    const car = row.car;
    const ry = y + 46 + i * 21;
    const isPlayer = car.isPlayer;
    ctx.fillStyle = car.color;
    ctx.fillRect(x + 12, ry - 10, 10, 10);
    text(ctx, `P${i + 1}`, x + 30, ry, 13, isPlayer ? PALETTE.accent : PALETTE.text, 800);
    text(ctx, isPlayer ? 'YOU' : car.name, x + 62, ry, 13, isPlayer ? PALETTE.accent : PALETTE.text, 700);
    text(ctx, row.gap === null ? 'LEADER' : `+${row.gap.toFixed(2)}`, x + w - 12, ry, 13, isPlayer ? PALETTE.accent : PALETTE.muted, 600, 'right');
  });
}

/** The in-race HUD: lap, position, times, speed, boost, tyres, standings, minimap. */
export function drawHud(ctx, race, bestLap) {
  const player = race.cars[0];
  const lastLap = player.lapTimes.length ? player.lapTimes[player.lapTimes.length - 1] : null;
  // Top-left: lap + lap times.
  panel(ctx, 16, 14, 250, 124);
  text(ctx, `LAP ${Math.min(player.lap, LAPS)}/${LAPS}`, 32, 50, 30, PALETTE.text, 800);
  text(ctx, `LAP ${formatTime(race.raceTime - player.lapStart)}`, 32, 76, 15, PALETTE.muted, 600);
  text(ctx, `LAST ${formatTime(lastLap)}`, 32, 98, 15, PALETTE.muted, 600);
  text(ctx, `BEST ${formatTime(player.bestLap ?? bestLap)}`, 32, 120, 15, PALETTE.muted, 600);
  // Top-centre: position.
  panel(ctx, VIEW.width / 2 - 92, 14, 184, 96);
  text(ctx, `P${player.place}`, VIEW.width / 2, 62, 40, PALETTE.accent, 800, 'center');
  text(ctx, `OF ${race.cars.length}  •  ${formatTime(race.raceTime)}`, VIEW.width / 2, 92, 14, PALETTE.muted, 600, 'center');
  // Top-right: live standings with gaps.
  drawStandings(ctx, race);
  // Bottom-left: speed + boost + tyres.
  panel(ctx, 16, VIEW.height - 156, 250, 140);
  text(ctx, 'BOOST — DRIFT TO CHARGE', 32, VIEW.height - 136, 11, PALETTE.muted, 600);
  text(ctx, String(kmh(player.speed)), 32, VIEW.height - 84, 52, PALETTE.text, 800);
  text(ctx, 'km/h', 126, VIEW.height - 84, 18, PALETTE.muted, 600);
  const boostW = 218;
  ctx.fillStyle = 'rgba(255, 247, 230, 0.18)';
  ctx.beginPath();
  ctx.roundRect(32, VIEW.height - 72, boostW, 10, 5);
  ctx.fill();
  ctx.fillStyle = player.boost > 92 ? PALETTE.go : PALETTE.accent;
  ctx.beginPath();
  ctx.roundRect(32, VIEW.height - 72, boostW * (player.boost / BOOST.max), 10, 5);
  ctx.fill();
  if (player.boost > 92) text(ctx, 'BOOST READY — SHIFT', 32, VIEW.height - 78, 11, PALETTE.go, 700);
  if (player.drifting) text(ctx, 'DRIFT!', 196, VIEW.height - 84, 20, PALETTE.accent, 800);
  // Tyres: worn by drifting and off-track running; worn tyres grip less.
  const tyre = Math.round(player.tyre ?? 100);
  text(ctx, `TYRES ${tyre}%`, 32, VIEW.height - 44, 11, tyre < 50 ? PALETTE.danger : PALETTE.muted, 700);
  ctx.fillStyle = 'rgba(255, 247, 230, 0.18)';
  ctx.beginPath();
  ctx.roundRect(32, VIEW.height - 36, boostW, 10, 5);
  ctx.fill();
  ctx.fillStyle = tyre < 50 ? PALETTE.danger : PALETTE.go;
  ctx.beginPath();
  ctx.roundRect(32, VIEW.height - 36, boostW * (tyre / 100), 10, 5);
  ctx.fill();
  drawMinimap(ctx, race);
  // Bottom-centre: championship context, always visible.
  text(ctx, `CHAMPIONSHIP  •  RACE ${race.champ.race}/${CHAMP_RACES}  •  ${race.trackDef.name}`, VIEW.width / 2, VIEW.height - 10, 13, PALETTE.text, 700, 'center');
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

/** Cached centreline samples per track, for the menu's track outlines. */
const outlineCache = {};
function trackOutlineSamples(index) {
  if (!outlineCache[index]) outlineCache[index] = buildTrack(TRACKS[index].points).samples;
  return outlineCache[index];
}

/** Draw a track's outline scaled into a box (menu cards). */
function drawTrackOutline(ctx, index, x, y, w, h) {
  const samples = trackOutlineSamples(index);
  const s = Math.min(w / (WORLD.maxX - WORLD.minX), h / (WORLD.maxY - WORLD.minY));
  const ox = x + (w - (WORLD.maxX - WORLD.minX) * s) / 2;
  const oy = y + (h - (WORLD.maxY - WORLD.minY) * s) / 2;
  ctx.strokeStyle = '#8d8a9e';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  samples.forEach(([sx, sy], i) => {
    const px = ox + (sx - WORLD.minX) * s;
    const py = oy + (sy - WORLD.minY) * s;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = PALETTE.lineWhite;
  ctx.lineWidth = 2;
  ctx.stroke();
}

/** Stat bar (TOP / ACC / GRIP) for a car card. */
function statBar(ctx, label, value, x, y, w) {
  text(ctx, label, x, y, 12, PALETTE.muted, 700);
  ctx.fillStyle = 'rgba(255, 247, 230, 0.18)';
  ctx.beginPath();
  ctx.roundRect(x + 52, y - 10, w, 9, 4);
  ctx.fill();
  ctx.fillStyle = PALETTE.accent;
  ctx.beginPath();
  ctx.roundRect(x + 52, y - 10, w * (value / 100), 9, 4);
  ctx.fill();
  text(ctx, String(value), x + 52 + w + 8, y, 12, PALETTE.text, 700);
}

/** Menu screen: pick a track, pick a car, start the championship. */
export function drawMenu(ctx, race, bestLap) {
  const menu = race.menu ?? { track: race.trackIndex ?? 0, car: race.carIndex ?? 0 };
  ctx.fillStyle = 'rgba(20, 16, 32, 0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  text(ctx, 'SUNSET GP', VIEW.width / 2, 108, 72, PALETTE.accent, 800, 'center');
  text(ctx, '2 TRACKS  •  3 CARS  •  2-RACE CHAMPIONSHIP  •  GOLDEN HOUR', VIEW.width / 2, 142, 17, PALETTE.text, 700, 'center');
  // Track cards.
  TRACKS.forEach((def, i) => {
    const x = 70 + i * 580;
    const y = 168;
    const w = 560;
    const h = 168;
    const selected = menu.track === i;
    ctx.fillStyle = selected ? 'rgba(255, 214, 10, 0.14)' : PALETTE.panel;
    ctx.strokeStyle = selected ? PALETTE.accent : PALETTE.panelEdge;
    ctx.lineWidth = selected ? 3 : 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();
    text(ctx, `${i + 1}. ${def.name}`, x + 20, y + 36, 26, selected ? PALETTE.accent : PALETTE.text, 800);
    text(ctx, def.sub, x + 20, y + 62, 14, PALETTE.muted, 600);
    text(ctx, `${def.lengthKm ?? '—'} km  •  ${def.corners ?? '—'} corners  •  ${def.difficulty}`, x + 20, y + 88, 14, PALETTE.text, 700);
    text(ctx, selected ? '● SELECTED — PRESS ' + (i + 1) : 'PRESS ' + (i + 1) + ' TO SELECT', x + 20, y + 140, 13, selected ? PALETTE.go : PALETTE.muted, 700);
    drawTrackOutline(ctx, i, x + 380, y + 14, 160, 140);
  });
  // Car cards.
  PLAYER_CARS.forEach((car, i) => {
    const x = 40 + i * 410;
    const y = 356;
    const w = 380;
    const h = 150;
    const selected = menu.car === i;
    ctx.fillStyle = selected ? 'rgba(255, 214, 10, 0.14)' : PALETTE.panel;
    ctx.strokeStyle = selected ? PALETTE.accent : PALETTE.panelEdge;
    ctx.lineWidth = selected ? 3 : 1.5;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.roundRect(x + 20, y + 22, 34, 18, 5);
    ctx.fill();
    text(ctx, car.name, x + 66, y + 38, 22, selected ? PALETTE.accent : PALETTE.text, 800);
    text(ctx, car.desc, x + 20, y + 66, 13, PALETTE.muted, 600);
    statBar(ctx, 'TOP', car.top, x + 20, y + 94, 220);
    statBar(ctx, 'ACC', car.acc, x + 20, y + 116, 220);
    statBar(ctx, 'GRIP', car.grip, x + 20, y + 138, 220);
    if (selected) text(ctx, '● YOUR CAR', x + w - 20, y + 38, 12, PALETTE.go, 800, 'right');
  });
  // Start button.
  ctx.fillStyle = PALETTE.accent;
  ctx.beginPath();
  ctx.roundRect(VIEW.width / 2 - 210, 530, 420, 54, 10);
  ctx.fill();
  text(ctx, '▶  START RACE — PRESS SPACE', VIEW.width / 2, 565, 22, '#14141c', 800, 'center');
  text(ctx, '1 / 2 pick track   •   ← → pick car   •   Arrows drive   •   SPACE drift (charges boost)   •   SHIFT boost', VIEW.width / 2, 622, 14, PALETTE.muted, 600, 'center');
  if (bestLap) text(ctx, `Best lap: ${formatTime(bestLap)}`, VIEW.width / 2, 650, 14, PALETTE.muted, 600, 'center');
}

/** Results screen: final places, lap times, best lap. */
export function drawResults(ctx, race, bestLap) {
  ctx.fillStyle = 'rgba(20, 16, 32, 0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const player = race.cars[0];
  const points = race.champ.points;
  const champOrder = [...race.cars].sort((a, b) => (points[b.name] ?? 0) - (points[a.name] ?? 0) || a.place - b.place);
  const lastRace = race.champ.race >= CHAMP_RACES;
  panel(ctx, VIEW.width / 2 - 320, 96, 640, 500);
  text(ctx, player.place === 1 ? 'YOU WIN THE SUNSET!' : `FINISH — P${player.place} OF ${race.cars.length}`, VIEW.width / 2, 152, 34, PALETTE.accent, 800, 'center');
  text(ctx, `${race.trackDef.name}  •  Your time ${formatTime(player.finishTime)}   •   Best lap ${formatTime(player.bestLap ?? bestLap)}`, VIEW.width / 2, 184, 16, PALETTE.muted, 600, 'center');
  text(ctx, `CHAMPIONSHIP POINTS — RACE ${race.champ.race}/${CHAMP_RACES}`, VIEW.width / 2, 224, 16, PALETTE.accent, 800, 'center');
  let y = 258;
  for (let i = 0; i < champOrder.length; i += 1) {
    const car = champOrder[i];
    const row = car.isPlayer;
    text(ctx, `P${i + 1}`, VIEW.width / 2 - 260, y, 18, row ? PALETTE.accent : PALETTE.text, 800);
    text(ctx, row ? 'YOU' : car.name, VIEW.width / 2 - 210, y, 18, row ? PALETTE.accent : PALETTE.text, 700);
    text(ctx, `${points[car.name] ?? 0} pts`, VIEW.width / 2 + 120, y, 18, row ? PALETTE.accent : PALETTE.text, 700, 'right');
    text(ctx, formatTime(car.finishTime), VIEW.width / 2 + 260, y, 18, row ? PALETTE.accent : PALETTE.muted, 600, 'right');
    y += 30;
  }
  if (lastRace) {
    const champ = champOrder[0];
    text(ctx, champ.isPlayer ? '★ YOU ARE THE SUNSET GP CHAMPION!' : `CHAMPION: ${champ.name} — ${points[champ.name] ?? 0} PTS`, VIEW.width / 2, 528, 20, PALETTE.accent, 800, 'center');
    text(ctx, 'PRESS R TO RACE AGAIN', VIEW.width / 2, 562, 18, PALETTE.text, 800, 'center');
  } else {
    const next = TRACKS[race.trackIndex + 1];
    text(ctx, `NEXT: RACE 2 — ${next ? next.name : ''}  •  PRESS SPACE`, VIEW.width / 2, 528, 20, PALETTE.accent, 800, 'center');
    text(ctx, 'PRESS R TO RESTART THE CHAMPIONSHIP', VIEW.width / 2, 562, 18, PALETTE.muted, 600, 'center');
  }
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
  if (screen === SCREEN_TITLE) drawMenu(ctx, race, bestLap);
  else if (screen === SCREEN_OVER) drawResults(ctx, race, bestLap);
  else if (screen === SCREEN_PAUSED) {
    drawHud(ctx, race, bestLap);
    drawPaused(ctx);
  } else if (screen === SCREEN_PLAY) {
    drawHud(ctx, race, bestLap);
    if (!race.racing || race.raceTime < 1.2) drawCountdownLights(ctx, race);
  }
}
