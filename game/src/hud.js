// Emberfall Vale — the HUD: health, hunger, inventory, the day dial and messages.
// Drawn in the same hand-painted style as the world, on top of the canvas.

import { HUNGER_MAX, HEALTH_MAX, DAYS_TO_WIN, RECIPES } from './config.js';
import { phaseName, resourceLabel, nearestResource } from './world.js';
import { ITEM_LABELS, ITEM_KEYS, recipeText, canAfford } from './player.js';

const ITEM_COLORS = { wood: '#a9743f', stone: '#9aa0a8', berry: '#d94f5c', fiber: '#c9a86a' };
const ITEM_GLYPHS = { wood: '🪵', stone: '🪨', berry: '🫐', fiber: '🌾' };

export function drawHud(ctx, state, viewW, viewH) {
  const { world, player, input } = state;
  ctx.save();
  drawVitals(ctx, player, 18, 18);
  drawDayDial(ctx, world, viewW - 118, 18);
  drawInventory(ctx, player, viewW, viewH);
  drawObjective(ctx, world, viewW, viewH);
  drawPrompt(ctx, state, viewW, viewH);
  drawToasts(ctx, state, viewW, viewH);
  drawLowWarnings(ctx, player, viewW, viewH);
  ctx.restore();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(16,26,18,0.72)';
  ctx.strokeStyle = 'rgba(255,233,168,0.35)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill(); ctx.stroke();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bar(ctx, x, y, w, h, frac, fill, label, valueText) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, x, y, w, h, h / 2); ctx.fill();
  if (frac > 0) {
    ctx.fillStyle = fill;
    roundRect(ctx, x + 2, y + 2, Math.max(6, (w - 4) * frac), h - 4, (h - 4) / 2); ctx.fill();
  }
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 8, y + h / 2 + 0.5);
  ctx.textAlign = 'right';
  ctx.fillText(valueText, x + w - 8, y + h / 2 + 0.5);
}

function drawVitals(ctx, player, x, y) {
  panel(ctx, x, y, 250, 74);
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText('WREN — the survivor', x + 12, y + 18);
  bar(ctx, x + 12, y + 26, 226, 17, player.health / HEALTH_MAX,
    player.health < 30 ? '#e5484d' : '#5ec95e', '♥', `${Math.ceil(player.health)}`);
  bar(ctx, x + 12, y + 48, 226, 17, player.hunger / HUNGER_MAX,
    player.hunger < 25 ? '#e8a13c' : '#e8c85a', '🍖', `${Math.ceil(player.hunger)}`);
}

function drawDayDial(ctx, world, x, y) {
  panel(ctx, x, y, 100, 74);
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`Day ${world.day} / ${DAYS_TO_WIN}`, x + 50, y + 18);
  // Sun/moon arc across the dial.
  const t = world.time;
  const ang = Math.PI * (1 - t);
  const cx = x + 50, cy = y + 56, r = 26;
  ctx.strokeStyle = 'rgba(255,233,168,0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI, 0); ctx.stroke();
  const px = cx + Math.cos(ang) * r;
  const py = cy - Math.sin(ang) * r;
  const night = t >= 0.62 || t < 0.05;
  ctx.fillStyle = night ? '#e8e8f2' : '#ffd23e';
  ctx.beginPath(); ctx.arc(px, py, 7, 0, Math.PI * 2); ctx.fill();
  if (night) {
    ctx.fillStyle = 'rgba(16,22,46,0.9)';
    ctx.beginPath(); ctx.arc(px - 3, py - 2, 6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#fff';
  ctx.font = '11px sans-serif';
  ctx.fillText(phaseName(world), cx, y + 68);
}

function drawInventory(ctx, player, viewW, viewH) {
  const items = ['wood', 'stone', 'berry', 'fiber'];
  const slot = 58, gap = 8;
  const w = items.length * slot + (items.length - 1) * gap;
  const x0 = (viewW - w) / 2;
  const y = viewH - 86; // slots end 28px above the edge so the key labels fit
  items.forEach((item, i) => {
    const x = x0 + i * (slot + gap);
    const count = player.inv[item];
    ctx.fillStyle = count > 0 ? 'rgba(16,26,18,0.78)' : 'rgba(16,26,18,0.45)';
    ctx.strokeStyle = 'rgba(255,233,168,0.35)';
    ctx.lineWidth = 1.5;
    roundRect(ctx, x, y, slot, slot, 9); ctx.fill(); ctx.stroke();
    ctx.font = '22px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(ITEM_GLYPHS[item], x + slot / 2, y + 30);
    ctx.fillStyle = count > 0 ? '#fff' : 'rgba(255,255,255,0.45)';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(String(count), x + slot / 2, y + 50);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '10px sans-serif';
    ctx.fillText(`${ITEM_KEYS[item]} · ${ITEM_LABELS[item]}`, x + slot / 2, y + slot + 12);
  });
  // Crafting strip: what Wren can build right now.
  const crafts = [
    { kind: 'campfire', text: `F Campfire (${recipeText(RECIPES.campfire)})` },
    { kind: 'torch', text: `T Torch (${recipeText(RECIPES.torch)})` },
    { kind: 'spear', text: `G Spear (${recipeText(RECIPES.spear)})` },
    { kind: 'spikes', text: `V Spikes (${recipeText(RECIPES.spikes)})` },
  ];
  ctx.font = '12px sans-serif';
  let cx = (viewW - 560) / 2;
  ctx.textAlign = 'left';
  for (const c of crafts) {
    const owned = (c.kind === 'spear' && player.hasSpear) || (c.kind === 'torch' && player.hasTorch);
    const ok = owned || canAfford(player, RECIPES[c.kind]);
    ctx.fillStyle = ok ? 'rgba(94,201,94,0.9)' : 'rgba(255,255,255,0.55)';
    const tw = ctx.measureText(c.text).width;
    ctx.fillText((owned ? '✓ ' : '') + c.text, cx, y - 10);
    cx += tw + 18;
  }
}

function drawObjective(ctx, world, viewW, viewH) {
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '13px sans-serif';
  ctx.textAlign = 'center';
  const left = DAYS_TO_WIN - world.day + 1;
  ctx.fillText(
    world.day >= DAYS_TO_WIN
      ? 'Last day — hold on until dawn!'
      : `Survive ${left} more ${left === 1 ? 'day' : 'days'} — gather by day, keep the fire lit at night.`,
    viewW / 2, 24,
  );
}

function drawPrompt(ctx, state, viewW, viewH) {
  const { world, player, input } = state;
  let text = '';
  if (player.gatherTarget) {
    text = `Gathering ${resourceLabel(player.gatherTarget.kind)}… hold E`;
  } else {
    const near = nearestResource(world, player.x, player.y, 64);
    if (near) text = `E — Gather ${resourceLabel(near.kind)}`;
    else if (player.inv.berry > 0 && player.hunger < 85) text = '3 — Eat berries';
    else if (player.hasSpear) text = 'Space / Click — Strike with spear';
  }
  if (!text) return;
  ctx.fillStyle = 'rgba(16,26,18,0.72)';
  ctx.font = 'bold 14px sans-serif';
  const tw = ctx.measureText(text).width;
  roundRect(ctx, viewW / 2 - tw / 2 - 12, viewH - 134, tw + 24, 30, 15);
  ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.textAlign = 'center';
  ctx.fillText(text, viewW / 2, viewH - 114);
}

function drawToasts(ctx, state, viewW, viewH) {
  ctx.textAlign = 'center';
  state.toasts.forEach((toast, i) => {
    const age = state.time - toast.at;
    const alpha = age > 2.4 ? Math.max(0, 1 - (age - 2.4) / 0.6) : 1;
    ctx.fillStyle = `rgba(255,233,168,${alpha.toFixed(2)})`;
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(toast.text, viewW / 2, viewH - 150 - i * 22);
  });
}

function drawLowWarnings(ctx, player, viewW, viewH) {
  if (player.hunger < 25 && !player.dead) {
    ctx.fillStyle = Math.floor(performance.now() / 500) % 2 ? '#ffb347' : '#ff8c2e';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('★ You are starving — eat berries (3) ★', viewW / 2, 52);
  }
  if (player.health < 30 && !player.dead) {
    ctx.fillStyle = Math.floor(performance.now() / 500) % 2 ? '#ff6b6b' : '#e5484d';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('♥ Low health — rest by the campfire ♥', viewW / 2, 74);
  }
}

export function drawTitle(ctx, viewW, viewH, time) {
  ctx.fillStyle = 'rgba(10,16,12,0.55)';
  ctx.fillRect(0, 0, viewW, viewH);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillText('EMBERFALL VALE', viewW / 2, viewH / 2 - 110);
  ctx.fillStyle = '#f2d06b';
  ctx.font = 'italic 22px Georgia, serif';
  ctx.fillText('A survival game — gather by day, keep the fire lit at night.', viewW / 2, viewH / 2 - 70);
  ctx.fillStyle = '#fff';
  ctx.font = '17px sans-serif';
  const lines = [
    'WASD / Arrows — walk      E — gather wood, stone, berries, fiber',
    'F — build campfire    T — torch    G — spear    V — spike fence    3 — eat berries',
    'Space / Click — strike      P — pause      M — mute',
    'Wolves hunt at night. Firelight holds them back. Survive 5 days.',
  ];
  lines.forEach((l, i) => ctx.fillText(l, viewW / 2, viewH / 2 - 20 + i * 28));
  ctx.fillStyle = Math.floor(time * 2) % 2 ? '#ffe9a8' : '#fff';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('Click or press Enter to begin', viewW / 2, viewH / 2 + 130);
}

export function drawEndScreen(ctx, state, viewW, viewH, won) {
  ctx.fillStyle = won ? 'rgba(20,40,24,0.72)' : 'rgba(24,10,12,0.72)';
  ctx.fillRect(0, 0, viewW, viewH);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 52px Georgia, serif';
  ctx.fillText(won ? 'YOU SURVIVED THE VALE' : 'THE VALE CLAIMS ANOTHER', viewW / 2, viewH / 2 - 60);
  ctx.fillStyle = '#fff';
  ctx.font = '19px sans-serif';
  ctx.fillText(
    won
      ? `Five dawns, five nights — Wren walks out of Emberfall Vale alive.`
      : `Wren fell on day ${state.world.day}. The gloomwolves howl over an empty camp.`,
    viewW / 2, viewH / 2 - 16,
  );
  ctx.font = '16px sans-serif';
  ctx.fillText(
    `Days survived: ${state.world.day}   ·   Wood ${state.player.inv.wood}  Stone ${state.player.inv.stone}  Berries ${state.player.inv.berry}  Fiber ${state.player.inv.fiber}`,
    viewW / 2, viewH / 2 + 24,
  );
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('Press R to play again', viewW / 2, viewH / 2 + 70);
}

export function drawPaused(ctx, viewW, viewH) {
  ctx.fillStyle = 'rgba(10,16,12,0.6)';
  ctx.fillRect(0, 0, viewW, viewH);
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'bold 44px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('PAUSED', viewW / 2, viewH / 2);
  ctx.fillStyle = '#fff';
  ctx.font = '16px sans-serif';
  ctx.fillText('Press P to keep surviving', viewW / 2, viewH / 2 + 34);
}
