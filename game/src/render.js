// Emberline GP — Sunset Circuit: every pixel. The whole circuit is drawn
// in one 1280x480 frame so the track, the cars, the lap counter, the speed
// and the finish line all read at a glance.
import { HEIGHT, LAPS, WIDTH } from './config.js';
import { SCREEN_FINISH, SCREEN_LIGHTS, SCREEN_RACE, SCREEN_TITLE } from './world.js';
import { makeRng, range } from './random.js';

const TAU = Math.PI * 2;

// Decorations are fixed for a seed: trees, the grandstand, tyre stacks.
// They are computed once per world, never from the gameplay RNG.
const decorCache = new WeakMap();
function decorations(world) {
  let d = decorCache.get(world);
  if (d) return d;
  const rng = makeRng((world.seed ^ 0x5eed) >>> 0);
  const track = world.track;
  const trees = [];
  let guard = 0;
  while (trees.length < 46 && guard < 3000) {
    guard += 1;
    const x = range(rng, 24, WIDTH - 24);
    const y = range(rng, 64, HEIGHT - 16);
    let ok = true;
    for (let i = 0; i < track.samples.length; i += 7) {
      const s = track.samples[i];
      const dx = s.x - x;
      const dy = s.y - y;
      if (dx * dx + dy * dy < 78 * 78) {
        ok = false;
        break;
      }
    }
    if (ok) trees.push({ x, y, r: 9 + rng() * 7, shade: rng() });
  }
  d = { trees };
  decorCache.set(world, d);
  return d;
}

function fmtTime(t) {
  if (!t || !Number.isFinite(t)) return '--:--.--';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

function strokeCentreline(ctx, track, width, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  const s = track.samples;
  ctx.moveTo(s[0].x, s[0].y);
  for (let i = 1; i < s.length; i += 1) ctx.lineTo(s[i].x, s[i].y);
  ctx.closePath();
  ctx.stroke();
}

function drawGrass(ctx, world) {
  ctx.fillStyle = '#2f7a37';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  // Mowing stripes: wide bands of alternating green, barely there.
  for (let y = 0, i = 0; y < HEIGHT; y += 60, i += 1) {
    ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(0, y, WIDTH, 60);
  }
  // A warm dusk wash from the top-left, so the frame is not flat green.
  const wash = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
  wash.addColorStop(0, 'rgba(255,170,80,0.10)');
  wash.addColorStop(0.5, 'rgba(255,170,80,0.0)');
  wash.addColorStop(1, 'rgba(20,30,90,0.10)');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
}

function drawDecorations(ctx, world) {
  const { trees } = decorations(world);
  // Trees first, so nothing planted later is hidden behind a crown.
  for (const t of trees) {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.arc(t.x + 2, t.y + 3, t.r, 0, TAU);
    ctx.fill();
    ctx.fillStyle = t.shade > 0.5 ? '#2c6b2f' : '#35853a';
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#4da34f';
    ctx.beginPath();
    ctx.arc(t.x - t.r * 0.25, t.y - t.r * 0.25, t.r * 0.55, 0, TAU);
    ctx.fill();
  }
  // Grandstand along the start straight, on the infield side.
  ctx.fillStyle = '#20242e';
  ctx.fillRect(400, 322, 240, 30);
  ctx.fillStyle = '#313748';
  ctx.fillRect(400, 322, 240, 8);
  const cols = ['#ff7a1a', '#ffd23f', '#19c2b8', '#e8e8e8', '#ff4d8d'];
  for (let i = 0; i < 60; i += 1) {
    ctx.fillStyle = cols[i % cols.length];
    ctx.fillRect(406 + (i % 20) * 11.5, 332 + Math.floor(i / 20) * 7, 5, 5);
  }
  ctx.fillStyle = '#e8e8e8';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('GRANDSTAND', 406, 318);
  // Tyre stacks guarding the outside of the hairpin.
  for (const [x, y] of [[1180, 232], [1196, 268], [1172, 300]]) {
    ctx.fillStyle = '#15181f';
    ctx.beginPath();
    ctx.arc(x, y, 12, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#e8e8e8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 7, 0, TAU);
    ctx.stroke();
  }
}

function drawKerbs(ctx, track) {
  const s = track.samples;
  ctx.lineWidth = 9;
  for (const run of track.kerbs) {
    for (let i = run.from; i <= run.to; i += 2) {
      const p = s[i % s.length];
      const nx = Math.cos(p.angle + Math.PI / 2);
      const ny = Math.sin(p.angle + Math.PI / 2);
      const side = p.curve > 0 ? 1 : -1;
      const ex = p.x + nx * side * track.halfWidth;
      const ey = p.y + ny * side * track.halfWidth;
      ctx.strokeStyle = (Math.floor(i / 2) % 2 === 0) ? '#e33' : '#f4f4f4';
      ctx.beginPath();
      ctx.moveTo(ex - nx * side * 5, ey - ny * side * 5);
      ctx.lineTo(ex + nx * side * 5, ey + ny * side * 5);
      ctx.stroke();
    }
  }
}

function drawStartLine(ctx, track) {
  const p = track.samples[0];
  const size = 11;
  const cols = 8;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle + Math.PI / 2);
  for (let r = 0; r < 2; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111' : '#fff';
      ctx.fillRect(-track.halfWidth + (c * track.halfWidth * 2) / cols, -size + r * size, (track.halfWidth * 2) / cols, size);
    }
  }
  ctx.restore();
}

function drawBoostPads(ctx, track, time) {
  for (const pad of track.pads) {
    const pulse = 0.65 + 0.35 * Math.sin(time * 5);
    // Keep the label reading left to right whichever way the road runs.
    const angle = Math.cos(pad.angle) < 0 ? pad.angle + Math.PI : pad.angle;
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(angle);
    ctx.fillStyle = `rgba(55,224,255,${0.28 * pulse})`;
    ctx.fillRect(-34, -26, 68, 52);
    ctx.strokeStyle = `rgba(55,224,255,${0.9 * pulse})`;
    ctx.lineWidth = 2;
    ctx.strokeRect(-34, -26, 68, 52);
    ctx.fillStyle = `rgba(255,255,255,${0.85 * pulse})`;
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('» BOOST »', 0, 0);
    ctx.restore();
  }
}

function drawSkids(ctx, world) {
  for (const m of world.skids) {
    ctx.strokeStyle = `rgba(15,15,15,${Math.min(0.5, m.life / 12)})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(m.x1, m.y1);
    ctx.lineTo(m.x2, m.y2);
    ctx.stroke();
  }
}

function drawCar(ctx, car, isPlayer, time) {
  const spec = car.spec;
  ctx.save();
  ctx.translate(car.x, car.y);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(2, 3, 15, 9, car.heading, 0, TAU);
  ctx.fill();
  ctx.rotate(car.heading);
  const variant = car.index % 3;
  if (variant === 0) {
    // Open-wheeler: exposed wheels, narrow body, wings fore and aft.
    ctx.fillStyle = '#14161c';
    for (const [wx, wy] of [[8, -9], [8, 9], [-8, -9], [-8, 9]]) {
      ctx.beginPath();
      ctx.arc(wx, wy, 4.5, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = spec.color;
    ctx.beginPath();
    ctx.roundRect(-12, -5, 24, 10, 4);
    ctx.fill();
    ctx.fillStyle = spec.dark;
    ctx.fillRect(-14, -8, 4, 16);
    ctx.fillRect(10, -8, 4, 16);
    ctx.fillStyle = '#14161c';
    ctx.beginPath();
    ctx.roundRect(-3, -3.5, 8, 7, 3);
    ctx.fill();
  } else if (variant === 1) {
    // GT: wide body, big rear wing, long nose.
    ctx.fillStyle = spec.color;
    ctx.beginPath();
    ctx.roundRect(-13, -7.5, 26, 15, 6);
    ctx.fill();
    ctx.fillStyle = spec.dark;
    ctx.fillRect(-15, -9, 4, 18);
    ctx.fillStyle = '#14161c';
    ctx.beginPath();
    ctx.roundRect(-2, -4.5, 9, 9, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.roundRect(6, -4.5, 6, 9, 2);
    ctx.fill();
  } else {
    // Stock: rounded body, small wing, sidepods.
    ctx.fillStyle = spec.color;
    ctx.beginPath();
    ctx.roundRect(-12, -7, 24, 14, 7);
    ctx.fill();
    ctx.fillStyle = spec.dark;
    ctx.fillRect(-13, -6, 3, 12);
    ctx.fillStyle = '#14161c';
    ctx.beginPath();
    ctx.roundRect(-1, -4, 8, 8, 3);
    ctx.fill();
    ctx.fillStyle = spec.color;
    ctx.fillRect(-6, -9, 10, 3);
    ctx.fillRect(-6, 6, 10, 3);
  }
  // Headlights.
  ctx.fillStyle = '#fff8c0';
  ctx.beginPath();
  ctx.arc(12, -4, 1.6, 0, TAU);
  ctx.arc(12, 4, 1.6, 0, TAU);
  ctx.fill();
  // Number on the roof.
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 8px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.index + 1), -1, 0);
  ctx.restore();
  if (isPlayer) {
    // The player's marker: a white chevron that bobs above the car.
    const bob = Math.sin(time * 4) * 2;
    ctx.save();
    ctx.translate(car.x, car.y - 22 + bob);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(-6, 0);
    ctx.lineTo(0, 6);
    ctx.lineTo(6, 0);
    ctx.lineTo(0, 3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawParticles(ctx, world) {
  for (const p of world.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife) * 0.8;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawSpeedLines(ctx, world) {
  const player = world.player;
  const speed = Math.abs(player.speed);
  if (speed < 300 || world.screen !== SCREEN_RACE) return;
  const n = Math.floor((speed - 300) / 22);
  const rng = makeRng((world.seed + Math.floor(world.raceTime * 60)) >>> 0);
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 2;
  for (let i = 0; i < n; i += 1) {
    const edge = Math.floor(rng() * 4);
    let x;
    let y;
    if (edge === 0) { x = rng() * WIDTH; y = 48; }
    else if (edge === 1) { x = rng() * WIDTH; y = HEIGHT - 4; }
    else if (edge === 2) { x = 4; y = 48 + rng() * (HEIGHT - 52); }
    else { x = WIDTH - 4; y = 48 + rng() * (HEIGHT - 52); }
    const a = player.heading + Math.PI;
    const len = 14 + rng() * 22;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
  }
}

function drawHud(ctx, world) {
  const player = world.player;
  ctx.fillStyle = 'rgba(8,12,20,0.85)';
  ctx.fillRect(0, 0, WIDTH, 46);
  ctx.fillStyle = '#ff7a1a';
  ctx.fillRect(0, 46, WIDTH, 2);
  ctx.textBaseline = 'alphabetic';
  // Left: lap and time.
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(`LAP ${Math.min(player.lap, LAPS)}/${LAPS}`, 16, 30);
  ctx.fillStyle = '#b8c0cc';
  ctx.font = '13px sans-serif';
  ctx.fillText(`TIME ${fmtTime(world.raceTime)}`, 118, 29);
  // Centre: the speed, big, with its bar.
  const kmh = Math.round(Math.abs(player.speed) * 0.58);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(String(kmh), 640, 33);
  ctx.fillStyle = '#b8c0cc';
  ctx.font = '12px sans-serif';
  ctx.fillText('km/h', 700, 30);
  ctx.fillStyle = '#222a38';
  ctx.fillRect(540, 38, 200, 4);
  ctx.fillStyle = kmh > 200 ? '#ff7a1a' : '#37e0ff';
  ctx.fillRect(540, 38, 200 * Math.min(1, kmh / 260), 4);
  // Right: position and best lap.
  ctx.textAlign = 'right';
  ctx.fillStyle = player.position === 1 ? '#ffd23f' : '#fff';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(`P${player.position}/6`, WIDTH - 16, 30);
  ctx.fillStyle = '#b8c0cc';
  ctx.font = '13px sans-serif';
  ctx.fillText(`BEST ${fmtTime(player.bestLap || world.best)}`, WIDTH - 96, 29);
  // Position tower: the field down the right edge, off the road.
  const order = [...world.cars].sort((a, b) => a.position - b.position);
  order.forEach((car, i) => {
    const y = 66 + i * 24;
    ctx.fillStyle = car === player ? 'rgba(255,255,255,0.92)' : 'rgba(8,12,20,0.72)';
    ctx.fillRect(WIDTH - 80, y, 72, 20);
    ctx.fillStyle = car.spec.color;
    ctx.fillRect(WIDTH - 80, y, 6, 20);
    ctx.fillStyle = car === player ? '#111' : '#fff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1} ${car.spec.name.slice(0, 4)}`, WIDTH - 70, y + 14);
  });
}

function drawBanner(ctx, world) {
  if (!world.banner) return;
  ctx.textAlign = 'center';
  ctx.font = 'bold 44px sans-serif';
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillText(world.banner.text, 642, 162);
  ctx.fillStyle = world.banner.text === 'GO!' ? '#37e0ff' : '#ffd23f';
  ctx.fillText(world.banner.text, 640, 160);
}

function drawLights(ctx, world) {
  ctx.fillStyle = 'rgba(6,8,14,0.55)';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText('GET READY', 640, 150);
  for (let i = 0; i < 3; i += 1) {
    const lit = i < world.lightsOn;
    ctx.fillStyle = '#1a1d24';
    ctx.beginPath();
    ctx.arc(580 + i * 60, 200, 26, 0, TAU);
    ctx.fill();
    ctx.fillStyle = lit ? '#ff2e2e' : '#3a1515';
    ctx.beginPath();
    ctx.arc(580 + i * 60, 200, 20, 0, TAU);
    ctx.fill();
    if (lit) {
      ctx.fillStyle = 'rgba(255,46,46,0.35)';
      ctx.beginPath();
      ctx.arc(580 + i * 60, 200, 28, 0, TAU);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#b8c0cc';
  ctx.font = '15px sans-serif';
  ctx.fillText('Hold the throttle — green means go', 640, 256);
}

function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(6,8,14,0.62)';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  // A dark card behind the text, so the words read over whatever is under them.
  ctx.fillStyle = 'rgba(6,8,14,0.55)';
  ctx.beginPath();
  ctx.roundRect(300, 100, 680, 300, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,122,26,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(300, 100, 680, 300, 16);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('SUNSET CIRCUIT  ·  5 LAPS  ·  6 CARS', 640, 138);
  ctx.fillStyle = '#ff7a1a';
  ctx.font = 'bold 74px sans-serif';
  ctx.fillText('EMBERLINE GP', 640, 216);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('Out-brake them into the hairpin. Mind the grass.', 640, 258);
  ctx.fillStyle = '#37e0ff';
  ctx.font = 'bold 19px sans-serif';
  const blink = Math.sin(world.titleTime * 3) > -0.2;
  if (blink) ctx.fillText('CLICK OR PRESS ENTER TO RACE', 640, 306);
  ctx.fillStyle = '#b8c0cc';
  ctx.font = '15px sans-serif';
  ctx.fillText('↑ / W accelerate    ↓ / S brake    ← → / A D steer    R restart    M mute', 640, 348);
  ctx.fillText('Boost pads on the straights. Skid marks stay where you left them.', 640, 374);
}

function drawFinish(ctx, world) {
  ctx.fillStyle = 'rgba(6,8,14,0.66)';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  const player = world.player;
  const order = [...world.cars].sort((a, b) => a.position - b.position);
  ctx.textAlign = 'center';
  ctx.fillStyle = player.position === 1 ? '#ffd23f' : '#fff';
  ctx.font = 'bold 40px sans-serif';
  ctx.fillText(player.position === 1 ? 'YOU WIN THE EMBERLINE GP' : `P${player.position} — RACE COMPLETE`, 640, 96);
  ctx.fillStyle = '#b8c0cc';
  ctx.font = '16px sans-serif';
  ctx.fillText(`Total ${fmtTime(player.finishTime)}   ·   Best lap ${fmtTime(player.bestLap)}`, 640, 126);
  const x0 = 430;
  order.forEach((car, i) => {
    const y = 158 + i * 34;
    ctx.fillStyle = car === player ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect(x0, y - 22, 420, 28);
    ctx.fillStyle = car.spec.color;
    ctx.fillRect(x0 + 8, y - 16, 16, 16);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}`, x0 + 34, y - 3);
    ctx.fillText(car.spec.name + (car === player ? '  (YOU)' : ''), x0 + 64, y - 3);
    ctx.textAlign = 'right';
    const gap = car.finished ? fmtTime(car.finishTime) : `+${Math.max(0, (world.player.progress - car.progress) / 300).toFixed(1)}s behind`;
    ctx.fillText(i === 0 ? fmtTime(car.finishTime) : gap, x0 + 408, y - 3);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#37e0ff';
  ctx.font = 'bold 18px sans-serif';
  const blink = Math.sin(world.titleTime * 3) > -0.2;
  if (blink) ctx.fillText('PRESS R TO RACE AGAIN', 640, 396);
}

/** Draw one frame of the world, whatever screen it is on. */
export function draw(ctx, world, time = 0) {
  world.titleTime = (world.titleTime ?? 0) + 1 / 60;
  drawGrass(ctx, world);
  drawDecorations(ctx, world);
  // Asphalt: a white edge, then the road, then a dashed centre line.
  strokeCentreline(ctx, world.track, world.track.halfWidth * 2 + 6, '#e8e8e8');
  strokeCentreline(ctx, world.track, world.track.halfWidth * 2, '#3a3f47');
  strokeCentreline(ctx, world.track, world.track.halfWidth * 2 - 10, '#424752');
  ctx.setLineDash([18, 22]);
  strokeCentreline(ctx, world.track, 3, 'rgba(232,232,232,0.45)');
  ctx.setLineDash([]);
  drawKerbs(ctx, world.track);
  drawStartLine(ctx, world.track);
  drawBoostPads(ctx, world.track, time);
  drawSkids(ctx, world);
  // The field, back to front by position so the leader reads first.
  const order = [...world.cars].sort((a, b) => b.position - a.position);
  for (const car of order) drawCar(ctx, car, car === world.player, time);
  drawParticles(ctx, world);
  drawSpeedLines(ctx, world);
  // A soft dusk vignette, so the frame is not flat at the edges.
  const vg = ctx.createRadialGradient(640, 240, 200, 640, 240, 760);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.20)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  if (world.screen === SCREEN_RACE || world.screen === SCREEN_LIGHTS || world.screen === SCREEN_FINISH) {
    drawHud(ctx, world);
  }
  drawBanner(ctx, world);
  if (world.screen === SCREEN_LIGHTS) drawLights(ctx, world);
  if (world.screen === SCREEN_TITLE) drawTitle(ctx, world);
  if (world.screen === SCREEN_FINISH) drawFinish(ctx, world);
}
