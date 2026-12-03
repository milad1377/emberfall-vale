// Emberfall Vale — shared tuning numbers and the seeded random helper.
// One clear job: every magic number the other modules agree on lives here.

export const WORLD_W = 2600;
export const WORLD_H = 1900;

export const DAY_SECONDS = 150; // one full day/night cycle
export const DAYS_TO_WIN = 5;

export const PLAYER_SPEED = 185;
export const PLAYER_RADIUS = 14;

export const GATHER_RANGE = 64;
export const GATHER_SECONDS = 0.7;

export const HUNGER_MAX = 100;
export const HEALTH_MAX = 100;
export const HUNGER_DRAIN_PER_SECOND = 0.55; // ~3 minutes from full to empty
export const STARVE_DAMAGE_PER_SECOND = 2.5;
export const FIRE_HEAL_PER_SECOND = 3;

export const WOLF_HP = 50;
export const WOLF_SPEED = 132;
export const WOLF_BITE_DAMAGE = 12;
export const WOLF_BITE_COOLDOWN = 1.1;

export const SPEAR_RANGE = 62;
export const SPEAR_DAMAGE = 34;
export const SPEAR_SWING_SECONDS = 0.32;

export const CAMPFIRE_LIGHT = 210;
export const TORCH_LIGHT = 130;
export const NIGHT_DARKNESS = 0.82;

export const RECIPES = {
  campfire: { wood: 5, stone: 3, label: 'Campfire', key: 'F' },
  torch: { wood: 2, fiber: 1, label: 'Torch', key: 'T' },
  spear: { wood: 3, stone: 2, label: 'Spear', key: 'G' },
  spikes: { wood: 4, label: 'Spike fence', key: 'V' },
};

/** Deterministic random stream so a screenshot seed replays the same vale. */
export function makeRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }
export function lerp(a, b, t) { return a + (b - a) * t; }
