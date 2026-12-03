// The track: a closed loop of segments, each with a curve, built once from a seed. The road
// is a sequence of 100-unit segments; the renderer accumulates each segment's curve into the
// bends, the classic pseudo-3D trick. Roadside dressing (palms, billboards, the start gantry)
// is seeded too, so the same seed always builds the same circuit.
//
// The lap is the whole segment list: a car completes a lap when its distance wraps past the
// end of the list (see world.js — the wrap only counts once the car has passed halfway, which
// is the fix for the old lap bug).

import { ROAD_WIDTH, SEG_LEN } from './config.js';

/**
 * [segments, curve] pairs: a bend profile with long straights, sweepers and one hairpin.
 * Positive curve bends one way, negative the other. The sum of the profile is small on
 * purpose: the road snakes through the sunset instead of curling into a knot.
 */
const PROFILE = [
  [14, 0],
  [8, 0.6],
  [6, 0],
  [10, -1.3],
  [8, 0],
  [12, 2.1],
  [6, 0],
  [6, -2.6],
  [10, 0],
  [10, 1.5],
  [8, 0],
  [14, -0.9],
  [10, 0],
  [8, 3.1],
  [12, 0],
  [8, -1.9],
  [10, 0],
];

/** Billboard panels beside the road. The text is short on purpose: it must fit its panel. */
const BILLBOARDS = [
  { at: 24, text: 'SUNSET GP', side: 1 },
  { at: 52, text: 'EMBERLINE', side: -1 },
  { at: 88, text: 'ZERO ASSETS', side: 1 },
  { at: 122, text: 'MAKE.FUN', side: -1 },
];

export function buildTrack(random) {
  const segments = [];
  let index = 0;
  for (const [count, curve] of PROFILE) {
    for (let n = 0; n < count; n += 1) {
      const sprites = [];
      // Palms: seeded, most segments on one side or the other, kept clear of the road.
      if (random() < 0.42) {
        const side = random() < 0.5 ? -1 : 1;
        sprites.push({ kind: 'palm', side, offset: 1.5 + random() * 1.6, scale: 0.75 + random() * 0.7 });
      }
      if (random() < 0.1) {
        const side = random() < 0.5 ? -1 : 1;
        sprites.push({ kind: 'palm', side, offset: 2.6 + random() * 1.8, scale: 1.0 + random() * 0.8 });
      }
      segments.push({
        index,
        curve,
        // World x stays 0: bends come from the render loop accumulating the curve, the
        // classic pseudo-3D trick, so the road never drifts off screen.
        p1: { world: { x: 0, y: 0, z: index * SEG_LEN } },
        p2: { world: { x: 0, y: 0, z: (index + 1) * SEG_LEN } },
        sprites,
        shade: Math.floor(index / 3) % 2 === 0,
      });
      index += 1;
    }
  }
  for (const board of BILLBOARDS) {
    if (board.at < segments.length) {
      segments[board.at].sprites.push({ kind: 'billboard', side: board.side, offset: 2.1, text: board.text });
    }
  }
  // The start gantry stands over the start/finish line, segment 0.
  segments[0].sprites.push({ kind: 'gantry', side: 0, offset: 0, text: 'SUNSET GP' });

  const length = segments.length * SEG_LEN;
  return { segments, length, roadWidth: ROAD_WIDTH, segLen: SEG_LEN };
}

/** The segment a distance along the track falls in. */
export function segmentAt(track, dist) {
  const total = track.length;
  let d = dist % total;
  if (d < 0) d += total;
  return track.segments[Math.floor(d / SEG_LEN)];
}
