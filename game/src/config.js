// SUNSET GP — every tuning number and colour in one place.
// The world is a coastal circuit drawn in world units; the renderer scales it
// to a fixed 1280x720 logical frame, so no rule below depends on the screen size.

/** Logical frame the renderer paints (and the screenshots capture). */
export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Laps in one race. */
export const LAPS = 3;

/** How many cars share the grid, player included. */
export const FIELD_SIZE = 8;

/** Track ribbon half-width, in world units. */
export const TRACK_HALF = 95;

/** Car body, in world units (long x wide). */
export const CAR = {
  length: 52,
  width: 26,
  radius: 24,
  accel: 430,
  brake: 760,
  reverseMax: 190,
  maxSpeed: 640,
  grip: 3.4,
  driftGrip: 1.15,
  steerRate: 2.5,
  offTrackDrag: 1.9,
};

/** Boost: filled by drifting, spent with Shift. */
export const BOOST = {
  max: 100,
  driftGain: 34,
  drain: 55,
  multiplier: 1.32,
};

/** Rubber-banding: how much an AI's target speed bends toward the player's progress. */
export const RUBBER = { perUnit: 0.045, max: 55 };

/** Points per finishing place in the 2-race championship (F1-style). */
export const CHAMP_POINTS = [25, 18, 15, 12, 10, 8, 6, 4];

/** How many races make the championship. */
export const CHAMP_RACES = 2;

/**
 * The three cars the player can pick on the menu. The multipliers are real:
 * they scale the player's top speed, acceleration and grip in physics.js.
 * TOP / ACC / GRIP are the 0–100 bars the menu draws.
 */
export const PLAYER_CARS = [
  { name: 'COMET S', desc: 'Balanced — quick off the line, steady in corners', color: '#ff7a1a', top: 82, acc: 84, grip: 82, topMul: 1.0, accMul: 1.0, gripMul: 1.0 },
  { name: 'FALCON GT', desc: 'Top speed — fastest on the straights, loose rear', color: '#2f6fed', top: 96, acc: 74, grip: 68, topMul: 1.08, accMul: 0.92, gripMul: 0.94 },
  { name: 'BADGER X', desc: 'Grip — sticks to the road, owns the hairpins', color: '#06d6a0', top: 70, acc: 88, grip: 97, topMul: 0.95, accMul: 1.05, gripMul: 1.12 },
];

/** The eight cars on the grid. The player is entry 0. */
export const CARS = [
  { name: 'YOU', color: '#ff7a1a', stripe: '#ffffff', roof: '#b34d00', spoiler: true },
  { name: 'MARA', color: '#e5484d', stripe: '#ffd166', roof: '#7d1f22', spoiler: true },
  { name: 'JAX', color: '#2f6fed', stripe: '#ffffff', roof: '#173a7d', spoiler: true },
  { name: 'LUNA', color: '#9b5de5', stripe: '#f15bb5', roof: '#4d2a7d', spoiler: false },
  { name: 'REX', color: '#06d6a0', stripe: '#073b4c', roof: '#046b52', spoiler: true },
  { name: 'IVY', color: '#ffd60a', stripe: '#118ab2', roof: '#8a6d00', spoiler: false },
  { name: 'ORIN', color: '#f15bb5', stripe: '#ffffff', roof: '#7d2a58', spoiler: true },
  { name: 'SOL', color: '#00b4d8', stripe: '#ffea00', roof: '#005f73', spoiler: false },
];

/** AI skill: target-speed factor per car (index matches CARS). */
export const AI_SKILL = [0.985, 0.965, 0.95, 0.94, 0.925, 0.91, 0.895, 0.88];

/** Golden-hour palette for the coastal circuit. */
export const PALETTE = {
  sand: '#e8c07a',
  sandDark: '#d9ab5e',
  sea: '#2a7f9e',
  seaDeep: '#1d5f7d',
  seaFoam: '#bfe8ef',
  grass: '#8fae5a',
  asphalt: '#3d3a4a',
  asphaltLight: '#4a465e',
  asphaltHill: '#55506e',
  curbRed: '#e5484d',
  curbWhite: '#f5f0e1',
  lineWhite: '#f5f0e1',
  lineYellow: '#ffd60a',
  bridgeWood: '#8a5a2b',
  bridgePlank: '#a9743a',
  palmTrunk: '#7a5230',
  palmLeaf: '#3f7d3a',
  panel: 'rgba(20, 16, 32, 0.82)',
  panelEdge: 'rgba(255, 214, 10, 0.55)',
  text: '#fff7e6',
  muted: '#d8c9a3',
  accent: '#ffd60a',
  danger: '#ff5a4d',
  go: '#06d6a0',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best lap is kept between visits (this browser only). */
export const BEST_KEY = 'sunset-gp.best-lap';
