// Emberfall Vale — its creatures: gloomwolves that hunt at night, and shy deer.
// Owns spawning, chasing, biting and dying; the fire's light is what holds them off.

import { WOLF_HP, WOLF_SPEED, WOLF_BITE_DAMAGE, WOLF_BITE_COOLDOWN, SPEAR_RANGE, SPEAR_DAMAGE, WORLD_W, WORLD_H, clamp, dist } from './config.js';
import { isNight } from './world.js';
import { hurtPlayer } from './player.js';

export function createCreatures() {
  return { wolves: [], deer: [], spawnTimer: 6, howlTimer: 4 };
}

export function spawnDeer(creatures, world, count, rng) {
  for (let i = 0; i < count; i++) {
    creatures.deer.push({
      x: 200 + rng() * (WORLD_W - 400),
      y: 200 + rng() * (WORLD_H - 400),
      dir: rng() * Math.PI * 2, speed: 26 + rng() * 18,
      graze: rng() * 4, s: rng() * 1000, flee: 0,
    });
  }
}

function fireLightAt(structures, x, y) {
  let light = 0;
  for (const s of structures) {
    if (s.kind !== 'campfire') continue;
    const d = Math.hypot(x - s.x, y - s.y);
    if (d < 230) light = Math.max(light, 1 - d / 230);
  }
  return light;
}

/** Night spawns: more wolves the longer Wren survives. Returns names of events. */
export function tickCreatures(creatures, world, player, structures, dt, onEvent) {
  const events = [];
  // Deer drift, graze and flee from the player.
  for (const d of creatures.deer) {
    d.graze -= dt;
    const pd = dist(d.x, d.y, player.x, player.y);
    if (pd < 110) {
      d.flee = 1.2;
      d.dir = Math.atan2(d.y - player.y, d.x - player.x);
    }
    if (d.flee > 0) {
      d.flee -= dt;
      d.x += Math.cos(d.dir) * 95 * dt;
      d.y += Math.sin(d.dir) * 95 * dt;
    } else if (d.graze <= 0) {
      d.dir += (Math.random() - 0.5) * 1.4;
      d.graze = 2 + Math.random() * 3;
      d.x += Math.cos(d.dir) * d.speed * dt;
      d.y += Math.sin(d.dir) * d.speed * dt;
    }
    d.x = clamp(d.x, 50, WORLD_W - 50);
    d.y = clamp(d.y, 50, WORLD_H - 50);
  }

  // Wolves only come out after dusk.
  if (isNight(world)) {
    creatures.spawnTimer -= dt;
    const want = Math.min(2 + Math.floor(world.day / 2), 6);
    if (creatures.spawnTimer <= 0 && creatures.wolves.length < want) {
      creatures.spawnTimer = 9 + Math.random() * 8;
      const ang = Math.random() * Math.PI * 2;
      const r = 620 + Math.random() * 220;
      creatures.wolves.push({
        x: clamp(player.x + Math.cos(ang) * r, 60, WORLD_W - 60),
        y: clamp(player.y + Math.sin(ang) * r, 60, WORLD_H - 60),
        hp: WOLF_HP, biteTimer: 0, stalk: 0, s: Math.random() * 1000,
        state: 'hunt',
      });
      events.push('wolfSpawn');
    }
  }
  creatures.howlTimer -= dt;
  if (creatures.howlTimer <= 0 && creatures.wolves.length > 0) {
    creatures.howlTimer = 14 + Math.random() * 10;
    events.push('howl');
  }

  // Wolf behaviour: chase the survivor, shy away from bright firelight, bite close up.
  for (const w of creatures.wolves) {
    if (w.biteTimer > 0) w.biteTimer -= dt;
    const d = dist(w.x, w.y, player.x, player.y);
    const light = fireLightAt(structures, w.x, w.y);
    const playerLit = player.hasTorch;
    if (w.state === 'hunt') {
      const repel = light > 0.55 || (playerLit && d < 120);
      if (repel) {
        w.state = 'circle';
        w.stalk = 2.5 + Math.random() * 2;
      } else if (d > 34) {
        const a = Math.atan2(player.y - w.y, player.x - w.x);
        const sp = WOLF_SPEED * (d > 300 ? 1.25 : 1);
        w.x += Math.cos(a) * sp * dt;
        w.y += Math.sin(a) * sp * dt;
        w.dir = a;
      } else if (w.biteTimer <= 0 && !player.dead) {
        w.biteTimer = WOLF_BITE_COOLDOWN;
        hurtPlayer(player, WOLF_BITE_DAMAGE, onEvent);
        events.push('bite');
      }
    } else {
      // Circle the fire's edge, looking for an opening.
      w.stalk -= dt;
      const a = Math.atan2(player.y - w.y, player.x - w.x) + 0.9;
      w.x += Math.cos(a) * WOLF_SPEED * 0.7 * dt;
      w.y += Math.sin(a) * WOLF_SPEED * 0.7 * dt;
      w.dir = a;
      if (w.stalk <= 0) w.state = 'hunt';
    }
  }
  creatures.wolves = creatures.wolves.filter((w) => w.hp > 0);
  return events;
}

/** The spear swing: anything in front of Wren inside the arc takes a hit. */
export function spearHit(creatures, player, onEvent) {
  const ax = player.facing > 0 ? 0 : Math.PI;
  let hits = 0;
  for (const w of creatures.wolves) {
    const d = dist(w.x, w.y, player.x, player.y);
    if (d > SPEAR_RANGE + 26) continue;
    let ang = Math.atan2(w.y - player.y, w.x - player.x) - ax;
    while (ang > Math.PI) ang -= Math.PI * 2;
    while (ang < -Math.PI) ang += Math.PI * 2;
    if (Math.abs(ang) > 1.1) continue;
    w.hp -= SPEAR_DAMAGE;
    w.x += Math.cos(Math.atan2(w.y - player.y, w.x - player.x)) * 26;
    w.y += Math.sin(Math.atan2(w.y - player.y, w.x - player.x)) * 26;
    hits++;
    onEvent('spearHit', { hp: w.hp });
    if (w.hp <= 0) onEvent('wolfDown');
  }
  return hits;
}

/** Spike fences wound any wolf that blunders into them. */
export function spikeDamage(creatures, structures, dt, onEvent) {
  for (const w of creatures.wolves) {
    for (const s of structures) {
      if (s.kind !== 'spikes') continue;
      if (dist(w.x, w.y, s.x, s.y) < 34) {
        w.hp -= 26 * dt;
        if (Math.random() < dt * 6) onEvent('spikeHit');
        if (w.hp <= 0) onEvent('wolfDown');
      }
    }
  }
}
