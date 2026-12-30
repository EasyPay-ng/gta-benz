// NOVA HIGH — city alerts: creation, timers, objectives and rewards.
// Pure state machine; the 3D layer spawns meshes from the same data.

import { CRIME_TYPES, ENEMY_TYPES } from './data.js';
import { clamp, randRange, randInt, pick, chance, mulberry32 } from './util.js';
import { createEnemy } from './combat.js';

let nextId = 1;

const ring = (rng, count, radius, spread = 0.8) => {
  const out = [];
  const base = rng() * Math.PI * 2;
  for (let i = 0; i < count; i++) {
    const a = base + (i / count) * Math.PI * 2 + randRange(rng, -spread, spread);
    const r = radius + randRange(rng, -1.5, 2.5);
    out.push({ x: Math.cos(a) * r, z: Math.sin(a) * r });
  }
  return out;
};

export function createCrime(type, anchor, rng = mulberry32(Date.now()), state, opts = {}) {
  const def = CRIME_TYPES[type];
  if (!def) throw new Error(`unknown crime ${type}`);
  const difficulty = opts.difficulty || (1 + Math.min(1.4, (state.day - 1) * 0.06));
  const enemySpots = ring(rng, def.enemies.length, randRange(rng, 3.5, 6.5));
  const enemies = def.enemies.map((kind, i) => createEnemy(kind, anchor.x + enemySpots[i].x, anchor.z + enemySpots[i].z, difficulty, {
    crimeId: nextId,
  }));
  const hostageSpots = ring(rng, def.hostages, 2.6);
  const hostages = Array.from({ length: def.hostages }, (_, i) => ({
    id: `h${i}`, x: anchor.x + hostageSpots[i].x, z: anchor.z + hostageSpots[i].z, rescued: false,
  }));
  const fireSpots = ring(rng, def.fires, 2.2, 0.4);
  const fires = Array.from({ length: def.fires }, (_, i) => ({
    id: `f${i}`, x: anchor.x + fireSpots[i].x, z: anchor.z + fireSpots[i].z, out: false, heat: 1,
  }));
  const id = nextId++;
  const crime = {
    id,
    type,
    def,
    name: def.name,
    icon: def.icon,
    danger: def.danger,
    x: anchor.x,
    z: anchor.z,
    district: anchor.district || '',
    timer: opts.timeLimit || def.duration,
    limit: opts.timeLimit || def.duration,
    enemies,
    hostages,
    fires,
    getaway: def.getaway ? { x: anchor.x, z: anchor.z + 6, hp: 220, maxHp: 220, heading: rng() * Math.PI * 2, wp: 0, dead: false } : null,
    status: 'active',
    special: !!def.special,
    boss: !!def.boss,
    startedAt: 0,
    announce: opts.announce !== false,
  };
  return crime;
}

export function tickCrime(crime, dt) {
  if (crime.status !== 'active') return crime.status;
  crime.timer -= dt;
  if (crime.timer <= 0) crime.status = 'failed';
  else if (isCleared(crime)) crime.status = 'cleared';
  return crime.status;
}

export const enemiesLeft = (crime) => crime.enemies.filter((e) => !e.dead).length;
export const hostagesLeft = (crime) => crime.hostages.filter((h) => !h.rescued).length;
export const firesLeft = (crime) => crime.fires.filter((f) => !f.out).length;

export function isCleared(crime) {
  if (crime.getaway && !crime.getaway.dead) return false;
  return enemiesLeft(crime) === 0 && hostagesLeft(crime) === 0 && firesLeft(crime) === 0;
}

export function progress(crime) {
  const total = crime.enemies.length + crime.hostages.length + crime.fires.length + (crime.getaway ? 1 : 0);
  if (!total) return 1;
  const done = crime.enemies.filter((e) => e.dead).length
    + crime.hostages.filter((h) => h.rescued).length
    + crime.fires.filter((f) => f.out).length
    + (crime.getaway && crime.getaway.dead ? 1 : 0);
  return clamp(done / total, 0, 1);
}

export function rescueHostage(crime, index) {
  const h = crime.hostages[index];
  if (!h || h.rescued) return false;
  h.rescued = true;
  return true;
}

export function rescueNearestHostage(crime, x, z, radius = 2.6) {
  let best = -1;
  let bestD = radius;
  crime.hostages.forEach((h, i) => {
    if (h.rescued) return;
    const d = Math.hypot(h.x - x, h.z - z);
    if (d < bestD) { bestD = d; best = i; }
  });
  if (best < 0) return false;
  return rescueHostage(crime, best);
}

export function extinguishFire(crime, index) {
  const f = crime.fires[index];
  if (!f || f.out) return false;
  f.out = true;
  return true;
}

export function dampenFires(crime, x, z, radius) {
  let hit = 0;
  for (let i = 0; i < crime.fires.length; i++) {
    const f = crime.fires[i];
    if (f.out) continue;
    if (Math.hypot(f.x - x, f.z - z) <= radius) {
      f.out = true;
      hit += 1;
    }
  }
  return hit;
}

export function damageGetaway(crime, dmg) {
  if (!crime.getaway || crime.getaway.dead) return false;
  crime.getaway.hp = Math.max(0, crime.getaway.hp - dmg);
  if (crime.getaway.hp <= 0) {
    crime.getaway.dead = true;
    return true;
  }
  return false;
}

export function rewardFor(crime, state) {
  const base = crime.def.reward;
  const speed = clamp(crime.timer / crime.limit, 0, 1);
  const bonus = 1 + speed * 0.35;
  const dayScale = 1 + (state.day - 1) * 0.04;
  return {
    rep: Math.round(base.rep * dayScale * bonus),
    xp: Math.round(base.xp * dayScale * bonus),
    cash: Math.round(base.cash * dayScale * bonus),
  };
}

/** Weighted pick of the next regular alert. Story specials are triggered by the game. */
export function chooseCrimeType(state, rng = Math.random) {
  const day = state.day;
  const level = state.level;
  const weighted = [
    ['mugging', 30],
    ['chase', 18],
    ['fire', day >= 2 ? 16 : 8],
    ['bank', day >= 2 ? 13 : 6],
    ['arms', day >= 3 ? 10 : 2],
    ['hostage', day >= 4 ? 8 : 1],
    ['drone', level >= 4 ? 12 : 0],
  ];
  const total = weighted.reduce((a, b) => a + b[1], 0);
  let roll = rng() * total;
  for (const [type, weight] of weighted) {
    roll -= weight;
    if (roll <= 0) return type;
  }
  return 'mugging';
}

export function addCrimeToWorld(crimes, crime, max = 3) {
  crimes.push(crime);
  while (crimes.length > max) crimes.shift();
  return crime;
}

export function tickAll(crimes, dt, hooks = {}) {
  const events = [];
  for (const crime of crimes) {
    if (crime.status !== 'active') continue;
    const before = crime.status;
    tickCrime(crime, dt);
    if (crime.status !== before) events.push({ crime, status: crime.status });
    // rescued hostages get reported once
    for (let i = 0; i < crime.hostages.length; i++) {
      const h = crime.hostages[i];
      if (h.rescued && !h.reported) {
        h.reported = true;
        events.push({ crime, status: 'hostage', hostage: h });
      }
    }
    if (crime.fires) {
      for (const f of crime.fires) {
        if (f.out && !f.reported) {
          f.reported = true;
          events.push({ crime, status: 'fire', fire: f });
        }
      }
    }
    if (crime.getaway && crime.getaway.dead && !crime.getaway.reported) {
      crime.getaway.reported = true;
      events.push({ crime, status: 'getaway' });
    }
    if (hooks.onTick) hooks.onTick(crime, dt);
  }
  return events;
}

export const crimeSummary = (crime) => ({
  id: crime.id,
  type: crime.type,
  name: crime.name,
  icon: crime.icon,
  danger: crime.danger,
  x: crime.x,
  z: crime.z,
  timer: crime.timer,
  limit: crime.limit,
  enemies: enemiesLeft(crime),
  hostages: hostagesLeft(crime),
  fires: firesLeft(crime),
  getaway: !!crime.getaway && !crime.getaway.dead,
  status: crime.status,
  boss: crime.boss,
  special: crime.special,
});
