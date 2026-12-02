// The circuit: a closed Catmull-Rom loop through fourteen control points —
// a wavy top straight, a long bottom straight, a sweeping right-hander and a
// tight left hairpin — sampled into a centreline the cars, the AI and the
// lap logic all share. A car's place in the race is its centreline segment,
// so laps, positions and rubber banding all read off the same numbers.

import { FIELD, TRACK, BOOST_PADS } from './config.js';

/** The control points, clockwise from the start/finish line on the bottom straight. */
const CONTROL = [
  [230, 408], [520, 412], [820, 404], [1030, 384],
  [1135, 318], [1142, 208], [1062, 126], [862, 106],
  [640, 130], [432, 102], [242, 120], [142, 188],
  [118, 298], [148, 384],
];

/** Samples per spline segment: 14 segments give a 560-point centreline. */
const SAMPLES_PER_SEGMENT = 40;

/** The grandstand's rectangle, inside the infield above the bottom straight. */
export const GRANDSTAND = { x: 470, y: 252, width: 300, height: 46 };

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildCentreline() {
  const points = [];
  const n = CONTROL.length;
  for (let i = 0; i < n; i += 1) {
    const p0 = CONTROL[(i - 1 + n) % n];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n];
    const p3 = CONTROL[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s += 1) {
      const [x, y] = catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT);
      points.push({ x, y, tx: 0, ty: 0 });
    }
  }
  // Unit tangents from neighbours, so the racing line and the renderer agree.
  for (let i = 0; i < points.length; i += 1) {
    const a = points[(i - 1 + points.length) % points.length];
    const b = points[(i + 1) % points.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    points[i].tx = dx / len;
    points[i].ty = dy / len;
  }
  return points;
}

function distanceToCentreline(points, x, y) {
  let best = Infinity;
  for (let i = 0; i < points.length; i += 1) {
    const d = (points[i].x - x) * (points[i].x - x) + (points[i].y - y) * (points[i].y - y);
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

/** Where the loop's middle is, so "outside the track" has a direction. */
function loopCentroid(points) {
  let x = 0;
  let y = 0;
  for (const p of points) {
    x += p.x;
    y += p.y;
  }
  return { x: x / points.length, y: y / points.length };
}

export function buildTrack(random) {
  const points = buildCentreline();
  const count = points.length;
  const centroid = loopCentroid(points);

  // Boost pads: centreline ranges, from the fractions in config.
  const pads = BOOST_PADS.map((pad) => ({
    from: Math.floor(pad.from * count),
    to: Math.floor(pad.to * count),
    label: pad.label,
  }));

  // Grid slots: two columns behind the start line, staggered.
  const grid = [];
  for (let i = 0; i < 6; i += 1) {
    const back = 26 + Math.floor(i / 2) * 26;
    const side = i % 2 === 0 ? -13 : 13;
    grid.push({ seg: (count - back) % count, lateral: side });
  }

  // Trees: scattered where they clear the asphalt and the grandstand.
  const trees = [];
  let tries = 0;
  while (trees.length < 64 && tries < 900) {
    tries += 1;
    const x = 24 + random() * (FIELD.width - 48);
    const y = 66 + random() * (FIELD.height - 90);
    if (x > GRANDSTAND.x - 26 && x < GRANDSTAND.x + GRANDSTAND.width + 26
      && y > GRANDSTAND.y - 26 && y < GRANDSTAND.y + GRANDSTAND.height + 26) continue;
    if (distanceToCentreline(points, x, y) < TRACK.halfWidth + 36) continue;
    trees.push({ x, y, r: 7 + random() * 9 });
  }

  // Tyre stacks: just outside the asphalt at four corner apexes.
  const tyres = [];
  for (const fraction of [0.24, 0.47, 0.72, 0.93]) {
    const index = Math.floor(fraction * count) % count;
    const p = points[index];
    const awayX = p.x - centroid.x;
    const awayY = p.y - centroid.y;
    const len = Math.hypot(awayX, awayY) || 1;
    const ox = (awayX / len) * (TRACK.halfWidth + 24);
    const oy = (awayY / len) * (TRACK.halfWidth + 24);
    tyres.push({ x: p.x + ox, y: p.y + oy });
    tyres.push({ x: p.x + ox - p.ty * 18, y: p.y + oy + p.tx * 18 });
    tyres.push({ x: p.x + ox + p.ty * 18, y: p.y + oy - p.tx * 18 });
  }

  return { points, count, pads, grid, trees, tyres, centroid };
}

/**
 * The centreline segment nearest (x, y), searching a window around `hint` so
 * a car that laps the loop never snaps to the wrong side of the track.
 */
export function nearestSeg(track, x, y, hint) {
  const { points, count } = track;
  let best = hint;
  let bestDist = Infinity;
  for (let offset = -8; offset <= 20; offset += 1) {
    const index = (((Math.round(hint) + offset) % count) + count) % count;
    const p = points[index];
    const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = index;
    }
  }
  return { seg: best, dist: Math.sqrt(bestDist) };
}

/** Signed distance from the centreline at segment `seg`: positive is left of travel. */
export function lateralAt(track, seg, x, y) {
  const p = track.points[((seg % track.count) + track.count) % track.count];
  return (x - p.x) * -p.ty + (y - p.y) * p.tx;
}

/** A point on the centreline `ahead` segments past `seg`, for AI lookahead. */
export function pointAhead(track, seg, ahead) {
  const index = (((Math.round(seg) + ahead) % track.count) + track.count) % track.count;
  return track.points[index];
}

/** Is centreline segment `seg` on a boost pad? */
export function padAt(track, seg) {
  const s = ((Math.round(seg) % track.count) + track.count) % track.count;
  for (const pad of track.pads) {
    if (s >= pad.from && s <= pad.to) return pad;
  }
  return null;
}

/** How sharply the track turns `ahead` segments past `seg` (radians of heading change). */
export function turnAhead(track, seg, ahead) {
  const a = pointAhead(track, seg, 4);
  const b = pointAhead(track, seg, ahead);
  const turn = Math.atan2(b.ty, b.tx) - Math.atan2(a.ty, a.tx);
  return Math.atan2(Math.sin(turn), Math.cos(turn));
}
