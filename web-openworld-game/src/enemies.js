// NOVA HIGH — enemies in 3D: rigs, movement, attacks and projectiles.

import * as THREE from 'three';
import { createCharacter } from './character.js';
import { enemyThink } from './combat.js';
import { ENEMY_TYPES } from './data.js';
import { glowTexture } from './textures.js';

export function createEnemies(scene, world, fx, audio, hooks = {}) {
  const active = [];
  const projectiles = [];
  const projGeo = new THREE.SphereGeometry(0.22, 8, 8);
  const projMat = new THREE.MeshBasicMaterial({ color: 0xffb23d });

  function spawn(data, y = 0) {
    if (data.rig) return data.rig;
    const rig = createCharacter({ kind: data.kind });
    rig.group.position.set(data.x, y, data.z);
    scene.add(rig.group);
    const rec = { data, rig, y, t: Math.random() * 6, dead: false };
    data.rig = rec;
    data.y = y;
    active.push(rec);
    return rec;
  }

  function spawnForCrime(crime) {
    for (const e of crime.enemies) {
      if (!e.synced) {
        e.synced = true;
        spawn(e, crime.anchorY || 0);
      }
    }
  }

  function fire(rec, def, px, pz, py) {
    const origin = new THREE.Vector3(rec.data.x, (rec.data.y || 0) + 1.4, rec.data.z);
    const target = new THREE.Vector3(px, py + 1.1, pz);
    const dir = target.sub(origin).normalize();
    const mesh = new THREE.Mesh(projGeo, projMat.clone());
    mesh.material.color.setHex(def.boss ? 0xb56bff : 0xffb23d);
    mesh.add(new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: def.boss ? 0xb56bff : 0xffb23d, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })));
    mesh.position.copy(origin);
    scene.add(mesh);
    projectiles.push({ mesh, dir, speed: def.boss ? 26 : 22, life: 3.5, dmg: def.damage });
    if (audio) audio.sfx('blast');
  }

  function update(dt, player, state) {
    for (let i = active.length - 1; i >= 0; i--) {
      const rec = active[i];
      const d = rec.data;
      if (d.dead) {
        rec.rig.group.visible = false;
        scene.remove(rec.rig.group);
        active.splice(i, 1);
        continue;
      }
      const def = ENEMY_TYPES[d.kind];
      const px = player.p.pos.x;
      const py = player.p.pos.y;
      const pz = player.p.pos.z;
      const think = enemyThink(d, px, pz, dt);

      if (!def.flying) {
        const nx = d.x + think.mx * think.speed * dt;
        const nz = d.z + think.mz * think.speed * dt;
        const probe = new THREE.Vector3(nx, (d.y || 0) + 0.1, nz);
        world.collide(probe, def.radius || 0.45, 1.7);
        d.x = probe.x;
        d.z = probe.z;
      } else {
        d.x += think.mx * think.speed * dt;
        d.z += think.mz * think.speed * dt;
      }

      rec.t += dt;
      const bob = def.flying ? Math.sin(rec.t * 3) * 0.35 : 0;
      rec.rig.group.position.set(d.x, (d.y || 0) + (def.flying ? 3.4 : 0) + bob, d.z);
      const face = Math.atan2(px - d.x, pz - d.z);
      rec.rig.group.rotation.y = face;
      rec.rig.update(dt, { speed: think.speed, grounded: !def.flying });

      if (d.hitFlash > 0) d.hitFlash = Math.max(0, d.hitFlash - dt);
      if (think.attack) {
        if (def.ranged) {
          fire(rec, def, px, pz, py);
        } else if (think.dist < def.reach + 0.6) {
          if (hooks.onPlayerHit) hooks.onPlayerHit(def.damage, d.kind);
          if (audio) audio.sfx('punch');
          rec.rig.punch();
        }
      }
    }

    for (let i = projectiles.length - 1; i >= 0; i--) {
      const p = projectiles[i];
      p.life -= dt;
      p.mesh.position.addScaledVector(p.dir, p.speed * dt);
      const dx = p.mesh.position.x - player.p.pos.x;
      const dy = p.mesh.position.y - (player.p.pos.y + 1.1);
      const dz = p.mesh.position.z - player.p.pos.z;
      if (Math.hypot(dx, dy, dz) < 1.15) {
        if (hooks.onPlayerHit) hooks.onPlayerHit(p.dmg, 'projectile');
        if (fx) fx.sparks(p.mesh.position, 0xffb23d, 10, 4);
        p.life = 0;
      }
      if (p.life <= 0) {
        scene.remove(p.mesh);
        projectiles.splice(i, 1);
      }
    }
  }

  function hitTest(origin, dir, range, arcCos, damage, kindLabel) {
    const hits = [];
    for (const rec of active) {
      const d = rec.data;
      if (d.dead) continue;
      const dx = d.x - origin.x;
      const dz = d.z - origin.z;
      const dy = Math.abs(((d.y || 0) + 1) - origin.y);
      if (dy > 3.2) continue;
      const dist = Math.hypot(dx, dz);
      if (dist > range) continue;
      const dot = (dx * dir.x + dz * dir.z) / (dist || 1);
      if (dot < arcCos) continue;
      d.hp = Math.max(0, d.hp - damage);
      rec.rig.hurt();
      if (fx) fx.sparks(new THREE.Vector3(d.x, (d.y || 0) + 1.3, d.z), 0xffd76a, 12, 5);
      if (d.hp <= 0) {
        d.dead = true;
        if (hooks.onKill) hooks.onKill(d, kindLabel || 'hit');
        if (fx) fx.explosion(new THREE.Vector3(d.x, (d.y || 0) + 1, d.z), 0xff9a3d);
      }
      hits.push(d);
    }
    return hits;
  }

  function damageRadius(pos, radius, damage, kindLabel) {
    const hits = [];
    for (const rec of active) {
      const d = rec.data;
      if (d.dead) continue;
      const dist = Math.hypot(d.x - pos.x, d.z - pos.z);
      if (dist > radius) continue;
      if (Math.abs((d.y || 0) - pos.y) > 4) continue;
      d.hp = Math.max(0, d.hp - damage);
      rec.rig.hurt();
      if (d.hp <= 0) {
        d.dead = true;
        if (hooks.onKill) hooks.onKill(d, kindLabel || 'slam');
        if (fx) fx.explosion(new THREE.Vector3(d.x, (d.y || 0) + 1, d.z), 0xff9a3d);
      }
      hits.push(d);
    }
    return hits;
  }

  function nearestTo(x, z, radius = 4) {
    let best = null;
    let bestD = radius;
    for (const rec of active) {
      const d = rec.data;
      if (d.dead) continue;
      const dist = Math.hypot(d.x - x, d.z - z);
      if (dist < bestD) { bestD = dist; best = rec; }
    }
    return best;
  }

  function clear() {
    for (const rec of active) scene.remove(rec.rig.group);
    active.length = 0;
    for (const p of projectiles) scene.remove(p.mesh);
    projectiles.length = 0;
  }

  return { spawn, spawnForCrime, update, hitTest, damageRadius, nearestTo, clear, active, projectiles };
}
