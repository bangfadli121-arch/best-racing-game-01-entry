// The track: 180 segments of Sunset Circuit, built once from the profile in
// config.js. Each segment knows its curve, its world x (the road snakes
// sideways as curves accumulate) and the scenery planted beside it. The
// minimap loop is the same curves integrated into a top-down path, then
// gently closed so the loop meets itself.

import { SEG_LEN, SEGMENTS, PROFILE, ROAD_HALF, WORLD_SEED } from './config.js';
import { makeRng, range, pick, chance } from './random.js';

const SPRITE_TYPES = ['pine', 'palm', 'bush', 'rock'];

function buildSegments() {
  const segments = [];
  let curveList = [];
  for (const [count, curve] of PROFILE) {
    for (let i = 0; i < count; i++) curveList.push(curve);
  }
  // Safety: the profile must fill the lap exactly.
  while (curveList.length < SEGMENTS) curveList.push(0);
  curveList = curveList.slice(0, SEGMENTS);

  // World x snakes sideways: each segment's offset grows with the curve.
  let x = 0;
  let dx = 0;
  for (let n = 0; n < SEGMENTS; n++) {
    const curve = curveList[n];
    const seg = {
      index: n,
      curve,
      p1: { world: { x, y: 0, z: n * SEG_LEN }, camera: {}, screen: {} },
      p2: { world: { x: x + dx, y: 0, z: (n + 1) * SEG_LEN }, camera: {}, screen: {} },
      sprites: [],
      clip: 0,
    };
    segments.push(seg);
    x = x + dx;
    dx = dx + curve * 0.06;
  }
  return segments;
}

function plantScenery(segments) {
  const rng = makeRng(WORLD_SEED);
  // A few landmark buildings far out on the horizon, left and right.
  const buildingSpots = [26, 58, 97, 131, 158];
  for (const n of buildingSpots) {
    const side = n % 2 === 0 ? -1 : 1;
    segments[n].sprites.push({
      type: 'building',
      offset: side * range(rng, 9, 13),
      w: range(rng, 5, 9),
      h: range(rng, 3, 5.5),
    });
  }
  for (let n = 3; n < SEGMENTS; n++) {
    const seg = segments[n];
    // Keep the start/finish straight clean so the checkered line reads.
    if (n < 4) continue;
    // Far scenery: the open desert. Trees, bushes and rocks scattered well
    // away from the road, never a fence hugging it.
    const count = chance(rng, 0.65) ? 1 : chance(rng, 0.6) ? 2 : 0;
    for (let i = 0; i < count; i++) {
      const side = chance(rng, 0.5) ? -1 : 1;
      const type = pick(rng, SPRITE_TYPES);
      const far = type === 'palm' ? range(rng, 2.6, 5.5) : range(rng, 3.2, 9.5);
      seg.sprites.push({
        type,
        offset: side * far,
        w: type === 'rock' ? range(rng, 1.2, 2.4) : range(rng, 2.2, 4.2),
        h: type === 'rock' ? range(rng, 0.8, 1.6) : range(rng, 2.6, 5.2),
      });
    }
  }
}

// The minimap loop is a schematic of the circuit: a bean-shaped loop with
// a waist, drawn as a fixed parametric curve with one point per segment, so
// a distance along the lap maps straight onto a point on the loop. (The
// driving curves sum to far less than a full turn, so integrating them
// would draw a scribble, not a circuit.)
function buildMinimap() {
  const pts = [];
  for (let n = 0; n < SEGMENTS; n++) {
    const a = (n / SEGMENTS) * Math.PI * 2;
    const r = 1 + 0.28 * Math.sin(2 * a + 0.6) + 0.12 * Math.sin(3 * a);
    const x = Math.cos(a) * r * 100;
    const y = Math.sin(a) * r * 78 - 14 * Math.sin(a);
    pts.push([x, y]);
  }
  return pts;
}

export function buildTrack() {
  const segments = buildSegments();
  plantScenery(segments);
  const minimap = buildMinimap();
  return {
    segments,
    minimap,
    length: SEGMENTS * SEG_LEN,
    roadHalf: ROAD_HALF,
  };
}

// Segment index for a distance along the lap, wrapping around.
export function segmentAt(track, z) {
  const wrapped = ((z % track.length) + track.length) % track.length;
  return track.segments[Math.floor(wrapped / SEG_LEN) % SEGMENTS];
}
