// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. The road is drawn the classic pseudo-3D way: segments projected from the camera
// behind the player, far to near, with the curve accumulated as the loop walks forward.
// Sky, sun, mountains, sea, palms, billboards and the start gantry are all procedural.

import { CAMERA_DEPTH, CAMERAS, DRAW_DISTANCE, FIELD, FONT, DISPLAY_FONT, LIVERIES, PALETTE, PLAYER, RACE, ROAD_WIDTH, SEG_LEN } from './config.js';
import { drawCar } from './cars.js';
import { formatClock, formatGap, formatTime } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const HORIZON_Y = 330;

/** The minimap's stylised circuit: a seeded closed loop, cars placed by lap progress. */
function buildMapLoop(random) {
  const points = [];
  const a1 = 0.14 + random() * 0.08;
  const a2 = 0.07 + random() * 0.06;
  const p1 = random() * Math.PI * 2;
  const p2 = random() * Math.PI * 2;
  for (let i = 0; i < 160; i += 1) {
    const t = (i / 160) * Math.PI * 2;
    const r = 1 + a1 * Math.sin(3 * t + p1) + a2 * Math.cos(2 * t + p2);
    points.push({ x: Math.cos(t) * r, y: Math.sin(t) * r * 0.62 });
  }
  return points;
}

export function createRenderer(canvas, random) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const mapLoop = buildMapLoop(random);
  // Two mountain ridges, drawn as silhouettes with different parallax.
  const ridgeFar = [];
  const ridgeNear = [];
  for (let i = 0; i < 40; i += 1) {
    ridgeFar.push(0.35 + random() * 0.5);
    ridgeNear.push(0.55 + random() * 0.45);
  }
  let skyOffset = 0;
  let hillOffset = 0;
  let treeOffset = 0;
  let hitZones = [];

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, font = FONT, weight = '') {
    const key = `${weight}|${size}|${font}`;
    if (!fonts.has(key)) fonts.set(key, `${weight} ${size}px ${font}`.trim());
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function fitText(value, maxWidth, size, font, weight = '') {
    let s = size;
    const key = (v) => `${weight}|${v}|${font}`;
    while (s > 8) {
      if (!fonts.has(key(s))) fonts.set(key(s), `${weight} ${s}px ${font}`.trim());
      context.font = fonts.get(key(s));
      if (context.measureText(value).width <= maxWidth) return s;
      s -= 1;
    }
    return s;
  }

  function project(p, cameraX, cameraY, cameraZ) {
    p.camera.x = (p.world.x || 0) - cameraX;
    p.camera.y = (p.world.y || 0) - cameraY;
    p.camera.z = (p.world.z || 0) - cameraZ;
    p.screen.scale = CAMERA_DEPTH / p.camera.z;
    p.screen.x = Math.round(FIELD.width / 2 + p.screen.scale * p.camera.x * (FIELD.width / 2));
    p.screen.y = Math.round(FIELD.height / 2 - p.screen.scale * p.camera.y * (FIELD.height / 2));
    p.screen.w = Math.round(p.screen.scale * ROAD_WIDTH * (FIELD.width / 2));
  }

  function polygon(x1, y1, x2, y2, x3, y3, x4, y4, color) {
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(x1, y1);
    context.lineTo(x2, y2);
    context.lineTo(x3, y3);
    context.lineTo(x4, y4);
    context.closePath();
    context.fill();
  }

  function drawSky(state, dt) {
    const player = state.player;
    const speedRatio = player ? player.speed / PLAYER.maxSpeed : 0.4;
    const seg = state.track.segments[Math.floor(((player ? player.dist : 0) % state.track.length) / SEG_LEN)];
    const curve = seg ? seg.curve : 0;
    skyOffset += curve * speedRatio * dt * 0.06;
    hillOffset += curve * speedRatio * dt * 0.18;
    treeOffset += curve * speedRatio * dt * 0.5;

    const sky = context.createLinearGradient(0, 0, 0, HORIZON_Y + 40);
    sky.addColorStop(0, PALETTE.skyTop);
    sky.addColorStop(0.55, PALETTE.skyMid);
    sky.addColorStop(0.85, PALETTE.skyLow);
    sky.addColorStop(1, PALETTE.horizon);
    context.fillStyle = sky;
    context.fillRect(0, 0, FIELD.width, HORIZON_Y + 40);

    // Low sun, half-sunk into the haze.
    const sunX = FIELD.width / 2 - skyOffset * 900 - (player ? player.x * 26 : 0);
    const sunY = HORIZON_Y - 42;
    const glow = context.createRadialGradient(sunX, sunY, 8, sunX, sunY, 150);
    glow.addColorStop(0, 'rgba(255, 233, 163, 0.9)');
    glow.addColorStop(0.35, 'rgba(255, 179, 71, 0.45)');
    glow.addColorStop(1, 'rgba(255, 179, 71, 0)');
    context.fillStyle = glow;
    context.fillRect(sunX - 150, sunY - 150, 300, 300);
    context.fillStyle = PALETTE.sunCore;
    context.beginPath();
    context.arc(sunX, sunY, 46, 0, Math.PI * 2);
    context.fill();

    // Mountain ridges, two layers of parallax.
    drawRidge(ridgeFar, HORIZON_Y - 8, 120, hillOffset, PALETTE.mountainFar);
    drawRidge(ridgeNear, HORIZON_Y + 6, 78, treeOffset, PALETTE.mountainNear);

    // A strip of sea catching the sunset.
    const sea = context.createLinearGradient(0, HORIZON_Y + 6, 0, HORIZON_Y + 40);
    sea.addColorStop(0, '#ff8a3d');
    sea.addColorStop(0.25, '#7a2d63');
    sea.addColorStop(1, PALETTE.sea);
    context.fillStyle = sea;
    context.fillRect(0, HORIZON_Y + 6, FIELD.width, 34);
    context.fillStyle = 'rgba(255, 233, 163, 0.35)';
    for (let i = 0; i < 7; i += 1) {
      const y = HORIZON_Y + 12 + i * 4;
      const w = 60 + ((i * 53) % 140);
      context.fillRect(FIELD.width / 2 - w / 2 + Math.sin(skyOffset * 20 + i) * 30, y, w, 1.5);
    }
  }

  function drawRidge(ridge, baseY, amp, offset, color) {
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(-4, HORIZON_Y + 40);
    const step = FIELD.width / (ridge.length - 1);
    for (let i = 0; i < ridge.length; i += 1) {
      const x = i * step - ((offset * 1400) % step);
      const y = baseY - ridge[i] * amp;
      context.lineTo(x, y);
    }
    context.lineTo(FIELD.width + 4, HORIZON_Y + 40);
    context.closePath();
    context.fill();
  }

  /**
   * A palm silhouette. (sx, sy) are pixels per world unit on each axis at this depth, so
   * the palm keeps its real size: about 800 world units tall against a 2100-wide road.
   */
  function drawPalm(x, baseY, sx, sy, sizeScale) {
    const h = 800 * sy * sizeScale;
    const lean = 200 * sx * sizeScale;
    context.save();
    context.strokeStyle = '#160a2e';
    context.lineWidth = Math.max(1.5, 55 * sx * sizeScale);
    context.lineCap = 'round';
    context.beginPath();
    context.moveTo(x, baseY);
    context.quadraticCurveTo(x + lean * 0.4, baseY - h * 0.6, x + lean, baseY - h);
    context.stroke();
    const topX = x + lean;
    const topY = baseY - h;
    context.lineWidth = Math.max(1.2, 34 * sx * sizeScale);
    for (let i = 0; i < 6; i += 1) {
      const a = (-0.15 - i * 0.32) * Math.PI;
      const len = 380 * sx * sizeScale * (1 - Math.abs(i - 2.5) * 0.12);
      const ex = topX + Math.cos(a) * len;
      const ey = topY + Math.sin(a) * len * 0.55 + 90 * sy * sizeScale;
      context.beginPath();
      context.moveTo(topX, topY);
      context.quadraticCurveTo(topX + Math.cos(a) * len * 0.5, topY + Math.sin(a) * len * 0.4 - 70 * sy * sizeScale, ex, ey);
      context.stroke();
    }
    context.restore();
  }

  /** A roadside billboard. The text is shrunk until it fits the panel — never clipped. */
  function drawBillboard(x, baseY, sx, sy, boardText) {
    const w = 1300 * sx;
    const h = 620 * sy;
    const postH = 380 * sy;
    // A billboard right beside the camera is wider than the frame: no clamp can fit it,
    // so it is skipped until it is far enough to read whole.
    if (w > 760) return;
    // Keep the whole panel inside the frame: a billboard sliding past the edge keeps its
    // text readable instead of clipping mid-word (the old build's flaw).
    const cx = Math.max(w / 2 + 10, Math.min(FIELD.width - w / 2 - 10, x));
    x = cx;
    context.fillStyle = '#160a2e';
    context.fillRect(x - w * 0.42, baseY - postH, Math.max(2, 60 * sx), postH);
    context.fillRect(x + w * 0.42 - Math.max(2, 60 * sx), baseY - postH, Math.max(2, 60 * sx), postH);
    const panelY = baseY - postH - h;
    const grad = context.createLinearGradient(x - w / 2, panelY, x + w / 2, panelY + h);
    grad.addColorStop(0, '#2a1650');
    grad.addColorStop(1, '#1a1033');
    context.fillStyle = grad;
    context.fillRect(x - w / 2, panelY, w, h);
    context.strokeStyle = PALETTE.amber;
    context.lineWidth = Math.max(1.5, 22 * sx);
    context.strokeRect(x - w / 2, panelY, w, h);
    const size = fitText(boardText, w * 0.86, h * 0.62, DISPLAY_FONT, '900');
    text(boardText, x, panelY + h / 2 + size * 0.36, size, PALETTE.amber, 'center', DISPLAY_FONT, '900');
  }

  /** The start gantry, drawn from the segment's own projection so it sits over the road. */
  function drawGantry(proj) {
    const scale = proj.p1.screen.scale;
    const leftX = proj.p1.screen.x - scale * ROAD_WIDTH * 1.15 * (FIELD.width / 2);
    const rightX = proj.p1.screen.x + scale * ROAD_WIDTH * 1.15 * (FIELD.width / 2);
    const baseY = proj.p1.screen.y;
    const topY = baseY - proj.p1.screen.w * 0.34;
    const beamH = Math.max(4, proj.p1.screen.w * 0.045);
    context.fillStyle = '#160a2e';
    context.fillRect(leftX - 6, topY, 12, baseY - topY);
    context.fillRect(rightX - 6, topY, 12, baseY - topY);
    context.fillStyle = '#241038';
    context.fillRect(leftX, topY, rightX - leftX, beamH);
    context.fillStyle = PALETTE.amber;
    context.fillRect(leftX, topY + beamH - 3, rightX - leftX, 3);
    const size = fitText('SUNSET GP', (rightX - leftX) * 0.6, Math.max(10, beamH * 2.2), DISPLAY_FONT, '900');
    text('SUNSET GP', (leftX + rightX) / 2, topY + beamH * 0.72, size, PALETTE.text, 'center', DISPLAY_FONT, '900');
  }

  function drawRoad(state, camera) {
    const track = state.track;
    const total = track.segments.length;
    const playerDist = state.player ? state.player.dist : 0;
    // The camera trails the player by playerZ (camera height x depth): the road at the
    // player's own distance is what the bottom of the screen shows, so the car sits on the
    // road and rivals just ahead are actually visible. (With the camera at the player's
    // distance instead, the near road fell below the frame and every rival closer than
    // ~800 units was drawn off the bottom edge.)
    const playerZ = camera.height * CAMERA_DEPTH;
    const cameraZ = playerDist - playerZ;
    const camDist = ((cameraZ % track.length) + track.length) % track.length;
    const baseIndex = Math.floor(camDist / SEG_LEN);
    const basePercent = (camDist - baseIndex * SEG_LEN) / SEG_LEN;
    const playerSegment = track.segments[baseIndex];
    const position = cameraZ;
    let x = 0;
    let dx = -(playerSegment.curve * basePercent);
    let maxY = FIELD.height;
    const projected = new Map();

    // The loop must never wrap past the track's own segment count: the segments are shared
    // objects, and a second visit re-projects one in place, corrupting the projection the
    // first visit stored (a rival ahead then reads a screen x thousands of pixels off).
    const drawCount = Math.min(DRAW_DISTANCE, total);
    for (let n = 0; n < drawCount; n += 1) {
      const seg = track.segments[(baseIndex + n) % total];
      const looped = seg.index < baseIndex ? track.length : 0;
      seg.p1.camera = {};
      seg.p1.screen = {};
      seg.p2.camera = {};
      seg.p2.screen = {};
      project(seg.p1, state.player.x * ROAD_WIDTH - x, camera.height, position - looped, camera);
      project(seg.p2, state.player.x * ROAD_WIDTH - x - dx, camera.height, position - looped, camera);
      x += dx;
      dx += seg.curve;
      if (seg.p1.camera.z <= CAMERA_DEPTH || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxY) continue;
      projected.set(seg.index, seg);
      // Grass.
      context.fillStyle = seg.shade ? PALETTE.grassLight : PALETTE.grassDark;
      context.fillRect(0, seg.p2.screen.y, FIELD.width, seg.p1.screen.y - seg.p2.screen.y);
      // Rumble strips.
      polygon(
        seg.p1.screen.x - seg.p1.screen.w * 1.22, seg.p1.screen.y,
        seg.p1.screen.x + seg.p1.screen.w * 1.22, seg.p1.screen.y,
        seg.p2.screen.x + seg.p2.screen.w * 1.22, seg.p2.screen.y,
        seg.p2.screen.x - seg.p2.screen.w * 1.22, seg.p2.screen.y,
        seg.shade ? PALETTE.rumbleLight : PALETTE.rumbleDark,
      );
      // Road.
      polygon(
        seg.p1.screen.x - seg.p1.screen.w, seg.p1.screen.y,
        seg.p1.screen.x + seg.p1.screen.w, seg.p1.screen.y,
        seg.p2.screen.x + seg.p2.screen.w, seg.p2.screen.y,
        seg.p2.screen.x - seg.p2.screen.w, seg.p2.screen.y,
        seg.shade ? PALETTE.roadLight : PALETTE.roadDark,
      );
      // Start line: checkers on segment 0.
      if (seg.index === 0) {
        const rows = 2;
        const cols = 12;
        for (let r = 0; r < rows; r += 1) {
          for (let c = 0; c < cols; c += 1) {
            if ((r + c) % 2 !== 0) continue;
            const t0 = c / cols;
            const t1 = (c + 1) / cols;
            const y0 = seg.p1.screen.y - ((seg.p1.screen.y - seg.p2.screen.y) * (r / rows));
            const y1 = seg.p1.screen.y - ((seg.p1.screen.y - seg.p2.screen.y) * ((r + 1) / rows));
            const x0 = seg.p1.screen.x - seg.p1.screen.w + (2 * seg.p1.screen.w) * t0;
            const x1 = seg.p1.screen.x - seg.p1.screen.w + (2 * seg.p1.screen.w) * t1;
            context.fillStyle = '#f5efdf';
            context.fillRect(x0, y1, x1 - x0, y0 - y1);
          }
        }
      }
      // Lane dashes, two of them, on the light segments.
      if (seg.shade) {
        for (const lane of [-0.33, 0.33]) {
          const w1 = seg.p1.screen.w * 0.02;
          const w2 = seg.p2.screen.w * 0.02;
          polygon(
            seg.p1.screen.x + seg.p1.screen.w * lane - w1, seg.p1.screen.y,
            seg.p1.screen.x + seg.p1.screen.w * lane + w1, seg.p1.screen.y,
            seg.p2.screen.x + seg.p2.screen.w * lane + w2, seg.p2.screen.y,
            seg.p2.screen.x + seg.p2.screen.w * lane - w2, seg.p2.screen.y,
            PALETTE.line,
          );
        }
      }
      maxY = seg.p1.screen.y;
    }
    return { projected, baseIndex };
  }

  function drawSprites(state, camera, road) {
    const track = state.track;
    const total = track.segments.length;
    const playerDist = state.player ? state.player.dist : 0;
    // Far to near so nearer dressing overlaps farther. Same cap as drawRoad: no wrapping.
    const drawCount = Math.min(DRAW_DISTANCE, total);
    for (let n = drawCount - 1; n >= 0; n -= 1) {
      const seg = track.segments[(road.baseIndex + n) % total];
      const proj = road.projected.get(seg.index);
      if (!proj) continue;
      for (const sprite of seg.sprites) {
        if (sprite.kind === 'gantry') {
          drawGantry(proj);
          continue;
        }
        const scale = proj.p1.screen.scale;
        const spriteX = proj.p1.screen.x + scale * sprite.offset * sprite.side * ROAD_WIDTH * (FIELD.width / 2);
        const baseY = proj.p1.screen.y;
        if (sprite.kind === 'palm') {
          drawPalm(spriteX, baseY, scale * (FIELD.width / 2), scale * (FIELD.height / 2), sprite.scale);
        } else if (sprite.kind === 'billboard') {
          drawBillboard(spriteX, baseY, scale * (FIELD.width / 2), scale * (FIELD.height / 2), sprite.text);
        }
      }
    }
  }

  function drawRivals(state, camera, road) {
    const track = state.track;
    const playerDist = state.player.dist;
    const list = [];
    for (const rival of state.rivals) {
      let rel = ((rival.dist - playerDist) % track.length + track.length) % track.length;
      if (rel > track.length / 2) rel -= track.length;
      // Closer than this, a rival's projected car is wider than the screen: it is beside
      // or under the camera, not ahead of it, so it is not drawn.
      if (rel <= 350 || rel > DRAW_DISTANCE * SEG_LEN) continue;
      // The rival's own segment, by absolute distance: the camera trails the player, so
      // the segment index is not the base index plus the gap in segments.
      const segIndex = Math.floor((((rival.dist % track.length) + track.length) % track.length) / SEG_LEN);
      const seg = track.segments[segIndex];
      const proj = road.projected.get(seg.index);
      if (!proj) continue;
      list.push({ rival, rel, seg, proj });
    }
    // Far to near.
    list.sort((a, b) => b.rel - a.rel);
    for (const { rival, seg, proj } of list) {
      const scale = proj.p1.screen.scale;
      const carX = proj.p1.screen.x + scale * rival.x * ROAD_WIDTH * (FIELD.width / 2);
      // Width in pixels is the car's real width (430 world units) times the projection
      // scale: a car far ahead is small, one a few seconds ahead is large, as it should be.
      const carW = Math.max(8, PLAYER.widthWorld * scale * (FIELD.width / 2));
      drawCar(context, carX, proj.p1.screen.y + 2, carW, rival.color, rival.number, { alpha: 1 });
    }
  }

  function drawParticles(state, camera, road) {
    const playerDist = state.player.dist;
    for (const pt of state.particles) {
      let rel = pt.z - playerDist;
      if (rel > 0 || rel < -DRAW_DISTANCE * SEG_LEN) continue;
      // Particles sit just behind the player: draw them in screen space near the car.
      const fade = 1 - pt.age / pt.life;
      const px = FIELD.width / 2 + (pt.x - state.player.x) * 260 + (Math.sin(pt.age * 9 + pt.z) * 14);
      const py = 668 - (-rel) * 0.9;
      context.fillStyle = `rgba(200, 190, 220, ${0.35 * fade})`;
      context.beginPath();
      context.arc(px, py, pt.size * 90 * fade + 4, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawPlayerCar(state, camera) {
    const p = state.player;
    const tilt = p.drift * (p.x < 0 ? 1 : -1) * 0.05 + (p.steerVisual || 0) * 0.02;
    drawCar(context, FIELD.width / 2 + p.x * 26, camera.carY, camera.carW, p.color, p.number, {
      tilt,
      brake: state.braking === true,
    });
    if (p.offRoad) {
      text('OFF TRACK — SLOWING', FIELD.width / 2, 560, 20, PALETTE.amber, 'center', FONT, '700');
    }
  }

  function drawMinimap(state) {
    const bx = 20;
    const by = 588;
    const bw = 176;
    const bh = 112;
    context.fillStyle = PALETTE.panel;
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    roundRectPath(bx, by, bw, bh, 10);
    context.fill();
    context.stroke();
    const cx = bx + bw / 2;
    const cy = by + bh / 2;
    const sx = bw / 2.6;
    const sy = bh / 2.6;
    context.strokeStyle = 'rgba(245, 239, 223, 0.5)';
    context.lineWidth = 3;
    context.beginPath();
    for (let i = 0; i <= mapLoop.length; i += 1) {
      const pt = mapLoop[i % mapLoop.length];
      const x = cx + pt.x * sx;
      const y = cy + pt.y * sy;
      if (i === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.closePath();
    context.stroke();
    for (const car of [state.player, ...state.rivals]) {
      const frac = ((car.progress / state.track.length) + 1) % 1;
      const idx = Math.floor(frac * mapLoop.length) % mapLoop.length;
      const pt = mapLoop[idx];
      const x = cx + pt.x * sx;
      const y = cy + pt.y * sy;
      context.fillStyle = car === state.player ? PALETTE.amber : car.color;
      context.beginPath();
      context.arc(x, y, car === state.player ? 5 : 3.6, 0, Math.PI * 2);
      context.fill();
      if (car === state.player) {
        context.strokeStyle = '#120b26';
        context.lineWidth = 1.5;
        context.stroke();
      }
    }
    text('SUNSET CIRCUIT', bx + 10, by + 16, 11, PALETTE.muted, 'left', FONT, '700');
  }

  function roundRectPath(x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    context.beginPath();
    context.moveTo(x + rr, y);
    context.arcTo(x + w, y, x + w, y + h, rr);
    context.arcTo(x + w, y + h, x, y + h, rr);
    context.arcTo(x, y + h, x, y, rr);
    context.arcTo(x, y, x + w, y, rr);
    context.closePath();
  }

  function drawSpeedo(state, camera) {
    const cx = 1168;
    const cy = 618;
    const r = 74;
    const p = state.player;
    const kmh = Math.round(p.speed * 0.55);
    const ratio = p.speed / PLAYER.maxSpeed;
    context.fillStyle = PALETTE.panel;
    context.beginPath();
    context.arc(cx, cy, r, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.stroke();
    // Arc from 135° to 405°.
    const start = Math.PI * 0.75;
    const end = Math.PI * 2.25;
    context.strokeStyle = 'rgba(245, 239, 223, 0.18)';
    context.lineWidth = 9;
    context.beginPath();
    context.arc(cx, cy, r - 12, start, end);
    context.stroke();
    const grad = context.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    grad.addColorStop(0, PALETTE.amber);
    grad.addColorStop(1, PALETTE.magenta);
    context.strokeStyle = grad;
    context.beginPath();
    context.arc(cx, cy, r - 12, start, start + (end - start) * ratio);
    context.stroke();
    const needleA = start + (end - start) * ratio;
    context.strokeStyle = PALETTE.text;
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(cx, cy);
    context.lineTo(cx + Math.cos(needleA) * (r - 44), cy + Math.sin(needleA) * (r - 44));
    context.stroke();
    context.fillStyle = PALETTE.text;
    context.beginPath();
    context.arc(cx, cy, 5, 0, Math.PI * 2);
    context.fill();
    text(String(kmh), cx, cy + 40, 34, PALETTE.text, 'center', DISPLAY_FONT, '900');
    text('km/h', cx, cy + 58, 12, PALETTE.muted, 'center', FONT, '700');
    text(`${camera.name} · C`, cx, cy + r + 20, 11, PALETTE.muted, 'center', FONT, '700');
  }

  function drawStandings(state) {
    const bx = 1032;
    const by = 58;
    const bw = 228;
    const rowH = 26;
    const bh = 30 + state.order.length * rowH + 8;
    context.fillStyle = PALETTE.panel;
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    roundRectPath(bx, by, bw, bh, 10);
    context.fill();
    context.stroke();
    text('STANDINGS', bx + 14, by + 20, 12, PALETTE.amber, 'left', FONT, '700');
    state.order.forEach((car, i) => {
      const y = by + 30 + i * rowH;
      if (car === state.player) {
        context.fillStyle = 'rgba(255, 179, 71, 0.16)';
        roundRectPath(bx + 6, y - 15, bw - 12, rowH - 4, 6);
        context.fill();
      }
      text(`P${i + 1}`, bx + 14, y + 4, 14, PALETTE.muted, 'left', FONT, '700');
      context.fillStyle = car.color;
      context.beginPath();
      context.arc(bx + 52, y - 1, 5, 0, Math.PI * 2);
      context.fill();
      text(car.name, bx + 64, y + 4, 14, car === state.player ? PALETTE.text : PALETTE.muted, 'left', FONT, car === state.player ? '700' : '');
      text(formatGap(state.gapToLeader(car)), bx + bw - 12, y + 4, 13, car === state.player ? PALETTE.amber : PALETTE.muted, 'right', FONT, '700');
    });
  }

  function pillButton(id, x, y, w, h, label, active) {
    context.fillStyle = active ? PALETTE.amber : PALETTE.panel;
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    roundRectPath(x, y, w, h, h / 2);
    context.fill();
    context.stroke();
    text(label, x + w / 2, y + h / 2 + 5, 13, active ? '#120b26' : PALETTE.text, 'center', FONT, '700');
    hitZones.push({ id, x, y, w, h });
  }

  function drawHud(state, ui, camera) {
    const p = state.player;
    const pos = state.positionOf(p);
    text(`P${pos} /6`, 24, 52, 44, PALETTE.text, 'left', DISPLAY_FONT, '900');
    text(`LAP ${Math.min(p.laps + 1, RACE.laps)} /${RACE.laps}`, 24, 82, 20, PALETTE.amber, 'left', FONT, '700');
    const raceTime = state.raceState === 'racing' || state.raceState === 'finished' ? state.time - (state.goAt ?? state.time) : 0;
    text(`TIME ${formatClock(raceTime)}`, FIELD.width / 2, 46, 30, PALETTE.text, 'center', FONT, '700');
    text(`BEST ${formatTime(state.bestLap)}`, FIELD.width / 2, 72, 16, PALETTE.cyan, 'center', FONT, '700');
    pillButton('sound', 1052, 14, 104, 32, ui.muted ? 'SOUND OFF' : 'SOUND ON', false);
    pillButton('pause', 1168, 14, 88, 32, '❚❚ PAUSE', false);
    drawStandings(state);
    drawMinimap(state);
    drawSpeedo(state, camera);
    if (state.banner) {
      const alpha = Math.min(1, (state.banner.until - state.time) / 0.8);
      context.save();
      context.globalAlpha = Math.max(0, alpha);
      context.fillStyle = PALETTE.panel;
      roundRectPath(FIELD.width / 2 - 210, 196, 420, 56, 28);
      context.fill();
      context.strokeStyle = PALETTE.cyan;
      context.lineWidth = 1.5;
      context.stroke();
      text(state.banner.title, FIELD.width / 2, 222, 26, PALETTE.text, 'center', DISPLAY_FONT, '900');
      text(state.banner.sub, FIELD.width / 2, 242, 15, PALETTE.cyan, 'center', FONT, '700');
      context.restore();
    }
  }

  function drawCountdown(state) {
    if (state.raceState !== 'countdown') return;
    const n = Math.ceil(state.countdown);
    text(String(n), FIELD.width / 2, 330, 150, PALETTE.text, 'center', DISPLAY_FONT, '900');
    text('GET READY', FIELD.width / 2, 380, 22, PALETTE.amber, 'center', FONT, '700');
  }

  function drawMenu(state, ui) {
    // A scrim over the moving attract road, so the menu text stays readable.
    context.fillStyle = 'rgba(10, 6, 20, 0.42)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    const scrim = context.createLinearGradient(0, 0, 760, 0);
    scrim.addColorStop(0, 'rgba(10, 6, 20, 0.55)');
    scrim.addColorStop(1, 'rgba(10, 6, 20, 0)');
    context.fillStyle = scrim;
    context.fillRect(0, 0, 760, FIELD.height);
    // Left column.
    text('PROCEDURAL 3D  ·  CANVAS 2D  ·  DETERMINISTIC', 64, 108, 15, PALETTE.amber, 'left', FONT, '700');
    const titleGrad = context.createLinearGradient(64, 130, 560, 220);
    titleGrad.addColorStop(0, PALETTE.amber);
    titleGrad.addColorStop(0.55, PALETTE.ember);
    titleGrad.addColorStop(1, PALETTE.magenta);
    context.font = `900 76px ${DISPLAY_FONT}`;
    context.fillStyle = titleGrad;
    context.textAlign = 'left';
    context.textBaseline = 'alphabetic';
    context.fillText('Emberline GP', 64, 214);
    text('SUNSET CIRCUIT  —  5 LAPS  ·  6 DRIVERS', 64, 248, 19, PALETTE.muted, 'left', FONT, '700');

    // Livery picker.
    text('YOUR LIVERY', 64, 292, 13, PALETTE.muted, 'left', FONT, '700');
    LIVERIES.forEach((color, i) => {
      const x = 82 + i * 44;
      const y = 318;
      context.fillStyle = color;
      context.beginPath();
      context.arc(x, y, 16, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = 'rgba(245, 239, 223, 0.35)';
      context.lineWidth = 1.5;
      context.stroke();
      if (i === ui.liveryIndex) {
        context.strokeStyle = '#f5efdf';
        context.lineWidth = 3;
        context.beginPath();
        context.arc(x, y, 21, 0, Math.PI * 2);
        context.stroke();
        context.fillStyle = 'rgba(255, 179, 71, 0.25)';
        context.beginPath();
        context.arc(x, y, 21, 0, Math.PI * 2);
        context.fill();
      }
      hitZones.push({ id: `livery:${i}`, x: x - 21, y: y - 21, w: 42, h: 42 });
    });

    // Car number stepper.
    text('CAR NUMBER', 258, 380, 13, PALETTE.muted, 'left', FONT, '700');
    pillButton('num-down', 64, 356, 44, 40, '−', false);
    text(String(ui.number), 152, 386, 34, PALETTE.text, 'center', DISPLAY_FONT, '900');
    pillButton('num-up', 196, 356, 44, 40, '+', false);

    // AI pace.
    text('AI PACE', 64, 436, 13, PALETTE.muted, 'left', FONT, '700');
    const paces = ['rookie', 'pro', 'legend'];
    paces.forEach((pace, i) => {
      const x = 64 + i * 132;
      pillButton(`pace:${pace}`, x, 448, 118, 42, pace.toUpperCase(), ui.pace === pace);
    });

    // Start button.
    const btnGrad = context.createLinearGradient(64, 520, 340, 584);
    btnGrad.addColorStop(0, PALETTE.amber);
    btnGrad.addColorStop(1, PALETTE.magenta);
    context.fillStyle = btnGrad;
    roundRectPath(64, 520, 276, 64, 14);
    context.fill();
    text('START RACE  ▸', 202, 561, 26, '#120b26', 'center', DISPLAY_FONT, '900');
    hitZones.push({ id: 'start', x: 64, y: 520, w: 276, h: 64 });
    text('ENTER ↵', 356, 560, 15, PALETTE.muted, 'left', FONT, '700');

    // Short enough to end before the attract car at the bottom centre, so no word hides
    // behind it.
    text('WASD / ←→ drive  ·  SPACE handbrake drift  ·  C camera  ·  R reset', 64, 626, 14, PALETTE.muted, 'left', FONT, '');
    pillButton('badge1', 64, 648, 330, 26, 'ZERO ASSETS  ·  ZERO NETWORK  ·  SEEDED WORLD', false);
    text('SUNSET BUILD v3.0', 410, 666, 13, PALETTE.amber, 'left', FONT, '700');

    // Right: preview card with the car, big.
    const cardX = 660;
    const cardY = 150;
    const cardW = 556;
    const cardH = 372;
    const cardGrad = context.createLinearGradient(cardX, cardY, cardX, cardY + cardH);
    cardGrad.addColorStop(0, '#3a1c55');
    cardGrad.addColorStop(0.55, '#c2415a');
    cardGrad.addColorStop(1, '#1a1033');
    context.fillStyle = cardGrad;
    roundRectPath(cardX, cardY, cardW, cardH, 18);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1.5;
    context.stroke();
    // Sun + road hint inside the card.
    context.fillStyle = PALETTE.sunCore;
    context.beginPath();
    context.arc(cardX + cardW / 2, cardY + 150, 34, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#241038';
    context.beginPath();
    context.moveTo(cardX, cardY + cardH);
    context.lineTo(cardX + cardW * 0.42, cardY + 240);
    context.lineTo(cardX + cardW * 0.58, cardY + 240);
    context.lineTo(cardX + cardW, cardY + cardH);
    context.closePath();
    context.fill();
    drawCar(context, cardX + cardW / 2, cardY + cardH - 56, 360, LIVERIES[ui.liveryIndex], ui.number, {});
    text(`YOUR CAR  ·  #${ui.number}  ·  REAR CHASE VIEW`, cardX + cardW / 2, cardY + cardH - 18, 14, PALETTE.muted, 'center', FONT, '700');
  }

  function drawResults(state, best) {
    context.fillStyle = 'rgba(10, 6, 20, 0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    const pw = 640;
    const px = (FIELD.width - pw) / 2;
    const rows = state.order.length;
    const ph = 150 + rows * 36 + 70;
    const py = (FIELD.height - ph) / 2;
    context.fillStyle = PALETTE.panel;
    roundRectPath(px, py, pw, ph, 16);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1.5;
    context.stroke();
    text('RACE COMPLETE', FIELD.width / 2, py + 62, 40, PALETTE.text, 'center', DISPLAY_FONT, '900');
    text('SUNSET CIRCUIT  ·  5 LAPS', FIELD.width / 2, py + 92, 16, PALETTE.muted, 'center', FONT, '700');
    state.order.forEach((car, i) => {
      const y = py + 132 + i * 36;
      if (car === state.player) {
        context.fillStyle = 'rgba(255, 179, 71, 0.16)';
        roundRectPath(px + 18, y - 20, pw - 36, 30, 8);
        context.fill();
      }
      // A rival still on its last lap when you finish is placed by progress, not marked DNF:
      // the table shows the lap it was on, and its best lap so far.
      const bestLap = car.lapTimes.length > 0 ? Math.min(...car.lapTimes) : null;
      text(`P${i + 1}`, px + 40, y + 4, 16, PALETTE.muted, 'left', FONT, '700');
      context.fillStyle = car.color;
      context.beginPath();
      context.arc(px + 96, y - 1, 6, 0, Math.PI * 2);
      context.fill();
      text(car.name, px + 112, y + 4, 16, car === state.player ? PALETTE.text : PALETTE.muted, 'left', FONT, car === state.player ? '700' : '');
      text(car.finishTime !== null ? formatTime(car.finishTime) : `LAP ${car.laps}/5`, px + pw - 150, y + 4, 16, PALETTE.text, 'right', FONT, '700');
      text(`BEST ${formatTime(bestLap)}`, px + pw - 40, y + 4, 13, PALETTE.cyan, 'right', FONT, '700');
    });
    text('PRESS ENTER TO RACE AGAIN', FIELD.width / 2, py + ph - 28, 16, PALETTE.amber, 'center', FONT, '700');
  }

  function drawPaused() {
    context.fillStyle = 'rgba(10, 6, 20, 0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    roundRectPath(FIELD.width / 2 - 260, 270, 520, 180, 16);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1.5;
    context.stroke();
    text('Paused', FIELD.width / 2, 340, 44, PALETTE.text, 'center', DISPLAY_FONT, '900');
    text('The sunset will wait for you.', FIELD.width / 2, 380, 18, PALETTE.muted, 'center', FONT, '');
    text('Press P to resume', FIELD.width / 2, 420, 18, PALETTE.amber, 'center', FONT, '700');
  }

  /** Paint one frame: the road, the cars, then the HUD or a panel for the screen. */
  function draw(state, screen, ui, dt) {
    hitZones = [];
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    const camera = CAMERAS[ui.camera ?? 0];
    drawSky(state, dt);
    const road = drawRoad(state, camera);
    drawSprites(state, camera, road);
    drawRivals(state, camera, road);
    drawParticles(state, camera, road);
    drawPlayerCar(state, camera);
    if (screen === SCREEN_TITLE) {
      drawMenu(state, ui);
      return;
    }
    drawHud(state, ui, camera);
    drawCountdown(state);
    if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawResults(state, ui.best);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, getHitZones: () => hitZones };
}
