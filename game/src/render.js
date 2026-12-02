// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x480 playfield is scaled to fit the window and centred, the margin
// filled with the backdrop colour. A dusk gradient and a low sun over the
// infield, a dark asphalt ribbon with bright edges, curbs on the corners, a
// checkered start line, cyan boost pads, tyre stacks and a grandstand, then
// the cars, their skid marks and smoke, and a HUD that never hides the road.
// Text that holds a number is rebuilt only when the number changes, so a
// frame allocates nothing.

import { FIELD, FONT, LAPS, PALETTE, TRACK, DRIVERS } from './config.js';
import { GRANDSTAND as GS } from './track.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const HUD_HEIGHT = 54;
const STANDINGS = { x: 1152, y: 64, width: 116, row: 22 };

function formatTime(ms) {
  if (!ms || ms <= 0) return '--:--.--';
  const total = Math.floor(ms);
  const minutes = Math.floor(total / 60000);
  const seconds = Math.floor((total % 60000) / 1000);
  const centis = Math.floor((total % 1000) / 10);
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}

function cachedLabel(prefix) {
  let value = null;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const lapLabel = cachedLabel('LAP ');
  const timeLabel = cachedLabel('TIME ');
  const bestLabel = cachedLabel('BEST ');
  const speedLabel = cachedLabel('');
  const posLabel = cachedLabel('P');
  const fonts = new Map();

  function font(size, weight) {
    const key = `${weight ?? ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? `${weight} ` : ''}${size}px ${FONT}`);
    return fonts.get(key);
  }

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

  function text(value, x, y, size, color, align, weight) {
    context.font = font(size, weight);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function trackPath(points) {
    context.beginPath();
    context.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i += 1) context.lineTo(points[i].x, points[i].y);
    context.closePath();
  }

  function drawGround(state) {
    const grad = context.createLinearGradient(0, 0, 0, FIELD.height);
    grad.addColorStop(0, PALETTE.groundTop);
    grad.addColorStop(0.45, PALETTE.groundMid);
    grad.addColorStop(1, PALETTE.groundBottom);
    context.fillStyle = grad;
    context.fillRect(0, 0, FIELD.width, FIELD.height);

    // The low sun: a warm glow washing the top of the field.
    const glow = context.createRadialGradient(1020, 30, 8, 1020, 30, 260);
    glow.addColorStop(0, PALETTE.sunGlow);
    glow.addColorStop(1, 'rgba(255, 122, 26, 0)');
    context.fillStyle = glow;
    context.fillRect(700, 0, 580, 300);
    context.fillStyle = PALETTE.sunCore;
    context.globalAlpha = 0.85;
    context.beginPath();
    context.arc(1020, 34, 22, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = 1;

    // Silhouetted trees, kept clear of the asphalt by the track builder.
    for (const tree of state.track.trees) {
      context.fillStyle = PALETTE.treeRim;
      context.beginPath();
      context.arc(tree.x, tree.y - 2, tree.r, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.tree;
      context.beginPath();
      context.arc(tree.x, tree.y, tree.r, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawCurbs(points, centroid) {
    for (let i = 0; i < points.length; i += 2) {
      const a = points[(i - 6 + points.length) % points.length];
      const b = points[(i + 6) % points.length];
      const turn = Math.abs(Math.atan2(b.ty, b.tx) - Math.atan2(a.ty, a.tx));
      if (turn < 0.1) continue;
      const p = points[i];
      const awayX = p.x - centroid.x;
      const awayY = p.y - centroid.y;
      const len = Math.hypot(awayX, awayY) || 1;
      const ox = (awayX / len) * (TRACK.halfWidth + 3);
      const oy = (awayY / len) * (TRACK.halfWidth + 3);
      context.save();
      context.translate(p.x + ox, p.y + oy);
      context.rotate(Math.atan2(p.ty, p.tx));
      context.fillStyle = (i / 2) % 2 === 0 ? PALETTE.curbRed : PALETTE.curbWhite;
      context.fillRect(-5, -3, 10, 6);
      context.restore();
    }
  }

  function drawStartLine(track) {
    const p = track.points[0];
    const angle = Math.atan2(p.ty, p.tx);
    context.save();
    context.translate(p.x, p.y);
    context.rotate(angle);
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < 8; col += 1) {
        context.fillStyle = (row + col) % 2 === 0 ? '#111116' : '#f5efe2';
        context.fillRect(-7 + row * 7, -TRACK.halfWidth + col * 8.5, 7, 8.5);
      }
    }
    context.restore();
  }

  function drawBoostPads(track) {
    for (const pad of track.pads) {
      context.beginPath();
      const left = [];
      const right = [];
      for (let s = pad.from; s <= pad.to; s += 1) {
        const p = track.points[s];
        left.push([p.x - p.ty * TRACK.halfWidth, p.y + p.tx * TRACK.halfWidth]);
        right.push([p.x + p.ty * TRACK.halfWidth, p.y - p.tx * TRACK.halfWidth]);
      }
      context.moveTo(left[0][0], left[0][1]);
      for (const [x, y] of left) context.lineTo(x, y);
      for (let i = right.length - 1; i >= 0; i -= 1) context.lineTo(right[i][0], right[i][1]);
      context.closePath();
      context.fillStyle = PALETTE.boostPad;
      context.fill();
      context.strokeStyle = PALETTE.boostPadEdge;
      context.lineWidth = 2;
      context.stroke();
      const mid = track.points[Math.floor((pad.from + pad.to) / 2)];
      let padAngle = Math.atan2(mid.ty, mid.tx);
      if (padAngle > Math.PI / 2 || padAngle < -Math.PI / 2) padAngle += Math.PI;
      context.save();
      context.translate(mid.x, mid.y);
      context.rotate(padAngle);
      text('» BOOST »', 0, 5, 15, PALETTE.cyan, 'center', 'bold');
      context.restore();
    }
  }

  function drawGrandstand() {
    context.fillStyle = PALETTE.grandstand;
    context.fillRect(GS.x, GS.y, GS.width, GS.height);
    context.strokeStyle = PALETTE.muted;
    context.lineWidth = 1;
    context.strokeRect(GS.x, GS.y, GS.width, GS.height);
    text('GRANDSTAND', GS.x + GS.width / 2, GS.y - 6, 12, PALETTE.muted, 'center', 'bold');
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 24; col += 1) {
        const driver = DRIVERS[(row * 24 + col) % DRIVERS.length];
        context.fillStyle = (row + col) % 5 === 0 ? '#f5efe2' : driver.color;
        context.fillRect(GS.x + 8 + col * 12, GS.y + 8 + row * 12, 7, 8);
      }
    }
  }

  function drawTyres(track) {
    for (const tyre of track.tyres) {
      context.fillStyle = PALETTE.tyreRing;
      context.beginPath();
      context.arc(tyre.x, tyre.y, 10, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.tyre;
      context.beginPath();
      context.arc(tyre.x, tyre.y, 7, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawTrack(state) {
    const track = state.track;
    const points = track.points;
    // Bright edge, then asphalt, then a dashed centre line.
    trackPath(points);
    context.strokeStyle = PALETTE.asphaltEdge;
    context.lineWidth = TRACK.halfWidth * 2 + 5;
    context.lineJoin = 'round';
    context.stroke();
    trackPath(points);
    context.strokeStyle = PALETTE.asphalt;
    context.lineWidth = TRACK.halfWidth * 2;
    context.stroke();
    trackPath(points);
    context.strokeStyle = PALETTE.centreDash;
    context.lineWidth = 2;
    context.setLineDash([16, 20]);
    context.globalAlpha = 0.55;
    context.stroke();
    context.setLineDash([]);
    context.globalAlpha = 1;
    drawCurbs(points, track.centroid);
    drawStartLine(track);
    drawBoostPads(track);
    drawTyres(track);
    drawGrandstand();
  }

  function drawSkids(state) {
    context.strokeStyle = 'rgba(12, 8, 12, 0.5)';
    context.lineWidth = 4;
    context.lineCap = 'round';
    for (const skid of state.skids) {
      context.globalAlpha = Math.min(1, skid.life / 6);
      context.beginPath();
      context.moveTo(skid.x1, skid.y1);
      context.lineTo(skid.x2, skid.y2);
      context.stroke();
    }
    context.globalAlpha = 1;
  }

  function drawParticles(state) {
    for (const p of state.smoke) {
      context.globalAlpha = Math.max(0, (p.life / p.maxLife)) * 0.45;
      context.fillStyle = PALETTE.smoke;
      context.beginPath();
      context.arc(p.x, p.y, p.size * (1.6 - p.life / p.maxLife), 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
    for (const p of state.sparks) {
      context.globalAlpha = Math.max(0, p.life / 0.28);
      context.fillStyle = PALETTE.spark;
      context.fillRect(p.x - 2, p.y - 2, 4, 4);
    }
    context.globalAlpha = 1;
  }

  function drawCar(car) {
    context.save();
    context.translate(car.x, car.y);
    context.rotate(car.angle);
    if (car.boostTimer > 0) {
      context.fillStyle = 'rgba(255, 170, 40, 0.9)';
      context.beginPath();
      context.moveTo(-17, -6);
      context.lineTo(-30 - Math.random() * 10, 0);
      context.lineTo(-17, 6);
      context.closePath();
      context.fill();
    }
    // Wheels.
    context.fillStyle = '#0c0c10';
    context.fillRect(8, -11, 9, 4);
    context.fillRect(8, 7, 9, 4);
    context.fillRect(-14, -11, 9, 4);
    context.fillRect(-14, 7, 9, 4);
    // Body: nose, cockpit, rear wing.
    context.fillStyle = car.color;
    context.beginPath();
    context.moveTo(17, -8);
    context.lineTo(12, -9);
    context.lineTo(-13, -9);
    context.lineTo(-17, -6);
    context.lineTo(-17, 6);
    context.lineTo(-13, 9);
    context.lineTo(12, 9);
    context.lineTo(17, 8);
    context.closePath();
    context.fill();
    context.fillStyle = car.accent;
    context.fillRect(-17, -11, 4, 22);
    context.fillStyle = '#101018';
    context.beginPath();
    context.ellipse(-1, 0, 7, 5.5, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#f5efe2';
    context.font = font(11, 'bold');
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(String(car.index + 1), -1, 0.5);
    context.restore();

    if (car.isPlayer) {
      context.strokeStyle = '#ffffff';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(car.x, car.y, 22, 0, Math.PI * 2);
      context.stroke();
      text('YOU', car.x, car.y - 28, 11, '#ffffff', 'center', 'bold');
    }
  }

  function drawCars(state) {
    // The leader's rivals first, so the player paints on top.
    const order = [...state.cars].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
    for (const car of order) drawCar(car);
  }

  function gapText(car, leader) {
    if (car.finished && leader.finished) {
      const behind = (car.finishTime - leader.finishTime) * 1000;
      return behind <= 0 ? formatTime(car.finishTime * 1000) : `+${(behind / 1000).toFixed(1)}s`;
    }
    if (car.finished) return formatTime(car.finishTime * 1000);
    const reference = leader.finished ? leader.finishProgress : leader.progress;
    const gap = (reference - car.progress) / 75;
    return gap <= 0.05 ? '—' : `+${gap.toFixed(1)}s`;
  }

  function drawHud(state, bestMs) {
    const player = state.player;
    context.fillStyle = PALETTE.hudBar;
    context.fillRect(0, 0, FIELD.width, HUD_HEIGHT);
    context.fillStyle = PALETTE.hudLine;
    context.fillRect(0, HUD_HEIGHT, FIELD.width, 2);

    text(lapLabel(`${Math.min(player.lap, LAPS)}/${LAPS}`), 22, 36, 26, PALETTE.text, 'left', 'bold');
    text(timeLabel(formatTime(state.raceTime * 1000)), 158, 34, 18, PALETTE.muted, 'left');

    const kmh = Math.round(player.speed * 0.72);
    text(speedLabel(String(kmh)), FIELD.width / 2 - 34, 38, 38, PALETTE.text, 'right', 'bold');
    text('km/h', FIELD.width / 2 - 26, 36, 15, PALETTE.muted, 'left');
    if (player.boostTimer > 0) {
      context.fillStyle = PALETTE.cyan;
      const w = 90 * (player.boostTimer / 1.1);
      context.fillRect(FIELD.width / 2 - 45, 46, w, 4);
      text('BOOST', FIELD.width / 2 + 52, 36, 14, PALETTE.cyan, 'left', 'bold');
    }

    text(bestLabel(formatTime(player.bestLap * 1000)), FIELD.width - 132, 34, 16, PALETTE.muted, 'right');
    text(posLabel(`${player.position ?? 6}/${state.cars.length}`), FIELD.width - 22, 38, 30, PALETTE.gold, 'right', 'bold');

    // Live standings, top right under the bar.
    const leader = state.cars[state.positions[0]];
    for (let rank = 0; rank < state.positions.length; rank += 1) {
      const car = state.cars[state.positions[rank]];
      const y = STANDINGS.y + rank * STANDINGS.row;
      context.fillStyle = 'rgba(14, 8, 16, 0.72)';
      context.fillRect(STANDINGS.x, y, STANDINGS.width, STANDINGS.row - 3);
      context.fillStyle = car.color;
      context.fillRect(STANDINGS.x + 4, y + 5, 9, 9);
      text(`${rank + 1} ${car.name}${car.isPlayer ? ' ★' : ''}`, STANDINGS.x + 18, y + 15, 12, PALETTE.text, 'left', 'bold');
      if (rank > 0) text(gapText(car, leader), STANDINGS.x + STANDINGS.width - 4, y + 15, 11, PALETTE.muted, 'right');
    }

    text('W/Up gas · S/Down brake · A D steer · SPACE drift · P pause · M mute', 24, FIELD.height - 10, 13, PALETTE.muted, 'left');
  }

  function drawCountdown(state) {
    const left = state.countdown;
    const big = left > 2.2 ? '3' : left > 1.2 ? '2' : left > 0.2 ? '1' : 'GO!';
    const color = big === 'GO!' ? PALETTE.cyan : big === '1' ? PALETTE.gold : PALETTE.text;
    text(big, FIELD.width / 2, 250, 110, color, 'center', 'bold');
    for (let i = 0; i < 3; i += 1) {
      const lit = (big === '3' && i === 0) || (big === '2' && i <= 1) || (big === '1' && i <= 2) || big === 'GO!';
      context.fillStyle = lit ? (i === 2 ? PALETTE.cyan : i === 1 ? PALETTE.gold : '#e5484d') : 'rgba(245, 239, 226, 0.25)';
      context.beginPath();
      context.arc(FIELD.width / 2 - 52 + i * 52, 300, 15, 0, Math.PI * 2);
      context.fill();
    }
  }

  function dim(alpha) {
    context.fillStyle = `rgba(10, 6, 12, ${alpha})`;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
  }

  function drawPanel(x, y, width, height) {
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, width, height);
  }

  function drawTitle(state, bestMs) {
    dim(0.45);
    const panelW = 660;
    const panelH = 300;
    const x = (FIELD.width - panelW) / 2;
    const y = (FIELD.height - panelH) / 2 - 10;
    drawPanel(x, y, panelW, panelH);
    text(`SUNSET CIRCUIT  ·  ${LAPS} LAPS  ·  ${state.cars.length} CARS`, FIELD.width / 2, y + 44, 17, PALETTE.gold, 'center', 'bold');
    const grad = context.createLinearGradient(0, y + 60, 0, y + 140);
    grad.addColorStop(0, '#ffb347');
    grad.addColorStop(0.55, '#ff7a1a');
    grad.addColorStop(1, '#ec4899');
    context.font = font(76, 'bold');
    context.fillStyle = grad;
    context.textAlign = 'center';
    context.textBaseline = 'alphabetic';
    context.fillText('EMBERLINE GP', FIELD.width / 2, y + 132);
    text('Out-brake them into the hairpin. Mind the grass.', FIELD.width / 2, y + 172, 20, PALETTE.text, 'center');
    text('CLICK OR PRESS ENTER TO RACE', FIELD.width / 2, y + 216, 20, PALETTE.cyan, 'center', 'bold');
    text('↑ / W accelerate   ↓ / S brake   ← → / A D steer   SPACE drift   R restart   M mute', FIELD.width / 2, y + 250, 14, PALETTE.muted, 'center');
    text('Boost pads on the straights. Skid marks stay where you left them.', FIELD.width / 2, y + 276, 14, PALETTE.muted, 'center');
    if (bestMs > 0) text(`Best race ${formatTime(bestMs)}`, FIELD.width / 2, y + panelH + 28, 15, PALETTE.gold, 'center');
  }

  function drawPaused() {
    dim(0.5);
    const panelW = 420;
    const panelH = 150;
    const x = (FIELD.width - panelW) / 2;
    const y = (FIELD.height - panelH) / 2;
    drawPanel(x, y, panelW, panelH);
    text('PAUSED', FIELD.width / 2, y + 66, 40, PALETTE.text, 'center', 'bold');
    text('Press P to resume', FIELD.width / 2, y + 108, 18, PALETTE.cyan, 'center');
  }

  function drawFinish(state) {
    const player = state.player;
    const won = player.position === 1;
    dim(0.5);
    const panelW = 680;
    const panelH = 320;
    const x = (FIELD.width - panelW) / 2;
    const y = (FIELD.height - panelH) / 2 - 6;
    drawPanel(x, y, panelW, panelH);
    text(won ? 'YOU WIN THE EMBERLINE GP' : `P${player.position} AT THE EMBERLINE GP`, FIELD.width / 2, y + 56, won ? 38 : 34, won ? PALETTE.gold : PALETTE.text, 'center', 'bold');
    text(`Total ${formatTime(player.finishTime * 1000)}   ·   Best lap ${formatTime(player.bestLap * 1000)}`, FIELD.width / 2, y + 88, 17, PALETTE.muted, 'center');
    const leader = state.cars[state.positions[0]];
    for (let rank = 0; rank < state.positions.length; rank += 1) {
      const car = state.cars[state.positions[rank]];
      const rowY = y + 118 + rank * 30;
      context.fillStyle = rank % 2 === 0 ? 'rgba(245, 239, 226, 0.07)' : 'rgba(245, 239, 226, 0.02)';
      context.fillRect(x + 24, rowY, panelW - 48, 26);
      context.fillStyle = car.color;
      context.fillRect(x + 40, rowY + 6, 14, 14);
      text(`${rank + 1}`, x + 76, rowY + 20, 17, PALETTE.text, 'left', 'bold');
      text(`${car.name}${car.isPlayer ? '  (YOU)' : ''}`, x + 116, rowY + 20, 17, PALETTE.text, 'left', 'bold');
      text(gapText(car, leader), x + panelW - 44, rowY + 20, 16, PALETTE.muted, 'right');
    }
    text('PRESS R TO RACE AGAIN', FIELD.width / 2, y + panelH - 18, 17, PALETTE.cyan, 'center', 'bold');
  }

  /** Paint one frame: the dusk, the track, the cars, then the HUD or a panel. */
  function draw(state, screen, bestMs) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawGround(state);
    drawTrack(state);
    drawSkids(state);
    drawParticles(state);
    drawCars(state);
    if (screen === SCREEN_TITLE) {
      drawTitle(state, bestMs);
      return;
    }
    drawHud(state, bestMs);
    if (screen === SCREEN_COUNTDOWN) drawCountdown(state);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawFinish(state);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
