// The cars. Every car is drawn fresh on the canvas: a detailed rear view
// with a big rear wing, a full-width tail-light bar and a number roundel.
// The player car takes the chosen livery; rivals wear their own colours.

function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

// Draw one car, rear view, centred at (cx, baseY). w is the body width.
// tilt: -1..1 lean into a drift. glow: tail-light glow strength 0..1.
export function drawCar(ctx, cx, baseY, w, livery, opts = {}) {
  const tilt = opts.tilt || 0;
  const glow = opts.glow ?? 0.6;
  const h = w * 0.46;
  ctx.save();
  ctx.translate(cx, baseY);
  ctx.rotate(tilt * 0.05);

  // Ground shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(0, 2, w * 0.56, h * 0.1, 0, 0, Math.PI * 2);
  ctx.fill();

  // Wheels, peeking out at the sides.
  ctx.fillStyle = '#101018';
  rr(ctx, -w * 0.52, -h * 0.42, w * 0.09, h * 0.5, w * 0.03);
  ctx.fill();
  rr(ctx, w * 0.43, -h * 0.42, w * 0.09, h * 0.5, w * 0.03);
  ctx.fill();
  ctx.fillStyle = '#2c2c38';
  rr(ctx, -w * 0.52, -h * 0.4, w * 0.09, h * 0.14, w * 0.02);
  ctx.fill();
  rr(ctx, w * 0.43, -h * 0.4, w * 0.09, h * 0.14, w * 0.02);
  ctx.fill();

  // Rear wing struts.
  ctx.fillStyle = '#14141c';
  ctx.fillRect(-w * 0.3, -h * 0.98, w * 0.035, h * 0.42);
  ctx.fillRect(w * 0.265, -h * 0.98, w * 0.035, h * 0.42);
  // Rear wing.
  const wingGrad = ctx.createLinearGradient(0, -h * 1.05, 0, -h * 0.82);
  wingGrad.addColorStop(0, '#23232e');
  wingGrad.addColorStop(1, '#0c0c12');
  ctx.fillStyle = wingGrad;
  rr(ctx, -w * 0.56, -h * 1.06, w * 1.12, h * 0.2, h * 0.06);
  ctx.fill();
  // Wing endplates in the livery colour.
  ctx.fillStyle = livery.body;
  rr(ctx, -w * 0.58, -h * 1.12, w * 0.05, h * 0.34, w * 0.015);
  ctx.fill();
  rr(ctx, w * 0.53, -h * 1.12, w * 0.05, h * 0.34, w * 0.015);
  ctx.fill();

  // Rear window: dark glass with a warm reflection.
  ctx.fillStyle = '#1a1626';
  ctx.beginPath();
  ctx.moveTo(-w * 0.3, -h * 0.62);
  ctx.lineTo(w * 0.3, -h * 0.62);
  ctx.lineTo(w * 0.38, -h * 0.28);
  ctx.lineTo(-w * 0.38, -h * 0.28);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 150, 80, 0.35)';
  ctx.beginPath();
  ctx.moveTo(-w * 0.3, -h * 0.62);
  ctx.lineTo(-w * 0.05, -h * 0.62);
  ctx.lineTo(-w * 0.12, -h * 0.28);
  ctx.lineTo(-w * 0.38, -h * 0.28);
  ctx.closePath();
  ctx.fill();

  // Body: livery gradient with a light top edge.
  const bodyGrad = ctx.createLinearGradient(0, -h * 0.62, 0, h * 0.12);
  bodyGrad.addColorStop(0, livery.light);
  bodyGrad.addColorStop(0.35, livery.body);
  bodyGrad.addColorStop(1, livery.dark);
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(-w * 0.48, -h * 0.3);
  ctx.quadraticCurveTo(-w * 0.5, -h * 0.05, -w * 0.46, h * 0.08);
  ctx.lineTo(w * 0.46, h * 0.08);
  ctx.quadraticCurveTo(w * 0.5, -h * 0.05, w * 0.48, -h * 0.3);
  ctx.lineTo(w * 0.38, -h * 0.32);
  ctx.lineTo(-w * 0.38, -h * 0.32);
  ctx.closePath();
  ctx.fill();

  // Centre stripe over the deck.
  ctx.fillStyle = livery.stripe;
  ctx.fillRect(-w * 0.045, -h * 0.62, w * 0.09, h * 0.72);

  // Full-width tail-light bar, glowing.
  ctx.save();
  ctx.shadowColor = '#ff2e63';
  ctx.shadowBlur = w * 0.08 * glow + 4;
  const tlGrad = ctx.createLinearGradient(-w * 0.44, 0, w * 0.44, 0);
  tlGrad.addColorStop(0, '#ff2e63');
  tlGrad.addColorStop(0.5, '#ff7a9e');
  tlGrad.addColorStop(1, '#ff2e63');
  ctx.fillStyle = tlGrad;
  rr(ctx, -w * 0.44, -h * 0.22, w * 0.88, h * 0.09, h * 0.04);
  ctx.fill();
  ctx.restore();

  // Number roundel.
  ctx.fillStyle = '#f6f2ea';
  ctx.beginPath();
  ctx.arc(0, -h * 0.02, w * 0.075, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#14141c';
  ctx.font = `900 ${Math.round(w * 0.1)}px Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(opts.num ?? 7), 0, -h * 0.015);

  // Exhausts.
  ctx.fillStyle = '#0c0c12';
  ctx.beginPath();
  ctx.arc(-w * 0.3, -h * 0.02, w * 0.028, 0, Math.PI * 2);
  ctx.arc(w * 0.3, -h * 0.02, w * 0.028, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5a5a6a';
  ctx.beginPath();
  ctx.arc(-w * 0.3, -h * 0.02, w * 0.014, 0, Math.PI * 2);
  ctx.arc(w * 0.3, -h * 0.02, w * 0.014, 0, Math.PI * 2);
  ctx.fill();

  // Rear diffuser.
  ctx.fillStyle = '#0c0c12';
  rr(ctx, -w * 0.34, h * 0.02, w * 0.68, h * 0.1, h * 0.03);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  for (let i = -2; i <= 2; i++) {
    ctx.fillRect(i * w * 0.11 - w * 0.008, h * 0.02, w * 0.016, h * 0.1);
  }
  ctx.restore();
}

// Small livery chip for the title screen: a top-down mini car.
export function drawLiveryChip(ctx, cx, cy, w, h, livery) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = livery.body;
  rr(ctx, -w * 0.32, -h * 0.3, w * 0.64, h * 0.6, h * 0.28);
  ctx.fill();
  ctx.fillStyle = livery.dark;
  rr(ctx, -w * 0.2, -h * 0.18, w * 0.4, h * 0.36, h * 0.16);
  ctx.fill();
  ctx.fillStyle = livery.stripe;
  ctx.fillRect(-w * 0.04, -h * 0.3, w * 0.08, h * 0.6);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-w * 0.3, -h * 0.22, w * 0.06, h * 0.1);
  ctx.fillRect(w * 0.24, -h * 0.22, w * 0.06, h * 0.1);
  ctx.restore();
}
