// Emberfall Vale — rendering: the camera, the vale, its creatures and the night.
// Draws the whole scene on one canvas, then the dark with holes cut for firelight.

import { WORLD_W, WORLD_H, NIGHT_DARKNESS, clamp, lerp } from './config.js';
import { daylight, skyColor, isNight } from './world.js';
import { lightsOf } from './crafting.js';

export function createCamera() {
  return { x: WORLD_W / 2, y: WORLD_H / 2 };
}

let maskCanvas = null;
let maskW = 0;
let maskH = 0;

/** One reusable offscreen canvas for the night-darkness layer. */
function darknessMask(w, h) {
  if (!maskCanvas || maskW !== w || maskH !== h) {
    maskCanvas = document.createElement('canvas');
    maskCanvas.width = w;
    maskCanvas.height = h;
    maskW = w; maskH = h;
  }
  return maskCanvas;
}

export function updateCamera(camera, player, viewW, viewH, dt) {
  const tx = clamp(player.x, viewW / 2 - 60, WORLD_W - viewW / 2 + 60);
  const ty = clamp(player.y, viewH / 2 - 60, WORLD_H - viewH / 2 + 60);
  const k = 1 - Math.pow(0.001, dt);
  camera.x += (tx - camera.x) * k;
  camera.y += (ty - camera.y) * k;
}

function groundColor(t, rain) {
  // The vale's grass shifts with the hour: gold at dusk, blue-grey at night.
  if (t < 0.06) return rain > 0.3 ? '#4a5240' : '#5d6b45';
  if (t < 0.5) return rain > 0.3 ? '#4e5f43' : '#6d8a52';
  if (t < 0.62) return '#7a6a45';
  return '#2c3a2e';
}

export function drawScene(ctx, state, viewW, viewH) {
  const { world, player, creatures, structures, camera, time } = state;
  const light = daylight(world);
  const sky = skyColor(world);
  ctx.fillStyle = `rgb(${sky[0] | 0},${sky[1] | 0},${sky[2] | 0})`;
  ctx.fillRect(0, 0, viewW, viewH);

  const ox = camera.x - viewW / 2;
  const oy = camera.y - viewH / 2;
  ctx.save();
  ctx.translate(-ox, -oy);

  // Ground.
  ctx.fillStyle = groundColor(world.time, world.rain);
  ctx.fillRect(ox - 40, oy - 40, viewW + 80, viewH + 80);
  drawGroundDetail(ctx, world, ox, oy, viewW, viewH, light);

  // Ponds.
  for (const p of world.ponds) {
    ctx.fillStyle = isNight(world) ? '#16283e' : '#3f7d9e';
    ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r, p.r * 0.72, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r * 0.8, p.r * 0.55, 0.3, 0.4, 2.2); ctx.stroke();
  }

  // Flowers and grass tufts.
  for (const f of world.flowers) {
    if (!onScreen(f.x, f.y, ox, oy, viewW, viewH)) continue;
    ctx.fillStyle = f.color;
    ctx.beginPath(); ctx.arc(f.x, f.y - 4, 3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#3d5a34'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x, f.y - 4); ctx.stroke();
  }

  // Resources, sorted so nearer things draw over farther ones.
  const drawables = [];
  for (const r of world.resources) {
    if (r.amount > 0) drawables.push({ y: r.y, fn: () => drawResource(ctx, r, light) });
  }
  for (const d of creatures.deer) drawables.push({ y: d.y, fn: () => drawDeer(ctx, d, time) });
  for (const s of structures) drawables.push({ y: s.y, fn: () => drawStructure(ctx, s, time, light) });
  for (const w of creatures.wolves) drawables.push({ y: w.y, fn: () => drawWolf(ctx, w, time) });
  drawables.push({ y: player.y, fn: () => drawPlayer(ctx, player, time) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.fn();

  // Gathering progress ring over the resource being worked.
  if (player.gatherTarget) {
    const r = player.gatherTarget;
    ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(r.x, r.y - 34, 16, -Math.PI / 2, -Math.PI / 2 + player.gatherProgress * Math.PI * 2);
    ctx.stroke();
  }

  // Spear swing arc.
  if (player.swingTimer > 0) {
    const a = player.swingAngle;
    const p = 1 - player.swingTimer / 0.32;
    ctx.strokeStyle = `rgba(255,240,200,${0.9 - p * 0.7})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(player.x, player.y, 52, a - 0.9 + p * 1.2, a + 0.5 + p * 1.2);
    ctx.stroke();
  }

  ctx.restore();

  // Night darkness, with warm holes where fire burns. The dark lives on its
  // own offscreen canvas: punching the holes there (destination-out) must
  // never erase the scene underneath, only the dark itself.
  const dark = (1 - light) * NIGHT_DARKNESS;
  if (dark > 0.02) {
    const mask = darknessMask(viewW, viewH);
    const mctx = mask.getContext('2d');
    mctx.clearRect(0, 0, viewW, viewH);
    mctx.globalCompositeOperation = 'source-over';
    mctx.fillStyle = `rgba(8,10,28,${dark.toFixed(3)})`;
    mctx.fillRect(0, 0, viewW, viewH);
    mctx.globalCompositeOperation = 'destination-out';
    for (const l of lightsOf(player, structures)) {
      const flick = 1 + Math.sin(time * 9 + l.x) * l.flicker + Math.sin(time * 23 + l.y) * l.flicker * 0.6;
      const r = l.r * flick;
      const g = mctx.createRadialGradient(l.x - ox, l.y - oy, 10, l.x - ox, l.y - oy, r);
      g.addColorStop(0, 'rgba(0,0,0,0.96)');
      g.addColorStop(0.55, 'rgba(0,0,0,0.75)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      mctx.fillStyle = g;
      mctx.beginPath(); mctx.arc(l.x - ox, l.y - oy, r, 0, Math.PI * 2); mctx.fill();
    }
    mctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(mask, 0, 0);
    // Warm glow tint inside the lit circles.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const l of lightsOf(player, structures)) {
      const g = ctx.createRadialGradient(l.x - ox, l.y - oy, 8, l.x - ox, l.y - oy, l.r * 0.9);
      g.addColorStop(0, 'rgba(255,166,66,0.20)');
      g.addColorStop(1, 'rgba(255,166,66,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(l.x - ox, l.y - oy, l.r * 0.9, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  drawWeather(ctx, world, viewW, viewH, time);
  drawVignette(ctx, viewW, viewH, light);
}

function onScreen(x, y, ox, oy, w, h) {
  return x > ox - 60 && x < ox + w + 60 && y > oy - 60 && y < oy + h + 60;
}

function drawGroundDetail(ctx, world, ox, oy, w, h, light) {
  ctx.fillStyle = 'rgba(0,0,0,0.08)';
  for (const t of world.tufts) {
    if (!onScreen(t.x, t.y, ox, oy, w, h)) continue;
    const sway = Math.sin(world.time * 40 + t.s) * 2;
    ctx.strokeStyle = 'rgba(46,74,40,0.7)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(t.x, t.y); ctx.lineTo(t.x + sway, t.y - 9);
    ctx.moveTo(t.x + 4, t.y); ctx.lineTo(t.x + 4 + sway, t.y - 7);
    ctx.stroke();
  }
  // World edge: the vale is ringed by dark pines.
  ctx.strokeStyle = '#22351f';
  ctx.lineWidth = 26;
  ctx.strokeRect(20, 20, WORLD_W - 40, WORLD_H - 40);
}

function drawResource(ctx, r, light) {
  const sway = Math.sin(r.seed + performance.now() / 1400) * 0.03;
  ctx.save();
  ctx.translate(r.x, r.y);
  if (r.kind === 'tree') {
    ctx.fillStyle = '#5a3d24';
    ctx.fillRect(-5, -14, 10, 26);
    const green = light > 0.5 ? '#2f6b34' : '#22492a';
    ctx.fillStyle = green;
    ctx.beginPath();
    ctx.moveTo(0, -62); ctx.lineTo(-24, -18); ctx.lineTo(24, -18); ctx.closePath(); ctx.fill();
    ctx.fillStyle = light > 0.5 ? '#3a7d40' : '#2a5532';
    ctx.beginPath();
    ctx.moveTo(0, -48); ctx.lineTo(-19, -10); ctx.lineTo(19, -10); ctx.closePath(); ctx.fill();
    if (r.amount < r.max) {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(`${r.amount}/${r.max}`, 0, -70);
    }
  } else if (r.kind === 'rock') {
    ctx.fillStyle = '#8a8f96';
    ctx.beginPath();
    ctx.moveTo(-18, 8); ctx.lineTo(-12, -12); ctx.lineTo(6, -16); ctx.lineTo(18, 2); ctx.lineTo(12, 10); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#a9adb3';
    ctx.beginPath(); ctx.moveTo(-12, -12); ctx.lineTo(6, -16); ctx.lineTo(10, -6); ctx.lineTo(-6, -2); ctx.closePath(); ctx.fill();
  } else if (r.kind === 'bush') {
    ctx.fillStyle = '#2c5a2e';
    ctx.beginPath(); ctx.arc(-8, -6, 12, 0, Math.PI * 2); ctx.arc(8, -8, 13, 0, Math.PI * 2); ctx.arc(0, -14, 11, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < r.amount; i++) {
      const a = (i / 4) * Math.PI * 2 + r.seed;
      ctx.fillStyle = '#d94f5c';
      ctx.beginPath(); ctx.arc(Math.cos(a) * 10, -10 + Math.sin(a) * 7, 3.4, 0, Math.PI * 2); ctx.fill();
    }
  } else {
    ctx.strokeStyle = '#c9a86a';
    ctx.lineWidth = 2;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 6, 0);
      ctx.quadraticCurveTo(i * 6 + sway * 20, -12, i * 6 + sway * 30, -18 - Math.abs(i) * -2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawPlayer(ctx, p, time) {
  const bob = p.moving ? Math.sin(p.steps) * 2 : 0;
  const blink = p.hurtTimer > 0 && Math.floor(time * 14) % 2 === 0;
  ctx.save();
  ctx.translate(p.x, p.y + bob * 0.3);
  if (blink) ctx.globalAlpha = 0.45;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(0, 12, 13, 5, 0, 0, Math.PI * 2); ctx.fill();
  // Cloak and hood: Wren wears ember-orange.
  ctx.fillStyle = '#c96a2e';
  ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(-12, 12); ctx.lineTo(12, 12); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e07f35';
  ctx.beginPath(); ctx.arc(0, -16, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2b1c12';
  ctx.beginPath(); ctx.arc(p.facing * 3, -16, 5.5, 0, Math.PI * 2); ctx.fill();
  // Eyes.
  ctx.fillStyle = '#ffe9a8';
  ctx.beginPath(); ctx.arc(p.facing * 5, -17, 1.6, 0, Math.PI * 2); ctx.fill();
  // Spear over the shoulder.
  if (p.hasSpear) {
    ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-p.facing * 8, 8); ctx.lineTo(p.facing * 12, -22); ctx.stroke();
    ctx.fillStyle = '#cfd6dd';
    ctx.beginPath(); ctx.moveTo(p.facing * 12, -22); ctx.lineTo(p.facing * 17, -30); ctx.lineTo(p.facing * 8, -27); ctx.closePath(); ctx.fill();
  }
  // Torch flame in hand.
  if (p.hasTorch) {
    const fl = 1 + Math.sin(time * 11) * 0.2;
    ctx.fillStyle = '#ffb347';
    ctx.beginPath(); ctx.arc(-p.facing * 14, -6, 6 * fl, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff7b24';
    ctx.beginPath(); ctx.arc(-p.facing * 14, -6, 3.4 * fl, 0, Math.PI * 2); ctx.fill();
  }
  // Eating: a berry at the mouth.
  if (p.eatTimer > 0) {
    ctx.fillStyle = '#d94f5c';
    ctx.beginPath(); ctx.arc(p.facing * 8, -12, 4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawWolf(ctx, w, time) {
  const run = Math.sin(time * 14 + w.s) * 3;
  ctx.save();
  ctx.translate(w.x, w.y);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(0, 10, 18, 6, 0, 0, Math.PI * 2); ctx.fill();
  const dir = w.dir ?? 0;
  ctx.rotate(Math.sin(dir) * 0.1);
  const fx = Math.cos(dir);
  // Body: a low, dark shape with a bristling back.
  ctx.fillStyle = '#1d1a26';
  ctx.beginPath(); ctx.ellipse(0, 0, 22, 11, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#241f33';
  ctx.beginPath(); ctx.moveTo(-14, -8); ctx.lineTo(-8, -20); ctx.lineTo(-2, -9); ctx.lineTo(4, -20); ctx.lineTo(10, -9); ctx.lineTo(16, -16); ctx.lineTo(18, -6); ctx.closePath(); ctx.fill();
  // Head and snout.
  ctx.fillStyle = '#1d1a26';
  ctx.beginPath(); ctx.arc(fx * 20, -6, 9, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.moveTo(fx * 20 - 5, -13); ctx.lineTo(fx * 20 - 8, -21); ctx.lineTo(fx * 20 - 1, -14); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(fx * 20 + 4, -13); ctx.lineTo(fx * 20 + 7, -21); ctx.lineTo(fx * 20 + 9, -13); ctx.closePath(); ctx.fill();
  // Glowing eyes — the threat reads at a glance, even in the dark.
  ctx.fillStyle = '#ff4d4d';
  ctx.beginPath(); ctx.arc(fx * 24, -8, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(fx * 24, -3, 2.2, 0, Math.PI * 2); ctx.fill();
  // Legs.
  ctx.strokeStyle = '#1d1a26'; ctx.lineWidth = 3;
  for (const lx of [-12, -4, 6, 14]) {
    ctx.beginPath(); ctx.moveTo(lx, 6); ctx.lineTo(lx + (lx % 2 === 0 ? run : -run), 12); ctx.stroke();
  }
  // Health pips above a hurt wolf.
  if (w.hp < 50) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(-16, -30, 32, 5);
    ctx.fillStyle = '#e5484d'; ctx.fillRect(-15, -29, 30 * (w.hp / 50), 3);
  }
  ctx.restore();
}

function drawDeer(ctx, d, time) {
  const graze = d.graze > 0 && d.flee <= 0;
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(0, 8, 14, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(graze ? 0.5 : 0);
  ctx.fillStyle = '#a97e4f';
  ctx.beginPath(); ctx.ellipse(0, -2, 15, 9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c49a68';
  ctx.beginPath(); ctx.arc(14, -8, 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8a6a42';
  ctx.beginPath(); ctx.moveTo(12, -13); ctx.lineTo(10, -20); ctx.lineTo(15, -14); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(16, -13); ctx.lineTo(17, -20); ctx.lineTo(20, -13); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#a97e4f'; ctx.lineWidth = 2.5;
  for (const lx of [-8, -2, 5, 10]) {
    ctx.beginPath(); ctx.moveTo(lx, 4); ctx.lineTo(lx, 10); ctx.stroke();
  }
  ctx.restore();
}

function drawStructure(ctx, s, time, light) {
  ctx.save();
  ctx.translate(s.x, s.y);
  if (s.kind === 'campfire') {
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(0, 10, 22, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#6f6a63';
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.4;
      ctx.beginPath(); ctx.arc(Math.cos(a) * 13, Math.sin(a) * 7 + 4, 5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = '#5a3d24'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-12, 6); ctx.lineTo(12, 2); ctx.moveTo(12, 6); ctx.lineTo(-12, 2); ctx.stroke();
    const fl = 1 + Math.sin(time * 10 + s.s) * 0.18 + Math.sin(time * 27 + s.s) * 0.08;
    ctx.fillStyle = '#ff8c2e';
    ctx.beginPath();
    ctx.moveTo(0, -26 * fl); ctx.quadraticCurveTo(10, -10, 6, 4); ctx.quadraticCurveTo(0, 8, -6, 4); ctx.quadraticCurveTo(-10, -10, 0, -26 * fl);
    ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.moveTo(0, -16 * fl); ctx.quadraticCurveTo(6, -6, 3, 3); ctx.quadraticCurveTo(0, 6, -3, 3); ctx.quadraticCurveTo(-6, -6, 0, -16 * fl);
    ctx.fill();
  } else if (s.kind === 'spikes') {
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(0, 8, 20, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8a6a42';
    ctx.fillRect(-18, 2, 36, 6);
    ctx.fillStyle = '#d8cdb4';
    for (const sx of [-14, -5, 4, 13]) {
      ctx.beginPath(); ctx.moveTo(sx - 3, 4); ctx.lineTo(sx, -14); ctx.lineTo(sx + 3, 4); ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
}

function drawWeather(ctx, world, viewW, viewH, time) {
  if (world.rain > 0.05) {
    ctx.save();
    ctx.strokeStyle = `rgba(174,194,224,${0.35 * world.rain})`;
    ctx.lineWidth = 1.4;
    const n = Math.floor(70 * world.rain);
    for (let i = 0; i < n; i++) {
      const x = ((i * 173 + time * 340) % (viewW + 60)) - 30;
      const y = ((i * 97 + time * 520) % (viewH + 40)) - 20;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 5, y + 16); ctx.stroke();
    }
    ctx.restore();
  }
  if (world.fog > 0.05) {
    ctx.save();
    ctx.fillStyle = `rgba(200,210,220,${(world.fog * 0.10).toFixed(3)})`;
    for (let i = 0; i < 5; i++) {
      const fx = ((i * 397 + time * 12) % (viewW + 400)) - 200;
      const fy = (i * 151) % viewH;
      ctx.beginPath(); ctx.ellipse(fx, fy, 260, 60, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
}

function drawVignette(ctx, w, h, light) {
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.max(w, h) * 0.75);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(0,0,0,${(0.22 + (1 - light) * 0.25).toFixed(3)})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}
