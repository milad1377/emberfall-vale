// Emberfall Vale — screenshot staging: fixed, readable moments of the game.
// `?shot=day|night|build|storm` starts the game already inside that moment,
// with a fixed seed, so a screenshot is a real render of the game's own code.

import { WORLD_W, WORLD_H } from './config.js';
import { nearestResource } from './world.js';

function nearestOf(world, kind, x, y) {
  let best = null; let bd = Infinity;
  for (const r of world.resources) {
    if (r.kind !== kind || r.amount <= 0) continue;
    const d = Math.hypot(r.x - x, r.y - y);
    if (d < bd) { best = r; bd = d; }
  }
  return best;
}

function placePlayerNear(state, kind) {
  const tree = nearestOf(state.world, kind, state.player.x, state.player.y);
  if (!tree) return null;
  state.player.x = tree.x + 40;
  state.player.y = tree.y + 18;
  state.player.facing = -1;
  return tree;
}

function addWolf(state, x, y) {
  state.creatures.wolves.push({
    x, y, hp: 50, biteTimer: 0, stalk: 3, s: Math.random() * 1000,
    state: 'circle', dir: Math.atan2(state.player.y - y, state.player.x - x),
  });
}

/** Put the live game state into one staged moment. Returns false for unknown names. */
export function stageShot(state, name) {
  const { world, player, creatures, structures } = state;
  creatures.wolves.length = 0;
  structures.length = 0;
  player.dead = false;
  player.swingTimer = 0;
  state.toasts.length = 0;

  if (name === 'day') {
    world.time = 0.25; world.day = 1; world.rain = 0;
    player.health = 92; player.hunger = 84;
    player.inv = { wood: 6, stone: 4, berry: 3, fiber: 2 };
    const tree = placePlayerNear(state, 'tree');
    if (tree) { player.gatherTarget = tree; player.gatherProgress = 0.55; }
    state.toasts.push({ text: 'Chopping pine — wood +1 soon', at: state.time });
    return true;
  }
  if (name === 'night') {
    world.time = 0.8; world.day = 2; world.rain = 0;
    player.health = 78; player.hunger = 62;
    player.inv = { wood: 3, stone: 1, berry: 5, fiber: 1 };
    player.hasTorch = true; player.hasSpear = true;
    structures.push({ kind: 'campfire', x: player.x + 60, y: player.y - 10, s: 4, life: Infinity });
    addWolf(state, player.x - 190, player.y - 90);
    addWolf(state, player.x + 210, player.y + 70);
    addWolf(state, player.x - 60, player.y + 200);
    state.toasts.push({ text: 'Night falls — the gloomwolves are circling', at: state.time });
    return true;
  }
  if (name === 'build') {
    world.time = 0.52; world.day = 2; world.rain = 0;
    player.health = 100; player.hunger = 90;
    player.inv = { wood: 9, stone: 6, berry: 4, fiber: 3 };
    player.hasTorch = true; player.hasSpear = true;
    structures.push({ kind: 'campfire', x: player.x + 70, y: player.y + 30, s: 9, life: Infinity });
    structures.push({ kind: 'spikes', x: player.x - 90, y: player.y + 60, s: 2, life: Infinity });
    structures.push({ kind: 'spikes', x: player.x - 30, y: player.y + 96, s: 5, life: Infinity });
    addWolf(state, player.x + 320, player.y - 160);
    state.toasts.push({ text: 'Campfort ready — fire, spikes and a spear', at: state.time });
    return true;
  }
  if (name === 'storm') {
    world.time = 0.6; world.day = 3; world.rain = 0.85; world.rainTimer = 40;
    player.health = 45; player.hunger = 38;
    player.inv = { wood: 2, stone: 0, berry: 1, fiber: 0 };
    player.hasTorch = true; player.hasSpear = true;
    player.swingTimer = 0.2; player.swingAngle = 0; player.facing = 1;
    structures.push({ kind: 'campfire', x: player.x - 80, y: player.y + 40, s: 7, life: Infinity });
    const w = { x: player.x + 72, y: player.y - 6, hp: 26, biteTimer: 0, stalk: 0, s: 3, state: 'hunt', dir: Math.PI };
    state.creatures.wolves.push(w);
    addWolf(state, player.x + 260, player.y + 120);
    state.toasts.push({ text: 'A gloomwolf lunges through the rain!', at: state.time });
    return true;
  }
  return false;
}
