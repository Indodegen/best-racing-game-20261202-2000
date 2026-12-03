// SUNSET GP — the Coastal Loop: a closed circuit built from a Catmull-Rom spline
// through hand-placed control points (bottom start straight, right-side climb,
// top straight over the lagoon bridge, left hairpin). Precomputes a dense
// centreline with length, tangent and curvature so physics, AI and the minimap
// all share one notion of "where on the track".

import { TRACK_HALF } from './config.js';

/** Control points of the Coastal Loop, clockwise, start/finish on the bottom straight. */
export const COASTAL_POINTS = [
  [1200, 1430], [1750, 1380], [2150, 1220], [2320, 950], [2280, 650],
  [2080, 420], [1720, 300], [1300, 290], [980, 330], [760, 480],
  [640, 700], [600, 950], [480, 1150], [350, 1250], [700, 1400],
];

/**
 * Control points of Ember Ridge: a tighter, twistier inland loop — an
 * S-section through the middle, a switchback pair on the east side and a
 * long downhill run back to the start straight. Same world bounds so the
 * scenery, minimap and camera all work unchanged.
 */
export const RIDGE_POINTS = [
  [1150, 1430], [1650, 1450], [2050, 1330], [2280, 1120], [2220, 860],
  [1980, 760], [1760, 880], [1620, 620], [1780, 380], [1420, 290],
  [1060, 330], [860, 560], [980, 800], [720, 980], [520, 1180],
  [700, 1400],
];

/** The two drivable circuits. `corners`/`lengthKm` are filled in by buildTrack. */
export const TRACKS = [
  {
    id: 'coastal', name: 'COASTAL LOOP', sub: 'Golden-hour coast · bridge + hill climb',
    difficulty: 'Medium', points: COASTAL_POINTS, lengthKm: null, corners: null,
  },
  {
    id: 'ridge', name: 'EMBER RIDGE', sub: 'Tight inland loop · S-curves + switchbacks',
    difficulty: 'Hard', points: RIDGE_POINTS, lengthKm: null, corners: null,
  },
];

/** Samples per spline segment. */
const SAMPLES_PER_SEGMENT = 26;

/** World bounds of the whole circuit (for the minimap and scenery). */
export const WORLD = { minX: 380, minY: 180, maxX: 2440, maxY: 1560 };

/** The river the top straight bridges: a vertical band of water. */
export const RIVER = { x0: 1440, x1: 1580, y0: 60, y1: 560 };

/** The climb: track samples in this box read as the hill section. */
export const HILL = { x0: 2140, y0: 560, y1: 1120 };

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Build the dense centreline: points, tangents, cumulative length, curvature. */
export function buildTrack(points) {
  const pts = points ?? COASTAL_POINTS;
  const n = pts.length;
  const samples = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < SAMPLES_PER_SEGMENT; k += 1) {
      samples.push(catmullRom(p0, p1, p2, p3, k / SAMPLES_PER_SEGMENT));
    }
  }
  const count = samples.length;
  const cum = new Float64Array(count + 1);
  const tangent = [];
  for (let i = 0; i < count; i += 1) {
    const a = samples[i];
    const b = samples[(i + 1) % count];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    tangent.push([dx / len, dy / len]);
    cum[i + 1] = cum[i] + len;
  }
  const length = cum[count];
  // Curvature from the turn of the tangent over a short window.
  const curvature = new Float64Array(count);
  for (let i = 0; i < count; i += 1) {
    const t0 = tangent[(i - 4 + count) % count];
    const t1 = tangent[(i + 4) % count];
    const cross = t0[0] * t1[1] - t0[1] * t1[0];
    const dot = Math.max(-1, Math.min(1, t0[0] * t1[0] + t0[1] * t1[1]));
    curvature[i] = Math.abs(cross) > 0.0001 ? Math.acos(dot) / Math.max(1, cum[Math.min(i + 4, count)] - cum[Math.max(i - 4, 0)]) : 0;
    if (cross < 0) curvature[i] = -curvature[i];
  }
  return { samples, tangent, cum, curvature, length, count };
}

/** A track definition with its computed length and corner count filled in. */
export function trackDef(index) {
  const def = TRACKS[index] ?? TRACKS[0];
  const track = buildTrack(def.points);
  let corners = 0;
  for (let i = 0; i < track.count; i += 8) {
    if (Math.abs(track.curvature[i]) > 0.0009) corners += 1;
  }
  return { ...def, track, lengthKm: (track.length / 1000).toFixed(1), corners };
}

// Fill the menu's length/corner figures once, from the real centrelines.
for (let i = 0; i < TRACKS.length; i += 1) {
  const d = trackDef(i);
  TRACKS[i].lengthKm = d.lengthKm;
  TRACKS[i].corners = d.corners;
}

/** Distance along the track of sample `index` (wraps to [0, length)). */
export function sampleDistance(track, index) {
  const i = ((index % track.count) + track.count) % track.count;
  return track.cum[i];
}

/** Point + tangent on the centreline at distance `s` (wraps). */
export function pointAt(track, s) {
  const len = track.length;
  let d = ((s % len) + len) % len;
  let lo = 0;
  let hi = track.count;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (track.cum[mid] <= d) lo = mid;
    else hi = mid;
  }
  const i = lo % track.count;
  const segLen = track.cum[i + 1] - track.cum[i] || 1;
  const t = Math.min(1, Math.max(0, (d - track.cum[i]) / segLen));
  const a = track.samples[i];
  const b = track.samples[(i + 1) % track.count];
  const tan = track.tangent[i];
  return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, tx: tan[0], ty: tan[1], index: i };
}

/**
 * Nearest centreline sample to (x, y), searching a window around `hint` and
 * falling back to a full scan. Returns { index, s, lateral, dist } where
 * lateral is signed distance from the centreline (positive = left of travel).
 */
export function nearestOnTrack(track, x, y, hint) {
  const count = track.count;
  let best = -1;
  let bestD2 = Infinity;
  const scan = (from, to) => {
    for (let k = from; k < to; k += 1) {
      const i = ((k % count) + count) % count;
      const p = track.samples[i];
      const dx = p[0] - x;
      const dy = p[1] - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
  };
  if (Number.isInteger(hint)) {
    scan(hint - 48, hint + 48);
    // The window only trusts itself when the car is near the ribbon.
    if (bestD2 > (TRACK_HALF + 220) * (TRACK_HALF + 220)) {
      best = -1;
      bestD2 = Infinity;
      scan(0, count);
    }
  } else {
    scan(0, count);
  }
  const p = track.samples[best];
  const tan = track.tangent[best];
  const rx = x - p[0];
  const ry = y - p[1];
  const lateral = rx * -tan[1] + ry * tan[0];
  return { index: best, s: track.cum[best], lateral, dist: Math.sqrt(bestD2) };
}

/** Fraction of the lap where each checkpoint sits (start/finish is 0). */
export const CHECKPOINTS = [0.25, 0.5, 0.75];

/** Is sample `index` inside the hill section? */
export function isHillSample(track, index) {
  const p = track.samples[index];
  return p[0] > HILL.x0 && p[1] > HILL.y0 && p[1] < HILL.y1;
}

/** Is sample `index` on the lagoon bridge? */
export function isBridgeSample(track, index) {
  const p = track.samples[index];
  return p[0] > RIVER.x0 && p[0] < RIVER.x1 && p[1] > RIVER.y0 && p[1] < RIVER.y1;
}

/** Deterministic scenery: palms kept clear of the ribbon, crowd by the start straight. */
export function buildScenery(track, rng) {
  const palms = [];
  let guard = 0;
  while (palms.length < 46 && guard < 900) {
    guard += 1;
    const x = WORLD.minX + rng() * (WORLD.maxX - WORLD.minX);
    const y = WORLD.minY + rng() * (WORLD.maxY - WORLD.minY);
    if (x > RIVER.x0 - 40 && x < RIVER.x1 + 40 && y < RIVER.y1) continue;
    const near = nearestOnTrack(track, x, y, null);
    if (near.dist < TRACK_HALF + 70) continue;
    palms.push({ x, y, size: 15 + rng() * 11, lean: (rng() - 0.5) * 0.5 });
  }
  const crowd = [];
  for (let i = 0; i < 90; i += 1) {
    // Two grandstands south of the start straight, three rows each.
    const stand = i < 45 ? 0 : 1;
    const j = i % 45;
    const s = (stand === 0 ? 120 : 520) + (j % 15) * 11;
    const off = TRACK_HALF + 42 + Math.floor(j / 15) * 26;
    const pt = pointAt(track, s);
    crowd.push({ x: pt.x + -pt.ty * off, y: pt.y + pt.tx * off, hue: Math.floor(rng() * 360) });
  }
  return { palms, crowd };
}
