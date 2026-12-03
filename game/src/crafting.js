// Emberfall Vale — building: campfires, torches, spears and spike fences.
// Owns the structures Wren raises and what each one costs and does.

import { RECIPES, CAMPFIRE_LIGHT, TORCH_LIGHT } from './config.js';
import { canAfford, payFor } from './player.js';

export function createStructures() {
  return [];
}

/** Try to raise a structure beside Wren. Returns a message for the toast line. */
export function tryBuild(player, structures, kind, onEvent) {
  const recipe = RECIPES[kind];
  if (!recipe) return null;
  if (kind === 'spear') {
    if (player.hasSpear) return 'You already carry a spear.';
    if (!canAfford(player, recipe)) return 'Need 3 wood and 2 stone for a spear.';
    payFor(player, recipe);
    player.hasSpear = true;
    onEvent('craft', { kind });
    return 'Spear crafted — press Space or click to strike!';
  }
  if (kind === 'torch') {
    if (player.hasTorch) return 'You already carry a torch.';
    if (!canAfford(player, recipe)) return 'Need 2 wood and 1 fiber for a torch.';
    payFor(player, recipe);
    player.hasTorch = true;
    onEvent('craft', { kind });
    return 'Torch lit — the dark keeps its distance.';
  }
  if (!canAfford(player, recipe)) {
    return kind === 'campfire'
      ? 'Need 5 wood and 3 stone for a campfire.'
      : 'Need 4 wood for a spike fence.';
  }
  payFor(player, recipe);
  const base = player.facing > 0 ? 0 : Math.PI;
  // Try the spot in front first, then around Wren until one is free.
  const angles = [base, base + 0.8, base - 0.8, base + 1.6, base - 1.6, base + Math.PI];
  let spot = null;
  for (const a of angles) {
    const s = { x: player.x + Math.cos(a) * 52, y: player.y + Math.sin(a) * 52 };
    const taken = structures.some((o) => Math.hypot(o.x - s.x, o.y - s.y) < 56);
    if (!taken) { spot = s; break; }
  }
  if (!spot) {
    // Refund: nowhere to put it.
    for (const [item, cost] of Object.entries(recipe)) {
      if (item === 'label' || item === 'key') continue;
      player.inv[item] += cost;
    }
    return 'No room to build here — step aside.';
  }
  structures.push({ kind, x: spot.x, y: spot.y, s: Math.random() * 1000, life: kind === 'campfire' ? Infinity : Infinity });
  onEvent('build', { kind });
  return kind === 'campfire'
    ? 'Campfire built — its light holds the wolves back.'
    : 'Spike fence raised — wolves will regret it.';
}

/** Light radius of everything burning right now, for the renderer. */
export function lightsOf(player, structures) {
  const lights = [];
  for (const s of structures) {
    if (s.kind === 'campfire') lights.push({ x: s.x, y: s.y, r: CAMPFIRE_LIGHT, flicker: 0.08 });
  }
  if (player.hasTorch && !player.dead) {
    lights.push({ x: player.x, y: player.y, r: TORCH_LIGHT, flicker: 0.06 });
  }
  return lights;
}
