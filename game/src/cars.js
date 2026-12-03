// The rear-view race car, drawn once here and used for the player and every rival (same
// function, different colour and number). Proportions are the point: about 2x wider than
// tall, so the car reads as a car at any size and never as a giant block or a plain box.
// Everything is Canvas 2D, no assets: glossy paint, rear window, a spoiler that sits on two
// visible struts (never a floating bar), full-width taillight bar with glow, diffuser, twin
// exhausts, mirrors, wheels with rims, number roundel and centre stripe.

function hexToRgb(hex) {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function shade(hex, factor) {
  const [r, g, b] = hexToRgb(hex);
  const f = (v) => Math.max(0, Math.min(255, Math.round(v * factor)));
  return `rgb(${f(r)}, ${f(g)}, ${f(b)})`;
}

function rgba(hex, alpha) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/**
 * Draw the car with its shadow's bottom at (cx, bottomY) and width `w` pixels. The drawing
 * spans local y -2.4 (wing tip) to ~47 (body bottom), so the origin sits 0.47*w above the
 * bottom: the whole car lands above bottomY and nothing is cut off by the frame edge.
 * `opts`: tilt (radians, leans into a drift), brake (taillights flare), alpha.
 */
export function drawCar(ctx, cx, bottomY, w, color, number, opts = {}) {
  const tilt = opts.tilt ?? 0;
  const brake = opts.brake ?? false;
  const alpha = opts.alpha ?? 1;
  ctx.save();
  // cx is the car's centre: the drawing spans local x 0..100, so shift left by half.
  ctx.translate(cx - w / 2, bottomY - w * 0.47);
  if (tilt !== 0) ctx.rotate(tilt);
  ctx.scale(w / 100, w / 100);
  ctx.globalAlpha = alpha;

  // Soft shadow under the car.
  ctx.fillStyle = 'rgba(5, 2, 12, 0.42)';
  ctx.beginPath();
  ctx.ellipse(50, 46.5, 50, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Wheels: dark tyres with a rim ring, peeking out at both sides.
  for (const wx of [8, 92]) {
    ctx.fillStyle = '#0b0b12';
    roundRect(ctx, wx - 5.5, 29, 11, 17, 2.5);
    ctx.fill();
    ctx.fillStyle = '#3a3f4d';
    ctx.beginPath();
    ctx.arc(wx, 37.5, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c8ccd8';
    ctx.beginPath();
    ctx.arc(wx, 37.5, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Centre stripe, laid down before the lights and roundel cross it.
  ctx.fillStyle = rgba('#ffffff', 0.92);
  ctx.fillRect(47.2, 8, 5.6, 36);

  // Main body: a wide rear deck, glossy gradient, lighter at the top edge.
  const bodyGrad = ctx.createLinearGradient(0, 14, 0, 45);
  bodyGrad.addColorStop(0, shade(color, 1.28));
  bodyGrad.addColorStop(0.45, color);
  bodyGrad.addColorStop(1, shade(color, 0.55));
  ctx.beginPath();
  ctx.moveTo(11, 17);
  ctx.lineTo(89, 17);
  ctx.lineTo(96, 30);
  ctx.lineTo(96, 41);
  ctx.quadraticCurveTo(96, 45, 91, 45);
  ctx.lineTo(9, 45);
  ctx.quadraticCurveTo(4, 45, 4, 41);
  ctx.lineTo(4, 30);
  ctx.closePath();
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  // Gloss highlight sweeping across the deck.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.beginPath();
  ctx.moveTo(12, 18);
  ctx.lineTo(88, 18);
  ctx.lineTo(84, 24);
  ctx.lineTo(16, 24);
  ctx.closePath();
  ctx.fill();

  // Rear window: dark glass with a pale sky reflection.
  const glassGrad = ctx.createLinearGradient(0, 8, 0, 20);
  glassGrad.addColorStop(0, '#1c2340');
  glassGrad.addColorStop(1, '#0a0d1d');
  ctx.beginPath();
  ctx.moveTo(27, 8);
  ctx.lineTo(73, 8);
  ctx.lineTo(78, 19);
  ctx.lineTo(22, 19);
  ctx.closePath();
  ctx.fillStyle = glassGrad;
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 233, 163, 0.28)';
  ctx.beginPath();
  ctx.moveTo(30, 9);
  ctx.lineTo(44, 9);
  ctx.lineTo(36, 18);
  ctx.lineTo(26, 18);
  ctx.closePath();
  ctx.fill();

  // Roof edge above the window.
  ctx.fillStyle = shade(color, 1.12);
  roundRect(ctx, 31, 4.5, 38, 4, 2);
  ctx.fill();

  // Mirrors: a stalk and a pod at each side of the window.
  for (const side of [-1, 1]) {
    const mx = side < 0 ? 2.5 : 97.5;
    ctx.fillStyle = shade(color, 0.7);
    ctx.fillRect(side < 0 ? 9 : 88, 13.5, 3.5, 1.6);
    ctx.fillStyle = shade(color, 0.9);
    roundRect(ctx, mx - 3.4, 11.5, 6.8, 4.6, 2);
    ctx.fill();
    ctx.fillStyle = '#dfe6f2';
    ctx.fillRect(mx - 2.2, 12.6, 4.4, 1.2);
  }

  // Spoiler struts FIRST (they sit behind the wing, in front of the window top), then the
  // wing itself: two dark uprights that visibly bolt the wing to the decklid.
  ctx.fillStyle = '#14101f';
  ctx.fillRect(22.5, 2.5, 3.6, 12);
  ctx.fillRect(73.9, 2.5, 3.6, 12);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.fillRect(22.5, 2.5, 1.2, 12);
  ctx.fillRect(73.9, 2.5, 1.2, 12);
  // Wing: a dark blade with a coloured top edge and pale endplates.
  const wingGrad = ctx.createLinearGradient(0, -1, 0, 5);
  wingGrad.addColorStop(0, shade(color, 1.15));
  wingGrad.addColorStop(1, '#171226');
  ctx.fillStyle = wingGrad;
  roundRect(ctx, 1.5, -1, 97, 5.5, 2.2);
  ctx.fill();
  for (const ex of [0.4, 96.4]) {
    ctx.fillStyle = '#f5efdf';
    roundRect(ctx, ex, -2.4, 3.2, 9.4, 1.4);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.fillRect(ex + 0.9, -1.4, 1.4, 7.4);
  }

  // Taillight bar: full width, red, glowing (brighter under braking).
  ctx.save();
  ctx.shadowColor = brake ? '#ff2e3d' : '#ff4757';
  ctx.shadowBlur = brake ? 7 : 3.5;
  const lightGrad = ctx.createLinearGradient(0, 0, 100, 0);
  lightGrad.addColorStop(0, '#ff5a3d');
  lightGrad.addColorStop(0.5, brake ? '#ff2233' : '#ff2e4d');
  lightGrad.addColorStop(1, '#ff5a3d');
  ctx.fillStyle = lightGrad;
  roundRect(ctx, 9, 22.5, 82, 4.6, 2.3);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.fillRect(12, 23.6, 76, 1);
  // Small round lamps under the bar.
  for (const lx of [16, 84]) {
    ctx.fillStyle = '#ffe9a3';
    ctx.beginPath();
    ctx.arc(lx, 30.5, 1.7, 0, Math.PI * 2);
    ctx.fill();
  }

  // Number roundel on the decklid.
  ctx.fillStyle = '#f5efdf';
  ctx.beginPath();
  ctx.arc(50, 34.5, 6.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(10, 6, 20, 0.55)';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.fillStyle = '#14101f';
  ctx.font = 'bold 8px "Arial Black", Impact, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(number), 50, 34.8);

  // Diffuser: dark vented panel with vertical slats.
  ctx.fillStyle = '#0d0a18';
  roundRect(ctx, 33, 39.5, 34, 5.4, 1.6);
  ctx.fill();
  ctx.fillStyle = 'rgba(245, 239, 223, 0.35)';
  for (let i = 0; i < 5; i += 1) ctx.fillRect(36.5 + i * 6.4, 40.4, 1.4, 3.6);

  // Twin exhausts flanking the diffuser.
  for (const ex of [26.5, 73.5]) {
    ctx.fillStyle = '#c8ccd8';
    ctx.beginPath();
    ctx.arc(ex, 42, 2.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0a0a10';
    ctx.beginPath();
    ctx.arc(ex, 42, 1.7, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}
