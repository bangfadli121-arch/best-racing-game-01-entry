// The look of Sunset Circuit: a pseudo-3D road drawn segment by segment
// over a warm desert, with a striped retro sun, purple ridges and the v1
// HUD — position panel, glowing minimap, standings and a round speedometer.

import {
  VIEW_W, VIEW_H, SEG_LEN, SEGMENTS, DRAW_DIST, RUMBLE, ROAD_HALF,
  CAM_HEIGHT, CAM_DEPTH, MAX_SPEED, LAPS, PALETTE, LIVERIES,
} from './config.js';
import { makeRng } from './random.js';
import { segmentAt } from './track.js';
import { drawCar, drawLiveryChip } from './cars.js';
import { standings, gapToLeader, fmtTime } from './world.js';

const HORIZON = 360;
let menuHits = [];
export function getMenuHits() {
  return menuHits;
}
let hudHits = [];
export function getHudHits() {
  return hudHits;
}

// --- static sky furniture, built once from the world seed ----------------
const ridgeRng = makeRng(20261203);
function ridgePoints(baseY, amp, step) {
  const pts = [];
  for (let x = -40; x <= VIEW_W + 40; x += step) {
    pts.push([x, baseY - ridgeRng() * amp]);
  }
  return pts;
}
const RIDGE_FAR = ridgePoints(HORIZON, 46, 90);
const RIDGE_NEAR = ridgePoints(HORIZON, 70, 64);
const CLOUDS = [
  { x: 260, y: 150, w: 70, h: 15 },
  { x: 940, y: 110, w: 88, h: 17 },
  { x: 1180, y: 200, w: 60, h: 12 },
];

// --- projection -----------------------------------------------------------
function projectPoint(p, camX, camY, camZ) {
  p.camera.x = p.world.x - camX;
  p.camera.y = p.world.y - camY;
  p.camera.z = p.world.z - camZ;
  p.screen.scale = CAM_DEPTH / Math.max(p.camera.z, 0.0001);
  p.screen.x = Math.round(VIEW_W / 2 + p.screen.scale * p.camera.x * VIEW_W / 2);
  p.screen.y = Math.round(VIEW_H / 2 - p.screen.scale * p.camera.y * VIEW_H / 2);
  p.screen.w = Math.round(p.screen.scale * ROAD_HALF * VIEW_W / 2);
}

// Clip a point that sits behind the camera plane onto the plane itself:
// interpolate in camera space, then project. The road's near edge then
// lands below the bottom of the screen, so the road fills the frame and
// the car sits on it instead of floating over a void.
function clipPoint(a, b) {
  const t = (CAM_DEPTH - a.camera.z) / (b.camera.z - a.camera.z);
  const cx = a.camera.x + (b.camera.x - a.camera.x) * t;
  const cy = a.camera.y + (b.camera.y - a.camera.y) * t;
  return {
    screen: {
      scale: 1,
      x: Math.round(VIEW_W / 2 + cx * VIEW_W / 2),
      y: Math.round(VIEW_H / 2 - cy * VIEW_H / 2),
      w: Math.round(ROAD_HALF * VIEW_W / 2),
    },
    world: { x: a.world.x + (b.world.x - a.world.x) * t },
  };
}

function poly(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}

// --- sky ------------------------------------------------------------------
function drawSky(ctx, sunX, sunY, sunR, striped) {
  const g = ctx.createLinearGradient(0, 0, 0, HORIZON + 30);
  g.addColorStop(0, PALETTE.skyTop);
  g.addColorStop(0.45, PALETTE.skyMid);
  g.addColorStop(0.75, PALETTE.skyLow);
  g.addColorStop(1, PALETTE.horizon);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, HORIZON + 30);

  drawSun(ctx, sunX, sunY, sunR, striped);

  // Clouds: soft dark-purple ellipses, kept small so they read as haze.
  ctx.fillStyle = 'rgba(58, 28, 84, 0.35)';
  for (const c of CLOUDS) {
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, c.w, c.h, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Mountain ridges, far pale then near dark.
  ctx.fillStyle = PALETTE.mountainFar;
  ctx.beginPath();
  ctx.moveTo(-40, HORIZON + 2);
  for (const [x, y] of RIDGE_FAR) ctx.lineTo(x, y);
  ctx.lineTo(VIEW_W + 40, HORIZON + 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.mountainNear;
  ctx.beginPath();
  ctx.moveTo(-40, HORIZON + 2);
  for (const [x, y] of RIDGE_NEAR) ctx.lineTo(x, y);
  ctx.lineTo(VIEW_W + 40, HORIZON + 2);
  ctx.closePath();
  ctx.fill();
}

// The retro sun: a warm disc with horizontal stripe gaps that grow
// towards the bottom, exactly like the v1 title screen.
export function drawSun(ctx, cx, cy, r, striped) {
  const g = ctx.createLinearGradient(0, cy - r, 0, cy + r);
  g.addColorStop(0, PALETTE.sunCore);
  g.addColorStop(0.55, PALETTE.sunMid);
  g.addColorStop(1, PALETTE.sunEdge);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = g;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  if (striped) {
    // Cut the sky colour back through the lower half in widening bars.
    ctx.fillStyle = PALETTE.skyLow;
    let y = cy + r * 0.08;
    let h = r * 0.045;
    while (y < cy + r) {
      ctx.fillRect(cx - r, y, r * 2, h);
      y += h + r * 0.11;
      h *= 1.5;
    }
  }
  ctx.restore();
}

// --- sprites ---------------------------------------------------------------
function drawSprite(ctx, type, x, y, w, h) {
  if (type === 'pine') {
    ctx.fillStyle = '#3a2a1a';
    ctx.fillRect(x - w * 0.04, y - h * 0.2, w * 0.08, h * 0.2);
    ctx.fillStyle = '#1e4d2b';
    for (let i = 0; i < 3; i++) {
      const ly = y - h * (0.15 + i * 0.26);
      const lw = w * (0.5 - i * 0.13);
      ctx.beginPath();
      ctx.moveTo(x - lw, ly);
      ctx.lineTo(x, ly - h * 0.3);
      ctx.lineTo(x + lw, ly);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255, 150, 80, 0.25)';
    ctx.beginPath();
    ctx.moveTo(x, y - h * 0.93);
    ctx.lineTo(x + w * 0.24, y - h * 0.15);
    ctx.lineTo(x + w * 0.1, y - h * 0.15);
    ctx.closePath();
    ctx.fill();
  } else if (type === 'palm') {
    ctx.strokeStyle = '#4a2c3a';
    ctx.lineWidth = Math.max(2, w * 0.06);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + w * 0.12, y - h * 0.5, x + w * 0.05, y - h);
    ctx.stroke();
    ctx.strokeStyle = '#2e1a2e';
    ctx.lineWidth = Math.max(1.5, w * 0.04);
    const topX = x + w * 0.05;
    const topY = y - h;
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI * (0.12 + i * 0.15);
      ctx.beginPath();
      ctx.moveTo(topX, topY);
      ctx.quadraticCurveTo(
        topX + Math.cos(a) * w * 0.45, topY + Math.sin(a) * h * 0.35 + h * 0.18,
        topX + Math.cos(a) * w * 0.62, topY + Math.sin(a) * h * 0.5 + h * 0.42,
      );
      ctx.stroke();
    }
  } else if (type === 'bush') {
    ctx.fillStyle = '#2e5d33';
    ctx.beginPath();
    ctx.ellipse(x - w * 0.2, y - h * 0.25, w * 0.3, h * 0.3, 0, 0, Math.PI * 2);
    ctx.ellipse(x + w * 0.2, y - h * 0.22, w * 0.28, h * 0.26, 0, 0, Math.PI * 2);
    ctx.ellipse(x, y - h * 0.4, w * 0.3, h * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'rock') {
    ctx.fillStyle = '#8a7a68';
    ctx.beginPath();
    ctx.moveTo(x - w * 0.5, y);
    ctx.lineTo(x - w * 0.3, y - h * 0.8);
    ctx.lineTo(x + w * 0.15, y - h);
    ctx.lineTo(x + w * 0.5, y - h * 0.35);
    ctx.lineTo(x + w * 0.42, y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 190, 120, 0.3)';
    ctx.beginPath();
    ctx.moveTo(x - w * 0.3, y - h * 0.8);
    ctx.lineTo(x + w * 0.15, y - h);
    ctx.lineTo(x + w * 0.05, y - h * 0.2);
    ctx.closePath();
    ctx.fill();
  } else if (type === 'building') {
    ctx.fillStyle = '#5a4a72';
    ctx.fillRect(x - w / 2, y - h, w, h);
    ctx.fillStyle = 'rgba(255, 190, 110, 0.75)';
    const cols = Math.max(2, Math.floor(w / 14));
    for (let i = 0; i < cols; i++) {
      ctx.fillRect(x - w / 2 + 6 + i * ((w - 12) / cols), y - h + 6, 4, 5);
    }
  }
}

// --- the road ---------------------------------------------------------------
// Classic segment projection: the camera sits at the player's z, segments
// are drawn far to near, and a segment whose near end is behind the camera
// is skipped — the next segment starts exactly where it ends, so the road
// still reaches the bottom of the screen.
function renderRoad(ctx, world, camX, camY, camZ, showGantry) {
  const track = world.track;
  // Absolute segment under the camera (the lap count is part of it); the
  // table only holds one lap, so each segment's z is its table z plus the
  // lap offset. This keeps the road correct on laps 2..5, not just lap 1.
  const baseAbs = Math.floor(camZ / SEG_LEN);
  let maxY = VIEW_H;
  for (let n = 0; n < DRAW_DIST; n++) {
    const absIdx = baseAbs + n;
    const seg = track.segments[((absIdx % SEGMENTS) + SEGMENTS) % SEGMENTS];
    const lapOff = Math.floor(absIdx / SEGMENTS) * track.length;
    const a = { world: { x: seg.p1.world.x, y: 0, z: seg.p1.world.z + lapOff }, camera: {}, screen: {} };
    const b = { world: { x: seg.p2.world.x, y: 0, z: seg.p2.world.z + lapOff }, camera: {}, screen: {} };
    projectPoint(a, camX, camY, camZ);
    projectPoint(b, camX, camY, camZ);
    if (b.camera.z <= CAM_DEPTH || b.screen.y >= a.screen.y || b.screen.y >= maxY) continue;
    // The near end behind the camera is clipped onto the camera plane
    // instead of dropping the whole segment.
    const near = a.camera.z <= CAM_DEPTH ? clipPoint(a, b) : a;

    const band = Math.floor(seg.index / RUMBLE) % 2 === 0;
    // Ground band across the whole screen.
    ctx.fillStyle = band ? PALETTE.groundLight : PALETTE.groundDark;
    ctx.fillRect(0, b.screen.y, VIEW_W, near.screen.y - b.screen.y);

    const x1 = near.screen.x, y1 = near.screen.y, w1 = near.screen.w;
    const x2 = b.screen.x, y2 = b.screen.y, w2 = b.screen.w;

    // The start/finish straight is checkered, like the v1 race shot.
    if (seg.index < 2) {
      const cols = 8;
      for (let c = 0; c < cols; c++) {
        const f0 = -1 + (2 * c) / cols;
        const f1 = -1 + (2 * (c + 1)) / cols;
        const col = (c + seg.index) % 2 === 0 ? '#14141c' : '#f2ede4';
        poly(ctx,
          x1 + w1 * f0, y1, x1 + w1 * f1, y1,
          x2 + w2 * f1, y2, x2 + w2 * f0, y2, col);
      }
    } else {
      // Road surface.
      poly(ctx, x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, x2 - w2, y2,
        band ? PALETTE.roadLight : PALETTE.roadDark);
      // Curbs: red and white, alternating with the band.
      const curb = w1 * 0.09;
      const curb2 = w2 * 0.09;
      const curbCol = band ? PALETTE.curbRed : PALETTE.curbWhite;
      poly(ctx, x1 - w1 - curb, y1, x1 - w1, y1, x2 - w2, y2, x2 - w2 - curb2, y2, curbCol);
      poly(ctx, x1 + w1, y1, x1 + w1 + curb, y1, x2 + w2 + curb2, y2, x2 + w2, y2, curbCol);
      // Centre dashed line.
      if (seg.index % 2 === 0) {
        const lw1 = Math.max(1, w1 * 0.03);
        const lw2 = Math.max(1, w2 * 0.03);
        poly(ctx, x1 - lw1, y1, x1 + lw1, y1, x2 + lw2, y2, x2 - lw2, y2, PALETTE.lineWhite);
      }
    }

    // Start gantry over the line, drawn on the first visible segment past it.
    // (Not on the title screen: the attract camera sits right on the line
    // and the gantry would cover the subtitle.)
    if (showGantry && seg.index === 1) {
      const gy = y1 - w1 * 0.62;
      const postW = Math.max(3, w1 * 0.06);
      ctx.fillStyle = '#191423';
      ctx.fillRect(x1 - w1 - postW, gy, postW, y1 - gy);
      ctx.fillRect(x1 + w1, gy, postW, y1 - gy);
      ctx.fillStyle = '#241a33';
      ctx.fillRect(x1 - w1 - postW, gy, (w1 + postW) * 2, Math.max(4, w1 * 0.12));
      ctx.fillStyle = '#f2ede4';
      for (let c = 0; c < 8; c++) {
        if (c % 2 === 0) ctx.fillRect(x1 - w1 + c * ((w1 * 2) / 8), gy, (w1 * 2) / 8, Math.max(3, w1 * 0.07));
      }
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `900 ${Math.max(10, Math.round(w1 * 0.16))}px Arial, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('EMBERLINE GP', x1, gy + Math.max(4, w1 * 0.12) + Math.max(6, w1 * 0.09));
    }

    // Sprites on this segment, back to front by construction.
    for (const s of seg.sprites) {
      const sx = near.world.x + s.offset * ROAD_HALF;
      const scale = near.screen.scale;
      const sw = scale * s.w * VIEW_W / 2;
      const sh = scale * s.h * VIEW_W / 2;
      const scrX = VIEW_W / 2 + scale * (sx - camX) * VIEW_W / 2;
      if (scrX < -sw || scrX > VIEW_W + sw) continue;
      drawSprite(ctx, s.type, scrX, a.screen.y, sw, sh);
    }
    maxY = b.screen.y;
  }
}

// --- rivals -----------------------------------------------------------------
function renderRivals(ctx, world, camX, camY, camZ) {
  const track = world.track;
  for (const a of world.ai) {
    // Distance ahead of the camera, wrapped onto this lap; anything behind
    // the camera or beyond the draw distance is not drawn.
    const dz = (((a.z - camZ) % track.length) + track.length) % track.length;
    if (dz < 2 || dz > DRAW_DIST * SEG_LEN) continue;
    const seg = segmentAt(track, a.z);
    const wx = seg.p1.world.x + a.x;
    const scale = CAM_DEPTH / Math.max(dz, 1);
    const scrX = VIEW_W / 2 + scale * (wx - camX) * VIEW_W / 2;
    const scrY = Math.round(VIEW_H / 2 - scale * (0 - camY) * VIEW_H / 2);
    const w = scale * 3.4 * VIEW_W / 2;
    if (w < 6 || scrX < -w || scrX > VIEW_W + w) continue;
    drawCar(ctx, scrX, scrY, w, { body: a.color, dark: a.color, light: a.color, stripe: '#ffffff' }, { num: a.num, glow: 0.4 });
  }
}

// --- HUD ---------------------------------------------------------------------
function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.panel;
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
  ctx.stroke();
}

function renderHud(ctx, world) {
  const p = world.player;
  const rows = standings(world);
  hudHits = [];

  // Top-left: position, lap, time, best.
  panel(ctx, 16, 16, 176, 118);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const pos = rows.findIndex((r) => r.isYou) + 1;
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'italic 900 44px Arial, sans-serif';
  ctx.fillText(`P${pos}`, 30, 58);
  ctx.fillStyle = PALETTE.white;
  ctx.font = '700 22px Arial, sans-serif';
  ctx.fillText('/6', 96, 58);
  ctx.fillStyle = PALETTE.gold;
  ctx.font = '700 19px Arial, sans-serif';
  ctx.fillText(`LAP ${Math.min(p.lap, LAPS)}/${LAPS}`, 30, 88);
  ctx.fillStyle = PALETTE.white;
  ctx.font = '400 15px Arial, sans-serif';
  ctx.fillText(`TIME   ${fmtTime(world.raceTime)}`, 30, 110);
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText(`BEST   ${fmtTime(p.bestLap)}`, 30, 128);

  // Top-right icon buttons, laid out left to right: sound, camera, pause, reset.
  const icons = [
    { label: world.soundOn ? 'SOUND ON' : 'MUTED', key: 'sound' },
    { label: 'CAM', key: 'cam' },
    { label: 'II', key: 'pause' },
    { label: 'R', key: 'reset' },
  ];
  ctx.font = '700 13px Arial, sans-serif';
  const btnWidths = icons.map((ic) => ctx.measureText(ic.label).width + 22);
  let bx = VIEW_W - 16 - btnWidths.reduce((a, b) => a + b + 8, 0) + 8;
  icons.forEach((ic, i) => {
    const w = btnWidths[i];
    hudHits.push({ x: bx, y: 20, w, h: 32, action: ic.key });
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.beginPath();
    ctx.roundRect(bx, 20, w, 32, 16);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.white;
    ctx.textAlign = 'center';
    ctx.fillText(ic.label, bx + w / 2, 41);
    bx += w + 8;
  });

  // Minimap: the loop, glowing, with the field on it.
  const mx = VIEW_W - 216, my = 64, mw = 200, mh = 148;
  panel(ctx, mx, my, mw, mh);
  const pts = world.track.minimap;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [x, y] of pts) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  const sc = Math.min((mw - 36) / (maxX - minX), (mh - 36) / (maxY - minY));
  const ox = mx + mw / 2 - ((minX + maxX) / 2) * sc;
  const oy = my + mh / 2 - ((minY + maxY) / 2) * sc;
  const mapXY = (wx, wy) => [ox + wx * sc, oy + wy * sc];
  ctx.save();
  ctx.shadowColor = '#ff9a3d';
  ctx.shadowBlur = 8;
  ctx.strokeStyle = '#ffd9a0';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  pts.forEach(([x, y], i) => {
    const [sx, sy] = mapXY(x, y);
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  });
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
  const dotAt = (z, color, r) => {
    const idx = Math.floor((((z % world.track.length) + world.track.length) % world.track.length) / SEG_LEN) % SEGMENTS;
    const [sx, sy] = mapXY(pts[idx][0], pts[idx][1]);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const a of world.ai) dotAt(a.z, a.color, 3.5);
  dotAt(p.z, '#ff7a1a', 5);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.5;
  {
    const idx = Math.floor((((p.z % world.track.length) + world.track.length) % world.track.length) / SEG_LEN) % SEGMENTS;
    const [sx, sy] = mapXY(pts[idx][0], pts[idx][1]);
    ctx.beginPath();
    ctx.arc(sx, sy, 7, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Standings, bottom-left.
  const sx = 16, sy = VIEW_H - 218, sw = 216, sh = 202;
  panel(ctx, sx, sy, sw, sh);
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'italic 700 15px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('STANDINGS', sx + 14, sy + 24);
  ctx.font = '400 14px Arial, sans-serif';
  rows.forEach((row, i) => {
    const ry = sy + 48 + i * 25;
    if (row.isYou) {
      ctx.strokeStyle = '#ff7a1a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(sx + 6, ry - 15, sw - 12, 21, 6);
      ctx.stroke();
    }
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(String(i + 1), sx + 14, ry);
    ctx.fillStyle = row.color;
    ctx.beginPath();
    ctx.arc(sx + 40, ry - 5, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = row.isYou ? '#ffb347' : PALETTE.white;
    ctx.fillText(row.isYou ? 'YOU · YOU' : row.name, sx + 54, ry);
    ctx.fillStyle = row.isYou ? '#ffb347' : PALETTE.muted;
    ctx.textAlign = 'right';
    ctx.fillText(gapToLeader(world, row, rows), sx + sw - 14, ry);
    ctx.textAlign = 'left';
  });

  // Speedometer, bottom-right.
  const cx = VIEW_W - 96, cy = VIEW_H - 92, r = 68;
  ctx.fillStyle = PALETTE.panel;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.stroke();
  const kmh = Math.round(p.speed * 3.6);
  const frac = p.speed / MAX_SPEED;
  const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
  ctx.lineWidth = 9;
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.arc(cx, cy, r, a0, a1);
  ctx.stroke();
  ctx.strokeStyle = '#ff9a3d';
  ctx.beginPath();
  ctx.arc(cx, cy, r, a0, a0 + (a1 - a0) * frac);
  ctx.stroke();
  const na = a0 + (a1 - a0) * frac;
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(na) * (r - 8), cy + Math.sin(na) * (r - 8));
  ctx.stroke();
  ctx.fillStyle = PALETTE.white;
  ctx.font = '900 34px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(kmh), cx, cy + 12);
  ctx.font = '400 12px Arial, sans-serif';
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText('km/h', cx, cy + 30);
  const gear = p.speed < 1 ? 'N' : 'G' + Math.min(5, Math.floor(frac * 5) + 1);
  ctx.fillStyle = PALETTE.gold;
  ctx.font = '700 15px Arial, sans-serif';
  ctx.fillText(gear, cx, cy - 26);

  // Hint pill, bottom centre.
  ctx.font = '400 13px Arial, sans-serif';
  const hint = 'WASD / ARROWS drive  ·  SPACE handbrake  ·  C camera  ·  R reset  ·  P pause';
  const hw = ctx.measureText(hint).width + 28;
  ctx.fillStyle = 'rgba(18, 10, 34, 0.7)';
  ctx.beginPath();
  ctx.roundRect(VIEW_W / 2 - hw / 2, VIEW_H - 34, hw, 24, 12);
  ctx.fill();
  ctx.fillStyle = PALETTE.muted;
  ctx.textAlign = 'center';
  ctx.fillText(hint, VIEW_W / 2, VIEW_H - 17);

  // Lap banner.
  if (world.flash && world.raceTime < world.flash.until) {
    ctx.font = '700 20px Arial, sans-serif';
    const fw = ctx.measureText(world.flash.text).width + 36;
    ctx.fillStyle = 'rgba(18, 10, 34, 0.85)';
    ctx.strokeStyle = PALETTE.cyan;
    ctx.beginPath();
    ctx.roundRect(VIEW_W / 2 - fw / 2, 66, fw, 40, 20);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.cyan;
    ctx.textAlign = 'center';
    ctx.fillText(world.flash.text, VIEW_W / 2, 92);
  }

  // Countdown.
  if (world.state === 'countdown') {
    const n = Math.ceil(world.countdown);
    ctx.fillStyle = n > 0 ? PALETTE.white : PALETTE.gold;
    ctx.font = 'italic 900 120px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 24;
    ctx.fillText(n > 0 ? String(n) : 'GO!', VIEW_W / 2, VIEW_H / 2 + 40);
    ctx.shadowBlur = 0;
  }

  // Paused.
  if (world.state === 'paused') {
    ctx.fillStyle = 'rgba(10, 5, 20, 0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = PALETTE.white;
    ctx.font = '900 54px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2 - 6);
    ctx.font = '400 18px Arial, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Press P to resume', VIEW_W / 2, VIEW_H / 2 + 30);
  }
}

// --- main world render -------------------------------------------------------
export function renderWorld(ctx, world) {
  const p = world.player;
  const camZ = p.z;
  const seg = segmentAt(world.track, p.z);
  const camX = seg.p1.world.x + p.x;
  // Camera modes: 0 near chase, 1 far chase, 2 high chase.
  const camY = CAM_HEIGHT + world.cameraMode * 1.4;
  const carW = 200 - world.cameraMode * 24;

  drawSky(ctx, 640, 318, 62, false);
  renderRoad(ctx, world, camX, camY, camZ, true);
  renderRivals(ctx, world, camX, camY, camZ);

  // The player car, big and detailed, low in the frame.
  const livery = LIVERIES[world.livery];
  const steerLean = (world._steer || 0) * 0.06;
  drawCar(ctx, VIEW_W / 2 + p.x * 7, VIEW_H - 48, carW, livery, {
    num: 7,
    tilt: steerLean + (p.drifting ? 0.35 : 0),
    glow: 0.5 + Math.min(0.5, p.speed / MAX_SPEED) * 0.5,
  });

  if (world.state === 'race' || world.state === 'countdown' || world.state === 'paused') {
    renderHud(ctx, world);
  }
}

// --- menu ---------------------------------------------------------------------
export function renderMenu(ctx, world, ui) {
  // Attract camera: a slow drive down the first straight, past the
  // checkered line so the menu shows open road, not a wall of checkers.
  const attractZ = (world._attractZ ?? 260) % world.track.length;
  const camZ = attractZ;
  const seg = segmentAt(world.track, attractZ);
  const camX = seg.p1.world.x;
  drawSky(ctx, 700, 245, 118, true);
  renderRoad(ctx, world, camX, CAM_HEIGHT, camZ, false);

  // Darken the left side so the UI reads, and the bottom so the footer does.
  const shade = ctx.createLinearGradient(0, 0, VIEW_W * 0.62, 0);
  shade.addColorStop(0, 'rgba(12, 6, 24, 0.62)');
  shade.addColorStop(1, 'rgba(12, 6, 24, 0)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, VIEW_W * 0.62, VIEW_H);
  const bottomShade = ctx.createLinearGradient(0, 520, 0, VIEW_H);
  bottomShade.addColorStop(0, 'rgba(12, 6, 24, 0)');
  bottomShade.addColorStop(1, 'rgba(12, 6, 24, 0.55)');
  ctx.fillStyle = bottomShade;
  ctx.fillRect(0, 520, VIEW_W, VIEW_H - 520);

  menuHits = [];
  const hit = (x, y, w, h, action, data) => {
    menuHits.push({ x, y, w, h, action, data });
  };

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  try { ctx.letterSpacing = '5px'; } catch { /* older canvas */ }
  ctx.fillStyle = PALETTE.cyan;
  ctx.font = '700 15px Arial, sans-serif';
  ctx.fillText('PROCEDURAL 3D · CANVAS 2D · DETERMINISTIC', 64, 108);
  try { ctx.letterSpacing = '0px'; } catch { /* older canvas */ }

  // Title: gradient across the whole word, sun peeking behind it.
  const tg = ctx.createLinearGradient(64, 0, 620, 0);
  tg.addColorStop(0, '#ff8a1e');
  tg.addColorStop(0.45, '#ff4d7e');
  tg.addColorStop(1, '#a55cff');
  ctx.fillStyle = tg;
  ctx.font = 'italic 900 104px Arial, sans-serif';
  ctx.fillText('Emberline GP', 60, 268);

  // Subtitle: measured segments so the gold parts land exactly on their words.
  ctx.font = '700 25px Arial, sans-serif';
  let sx = 64;
  const subSegs = [
    ['SUNSET CIRCUIT — ', '#f6f2ea'],
    ['5 LAPS', PALETTE.gold],
    [' · ', '#f6f2ea'],
    ['6', PALETTE.gold],
    [' DRIVERS', '#f6f2ea'],
  ];
  for (const [text, color] of subSegs) {
    ctx.fillStyle = color;
    ctx.fillText(text, sx, 316);
    sx += ctx.measureText(text).width;
  }

  // Livery chips.
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '700 14px Arial, sans-serif';
  ctx.fillText('YOUR LIVERY', 64, 372);
  const chipW = 96, chipH = 62, chipGap = 8;
  LIVERIES.forEach((liv, i) => {
    const x = 64 + i * (chipW + chipGap);
    const y = 384;
    const sel = i === world.livery;
    ctx.fillStyle = 'rgba(18, 10, 34, 0.8)';
    ctx.strokeStyle = sel ? '#ff7a1a' : 'rgba(255,255,255,0.2)';
    ctx.lineWidth = sel ? 2.5 : 1;
    ctx.beginPath();
    ctx.roundRect(x, y, chipW, chipH, 10);
    ctx.fill();
    ctx.stroke();
    drawLiveryChip(ctx, x + chipW / 2, y + 24, 58, 26, liv);
    ctx.fillStyle = sel ? '#ffb347' : PALETTE.white;
    ctx.font = '700 10px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(liv.name, x + chipW / 2, y + chipH - 10);
    ctx.textAlign = 'left';
    hit(x, y, chipW, chipH, 'livery', i);
  });

  // AI pace.
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '700 14px Arial, sans-serif';
  ctx.fillText('AI PACE', 64, 492);
  const paces = ['ROOKIE', 'PRO', 'LEGEND'];
  paces.forEach((label, i) => {
    const x = 64 + i * 132;
    const y = 504;
    const sel = ui.pace === label;
    ctx.fillStyle = 'rgba(18, 10, 34, 0.8)';
    ctx.strokeStyle = sel ? PALETTE.cyan : 'rgba(255,255,255,0.2)';
    ctx.lineWidth = sel ? 2.5 : 1;
    ctx.beginPath();
    ctx.roundRect(x, y, 120, 40, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = sel ? PALETTE.cyan : PALETTE.white;
    ctx.font = 'italic 700 16px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, x + 60, y + 26);
    ctx.textAlign = 'left';
    hit(x, y, 120, 40, 'pace', label);
  });

  // Start button.
  const bx = 64, by = 566, bw = 300, bh = 64;
  const bg = ctx.createLinearGradient(bx, 0, bx + bw, 0);
  bg.addColorStop(0, '#ffd23f');
  bg.addColorStop(1, '#ff4d7e');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, 14);
  ctx.fill();
  ctx.fillStyle = '#1c0f2e';
  ctx.font = 'italic 900 28px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('START RACE ▶', bx + bw / 2, by + 42);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '400 15px Arial, sans-serif';
  ctx.fillText('ENTER ↵', bx + bw + 18, by + 40);
  hit(bx, by, bw, bh, 'start');

  // Footer.
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '400 14px Arial, sans-serif';
  ctx.fillText('WASD / ←→ drive  ·  SPACE handbrake drift  ·  C camera  ·  R reset car  ·  P pause', 64, 678);
  ctx.textAlign = 'right';
  ctx.fillText('ZERO ASSETS · ZERO NETWORK · SEEDED WORLD', VIEW_W - 64, 656);
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText('SUNSET BUILD v3.0', VIEW_W - 64, 680);
  ctx.textAlign = 'left';

  // Sound toggle, top-right.
  ctx.fillStyle = PALETTE.panel;
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.beginPath();
  ctx.roundRect(VIEW_W - 64, 20, 44, 40, 12);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = PALETTE.white;
  ctx.font = '700 16px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(world.soundOn ? '♪' : '✕', VIEW_W - 42, 47);
  ctx.textAlign = 'left';
  hit(VIEW_W - 64, 20, 44, 40, 'sound');
}

// --- finish screen ------------------------------------------------------------
export function renderFinish(ctx, world) {
  renderWorld(ctx, world);
  ctx.fillStyle = 'rgba(10, 5, 20, 0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const rows = standings(world);
  const pos = rows.findIndex((r) => r.isYou) + 1;
  const p = world.player;

  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'italic 900 64px Arial, sans-serif';
  ctx.fillText('RACE COMPLETE', VIEW_W / 2, 150);
  ctx.fillStyle = PALETTE.white;
  ctx.font = '700 30px Arial, sans-serif';
  ctx.fillText(`You finished P${pos} / 6`, VIEW_W / 2, 205);

  panel(ctx, VIEW_W / 2 - 260, 240, 520, 240);
  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '400 18px Arial, sans-serif';
  ctx.fillText('TOTAL TIME', VIEW_W / 2 - 236, 280);
  ctx.fillStyle = PALETTE.white;
  ctx.font = '700 26px Arial, sans-serif';
  ctx.fillText(fmtTime(p.finishTime), VIEW_W / 2 - 236, 314);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '400 18px Arial, sans-serif';
  ctx.fillText('BEST LAP', VIEW_W / 2 - 236, 352);
  ctx.fillStyle = PALETTE.cyan;
  ctx.font = '700 26px Arial, sans-serif';
  ctx.fillText(fmtTime(p.bestLap), VIEW_W / 2 - 236, 386);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '400 18px Arial, sans-serif';
  ctx.fillText('LAPS', VIEW_W / 2 - 236, 424);
  ctx.fillStyle = PALETTE.white;
  ctx.font = '700 20px Arial, sans-serif';
  ctx.fillText(p.lapTimes.map((t) => fmtTime(t)).join('  ·  '), VIEW_W / 2 - 236, 454);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.gold;
  ctx.font = 'italic 700 22px Arial, sans-serif';
  ctx.fillText('ENTER — race again', VIEW_W / 2, 520);
}
