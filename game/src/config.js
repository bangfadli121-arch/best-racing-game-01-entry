// Emberline GP — Sunset Circuit: all tuning in one place.
// The palette is the v1 sunset: purple sky melting into an orange horizon
// over warm tan desert, a checkered start line and red-white curbs.

export const VIEW_W = 1280;
export const VIEW_H = 720;

// --- track ---------------------------------------------------------------
export const SEG_LEN = 20; // metres per segment
export const SEGMENTS = 180; // 180 x 20 m = 3600 m lap
export const TRACK_LEN = SEG_LEN * SEGMENTS;
export const ROAD_HALF = 7; // metres, road half width
export const DRAW_DIST = 130; // segments drawn ahead of the camera
export const RUMBLE = 3; // segments per light/dark band

// --- physics -------------------------------------------------------------
export const MAX_SPEED = 66; // m/s (~238 km/h)
export const ACCEL = 24; // m/s^2
export const BRAKE = 48; // m/s^2
export const COAST = 10; // m/s^2
export const OFFROAD_DECEL = 34; // m/s^2
export const OFFROAD_LIMIT = 22; // m/s cap off the road
export const CENTRIFUGAL = 0.32; // how hard a curve shoves the car out
export const STEER_RATE = 2.6; // lateral m/s at full lock, scaled by speed
export const DRIFT_GRIP = 0.45; // steering authority kept while drifting

// --- camera --------------------------------------------------------------
export const CAM_HEIGHT = 3.1; // metres above the road
export const CAM_DEPTH = 0.84; // 1 / tan(fov/2), ~100 deg field of view

// --- palette -------------------------------------------------------------
export const PALETTE = {
  skyTop: '#2a0f4d',
  skyMid: '#7a2d63',
  skyLow: '#c94a5e',
  horizon: '#ff7a33',
  sunCore: '#ffd76a',
  sunMid: '#ff9a3d',
  sunEdge: '#ff5e62',
  groundLight: '#cfa06b',
  groundDark: '#bd8f5c',
  roadLight: '#4c4c5c',
  roadDark: '#444452',
  curbRed: '#e33f4e',
  curbWhite: '#f2ede4',
  lineWhite: '#f5f0e6',
  mountainFar: '#8a6a9a',
  mountainNear: '#4a2d5e',
  panel: 'rgba(18, 10, 34, 0.84)',
  panelEdge: 'rgba(255, 255, 255, 0.16)',
  cyan: '#35e0ff',
  gold: '#ffc857',
  white: '#f6f2ea',
  muted: '#b9a8c9',
};

// --- liveries (the six chips on the title screen) ------------------------
export const LIVERIES = [
  { name: 'SOLAR FLARE', body: '#ff7a1a', dark: '#c74e00', light: '#ffb347', stripe: '#fff3d6' },
  { name: 'ION SURGE', body: '#19c8ff', dark: '#0a7fb8', light: '#8fe6ff', stripe: '#ffffff' },
  { name: 'MAGENTA GHOST', body: '#ff3d9a', dark: '#b3126a', light: '#ff8fc4', stripe: '#ffe3f1' },
  { name: 'ACID APEX', body: '#7dff2e', dark: '#4da600', light: '#c2ff85', stripe: '#f4ffe0' },
  { name: 'GOLDEN HOUR', body: '#ffc21a', dark: '#b57e00', light: '#ffe27a', stripe: '#fff8d6' },
  { name: 'VIOLET DUSK', body: '#8a5cff', dark: '#5a2fd1', light: '#c2a8ff', stripe: '#efe8ff' },
];

// --- the field ------------------------------------------------------------
export const DRIVERS = [
  { key: 'YOU', name: 'YOU', num: 7, color: '#ff7a1a' },
  { key: 'VEGA', name: 'VEGA', num: 12, color: '#9a6bff' },
  { key: 'REYES', name: 'REYES', num: 27, color: '#ffc21a' },
  { key: 'TANAKA', name: 'TANAKA', num: 8, color: '#7dff2e' },
  { key: 'LINDQVIST', name: 'LINDQVIST', num: 44, color: '#ff3d9a' },
  { key: 'OKAFOR', name: 'OKAFOR', num: 31, color: '#19c8ff' },
];

export const LAPS = 5;

// AI pace per difficulty: fraction of the player's top speed.
export const PACE = {
  ROOKIE: { label: 'ROOKIE', ai: 0.9, desc: 'relaxed field' },
  PRO: { label: 'PRO', ai: 0.97, desc: 'even field' },
  LEGEND: { label: 'LEGEND', ai: 1.04, desc: 'faster than you' },
};

// Track shape: [segments, curve]. Curve 0 is straight, positive bends right.
// The S in the middle and the hairpin are the places that reward braking early.
export const PROFILE = [
  [14, 0],
  [18, 2],
  [10, 0],
  [22, -3],
  [8, 0],
  [14, 4.5],
  [10, 0],
  [12, -3],
  [12, 3],
  [8, 0],
  [18, -2],
  [8, 0],
  [16, 3],
  [10, 0],
];

export const WORLD_SEED = 20261203;
