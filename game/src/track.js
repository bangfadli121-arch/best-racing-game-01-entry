// The circuit: a closed Catmull-Rom loop through TRACK_POINTS, resampled
// every few pixels so the physics and the renderer share one centreline.
// Every query is in track distance: s = 0 is the start/finish line.
import { BOOST_PADS, TRACK_HALF_WIDTH, TRACK_POINTS } from './config.js';

const SAMPLE_STEP = 4;
const CATMULL_PER_SEGMENT = 24;

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Build the sampled centreline once; the world keeps this object. */
export function buildTrack() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  const raw = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < CATMULL_PER_SEGMENT; k += 1) {
      raw.push(catmull(p0, p1, p2, p3, k / CATMULL_PER_SEGMENT));
    }
  }
  // Resample uniformly so every sample is SAMPLE_STEP apart.
  const samples = [];
  let acc = 0;
  let prev = raw[raw.length - 1];
  let carry = 0;
  for (let i = 0; i < raw.length; i += 1) {
    const p = raw[i];
    let dx = p[0] - prev[0];
    let dy = p[1] - prev[1];
    let seg = Math.hypot(dx, dy);
    prev = p;
    if (seg === 0) continue;
    dx /= seg;
    dy /= seg;
    let d = carry;
    while (d < seg) {
      const x = p[0] - dx * (seg - d);
      const y = p[1] - dy * (seg - d);
      samples.push({ x, y, dist: acc });
      acc += SAMPLE_STEP;
      d += SAMPLE_STEP;
    }
    carry = d - seg;
  }
  const length = acc;
  // Heading and curvature per sample, from its neighbours.
  const m = samples.length;
  for (let i = 0; i < m; i += 1) {
    const a = samples[(i - 1 + m) % m];
    const b = samples[(i + 1) % m];
    const s = samples[i];
    s.angle = Math.atan2(b.y - a.y, b.x - a.x);
    let turn = s.angle - Math.atan2(samples[i].y - a.y, samples[i].x - a.x);
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    s.curve = turn / SAMPLE_STEP;
  }
  // Kerb runs: stretches where the road bends hard get red/white kerbs.
  const kerbs = [];
  let run = null;
  for (let i = 0; i < m; i += 1) {
    const hard = Math.abs(samples[i].curve) > 0.0045;
    if (hard && !run) run = { from: i, to: i };
    else if (hard && run) run.to = i;
    else if (!hard && run) {
      if (run.to - run.from > 6) kerbs.push(run);
      run = null;
    }
  }
  if (run && run.to - run.from > 6) kerbs.push(run);
  // Boost pads sit on the centreline at their fractions of a lap.
  const pads = BOOST_PADS.map((p) => {
    const s = p.at * length;
    const at = pointAt({ samples, length }, s);
    return { ...p, s, x: at.x, y: at.y, angle: at.angle };
  });
  return { samples, length, kerbs, pads, halfWidth: TRACK_HALF_WIDTH };
}

/** The centreline point `s` metres along the loop, wrapped. */
export function pointAt(track, s) {
  const { samples, length } = track;
  let d = ((s % length) + length) % length;
  const idx = Math.min(samples.length - 1, Math.floor(d / SAMPLE_STEP));
  const a = samples[idx];
  const b = samples[(idx + 1) % samples.length];
  const t = (d - a.dist) / SAMPLE_STEP;
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    angle: a.angle,
    curve: a.curve,
    index: idx,
  };
}

/**
 * The nearest centreline sample to (x, y): distance along the loop, lateral
 * offset (positive is left of the driving direction), and heading there.
 * `hint` is the last sample index found, so the search starts nearby.
 */
export function nearestOnTrack(track, x, y, hint = 0) {
  const { samples } = track;
  const m = samples.length;
  let best = hint % m;
  let bestD2 = Infinity;
  // A window around the hint covers a car that moved one step; a full scan
  // every call would still be cheap, but the window keeps shot staging fast.
  const WINDOW = 90;
  for (let k = -WINDOW; k <= WINDOW; k += 1) {
    const i = (((hint + k) % m) + m) % m;
    const dx = samples[i].x - x;
    const dy = samples[i].y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  // If the window found nothing close, the car jumped: scan the whole loop.
  if (bestD2 > 120 * 120) {
    for (let i = 0; i < m; i += 1) {
      const dx = samples[i].x - x;
      const dy = samples[i].y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
  }
  const s = samples[best];
  const nx = Math.cos(s.angle + Math.PI / 2);
  const ny = Math.sin(s.angle + Math.PI / 2);
  const lateral = (x - s.x) * nx + (y - s.y) * ny;
  return { dist: s.dist, lateral, angle: s.angle, curve: s.curve, index: best, gap: Math.sqrt(bestD2) };
}
