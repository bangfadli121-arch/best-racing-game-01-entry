// Every tuning number and colour for Emberline GP in one place.
// The playfield is a fixed 1280x480 logical area (widescreen, so a 1280x480
// screenshot shows the whole circuit); the renderer scales it to the window,
// so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 480 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** How many laps make a race. */
export const LAPS = 5;

/** How many cars share the grid: the player plus five AI rivals. */
export const CAR_COUNT = 6;

/** Track ribbon: half the asphalt width, and how far a car may stray past the
 *  edge before the wall pushes it back. */
export const TRACK = {
  halfWidth: 34,
  wallGive: 16,
  /** Beyond this distance from the centreline the car is in the deep rough. */
  roughAt: 62,
};

/** Player car physics, in pixels and seconds. */
export const PLAYER = {
  accel: 340,
  brake: 520,
  reverseAccel: 200,
  maxSpeed: 335,
  boostMaxSpeed: 430,
  boostAccel: 620,
  /** Steering rate at full lock, radians per second, scaled by speed. */
  steerRate: 2.6,
  /** How fast sideways velocity bleeds off: high grip on asphalt, low while drifting. */
  gripRoad: 7.5,
  gripDrift: 1.4,
  gripRough: 3.5,
  /** Top speed multiplier on the rough. */
  roughSpeed: 0.55,
  /** Speed above which holding Space starts a drift. */
  driftMinSpeed: 150,
  /** Seconds a boost pad's push lasts. */
  boostTime: 1.1,
};

/** One rival's character: top speed, punch out of corners, cornering grip and
 *  how eagerly it chases the racing line. Skill spreads the field; rubber
 *  banding (in world.js) keeps the race close anyway. */
export const DRIVERS = [
  { name: 'EMBER', color: '#ff7a1a', accent: '#ffd166', maxSpeed: 332, accel: 312, grip: 7.2, lookahead: 150 },
  { name: 'TEAL', color: '#14b8a6', accent: '#a7f3d0', maxSpeed: 328, accel: 304, grip: 7.0, lookahead: 140 },
  { name: 'ORCHID', color: '#a855f7', accent: '#e9d5ff', maxSpeed: 322, accel: 300, grip: 6.8, lookahead: 135 },
  { name: 'AZURE', color: '#3b82f6', accent: '#bfdbfe', maxSpeed: 318, accel: 296, grip: 6.8, lookahead: 130 },
  { name: 'VOLT', color: '#eab308', accent: '#fef08a', maxSpeed: 314, accel: 292, grip: 6.6, lookahead: 125 },
  { name: 'MAGENTA', color: '#ec4899', accent: '#fbcfe8', maxSpeed: 310, accel: 288, grip: 6.6, lookahead: 120 },
];

/** Rubber banding: how much an AI's target speed moves with its gap to the
 *  player, in pixels of race progress. Ahead of the player it eases off,
 *  behind it it digs in; clamped so it never looks rigged. */
export const RUBBER = { perPixel: 0.045, maxSlow: 26, maxPush: 40 };

/** Boost pads sit on the two straights: centreline segment ranges (fractions
 *  of the loop) where a car picks up a boost. */
export const BOOST_PADS = [
  { from: 0.055, to: 0.115, label: 'BOOST' },
  { from: 0.545, to: 0.605, label: 'BOOST' },
];

export const PALETTE = {
  backdrop: '#170f1c',
  /** Dusk ground: deep plum at the top, burnt sienna low down. */
  groundTop: '#3a1c40',
  groundMid: '#5c2a33',
  groundBottom: '#241019',
  sunGlow: 'rgba(255, 122, 26, 0.55)',
  sunCore: '#ffb347',
  asphalt: '#26262e',
  asphaltEdge: '#f5efe2',
  centreDash: '#d8d2c0',
  curbRed: '#e5484d',
  curbWhite: '#f5efe2',
  tree: '#241a2e',
  treeRim: '#4a2c44',
  tyre: '#15151a',
  tyreRing: '#e8e2d4',
  grandstand: '#2e2138',
  hudBar: 'rgba(14, 8, 16, 0.88)',
  hudLine: '#ff7a1a',
  text: '#f5efe2',
  muted: '#b9a8b5',
  gold: '#ffd166',
  cyan: '#2dd4bf',
  panel: 'rgba(20, 12, 24, 0.92)',
  panelEdge: '#ff7a1a',
  smoke: 'rgba(220, 210, 200, 0.5)',
  spark: '#ffd166',
  boostPad: 'rgba(45, 212, 191, 0.28)',
  boostPadEdge: '#2dd4bf',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best total time is kept between visits (this browser only). */
export const BEST_KEY = 'emberline-gp.best-ms';
