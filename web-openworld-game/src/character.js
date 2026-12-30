// NOVA HIGH — stylised humanoid rig, costumes and animation.
// One rig serves students, civilians, heroes, thugs and the boss.

import * as THREE from 'three';
import { clamp, lerp } from './util.js';

const geo = {
  torso: new THREE.BoxGeometry(0.62, 0.72, 0.34),
  chest: new THREE.BoxGeometry(0.66, 0.34, 0.36),
  hips: new THREE.BoxGeometry(0.5, 0.26, 0.3),
  head: new THREE.BoxGeometry(0.34, 0.38, 0.34),
  hair: new THREE.BoxGeometry(0.38, 0.12, 0.38),
  arm: new THREE.BoxGeometry(0.16, 0.44, 0.16),
  forearm: new THREE.BoxGeometry(0.14, 0.4, 0.14),
  hand: new THREE.BoxGeometry(0.16, 0.14, 0.16),
  leg: new THREE.BoxGeometry(0.2, 0.46, 0.2),
  shin: new THREE.BoxGeometry(0.18, 0.44, 0.18),
  foot: new THREE.BoxGeometry(0.22, 0.12, 0.32),
  emblem: new THREE.CircleGeometry(0.11, 12),
  eye: new THREE.BoxGeometry(0.07, 0.04, 0.02),
  cape: new THREE.PlaneGeometry(1.15, 1.9, 4, 8),
};

const KIND = {
  student: { skin: 0x7a5236, shirt: 0xf1ead8, top: 0x1d2f5c, legs: 0x232936, shoes: 0x15181f, hair: 0x141013 },
  civilian: { skin: 0x8a5f3c, shirt: 0xd9c9a8, top: 0x6a4b3a, legs: 0x2f3442, shoes: 0x1c1c20, hair: 0x2a1c14 },
  teacher: { skin: 0x6d4630, shirt: 0xe8e2d2, top: 0x5a4632, legs: 0x33313a, shoes: 0x201d1c, hair: 0x1a1410 },
  principal: { skin: 0x6a4a33, shirt: 0xf2ead6, top: 0x2f3b52, legs: 0x24283a, shoes: 0x1a1a1e, hair: 0x2c2a28 },
  friend: { skin: 0x7f5638, shirt: 0xff9ac0, top: 0x3c2a52, legs: 0x2b2f42, shoes: 0x1a1a20, hair: 0x2b1b12 },
  thug: { skin: 0x6a4a34, shirt: 0x2a2a30, top: 0x3b2f3f, legs: 0x1e2028, shoes: 0x121216, hair: 0x101014, trim: 0xc94f4f },
  gunner: { skin: 0x6a4a34, shirt: 0x333a44, top: 0x2c3340, legs: 0x1c1f26, shoes: 0x121216, hair: 0x101014, trim: 0xffb23d },
  brute: { skin: 0x6a4a34, shirt: 0x3a4a3c, top: 0x2f3f34, legs: 0x20261f, shoes: 0x111511, hair: 0x0d0d0f, trim: 0x9cff5e },
  boss: { skin: 0x2a2330, shirt: 0x120f18, top: 0x160f24, legs: 0x0d0a12, shoes: 0x09070c, hair: 0x08060b, trim: 0xb56bff, glow: true },
  hostage: { skin: 0x9a6a44, shirt: 0xe6dcc4, top: 0x8a7a62, legs: 0x3a3a44, shoes: 0x222228, hair: 0x241812 },
};

function mat(color = 0xffffff, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0.05, ...extra });
}

export function createCharacter(opts = {}) {
  const group = new THREE.Group();
  const kind = opts.kind || 'student';
  const cfg = { ...KIND[kind] };
  const scale = opts.scale || (kind === 'brute' ? 1.28 : kind === 'boss' ? 1.65 : 1);

  const mats = {
    skin: mat(cfg.skin),
    shirt: mat(cfg.shirt),
    top: mat(cfg.top),
    legs: mat(cfg.legs),
    shoes: mat(cfg.shoes),
    hair: mat(cfg.hair),
    trim: mat(cfg.trim || 0xffffff),
  };
  const heroSuit = { suit: 0x1b2a6b, accent: 0x38f2ff, cape: 0xe9305f, emblem: 0xffe75e };
  const isHero = kind === 'hero';
  if (isHero) {
    mats.top.color.setHex(heroSuit.suit);
    mats.legs.color.setHex(heroSuit.suit);
    mats.shirt.color.setHex(heroSuit.suit);
    mats.trim.color.setHex(heroSuit.accent);
    mats.trim.emissive = new THREE.Color(heroSuit.accent);
    mats.trim.emissiveIntensity = 0.9;
    mats.shoes.color.setHex(0x11182c);
    mats.hair.color.setHex(0x120f14);
  }

  const root = new THREE.Group();
  root.scale.setScalar(scale);
  group.add(root);

  const hips = new THREE.Mesh(geo.hips, mats.legs);
  hips.position.y = 0.92;
  root.add(hips);

  const torso = new THREE.Mesh(geo.torso, mats.top);
  torso.position.y = 1.32;
  root.add(torso);

  const chest = new THREE.Mesh(geo.chest, mats.shirt);
  chest.position.set(0, 1.53, 0.01);
  chest.scale.set(1, 0.9, 1.02);
  root.add(chest);

  const head = new THREE.Mesh(geo.head, mats.skin);
  head.position.y = 1.87;
  root.add(head);

  const hair = new THREE.Mesh(geo.hair, mats.hair);
  hair.position.set(0, 2.04, -0.01);
  root.add(hair);

  // face
  const face = new THREE.Group();
  for (const dx of [-0.08, 0.08]) {
    const eye = new THREE.Mesh(geo.eye, isHero ? mats.trim : mat(0x141414));
    eye.position.set(dx, 1.9, 0.176);
    face.add(eye);
  }
  if (isHero) {
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.09, 0.02), mats.trim);
    visor.position.set(0, 1.93, 0.18);
    face.add(visor);
    const emblem = new THREE.Mesh(geo.emblem, mat(heroSuit.emblem, { emissive: heroSuit.emblem, emissiveIntensity: 0.5 }));
    emblem.position.set(0, 1.5, 0.19);
    face.add(emblem);
  }
  if (kind === 'principal') {
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.3, 0.02), mat(0x9c2a3a));
    tie.position.set(0, 1.44, 0.19);
    face.add(tie);
  }
  root.add(face);

  const shoulderL = new THREE.Group();
  shoulderL.position.set(-0.4, 1.6, 0);
  const upperArmL = new THREE.Mesh(geo.arm, mats.shirt);
  upperArmL.position.y = -0.2;
  shoulderL.add(upperArmL);
  const foreArmL = new THREE.Group();
  foreArmL.position.y = -0.42;
  const foreL = new THREE.Mesh(geo.forearm, mats.skin);
  foreL.position.y = -0.18;
  foreArmL.add(foreL);
  const handL = new THREE.Mesh(geo.hand, mats.skin);
  handL.position.y = -0.4;
  foreArmL.add(handL);
  shoulderL.add(foreArmL);
  root.add(shoulderL);

  const shoulderR = shoulderL.clone();
  shoulderR.position.x = 0.4;
  shoulderR.scale.x = -1;
  root.add(shoulderR);

  const hipL = new THREE.Group();
  hipL.position.set(-0.15, 0.86, 0);
  const thighL = new THREE.Mesh(geo.leg, mats.legs);
  thighL.position.y = -0.23;
  hipL.add(thighL);
  const kneeL = new THREE.Group();
  kneeL.position.y = -0.46;
  const shinL = new THREE.Mesh(geo.shin, mats.legs);
  shinL.position.y = -0.22;
  kneeL.add(shinL);
  const footL = new THREE.Mesh(geo.foot, mats.shoes);
  footL.position.set(0, -0.46, 0.05);
  kneeL.add(footL);
  hipL.add(kneeL);
  root.add(hipL);

  const hipR = hipL.clone();
  hipR.position.x = 0.15;
  const kneeR = hipR.children.find((c) => c.isGroup) || hipR.children[1];
  root.add(hipR);

  // cape for the hero
  let cape = null;
  if (isHero) {
    const capeMat = new THREE.MeshStandardMaterial({
      color: heroSuit.cape, roughness: 0.9, side: THREE.DoubleSide,
      emissive: heroSuit.cape, emissiveIntensity: 0.05,
    });
    cape = new THREE.Mesh(geo.cape, capeMat);
    cape.position.set(0, 1.5, -0.24);
    cape.rotation.x = 0.18;
    root.add(cape);
    mats.cape = capeMat;
    cape.userData.base = cape.geometry.attributes.position.array.slice();
  }

  if (kind === 'gunner') {
    const gun = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.5), mat(0x22262e));
    gun.position.set(0.38, 1.42, 0.28);
    root.add(gun);
  }

  const state = {
    phase: Math.random() * Math.PI * 2,
    punch: 0,
    hurt: 0,
    capeT: 0,
    hero: isHero,
  };

  function setSuit(suit) {
    if (!isHero) return;
    mats.top.color.setHex(suit.suit);
    mats.legs.color.setHex(suit.suit);
    mats.shirt.color.setHex(suit.suit);
    mats.trim.color.setHex(suit.accent);
    mats.trim.emissive.setHex(suit.accent);
    if (mats.cape) {
      mats.cape.color.setHex(suit.cape);
      mats.cape.emissive.setHex(suit.cape);
    }
    const emblem = face.children.find((c) => c.geometry === geo.emblem);
    if (emblem) {
      emblem.material.color.setHex(suit.emblem);
      emblem.material.emissive.setHex(suit.emblem);
    }
  }

  function punch() {
    state.punch = 0.28;
  }

  function hurt() {
    state.hurt = 0.22;
  }

  function update(dt, motion = {}) {
    const speed = motion.speed || 0;
    const grounded = motion.grounded !== false;
    const running = speed > 0.2;
    state.phase += dt * (2.2 + speed * 1.15);
    state.punch = Math.max(0, state.punch - dt);
    state.hurt = Math.max(0, state.hurt - dt);

    const swing = running ? clamp(speed / 8, 0.25, 1) : 0;
    const legAmp = 0.55 * swing;
    hipL.rotation.x = Math.sin(state.phase) * legAmp;
    hipR.rotation.x = -Math.sin(state.phase) * legAmp;
    kneeL.rotation.x = Math.max(0, -Math.cos(state.phase)) * 0.5 * swing;
    kneeR.rotation.x = Math.max(0, Math.cos(state.phase)) * 0.5 * swing;

    shoulderL.rotation.x = -Math.sin(state.phase) * legAmp * 0.9;
    shoulderR.rotation.x = Math.sin(state.phase) * legAmp * 0.9;
    shoulderL.rotation.z = 0.06 + Math.sin(state.phase * 0.5) * 0.02;
    shoulderR.rotation.z = -0.06 - Math.sin(state.phase * 0.5) * 0.02;

    const bob = running ? Math.abs(Math.sin(state.phase)) * 0.05 : Math.sin(state.phase * 0.6) * 0.012;
    root.position.y = bob;
    torso.rotation.x = running ? 0.08 : 0.02;

    if (!grounded) {
      hipL.rotation.x = -0.5;
      hipR.rotation.x = 0.25;
      kneeL.rotation.x = 0.7;
      kneeR.rotation.x = 0.35;
      shoulderL.rotation.z = 0.5;
      shoulderR.rotation.z = -0.5;
    }

    if (state.punch > 0) {
      const t = 1 - state.punch / 0.28;
      shoulderR.rotation.x = -1.4 * Math.sin(t * Math.PI);
      shoulderR.rotation.z = -0.16;
      foreArmL.rotation.x = 0.2;
    }

    const hurtLevel = state.hurt / 0.22;
    for (const key of ['top', 'shirt', 'skin', 'legs']) {
      const m = mats[key];
      if (!m.emissive) continue;
      if (isHero || key !== 'top') {
        m.emissiveIntensity = hurtLevel * 1.4;
        m.emissive.setHex(hurtLevel > 0.01 ? 0xff2d55 : 0x000000);
      }
    }

    if (cape) {
      state.capeT += dt * (2 + speed * 0.9);
      const pos = cape.geometry.attributes.position;
      const base = cape.userData.base;
      for (let i = 0; i < pos.count; i++) {
        const x = base[i * 3];
        const y = base[i * 3 + 1];
        const t = (y + 0.95) / 1.9;
        const flutter = Math.sin(state.capeT * 2.2 + t * 5 + x * 3) * 0.08 * t;
        const drag = speed * 0.02 * t;
        pos.setZ(i, base[i * 3 + 2] - drag + flutter);
        pos.setX(i, x * (1 + t * 0.25));
      }
      pos.needsUpdate = true;
      cape.rotation.x = 0.12 + Math.min(0.7, speed * 0.035) + Math.sin(state.capeT) * 0.03;
    }
  }

  function setKind(newKind) {
    // used by the player when changing identity: swaps the visual scale/suit instantly
    const target = KIND[newKind] || KIND.student;
    Object.entries(target).forEach(([key, value]) => {
      if (key === 'trim' || key === 'glow') return;
      if (mats[key]) mats[key].color.setHex(value);
    });
    root.scale.setScalar(newKind === 'hero' ? 1.04 : scale);
  }

  group.userData.rig = { root, mats, state };
  return {
    group,
    root,
    mats,
    setSuit,
    setKind,
    punch,
    hurt,
    update,
    isHero,
    height: 2.0 * scale,
    state,
  };
}
