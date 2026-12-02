// SUNSET GP — the painter: golden-hour coast, the Coastal Loop ribbon with
// its bridge and hill, the cars, particles and speed feel. The camera follows
// the player; the HUD lives in hud.js.

import { CAR, PALETTE, TRACK_HALF, VIEW } from './config.js';
import { isBridgeSample, isHillSample, RIVER, WORLD } from './track.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** Create the renderer for `canvas` (fixed 1280x720 logical frame). */
export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function trackPath(track) {
    ctx.beginPath();
    const s = track.samples;
    ctx.moveTo(s[0][0], s[0][1]);
    for (let i = 1; i < s.length; i += 1) ctx.lineTo(s[i][0], s[i][1]);
    ctx.closePath();
  }

  function drawSeaAndSand() {
    // Sand base across the whole world.
    ctx.fillStyle = PALETTE.sand;
    ctx.fillRect(WORLD.minX - 500, WORLD.minY - 500, WORLD.maxX - WORLD.minX + 1000, WORLD.maxY - WORLD.minY + 1000);
    // Dune patches.
    ctx.fillStyle = PALETTE.sandDark;
    for (let i = 0; i < 14; i += 1) {
      const x = WORLD.minX + ((i * 379) % (WORLD.maxX - WORLD.minX));
      const y = WORLD.minY + ((i * 211) % (WORLD.maxY - WORLD.minY));
      ctx.beginPath();
      ctx.ellipse(x, y, 120 + (i % 4) * 40, 46 + (i % 3) * 18, (i % 5) * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    // The sea along the top, with foam lines.
    const seaGrad = ctx.createLinearGradient(0, WORLD.minY - 500, 0, 260);
    seaGrad.addColorStop(0, PALETTE.seaDeep);
    seaGrad.addColorStop(1, PALETTE.sea);
    ctx.fillStyle = seaGrad;
    ctx.fillRect(WORLD.minX - 500, WORLD.minY - 500, WORLD.maxX - WORLD.minX + 1000, 260 - (WORLD.minY - 500));
    ctx.strokeStyle = PALETTE.seaFoam;
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.7;
    for (let i = 0; i < 5; i += 1) {
      const y = 120 + i * 26;
      ctx.beginPath();
      for (let x = WORLD.minX - 400; x < WORLD.maxX + 400; x += 60) {
        const yy = y + Math.sin(x * 0.01 + i * 2) * 6;
        if (x === WORLD.minX - 400) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // The lagoon the top straight bridges.
    ctx.fillStyle = PALETTE.sea;
    ctx.fillRect(RIVER.x0, RIVER.y0, RIVER.x1 - RIVER.x0, RIVER.y1 - RIVER.y0);
    ctx.strokeStyle = PALETTE.seaFoam;
    ctx.lineWidth = 2;
    ctx.strokeRect(RIVER.x0, RIVER.y0, RIVER.x1 - RIVER.x0, RIVER.y1 - RIVER.y0);
  }

  function drawTrack(track) {
    // White edge, then asphalt, then a lighter inner ribbon.
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = PALETTE.lineWhite;
    ctx.lineWidth = TRACK_HALF * 2 + 8;
    trackPath(track);
    ctx.stroke();
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = TRACK_HALF * 2;
    trackPath(track);
    ctx.stroke();
    ctx.strokeStyle = PALETTE.asphaltLight;
    ctx.lineWidth = TRACK_HALF * 2 - 34;
    trackPath(track);
    ctx.stroke();
    // Hill section: sun-bleached climb.
    ctx.strokeStyle = PALETTE.asphaltHill;
    ctx.lineWidth = TRACK_HALF * 2 - 34;
    ctx.beginPath();
    let pen = false;
    for (let i = 0; i < track.count; i += 1) {
      if (!isHillSample(track, i)) {
        pen = false;
        continue;
      }
      const p = track.samples[i];
      if (!pen) {
        ctx.moveTo(p[0], p[1]);
        pen = true;
      } else ctx.lineTo(p[0], p[1]);
    }
    ctx.stroke();
    // Centre dashes.
    ctx.strokeStyle = PALETTE.lineYellow;
    ctx.lineWidth = 4;
    ctx.setLineDash([26, 30]);
    trackPath(track);
    ctx.stroke();
    ctx.setLineDash([]);
    // Red/white curbs on the corners.
    for (let i = 0; i < track.count; i += 4) {
      if (Math.abs(track.curvature[i]) < 0.0009) continue;
      const p = track.samples[i];
      const t = track.tangent[i];
      const nx = -t[1];
      const ny = t[0];
      const side = track.curvature[i] > 0 ? 1 : -1;
      const cx = p[0] + nx * side * (TRACK_HALF - 4);
      const cy = p[1] + ny * side * (TRACK_HALF - 4);
      ctx.fillStyle = (Math.floor(i / 4) % 2 === 0) ? PALETTE.curbRed : PALETTE.curbWhite;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.atan2(t[1], t[0]));
      ctx.fillRect(-14, -7, 28, 14);
      ctx.restore();
    }
    // Direction chevrons.
    ctx.fillStyle = 'rgba(245,240,225,0.75)';
    for (let i = 0; i < track.count; i += 52) {
      const p = track.samples[i];
      const t = track.tangent[i];
      ctx.save();
      ctx.translate(p[0], p[1]);
      ctx.rotate(Math.atan2(t[1], t[0]));
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(-8, -11);
      ctx.lineTo(-8, 11);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    drawBridge(track);
    drawStartLine(track);
  }

  function drawBridge(track) {
    // Wooden deck over the lagoon where the top straight crosses it.
    ctx.strokeStyle = PALETTE.bridgeWood;
    ctx.lineWidth = TRACK_HALF * 2 + 12;
    ctx.beginPath();
    let pen = false;
    for (let i = 0; i < track.count; i += 1) {
      if (!isBridgeSample(track, i)) {
        pen = false;
        continue;
      }
      const p = track.samples[i];
      if (!pen) {
        ctx.moveTo(p[0], p[1]);
        pen = true;
      } else ctx.lineTo(p[0], p[1]);
    }
    ctx.stroke();
    // Planks across the deck.
    ctx.strokeStyle = PALETTE.bridgePlank;
    ctx.lineWidth = 3;
    for (let i = 0; i < track.count; i += 3) {
      if (!isBridgeSample(track, i)) continue;
      const p = track.samples[i];
      const t = track.tangent[i];
      ctx.beginPath();
      ctx.moveTo(p[0] - t[1] * TRACK_HALF, p[1] + t[0] * TRACK_HALF);
      ctx.lineTo(p[0] + t[1] * TRACK_HALF, p[1] - t[0] * TRACK_HALF);
      ctx.stroke();
    }
    // Rails.
    ctx.strokeStyle = '#5d3a1a';
    ctx.lineWidth = 5;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      let pen2 = false;
      for (let i = 0; i < track.count; i += 1) {
        if (!isBridgeSample(track, i)) {
          pen2 = false;
          continue;
        }
        const p = track.samples[i];
        const t = track.tangent[i];
        const x = p[0] + -t[1] * side * (TRACK_HALF + 4);
        const y = p[1] + t[0] * side * (TRACK_HALF + 4);
        if (!pen2) {
          ctx.moveTo(x, y);
          pen2 = true;
        } else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }

  function drawStartLine(track) {
    // Checkered finish line across the ribbon at s = 0.
    const p = track.samples[0];
    const t = track.tangent[0];
    const nx = -t[1];
    const ny = t[0];
    const cols = 10;
    const rows = 2;
    const cellW = (TRACK_HALF * 2) / cols;
    const cellH = 11;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        ctx.fillStyle = (r + c) % 2 === 0 ? '#14141c' : '#f5f0e1';
        const along = (r - 0.5) * cellH;
        const across = -TRACK_HALF + c * cellW;
        ctx.save();
        ctx.translate(p[0] + t[0] * along + nx * across, p[1] + t[1] * along + ny * across);
        ctx.rotate(Math.atan2(t[1], t[0]));
        ctx.fillRect(0, 0, cellH, cellW);
        ctx.restore();
      }
    }
  }

  function drawScenery(scenery) {
    // Crowd dots by the start straight.
    for (const person of scenery.crowd) {
      ctx.fillStyle = `hsl(${person.hue}, 70%, 55%)`;
      ctx.beginPath();
      ctx.arc(person.x, person.y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Palms.
    for (const palm of scenery.palms) {
      ctx.strokeStyle = PALETTE.palmTrunk;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(palm.x, palm.y);
      ctx.lineTo(palm.x + palm.lean * 30, palm.y - 34);
      ctx.stroke();
      ctx.fillStyle = PALETTE.palmLeaf;
      const topX = palm.x + palm.lean * 30;
      const topY = palm.y - 34;
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2 + palm.lean;
        ctx.beginPath();
        ctx.ellipse(topX + Math.cos(a) * 14, topY + Math.sin(a) * 10, 18, 6, a, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawCar(car) {
    ctx.save();
    ctx.translate(car.x, car.y);
    // Shadow.
    ctx.fillStyle = 'rgba(20, 16, 32, 0.35)';
    ctx.beginPath();
    ctx.ellipse(4, 5, CAR.length * 0.55, CAR.width * 0.62, car.angle, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(car.angle);
    if (car.drifting) ctx.rotate(0.12 * Math.sign(car.steer || 1));
    // Wheels.
    ctx.fillStyle = '#14141c';
    for (const [wx, wy] of [[16, -14], [16, 14], [-16, -14], [-16, 14]]) {
      ctx.fillRect(wx - 7, wy - 4, 14, 8);
    }
    // Body: distinct silhouette per car (spoiler vs clean tail).
    ctx.fillStyle = car.color;
    roundRect(-CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 9);
    ctx.fill();
    // Nose stripe.
    ctx.fillStyle = car.stripe;
    ctx.fillRect(-CAR.length / 2 + 4, -3, CAR.length - 10, 6);
    // Roof + windshield.
    ctx.fillStyle = car.roof;
    roundRect(-8, -10, 20, 20, 5);
    ctx.fill();
    ctx.fillStyle = 'rgba(180, 225, 245, 0.85)';
    ctx.fillRect(9, -9, 6, 18);
    // Spoiler.
    if (car.spoiler) {
      ctx.fillStyle = '#14141c';
      ctx.fillRect(-CAR.length / 2 - 3, -CAR.width / 2 - 2, 6, CAR.width + 4);
    }
    // Headlights.
    ctx.fillStyle = '#fff6c9';
    ctx.fillRect(CAR.length / 2 - 2, -CAR.width / 2 + 3, 3, 5);
    ctx.fillRect(CAR.length / 2 - 2, CAR.width / 2 - 8, 3, 5);
    // Boost flame.
    if (car.boosting) {
      ctx.fillStyle = '#ff9a3d';
      ctx.beginPath();
      ctx.moveTo(-CAR.length / 2 - 4, -6);
      ctx.lineTo(-CAR.length / 2 - 20, 0);
      ctx.lineTo(-CAR.length / 2 - 4, 6);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    // Player marker: white triangle directly above the car (screen-up, not
    // rotated with the car) with a dark edge so it reads on sand and asphalt.
    if (car.isPlayer) {
      ctx.save();
      ctx.translate(car.x, car.y - CAR.width / 2 - 24);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = 'rgba(20, 16, 32, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(-9, 8);
      ctx.lineTo(9, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawParticles(particles) {
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.6 + 0.4 * (1 - p.life / p.maxLife)), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawGoldenHour(player) {
    // Warm sun wash + vignette, in screen space.
    const grad = ctx.createRadialGradient(150, 90, 40, 150, 90, 900);
    grad.addColorStop(0, 'rgba(255, 196, 110, 0.34)');
    grad.addColorStop(0.5, 'rgba(255, 170, 90, 0.10)');
    grad.addColorStop(1, 'rgba(255, 170, 90, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const vig = ctx.createRadialGradient(640, 360, 300, 640, 360, 780);
    vig.addColorStop(0, 'rgba(20, 12, 40, 0)');
    vig.addColorStop(1, 'rgba(20, 12, 40, 0.28)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    void player;
  }

  /** Paint one frame. `opts.cameraScale` zooms the chase camera. */
  function draw(race, screen, opts = {}) {
    const player = race.cars[0];
    const scale = opts.cameraScale ?? 1.5;
    // Chase camera centred a little ahead of the player, down the road —
    // or on an explicit world point when a staged shot asks to frame the
    // whole pack instead of just the player.
    const focus = opts.cameraCenter ?? [
      player.x + Math.cos(player.angle) * 130,
      player.y + Math.sin(player.angle) * 130,
    ];
    const camX = focus[0];
    const camY = focus[1];
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.sand;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.setTransform(scale, 0, 0, scale, VIEW.width / 2 - camX * scale, VIEW.height / 2 - camY * scale);
    drawSeaAndSand();
    drawTrack(race.track);
    drawScenery(race.scenery);
    drawParticles(race.particles);
    const ordered = [...race.cars].sort((a, b) => a.y - b.y);
    for (const car of ordered) drawCar(car);
    // Back to screen space for light and interface.
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    drawGoldenHour(player);
    return { player };
  }

  return { draw, ctx };
}
