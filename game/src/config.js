// Emberline GP — Sunset Circuit: every tunable number in one place.
// The playfield is exactly the 1280x480 frame the screenshots are taken in,
// and the whole circuit is visible in it, so the track reads in one glance.
export const WIDTH = 1280;
export const HEIGHT = 480;
export const STEP = 1 / 60;

export const LAPS = 5;
export const CARS = 6;

// The circuit's shape, as control points for a closed Catmull-Rom loop:
// a long start straight along the bottom, a tight hairpin at the far right,
// a fast sweeper and a pair of esses across the top, and a slow left-hander
// back down to the straight. The shape is the track's signature.
export const TRACK_POINTS = [
  [170, 402], [430, 408], [700, 398], [920, 406],
  [1080, 382], [1142, 300], [1102, 202], [982, 150],
  [822, 130], [642, 150], [522, 120], [382, 146],
  [242, 130], [150, 212], [130, 312],
];
export const TRACK_HALF_WIDTH = 44;
export const TRACK_WALL = 16;

// Two boost pads on the straights, placed by fraction of lap distance.
export const BOOST_PADS = [
  { at: 0.16, label: 'BOOST' },
  { at: 0.60, label: 'BOOST' },
];
export const BOOST_KICK = 130;
export const BOOST_MAX_SPEED = 530;
export const BOOST_COOLDOWN = 2.0;

// The six cars: each plays differently — top speed, punch off the line,
// and how sharply it turns. The player is EMBER, the orange open-wheeler.
export const CAR_SPECS = [
  { name: 'EMBER', color: '#ff7a1a', dark: '#c24e00', topSpeed: 385, accel: 310, grip: 2.55, player: true },
  { name: 'TEAL', color: '#19c2b8', dark: '#0a7a74', topSpeed: 378, accel: 295, grip: 2.45, skill: 0.97 },
  { name: 'VOLT', color: '#ffd23f', dark: '#b89100', topSpeed: 372, accel: 320, grip: 2.35, skill: 0.94 },
  { name: 'ORCHID', color: '#9b5cff', dark: '#5f2fb0', topSpeed: 381, accel: 300, grip: 2.5, skill: 0.99 },
  { name: 'AZURE', color: '#3fa9ff', dark: '#1468b8', topSpeed: 368, accel: 305, grip: 2.6, skill: 0.92 },
  { name: 'MAGENTA', color: '#ff4d8d', dark: '#b81e56', topSpeed: 376, accel: 290, grip: 2.4, skill: 0.96 },
];

// Grid slots behind the start line: two columns, three rows. The player
// starts last, so the race is a fight through the field from the green light.
export const GRID_ROWS = [62, 108, 154];
export const GRID_LANES = [-17, 17];

export const PHYSICS = {
  // Braking and reversing, in pixels per second squared.
  brake: 540,
  reverseMax: 130,
  // Drag at speed: the car settles near its top speed on a straight.
  drag: 0.32,
  // Grass: the car loses drive and top speed off the asphalt.
  grassAccel: 0.45,
  grassTop: 0.55,
  // Steering: how sharply the car turns, and how much of it survives at
  // full speed. Slow corners reward braking early.
  steerBase: 2.9,
  steerAtTop: 1.15,
  // Drift: hard steering at speed slides the tail out, leaving skid marks.
  driftSpeed: 225,
  driftSlip: 0.38,
  // A wall scrape costs speed and throws sparks.
  wallSlow: 0.52,
  // Rubber-banding: the field stays close for a whole race.
  bandNear: 260,
  bandAhead: 0.965,
  bandBehind: 1.035,
};

export const LIGHTS_SECONDS = 0.7;
export const FINISH_HOLD_SECONDS = 1.4;
