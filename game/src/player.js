// Emberfall Vale — the survivor: movement, gathering, inventory and crafting.
// Owns Wren's body and pack; the world and the wolves live in their own modules.

import {
  PLAYER_SPEED, PLAYER_RADIUS, GATHER_RANGE, GATHER_SECONDS,
  HUNGER_MAX, HEALTH_MAX, HUNGER_DRAIN_PER_SECOND, STARVE_DAMAGE_PER_SECOND,
  FIRE_HEAL_PER_SECOND, RECIPES, clamp, dist,
} from './config.js';
import { nearestResource, resourceYield, inPondAt, clampToWorld } from './world.js';

export function createPlayer(x, y) {
  return {
    x, y, vx: 0, vy: 0, facing: 1, moving: false,
    health: HEALTH_MAX, hunger: HUNGER_MAX,
    inv: { wood: 0, stone: 0, berry: 0, fiber: 0 },
    hasSpear: false, hasTorch: false,
    gatherTarget: null, gatherProgress: 0,
    swingTimer: 0, swingAngle: 0,
    hurtTimer: 0, eatTimer: 0, dead: false,
    steps: 0,
  };
}

export const ITEM_LABELS = { wood: 'Wood', stone: 'Stone', berry: 'Berries', fiber: 'Fiber' };
export const ITEM_KEYS = { wood: '1', stone: '2', berry: '3', fiber: '4' };

export function canAfford(player, recipe) {
  return Object.entries(recipe).every(([item, cost]) => {
    if (item === 'label' || item === 'key') return true;
    return (player.inv[item] ?? 0) >= cost;
  });
}

export function payFor(player, recipe) {
  for (const [item, cost] of Object.entries(recipe)) {
    if (item === 'label' || item === 'key') continue;
    player.inv[item] -= cost;
  }
}

export function recipeText(recipe) {
  return Object.entries(recipe)
    .filter(([k]) => k !== 'label' && k !== 'key')
    .map(([item, cost]) => `${cost} ${ITEM_LABELS[item].toLowerCase()}`)
    .join(' + ');
}

/**
 * Move the survivor with the held keys, gather the nearest resource while E is
 * held, and drain hunger. `input` carries the pressed keys; `structures` are
 * the campfires/spikes to collide with; `onEvent(name, detail)` reports
 * pickups, chops and hurts for sound and toasts.
 */
export function tickPlayer(player, input, world, structures, dt, onEvent) {
  if (player.dead) return;
  let mx = 0, my = 0;
  if (input.left) mx -= 1;
  if (input.right) mx += 1;
  if (input.up) my -= 1;
  if (input.down) my += 1;
  const len = Math.hypot(mx, my) || 1;
  player.moving = mx !== 0 || my !== 0;
  if (player.moving) {
    player.facing = mx !== 0 ? Math.sign(mx) : player.facing;
    player.steps += dt * 9;
  }
  const speed = PLAYER_SPEED * (player.gatherTarget ? 0 : 1);
  const nx = player.x + (mx / len) * speed * dt;
  const ny = player.y + (my / len) * speed * dt;
  const [cx, cy] = clampToWorld(nx, ny);
  if (!inPondAt(world, cx, cy) && !hitsStructure(structures, cx, cy)) {
    player.x = cx; player.y = cy;
  } else if (!inPondAt(world, cx, player.y) && !hitsStructure(structures, cx, player.y)) {
    player.x = cx;
  } else if (!inPondAt(world, player.x, cy) && !hitsStructure(structures, player.x, cy)) {
    player.y = cy;
  }

  // Gathering: hold E beside a resource to work it down.
  const near = nearestResource(world, player.x, player.y, GATHER_RANGE);
  if (input.gather && near && !player.swingTimer) {
    if (player.gatherTarget !== near) { player.gatherTarget = near; player.gatherProgress = 0; }
    player.gatherProgress += dt / GATHER_SECONDS;
    if (player.gatherProgress >= 1) {
      near.amount -= 1;
      if (near.amount <= 0) near.respawn = 45;
      const item = resourceYield(near.kind);
      player.inv[item] += 1;
      player.gatherTarget = null; player.gatherProgress = 0;
      onEvent('gather', { item, kind: near.kind });
    }
  } else {
    player.gatherTarget = null; player.gatherProgress = 0;
  }

  // Hunger and health.
  const nearFire = structures.some((s) => s.kind === 'campfire' && dist(player.x, player.y, s.x, s.y) < 150);
  player.hunger = Math.max(0, player.hunger - HUNGER_DRAIN_PER_SECOND * dt * (nearFire ? 0.7 : 1));
  if (player.hunger <= 0) {
    player.health -= STARVE_DAMAGE_PER_SECOND * dt;
    onEvent('starving');
  } else if (nearFire && player.hunger > 40 && player.health < HEALTH_MAX) {
    player.health = Math.min(HEALTH_MAX, player.health + FIRE_HEAL_PER_SECOND * dt);
  }
  if (player.health <= 0) { player.health = 0; player.dead = true; onEvent('died'); }

  if (player.swingTimer > 0) player.swingTimer -= dt;
  if (player.hurtTimer > 0) player.hurtTimer -= dt;
  if (player.eatTimer > 0) player.eatTimer -= dt;
}

export function eatBerry(player, onEvent) {
  if (player.inv.berry <= 0 || player.hunger >= HUNGER_MAX) return false;
  player.inv.berry -= 1;
  player.hunger = Math.min(HUNGER_MAX, player.hunger + 30);
  player.health = Math.min(HEALTH_MAX, player.health + 4);
  player.eatTimer = 0.6;
  onEvent('eat');
  return true;
}

export function hurtPlayer(player, damage, onEvent) {
  if (player.hurtTimer > 0 || player.dead) return;
  player.health = Math.max(0, player.health - damage);
  player.hurtTimer = 0.7;
  onEvent('hurt', { damage });
  if (player.health <= 0) { player.dead = true; onEvent('died'); }
}

export function swingSpear(player) {
  if (!player.hasSpear || player.swingTimer > 0 || player.dead) return false;
  player.swingTimer = 0.32;
  player.swingAngle = player.facing > 0 ? 0 : Math.PI;
  return true;
}

function hitsStructure(structures, x, y) {
  return structures.some((s) => {
    const r = s.kind === 'campfire' ? 26 : 20;
    return Math.hypot(x - s.x, y - s.y) < r + PLAYER_RADIUS - 4;
  });
}
