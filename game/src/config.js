// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One road segment, in world units, and the road's half-width in the same units. */
export const SEG_LEN = 100;
export const ROAD_WIDTH = 2100;
export const DRAW_DISTANCE = 190;

/** How far the camera sits above the road, per camera mode (C cycles them). */
export const CAMERAS = [
  { name: 'NEAR CHASE', height: 980, carW: 232, carY: 706 },
  { name: 'FAR CHASE', height: 1480, carW: 188, carY: 694 },
  { name: 'HIGH CHASE', height: 2250, carW: 152, carY: 676 },
];
export const CAMERA_DEPTH = 0.84;

export const PLAYER = {
  maxSpeed: 300,
  accel: 150,
  brake: 340,
  coast: 26,
  offRoadMax: 135,
  steerRate: 2.3,
  driftSteer: 2.1,
  driftDrag: 34,
  /** World width of a car, used to project rivals onto the road. */
  widthWorld: 430,
};

export const RACE = { laps: 5 };

/** The six drivers. The player always starts last, on the grid behind the line. */
export const DRIVERS = [
  { name: 'YOU', color: '#ff7a1a', number: 7, skill: 1.0 },
  { name: 'VEGA', color: '#9d6bff', number: 12, skill: 0.97 },
  { name: 'REYES', color: '#ffd23f', number: 23, skill: 0.95 },
  { name: 'TANAKA', color: '#7dff5a', number: 44, skill: 0.93 },
  { name: 'LINDQVIST', color: '#ff2e88', number: 31, skill: 0.91 },
  { name: 'OKAFOR', color: '#35e0ff', number: 8, skill: 0.89 },
];

/** Pace multipliers for the AI field, picked on the menu. */
export const PACE = {
  rookie: { label: 'ROOKIE', factor: 0.8, rivals: 0.86 },
  pro: { label: 'PRO', factor: 0.9, rivals: 0.93 },
  legend: { label: 'LEGEND', factor: 0.97, rivals: 0.99 },
};

/** Eight livery colours for the player's car. */
export const LIVERIES = ['#ff7a1a', '#ff2e88', '#35e0ff', '#7dff5a', '#ffd23f', '#9d6bff', '#ff4757', '#f5efdf'];

export const PALETTE = {
  backdrop: '#120b26',
  skyTop: '#1a0b33',
  skyMid: '#4b1d5e',
  skyLow: '#c2415a',
  horizon: '#ff8a3d',
  sunCore: '#ffe9a3',
  sunGlow: '#ffb347',
  sea: '#2a1650',
  mountainFar: '#3a1c55',
  mountainNear: '#241038',
  grassDark: '#201444',
  grassLight: '#271a4f',
  roadDark: '#353155',
  roadLight: '#3d3a60',
  rumbleDark: '#ff4757',
  rumbleLight: '#f5efdf',
  line: '#f5efdf',
  panel: 'rgba(18, 11, 38, 0.82)',
  panelEdge: 'rgba(245, 239, 223, 0.16)',
  text: '#f5efdf',
  muted: 'rgba(245, 239, 223, 0.62)',
  amber: '#ffb347',
  ember: '#ff6a3d',
  magenta: '#ff2e88',
  cyan: '#35e0ff',
  acid: '#7dff5a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const DISPLAY_FONT = '"Arial Black", "Arial Bold", Impact, system-ui, sans-serif';

/** Where the best lap (milliseconds) is kept between visits (this browser only). */
export const BEST_KEY = 'emberline-gp.best-lap-ms';
