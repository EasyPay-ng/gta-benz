// NOVA HIGH — combat math and enemy behaviour.
// Pure logic; the 3D layer owns meshes and does the spatial queries.

import { ENEMY_TYPES } from './data.js';
import { clamp } from './util.js';
import { damageMult, slamMult, blastCooldown } from './progression.js';

export const PUNCH_RANGE = 2.7;
export const PUNCH_ARC = 0.25; // cos of the half-angle
export const BLAST_RANGE = 34;
export const BLAST_ARC = 0.93;

export function punchDamage(state, combo = 0) {
  const comboMult = 1 + Math.min(3, combo) * 0.12;
  return Math.round(15 * damageMult(state) * comboMult);
}

export function blastDamage(state) {
  return Math.round(26 * damageMult(state));
}

export function slamPower(state) {
  return { damage: Math.round(30 * damageMult(state)), radius: 6.5 * slamMult(state) };
}

export function cooldownFor(state, move) {
  return move === 'blast' ? blastCooldown(state) : 0.9;
}

/** Is a point inside a forward arc? f = facing unit vector. */
export function inArc(dx, dz, fx, fz, range, arcCos = PUNCH_ARC) {
  const dist = Math.hypot(dx, dz);
  if (dist > range) return false;
  if (dist < 0.001) return true;
  const dot = (dx * fx + dz * fz) / dist;
  return dot >= arcCos;
}

export function createEnemy(kind, x, z, difficulty = 1, extra = {}) {
  const def = ENEMY_TYPES[kind] || ENEMY_TYPES.thug;
  const hp = Math.round(def.hp * difficulty);
  return {
    id: `${kind}-${Math.random().toString(36).slice(2, 8)}`,
    kind, x, z, y: def.flying ? 4 : 0,
    hp, maxHp: hp,
    cd: 0.6 + Math.random() * 0.8,
    dead: false,
    hitFlash: 0,
    anchor: { x, z },
    ...extra,
  };
}

export function damageEnemy(enemy, dmg) {
  if (enemy.dead) return { dead: true, hp: 0 };
  enemy.hp = Math.max(0, enemy.hp - dmg);
  enemy.hitFlash = 0.18;
  if (enemy.hp <= 0) enemy.dead = true;
  return { dead: enemy.dead, hp: enemy.hp };
}

export function damagePlayer(player, raw) {
  if (player.invuln > 0) return { dead: false, hp: player.health };
  player.health = Math.max(0, player.health - raw);
  player.invuln = 0.5;
  player.hurtFlash = 0.25;
  return { dead: player.health <= 0, hp: player.health };
}

/**
 * One tick of enemy intent. Returns normalised movement and whether it attacks.
 * Ranged enemies keep their distance; flyers hover; bosses close in and blast.
 */
export function enemyThink(enemy, px, pz, dt) {
  const def = ENEMY_TYPES[enemy.kind];
  const dx = px - enemy.x;
  const dz = pz - enemy.z;
  const dist = Math.hypot(dx, dz) || 1;
  const nx = dx / dist;
  const nz = dz / dist;
  enemy.cd = Math.max(0, enemy.cd - dt);

  let mx = 0;
  let mz = 0;
  let attack = false;
  const wantAttack = enemy.cd <= 0 && dist <= def.reach;

  if (def.ranged) {
    if (dist > 16) { mx = nx; mz = nz; }
    else if (dist < 9) { mx = -nx; mz = -nz; }
    else { mx = -nz * 0.6; mz = nx * 0.6; }
    if (wantAttack) { attack = true; enemy.cd = def.every; }
  } else {
    if (dist > def.reach * 0.75) { mx = nx; mz = nz; }
    if (wantAttack) { attack = true; enemy.cd = def.every; }
    else if (dist < def.reach * 0.6) { mx = -nx * 0.35; mz = -nz * 0.35; }
  }
  if (def.boss) {
    enemy.phase = enemy.phase || 0;
    enemy.phase += dt;
    mx += Math.cos(enemy.phase * 1.6) * 0.35;
    mz += Math.sin(enemy.phase * 1.6) * 0.35;
  }
  return { mx, mz, attack, dist, nx, nz, speed: def.speed * (def.boss ? 1 + (1 - enemy.hp / enemy.maxHp) * 0.4 : 1) };
}

export function difficultyFor(state) {
  return 1 + Math.min(1.6, (state.day - 1) * 0.07 + (state.level - 1) * 0.04);
}

export function solveMovement(fromX, fromZ, mx, mz, speed, dt) {
  const len = Math.hypot(mx, mz) || 1;
  return { x: fromX + (mx / len) * speed * dt, z: fromZ + (mz / len) * speed * dt };
}
