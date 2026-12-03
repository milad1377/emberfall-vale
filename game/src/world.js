// Emberfall Vale — the world: terrain, resources, the day/night clock and weather.
// Owns the map layout and the light level; nothing here knows about the player.

import { WORLD_W, WORLD_H, DAY_SECONDS, makeRng, clamp, lerp } from './config.js';

export const RESOURCE_KINDS = ['tree', 'rock', 'bush', 'grass'];

export function createWorld(seed) {
  const rng = makeRng(seed);
  const resources = [];
  const ponds = [];
  const flowers = [];
  const tufts = [];

  // Three ponds, kept clear of the spawn clearing in the middle.
  for (let i = 0; i < 3; i++) {
    ponds.push({
      x: 260 + rng() * (WORLD_W - 520),
      y: 240 + rng() * (WORLD_H - 480),
      r: 90 + rng() * 70,
    });
  }
  const inPond = (x, y, pad) => ponds.some((p) => Math.hypot(x - p.x, y - p.y) < p.r + pad);
  const nearSpawn = (x, y) => Math.hypot(x - WORLD_W / 2, y - WORLD_H / 2) < 190;

  function scatter(kind, count, minGap) {
    let placed = 0;
    let guard = 0;
    while (placed < count && guard++ < count * 40) {
      const x = 70 + rng() * (WORLD_W - 140);
      const y = 70 + rng() * (WORLD_H - 140);
      if (inPond(x, y, 46) || nearSpawn(x, y)) continue;
      if (resources.some((r) => Math.hypot(r.x - x, r.y - y) < minGap)) continue;
      const base = { kind, x, y, seed: rng() * 1000, amount: 0, max: 0, respawn: 0 };
      if (kind === 'tree') { base.max = 3; base.amount = 3; }
      if (kind === 'rock') { base.max = 3; base.amount = 3; }
      if (kind === 'bush') { base.max = 4; base.amount = 4; }
      if (kind === 'grass') { base.max = 2; base.amount = 2; }
      resources.push(base);
      placed++;
    }
  }
  scatter('tree', 90, 74);
  scatter('rock', 46, 80);
  scatter('bush', 42, 70);
  scatter('grass', 70, 46);

  for (let i = 0; i < 260; i++) {
    const x = 40 + rng() * (WORLD_W - 80);
    const y = 40 + rng() * (WORLD_H - 80);
    if (inPond(x, y, 10)) continue;
    tufts.push({ x, y, s: rng() * 1000, hue: rng() });
  }
  for (let i = 0; i < 120; i++) {
    const x = 40 + rng() * (WORLD_W - 80);
    const y = 40 + rng() * (WORLD_H - 80);
    if (inPond(x, y, 10)) continue;
    flowers.push({ x, y, s: rng() * 1000, color: ['#e8a2c0', '#f2d06b', '#c9a2e8', '#f2f2f2'][i % 4] });
  }

  return {
    seed,
    time: 0.08, // fraction of the day: 0 = dawn, 0.5 = dusk, 0.75 = deep night
    day: 1,
    resources,
    ponds,
    flowers,
    tufts,
    rain: 0, // 0..1 rain strength
    rainTimer: 26 + rng() * 30,
    fog: 0.25,
  };
}

/** Advance the clock and weather. Returns 'dawn' | 'dusk' | 'night' when a phase begins. */
export function tickWorld(world, dt) {
  const before = world.time;
  world.time += dt / DAY_SECONDS;
  if (world.time >= 1) { world.time -= 1; world.day += 1; }
  world.rainTimer -= dt;
  if (world.rainTimer <= 0) {
    world.rain = world.rain > 0.3 ? 0 : 0.35 + Math.random() * 0.6;
    world.rainTimer = 24 + Math.random() * 42;
  }
  world.fog = lerp(world.fog, world.rain > 0.3 ? 0.55 : 0.22, dt * 0.05);
  for (const r of world.resources) {
    if (r.amount < r.max) {
      r.respawn -= dt;
      if (r.respawn <= 0) r.amount = r.max;
    }
  }
  if (before < 0.62 && world.time >= 0.62) return 'night';
  if (before < 0.06 && world.time >= 0.06) return 'dawn';
  if (before < 0.55 && world.time >= 0.55) return 'dusk';
  return null;
}

export function isNight(world) { return world.time >= 0.62 || world.time < 0.05; }
export function isDay(world) { return !isNight(world); }

/** 0 = pitch dark, 1 = full daylight. */
export function daylight(world) {
  const t = world.time;
  if (t < 0.05) return lerp(0.12, 0.55, t / 0.05);
  if (t < 0.10) return lerp(0.55, 1, (t - 0.05) / 0.05);
  if (t < 0.50) return 1;
  if (t < 0.62) return lerp(1, 0.12, (t - 0.50) / 0.12);
  if (t < 0.95) return 0.12;
  return lerp(0.12, 0.12, 0); // deep night until dawn
}

/** Sky colour for the current moment, as [r, g, b]. */
export function skyColor(world) {
  const t = world.time;
  const day = [126, 178, 214];
  const dawn = [244, 164, 110];
  const dusk = [232, 122, 96];
  const night = [16, 22, 46];
  const mix = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
  if (t < 0.06) return mix(night, dawn, t / 0.06);
  if (t < 0.12) return mix(dawn, day, (t - 0.06) / 0.06);
  if (t < 0.48) return day;
  if (t < 0.62) return mix(day, dusk, (t - 0.48) / 0.14);
  if (t < 0.68) return mix(dusk, night, (t - 0.62) / 0.06);
  return night;
}

export function phaseName(world) {
  const t = world.time;
  if (t < 0.06) return 'Dawn';
  if (t < 0.50) return 'Day';
  if (t < 0.62) return 'Dusk';
  return 'Night';
}

export function resourceLabel(kind) {
  return { tree: 'Pine', rock: 'Stone', bush: 'Berry bush', grass: 'Flax grass' }[kind];
}

export function resourceYield(kind) {
  return { tree: 'wood', rock: 'stone', bush: 'berry', grass: 'fiber' }[kind];
}

export function nearestResource(world, x, y, range) {
  let best = null;
  let bestD = range;
  for (const r of world.resources) {
    if (r.amount <= 0) continue;
    const d = Math.hypot(r.x - x, r.y - y);
    if (d < bestD) { best = r; bestD = d; }
  }
  return best;
}

export function inPondAt(world, x, y) {
  return world.ponds.some((p) => Math.hypot(x - p.x, y - p.y) < p.r - 6);
}

export function clampToWorld(x, y) {
  return [clamp(x, 40, WORLD_W - 40), clamp(y, 40, WORLD_H - 40)];
}
