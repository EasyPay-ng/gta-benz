// NOVA HIGH — effects: blast rings, sparks, beams, dust, fire and explosions.
// Pooled meshes and one Points cloud; no per-frame allocation in the hot path.

import * as THREE from 'three';
import { glowTexture } from './textures.js';
import { clamp, randRange } from './util.js';

export function createFX(scene) {
  const rings = [];
  const ringGeo = new THREE.RingGeometry(0.35, 0.55, 32);
  for (let i = 0; i < 14; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0x38f2ff, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
    const mesh = new THREE.Mesh(ringGeo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.visible = false;
    scene.add(mesh);
    rings.push({ mesh, life: 0, maxLife: 0.6, maxRadius: 6, color: 0x38f2ff });
  }

  const beams = [];
  const beamGeo = new THREE.CylinderGeometry(0.14, 0.14, 1, 8, 1, true);
  for (let i = 0; i < 6; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0x38f2ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
    const mesh = new THREE.Mesh(beamGeo, mat);
    mesh.visible = false;
    scene.add(mesh);
    beams.push({ mesh, life: 0, maxLife: 0.18 });
  }

  const SPARKS = 420;
  const sparkGeo = new THREE.BufferGeometry();
  const positions = new Float32Array(SPARKS * 3);
  const colors = new Float32Array(SPARKS * 3);
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  sparkGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const sparkMat = new THREE.PointsMaterial({
    size: 0.22, vertexColors: true, transparent: true, opacity: 0.95,
    blending: THREE.AdditiveBlending, depthWrite: false, map: glowTexture(),
  });
  const points = new THREE.Points(sparkGeo, sparkMat);
  points.frustumCulled = false;
  scene.add(points);
  const sparkState = [];
  for (let i = 0; i < SPARKS; i++) sparkState.push({ life: 0, vx: 0, vy: 0, vz: 0, x: 0, y: 0, z: 0 });
  let sparkCursor = 0;

  const puffs = [];
  const puffGeo = new THREE.SphereGeometry(0.5, 8, 6);
  for (let i = 0; i < 12; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: 0xb9c2cc, transparent: true, opacity: 0, depthWrite: false });
    const mesh = new THREE.Mesh(puffGeo, mat);
    mesh.visible = false;
    scene.add(mesh);
    puffs.push({ mesh, life: 0, maxLife: 0.7, scale: 1 });
  }

  const fires = [];
  const fireGeo = new THREE.ConeGeometry(0.55, 1.8, 7);
  const fireMat = new THREE.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  const smokeMat = new THREE.MeshBasicMaterial({ color: 0x2a2a2e, transparent: true, opacity: 0.5, depthWrite: false });

  function ring(pos, color = 0x38f2ff, maxRadius = 6, life = 0.55) {
    const r = rings.find((x) => x.life <= 0) || rings[0];
    r.life = life;
    r.maxLife = life;
    r.maxRadius = maxRadius;
    r.mesh.position.copy(pos);
    r.mesh.position.y = Math.max(0.12, pos.y + 0.06);
    r.mesh.material.color.setHex(color);
    r.mesh.scale.setScalar(0.4);
    r.mesh.visible = true;
    return r;
  }

  function sparks(pos, color = 0xffd76a, count = 16, power = 6) {
    for (let i = 0; i < count; i++) {
      const idx = sparkCursor % SPARKS;
      sparkCursor += 1;
      const s = sparkState[idx];
      s.life = randRange(Math.random, 0.25, 0.7);
      s.maxLife = s.life;
      s.x = pos.x;
      s.y = pos.y + 0.9;
      s.z = pos.z;
      const a = Math.random() * Math.PI * 2;
      const up = randRange(Math.random, 0.1, 1);
      s.vx = Math.cos(a) * power * randRange(Math.random, 0.3, 1);
      s.vy = up * power * 0.9;
      s.vz = Math.sin(a) * power * randRange(Math.random, 0.3, 1);
      const c = new THREE.Color(color);
      colors[idx * 3] = c.r;
      colors[idx * 3 + 1] = c.g;
      colors[idx * 3 + 2] = c.b;
    }
    sparkGeo.attributes.color.needsUpdate = true;
  }

  function beam(from, to, color = 0x7ff6ff) {
    const b = beams.find((x) => x.life <= 0) || beams[0];
    const dir = new THREE.Vector3().subVectors(to, from);
    const len = dir.length();
    if (len < 0.1) return b;
    b.mesh.position.copy(from).addScaledVector(dir, 0.5);
    b.mesh.scale.set(1, len, 1);
    b.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    b.mesh.material.color.setHex(color);
    b.mesh.material.opacity = 0.9;
    b.mesh.visible = true;
    b.life = 0.18;
    b.maxLife = 0.18;
    return b;
  }

  function puff(pos, color = 0xb9c2cc, scale = 1.4) {
    const p = puffs.find((x) => x.life <= 0) || puffs[0];
    p.life = 0.65;
    p.maxLife = 0.65;
    p.scale = scale;
    p.mesh.position.copy(pos);
    p.mesh.material.color.setHex(color);
    p.mesh.material.opacity = 0.5;
    p.mesh.scale.setScalar(scale * 0.4);
    p.mesh.visible = true;
    return p;
  }

  function explosion(pos, color = 0xffa14a) {
    ring(pos, color, 9, 0.7);
    sparks(pos, color, 28, 11);
    puff(pos, 0x2a2a2e, 2.6);
    puff(pos, 0xffb347, 1.8);
  }

  function addFire(x, z) {
    const group = new THREE.Group();
    const flames = [];
    for (let i = 0; i < 5; i++) {
      const f = new THREE.Mesh(fireGeo, fireMat.clone());
      f.position.set(randRange(Math.random, -1, 1), 0.9, randRange(Math.random, -1, 1));
      f.scale.setScalar(randRange(Math.random, 0.6, 1.2));
      group.add(f);
      flames.push(f);
    }
    for (let i = 0; i < 3; i++) {
      const s = new THREE.Mesh(new THREE.ConeGeometry(0.7, 2.6, 6), smokeMat.clone());
      s.position.set(randRange(Math.random, -0.8, 0.8), 2.6, randRange(Math.random, -0.8, 0.8));
      group.add(s);
    }
    const light = new THREE.PointLight(0xff8a3a, 2.2, 18, 2);
    light.position.set(0, 1.6, 0);
    group.add(light);
    group.position.set(x, 0.2, z);
    scene.add(group);
    const handle = { group, light, flames, t: Math.random() * 5, out: false };
    fires.push(handle);
    return handle;
  }

  function extinguish(handle) {
    if (!handle) return;
    handle.out = true;
    puff(handle.group.position, 0xdfe9f2, 2.2);
    sparks(handle.group.position, 0x8fd8ff, 12, 4);
  }

  function update(dt) {
    for (const r of rings) {
      if (r.life <= 0) continue;
      r.life -= dt;
      const t = 1 - clamp(r.life / r.maxLife, 0, 1);
      const s = 0.4 + t * r.maxRadius;
      r.mesh.scale.setScalar(s);
      r.mesh.material.opacity = (1 - t) * 0.85;
      if (r.life <= 0) r.mesh.visible = false;
    }
    for (const b of beams) {
      if (b.life <= 0) continue;
      b.life -= dt;
      b.mesh.material.opacity = Math.max(0, b.life / b.maxLife) * 0.85;
      if (b.life <= 0) b.mesh.visible = false;
    }
    for (const p of puffs) {
      if (p.life <= 0) continue;
      p.life -= dt;
      const t = 1 - clamp(p.life / p.maxLife, 0, 1);
      p.mesh.scale.setScalar(p.scale * (0.4 + t * 1.9));
      p.mesh.material.opacity = (1 - t) * 0.45;
      p.mesh.position.y += dt * 0.8;
      if (p.life <= 0) p.mesh.visible = false;
    }

    let anySpark = false;
    for (let i = 0; i < SPARKS; i++) {
      const s = sparkState[i];
      if (s.life <= 0) {
        positions[i * 3 + 1] = -999;
        continue;
      }
      anySpark = true;
      s.life -= dt;
      s.vy -= 16 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      if (s.y < 0.05) { s.y = 0.05; s.vy *= -0.35; s.vx *= 0.7; s.vz *= 0.7; }
      positions[i * 3] = s.x;
      positions[i * 3 + 1] = s.y;
      positions[i * 3 + 2] = s.z;
    }
    sparkGeo.attributes.position.needsUpdate = true;
    points.visible = anySpark;

    for (const f of fires) {
      if (f.out) {
        f.group.visible = false;
        f.light.intensity = 0;
        continue;
      }
      f.t += dt;
      f.flames.forEach((flame, i) => {
        const s = 0.75 + Math.sin(f.t * 9 + i * 1.7) * 0.22;
        flame.scale.y = s * 1.25;
        flame.scale.x = 0.8 + Math.sin(f.t * 12 + i) * 0.2;
        flame.position.y = 0.8 + Math.sin(f.t * 7 + i) * 0.15;
      });
      f.light.intensity = 1.8 + Math.sin(f.t * 13) * 0.7;
    }
  }

  return {
    update, ring, sparks, beam, puff, explosion, addFire, extinguish,
    fires,
  };
}
