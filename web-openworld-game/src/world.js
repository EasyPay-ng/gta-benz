// NOVA HIGH — the 3D city: ground, roads, buildings, interiors, sky and light.
// Built once from the pure city data in worldgen.js; also owns collision queries.

import * as THREE from 'three';
import {
  asphaltTexture, pavementTexture, grassTexture, roofTexture, facadeTexture,
  courtTexture, interiorFloorTexture, glowTexture, signTexture, posterTexture,
} from './textures.js';
import { clamp, lerp, smoothstep } from './util.js';

const CELL = 16;

export function createWorld(scene, city) {
  scene.background = new THREE.Color(0x070d1a);
  scene.fog = new THREE.Fog(0x0a1424, 150, 520);

  const root = new THREE.Group();
  scene.add(root);

  const colliders = [];
  const grid = new Map();
  const facadeMats = [];
  const lampMats = [];
  const windowMats = [];
  const interiorLights = [];
  const castSpots = {};
  let tvMaterial = null;
  let tvMesh = null;

  // --- shared materials ----------------------------------------------------
  const M = {
    asphalt: new THREE.MeshStandardMaterial({ map: asphaltTexture(), color: 0xb9bec8, roughness: 0.96, metalness: 0.02 }),
    pavement: new THREE.MeshStandardMaterial({ map: pavementTexture(), color: 0xd8d6cf, roughness: 0.9 }),
    grass: new THREE.MeshStandardMaterial({ map: grassTexture(), color: 0x9fd18c, roughness: 1 }),
    roof: new THREE.MeshStandardMaterial({ map: roofTexture(), color: 0x8f939b, roughness: 0.95 }),
    court: new THREE.MeshStandardMaterial({ map: courtTexture(), color: 0xffffff, roughness: 0.95 }),
    floor: new THREE.MeshStandardMaterial({ map: interiorFloorTexture(), color: 0xffffff, roughness: 0.85 }),
    wall: new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.9 }),
    wallDark: new THREE.MeshStandardMaterial({ color: 0x6a7c8c, roughness: 0.85 }),
    ceiling: new THREE.MeshStandardMaterial({ color: 0xf2efe8, roughness: 0.95, side: THREE.DoubleSide }),
    wood: new THREE.MeshStandardMaterial({ color: 0x7a5230, roughness: 0.8 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x9aa4b2, roughness: 0.55, metalness: 0.5 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x1a2230, roughness: 0.8 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x8fd8ff, emissive: 0x56c9ff, emissiveIntensity: 0.35, roughness: 0.2, transparent: true, opacity: 0.6 }),
    board: new THREE.MeshStandardMaterial({ color: 0x1d4032, roughness: 0.95 }),
    trunk: new THREE.MeshStandardMaterial({ color: 0x5b4632, roughness: 1 }),
    leaves: new THREE.MeshStandardMaterial({ color: 0x3f7d43, roughness: 1 }),
    lamp: new THREE.MeshStandardMaterial({ color: 0x2a3240, roughness: 0.7, metalness: 0.4 }),
    bulb: new THREE.MeshStandardMaterial({ color: 0xfff0c4, emissive: 0xffd88a, emissiveIntensity: 1.4 }),
    white: new THREE.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.9 }),
  };
  lampMats.push(M.bulb);

  // -------------------------------------------------------------------------
  // collision bookkeeping
  // -------------------------------------------------------------------------
  function addCollider(minX, maxX, minZ, maxZ, minY, maxY, deck = false) {
    const c = { minX, maxX, minZ, maxZ, minY, maxY, deck };
    colliders.push(c);
    const x0 = Math.floor(minX / CELL);
    const x1 = Math.floor(maxX / CELL);
    const z0 = Math.floor(minZ / CELL);
    const z1 = Math.floor(maxZ / CELL);
    for (let x = x0; x <= x1; x++) {
      for (let z = z0; z <= z1; z++) {
        const key = `${x},${z}`;
        if (!grid.has(key)) grid.set(key, []);
        grid.get(key).push(c);
      }
    }
    return c;
  }

  function boxCollider(b, pad = 0) {
    return addCollider(b.minX - pad, b.maxX + pad, b.minZ - pad, b.maxZ + pad, 0, b.h);
  }

  function near(x, z, radius) {
    const out = new Set();
    const x0 = Math.floor((x - radius) / CELL);
    const x1 = Math.floor((x + radius) / CELL);
    const z0 = Math.floor((z - radius) / CELL);
    const z1 = Math.floor((z + radius) / CELL);
    for (let gx = x0; gx <= x1; gx++) {
      for (let gz = z0; gz <= z1; gz++) {
        const list = grid.get(`${gx},${gz}`);
        if (list) for (const c of list) out.add(c);
      }
    }
    return [...out];
  }

  // -------------------------------------------------------------------------
  // ground + streets
  // -------------------------------------------------------------------------
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), M.asphalt);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = 0;
  root.add(ground);

  for (const block of city.blocks) {
    const pav = new THREE.Mesh(new THREE.BoxGeometry(58, 0.18, 58), block.district === 'park' ? M.grass : M.pavement);
    pav.position.set(block.x, 0.09, block.z);
    pav.receiveShadow = true;
    root.add(pav);
    if (block.district !== 'park') {
      // curb line
      const curb = new THREE.Mesh(new THREE.BoxGeometry(58.6, 0.24, 58.6), M.wallDark);
      curb.position.set(block.x, 0.06, block.z);
      curb.scale.set(1.005, 1, 1.005);
      root.add(curb);
    }
  }

  // lane dashes on every road
  const dashGeo = new THREE.PlaneGeometry(0.5, 4.2);
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xf0e6c8, transparent: true, opacity: 0.55 });
  const dashes = [];
  for (const rx of city.roads.xs) {
    for (let z = -city.half + 6; z < city.half; z += 11) {
      if (city.roads.zs.some((rz) => Math.abs(rz - z) < 12)) continue;
      dashes.push({ x: rx, z, rot: 0 });
    }
  }
  for (const rz of city.roads.zs) {
    for (let x = -city.half + 6; x < city.half; x += 11) {
      if (city.roads.xs.some((rx) => Math.abs(rx - x) < 12)) continue;
      dashes.push({ x, z: rz, rot: Math.PI / 2 });
    }
  }
  const dashMesh = new THREE.InstancedMesh(dashGeo, dashMat, dashes.length);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  dashes.forEach((d, i) => {
    e.set(-Math.PI / 2, 0, d.rot);
    q.setFromEuler(e);
    m4.compose(new THREE.Vector3(d.x, 0.03, d.z), q, new THREE.Vector3(1, 1, 1));
    dashMesh.setMatrixAt(i, m4);
  });
  dashMesh.instanceMatrix.needsUpdate = true;
  root.add(dashMesh);

  // crossings near the school and home
  const zebraGeo = new THREE.PlaneGeometry(0.7, 10);
  const zebraMat = new THREE.MeshBasicMaterial({ color: 0xf4f0e2, transparent: true, opacity: 0.65 });
  for (const spot of [{ x: -216, z: -186 }, { x: -36, z: -186 }, { x: 36, z: 36 }, { x: -216, z: 0 }]) {
    for (let i = 0; i < 7; i++) {
      const stripe = new THREE.Mesh(zebraGeo, zebraMat);
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(spot.x - 4.2 + i * 1.4, 0.04, spot.z);
      root.add(stripe);
    }
  }

  // -------------------------------------------------------------------------
  // buildings
  // -------------------------------------------------------------------------
  function facadeMaterial(variant) {
    const map = facadeTexture(variant).clone();
    map.needsUpdate = true;
    const mat = new THREE.MeshStandardMaterial({
      map, color: 0xffffff, roughness: 0.82, metalness: 0.08,
      emissiveMap: map, emissive: 0xffd9a0, emissiveIntensity: 0,
    });
    facadeMats.push(mat);
    return mat;
  }

  function addBoxMesh(x, z, w, d, h, mat, y = 0) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y + h / 2, z);
    root.add(mesh);
    return mesh;
  }

  const districtVariant = { downtown: 0, residential: 1, commercial: 2, industrial: 3 };

  for (const b of city.buildings) {
    if (b.kind === 'park') continue;
    if (b.kind === 'court') {
      const court = new THREE.Mesh(new THREE.PlaneGeometry(b.w, b.d), M.court);
      court.rotation.x = -Math.PI / 2;
      court.position.set(b.x, 0.24, b.z);
      root.add(court);
      continue;
    }
    if (b.kind === 'gate') {
      buildGate(b);
      continue;
    }
    if (b.id === 'school') { buildSchool(b); continue; }
    if (b.id === 'home') { buildHome(b); continue; }

    const mat = facadeMaterial(districtVariant[b.district] ?? 2);
    const repX = Math.max(1, Math.round(b.w / 9));
    const repY = Math.max(1, Math.round(b.h / 9));
    mat.map.repeat.set(repX, repY);
    mat.emissiveMap.repeat.copy(mat.map.repeat);
    const side = mat;
    const roof = M.roof;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), [side, side, roof, roof, side, side]);
    mesh.position.set(b.x, b.h / 2, b.z);
    root.add(mesh);
    boxCollider(b, 0);

    if (b.h > 26) {
      const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, b.h * 0.12, 6), M.metal);
      antenna.position.set(b.x + b.w * 0.2, b.h + b.h * 0.06, b.z - b.d * 0.2);
      root.add(antenna);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff3355 }));
      tip.position.set(antenna.position.x, b.h + b.h * 0.12, antenna.position.z);
      root.add(tip);
    }

    if (b.kind === 'mall') {
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(16, 4), new THREE.MeshBasicMaterial({
        map: signTexture('MERIDIAN MALL', '#3a1020', '#ffd23d', 'OPEN LATE'), transparent: true,
      }));
      sign.position.set(b.x, b.h * 0.72, b.maxZ + 0.06);
      root.add(sign);
      castSpots.mall = { x: b.x, z: b.z };
    }
    if (b.kind === 'hospital') {
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(14, 3.5), new THREE.MeshBasicMaterial({
        map: signTexture('MERCY GENERAL', '#0b2a2a', '#7fffe0', '24H EMERGENCY'), transparent: true,
      }));
      sign.position.set(b.x, b.h * 0.65, b.maxZ + 0.06);
      root.add(sign);
    }
    if (b.kind === 'police') {
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(13, 3.5), new THREE.MeshBasicMaterial({
        map: signTexture('MCPD', '#0b1a33', '#7fb6ff', 'MERIDIAN CITY POLICE'), transparent: true,
      }));
      sign.position.set(b.x, b.h * 0.6, b.maxZ + 0.06);
      root.add(sign);
    }
    if (b.kind === 'warehouse' || b.kind === 'shop' || b.kind === 'hidden') {
      // rooftop units
      const unit = new THREE.Mesh(new THREE.BoxGeometry(b.w * 0.25, 1.6, b.d * 0.25), M.metal);
      unit.position.set(b.x, b.h + 0.8, b.z);
      root.add(unit);
    }
  }

  function buildGate(b) {
    const pillarGeo = new THREE.BoxGeometry(1.4, b.h, 1.4);
    for (const dx of [-b.w / 2 + 0.7, b.w / 2 - 0.7]) {
      const p = new THREE.Mesh(pillarGeo, M.wallDark);
      p.position.set(b.x + dx, b.h / 2, b.z);
      root.add(p);
      addCollider(b.x + dx - 0.7, b.x + dx + 0.7, b.z - 0.7, b.z + 0.7, 0, b.h);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(b.w, 0.5, 1.1), M.wallDark);
    beam.position.set(b.x, b.h - 0.25, b.z);
    root.add(beam);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(8, 2.1), new THREE.MeshBasicMaterial({
      map: signTexture('NORTHGATE HIGH', '#132a52', '#f6efe2', 'HOME OF THE NOVAS'), transparent: true,
    }));
    sign.position.set(b.x, b.h + 1.2, b.z + 0.1);
    root.add(sign);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.4, 0.2), M.metal);
    post.position.set(b.x, b.h + 1.1, b.z - 0.05);
    root.add(post);
  }

  // -------------------------------------------------------------------------
  // interiors: walls with a doorway, roof you can stand on
  // -------------------------------------------------------------------------
  function buildRoom(it, wallH, opts = {}) {
    const t = 0.45;
    const doorW = it.door.width || 4;
    const doorX = it.door.x;
    const zDoor = it.door.z;
    const wallMat = opts.wallMat || M.wall;

    const wall = (minX, maxX, minZ, maxZ, h = wallH) => {
      const w = maxX - minX;
      const d = maxZ - minZ;
      if (w <= 0.01 || d <= 0.01) return;
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
      mesh.position.set((minX + maxX) / 2, h / 2, (minZ + maxZ) / 2);
      root.add(mesh);
      addCollider(minX, maxX, minZ, maxZ, 0, h);
    };

    // north wall (z = minZ), solid
    wall(it.minX, it.maxX, it.minZ - t / 2, it.minZ + t / 2);
    // south wall with door gap at zDoor
    wall(it.minX, doorX - doorW / 2, zDoor - t / 2, zDoor + t / 2);
    wall(doorX + doorW / 2, it.maxX, zDoor - t / 2, zDoor + t / 2);
    // sides
    wall(it.minX - t / 2, it.minX + t / 2, it.minZ, zDoor);
    wall(it.maxX - t / 2, it.maxX + t / 2, it.minZ, zDoor);
    // door lintel
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(doorW, wallH - 3.1, t), wallMat);
    lintel.position.set(doorX, 3.1 + (wallH - 3.1) / 2, zDoor);
    root.add(lintel);

    // floor
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(it.maxX - it.minX, zDoor - it.minZ), M.floor);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set((it.minX + it.maxX) / 2, 0.21, (it.minZ + zDoor) / 2);
    root.add(floor);
    return { wall, lintel };
  }

  function ceiling(it, y, mat = M.ceiling) {
    const c = new THREE.Mesh(new THREE.PlaneGeometry(it.maxX - it.minX, it.maxZ - it.minZ), mat);
    c.rotation.x = Math.PI / 2;
    c.position.set((it.minX + it.maxX) / 2, y, (it.minZ + it.maxZ) / 2);
    root.add(c);
  }

  function addDesk(x, z, rot = 0) {
    const g = new THREE.Group();
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.75), M.wood);
    top.position.y = 0.74;
    g.add(top);
    for (const dx of [-0.62, 0.62]) {
      for (const dz of [-0.3, 0.3]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, 0.06), M.metal);
        leg.position.set(dx, 0.36, dz);
        g.add(leg);
      }
    }
    const chair = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.06, 0.55), M.dark);
    chair.position.set(0, 0.45, 0.72);
    g.add(chair);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.6, 0.06), M.dark);
    back.position.set(0, 0.75, 1.0);
    g.add(back);
    g.position.set(x, 0.22, z);
    g.rotation.y = rot;
    root.add(g);
    addCollider(x - 0.8, x + 0.8, z - 0.45, z + 0.45, 0.2, 0.8, true);
    return g;
  }

  function buildSchool(b) {
    const it = city.interiors.school;
    const wallH = 8;
    buildRoom(it, wallH);
    ceiling(it, wallH, M.ceiling);
    // roof deck
    const roof = new THREE.Mesh(new THREE.BoxGeometry(b.w, 0.5, b.d), M.roof);
    roof.position.set(b.x, b.h - 0.25, b.z);
    root.add(roof);
    addCollider(b.minX, b.maxX, b.minZ, b.maxZ, b.h - 0.5, b.h, true);
    // parapet
    for (const [px, pz, pw, pd] of [
      [b.x, b.minZ + 0.2, b.w, 0.4], [b.x, b.maxZ - 0.2, b.w, 0.4],
      [b.minX + 0.2, b.z, 0.4, b.d], [b.maxX - 0.2, b.z, 0.4, b.d],
    ]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(pw, 1.1, pd), M.wallDark);
      wall.position.set(px, b.h + 0.55, pz);
      root.add(wall);
    }
    // windows on the north wall (outside face)
    for (let i = 0; i < 5; i++) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.4), M.glass);
      win.position.set(it.minX + 5 + i * 8, 4.6, b.minZ - 0.26);
      win.rotation.y = Math.PI;
      root.add(win);
    }
    // blackboard + clock
    const board = new THREE.Mesh(new THREE.PlaneGeometry(9, 3), M.board);
    board.position.set(b.x, 3.2, it.minZ + 0.26);
    root.add(board);
    const clock = new THREE.Mesh(new THREE.CircleGeometry(0.65, 20), M.white);
    clock.position.set(b.x + 8, 5.4, it.minZ + 0.26);
    root.add(clock);
    // desks
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 4; col++) {
        addDesk(it.minX + 7 + col * 4.4, it.minZ + 5 + row * 3.4);
      }
    }
    // teacher desk
    const tdesk = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1, 0.9), M.wood);
    tdesk.position.set(b.x, 0.72, it.minZ + 3.1);
    root.add(tdesk);
    // lockers
    for (let i = 0; i < 7; i++) {
      const locker = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.1, 0.5), M.metal);
      locker.position.set(it.maxX - 0.7, 1.25, it.minZ + 2.5 + i * 1.2);
      root.add(locker);
    }
    // ceiling lights
    for (let i = 0; i < 4; i++) {
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(4, 1.2), M.bulb);
      panel.rotation.x = Math.PI / 2;
      panel.position.set(b.x - 12 + i * 8, wallH - 0.12, it.minZ + 6);
      root.add(panel);
    }
    const light = new THREE.PointLight(0xfff0d0, 0.9, 30, 1.6);
    light.position.set(b.x, 6.4, it.minZ + 7);
    root.add(light);
    interiorLights.push(light);

    // exterior sign over the door
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.8), new THREE.MeshBasicMaterial({
      map: signTexture('NORTHGATE HIGH', '#132a52', '#f6efe2', 'EST. 1962'), transparent: true,
    }));
    sign.position.set(b.x, 5.4, it.door.z + 0.3);
    root.add(sign);

    castSpots.schoolGate = { x: b.x + 8, z: it.door.z + 7 };
    castSpots.schoolLab = { x: it.maxX - 5, z: it.minZ + 4 };
    castSpots.schoolCourt = { x: b.x - 15, z: b.z + 17 };
    castSpots.schoolPrincipal = { x: b.x - 6, z: it.door.z + 3 };
    castSpots.teacher = { x: b.x, z: it.minZ + 3.6 };
  }

  function buildHome(b) {
    const it = city.interiors.home;
    const wallH = it.ceilY;
    buildRoom(it, wallH, { wallMat: M.wall });
    ceiling(it, wallH);
    // solid mass above the flat, so the roof is reachable but the flat is not
    const mass = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h - wallH, b.d), facadeMaterial(1));
    mass.position.set(b.x, wallH + (b.h - wallH) / 2, b.z);
    root.add(mass);
    addCollider(b.minX, b.maxX, b.minZ, b.maxZ, wallH, b.h, true);

    // bed
    const bed = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.55, 3.2), M.white);
    bed.position.set(it.bed.x, 0.48, it.bed.z);
    root.add(bed);
    const duvet = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.18, 2.1), new THREE.MeshStandardMaterial({ color: 0x2a4a8f, roughness: 0.9 }));
    duvet.position.set(it.bed.x, 0.82, it.bed.z + 0.4);
    root.add(duvet);
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.22, 0.7), M.white);
    pillow.position.set(it.bed.x, 0.86, it.bed.z - 1.1);
    root.add(pillow);
    addCollider(it.bed.x - 1.1, it.bed.x + 1.1, it.bed.z - 1.6, it.bed.z + 1.6, 0, 0.95, true);

    // desk + laptop
    const desk = new THREE.Mesh(new THREE.BoxGeometry(2, 0.08, 0.9), M.wood);
    desk.position.set(it.desk.x, 0.78, it.desk.z);
    root.add(desk);
    for (const dz of [-0.35, 0.35]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.76, 0.08), M.metal);
      leg.position.set(it.desk.x, 0.4, it.desk.z + dz);
      root.add(leg);
    }
    const laptop = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.36, 0.04), M.dark);
    laptop.position.set(it.desk.x, 0.98, it.desk.z);
    laptop.rotation.x = -0.35;
    root.add(laptop);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.28), new THREE.MeshBasicMaterial({ color: 0x38f2ff }));
    screen.position.set(it.desk.x, 1.0, it.desk.z + 0.03);
    screen.rotation.x = -0.35;
    root.add(screen);

    // sofa
    const sofa = new THREE.Mesh(new THREE.BoxGeometry(3, 0.8, 1.1), new THREE.MeshStandardMaterial({ color: 0x4a3f5c, roughness: 0.9 }));
    sofa.position.set(it.minX + 4.5, 0.6, it.minZ + 4);
    root.add(sofa);

    // TV — a real video texture goes here
    tvMaterial = new THREE.MeshBasicMaterial({ map: posterTexture('NOVA', 'MERIDIAN NEWS 9', '#38f2ff') });
    tvMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.6), tvMaterial);
    tvMesh.position.set(b.x + 4, 2.0, it.minZ + 0.28);
    root.add(tvMesh);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(3.1, 1.9, 0.1), M.dark);
    frame.position.set(b.x + 4, 2.0, it.minZ + 0.22);
    root.add(frame);
    const stand = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.7, 0.5), M.wood);
    stand.position.set(b.x + 4, 0.34, it.minZ + 0.5);
    root.add(stand);

    // posters
    for (let i = 0; i < 2; i++) {
      const poster = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.8), new THREE.MeshBasicMaterial({
        map: posterTexture(i ? 'FINALS' : 'NOVA', i ? 'SURVIVE THE WEEK' : 'WHO IS HE?', i ? '#ff7ab6' : '#38f2ff'),
      }));
      poster.position.set(it.maxX - 0.3, 2.1, it.minZ + 5 + i * 2.4);
      poster.rotation.y = -Math.PI / 2;
      root.add(poster);
    }

    const light = new THREE.PointLight(0xffd9a8, 0.8, 16, 1.5);
    light.position.set(b.x, 3, b.z);
    root.add(light);
    interiorLights.push(light);

    // exterior windows on the tower above
    for (let floor = 0; floor < 4; floor++) {
      for (let i = 0; i < 3; i++) {
        const win = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.4), M.glass);
        win.position.set(b.minX + 5 + i * 7, 5 + floor * 3, b.maxZ + 0.26);
        root.add(win);
      }
    }
  }

  // -------------------------------------------------------------------------
  // trees, lamps, street furniture
  // -------------------------------------------------------------------------
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.32, 2.6, 6);
  const leafGeo = new THREE.IcosahedronGeometry(1.9, 0);
  const leafGeo2 = new THREE.IcosahedronGeometry(1.35, 0);
  for (const t of city.trees) {
    const trunk = new THREE.Mesh(trunkGeo, M.trunk);
    trunk.position.set(t.x, 1.3 * t.s, t.z);
    trunk.scale.setScalar(t.s);
    root.add(trunk);
    const crown = new THREE.Mesh(leafGeo, M.leaves);
    crown.position.set(t.x, 3.3 * t.s, t.z);
    crown.scale.setScalar(t.s);
    root.add(crown);
    const crown2 = new THREE.Mesh(leafGeo2, M.leaves);
    crown2.position.set(t.x + 0.9 * t.s, 4.4 * t.s, t.z - 0.6 * t.s);
    crown2.scale.setScalar(t.s);
    root.add(crown2);
  }

  for (const l of city.lamps) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 6.4, 6), M.lamp);
    pole.position.set(l.x, 3.2, l.z);
    root.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 0.12), M.lamp);
    arm.position.set(l.x + l.dir * 0.8, 6.3, l.z);
    root.add(arm);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.22, 0.4), M.bulb);
    head.position.set(l.x + l.dir * 1.55, 6.2, l.z);
    root.add(head);
  }

  // -------------------------------------------------------------------------
  // sky, sun, moon, stars
  // -------------------------------------------------------------------------
  const skyUniforms = {
    topColor: { value: new THREE.Color(0x0a1730) },
    bottomColor: { value: new THREE.Color(0x223a5e) },
    offset: { value: 30 },
    exponent: { value: 0.7 },
  };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(700, 24, 14),
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      vertexShader: `varying vec3 vWorld; void main(){ vec4 wp = modelMatrix * vec4(position,1.0); vWorld = wp.xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `uniform vec3 topColor; uniform vec3 bottomColor; uniform float offset; uniform float exponent; varying vec3 vWorld;
        void main(){ float h = normalize(vWorld + vec3(0.0, offset, 0.0)).y; gl_FragColor = vec4(mix(bottomColor, topColor, max(pow(max(h,0.0), exponent), 0.0)), 1.0); }`,
      side: THREE.BackSide,
      depthWrite: false,
    }),
  );
  scene.add(sky);

  const starGeo = new THREE.BufferGeometry();
  const starCount = 600;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const y = 0.15 + Math.random() * 0.85;
    const r = Math.sqrt(1 - y * y);
    starPos[i * 3] = Math.cos(a) * r * 640;
    starPos[i * 3 + 1] = y * 640;
    starPos[i * 3 + 2] = Math.sin(a) * r * 640;
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({ color: 0xdfe9ff, size: 2.4, transparent: true, opacity: 0 });
  const stars = new THREE.Points(starGeo, starMat);
  scene.add(stars);

  const glow = glowTexture();
  const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xfff0b8, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  sunSprite.scale.setScalar(90);
  scene.add(sunSprite);
  const moonSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xdfe9ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  moonSprite.scale.setScalar(46);
  scene.add(moonSprite);

  const hemi = new THREE.HemisphereLight(0xbcd8ff, 0x3a3a32, 0.9);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff2d8, 1.8);
  sun.position.set(60, 120, 40);
  scene.add(sun);
  const moonLight = new THREE.DirectionalLight(0x89a6ff, 0.25);
  moonLight.position.set(-60, 90, -40);
  scene.add(moonLight);

  // -------------------------------------------------------------------------
  // day / night
  // -------------------------------------------------------------------------
  const stops = [
    { t: 0, top: 0x05070f, bottom: 0x0b1226, fog: 0x070d1a },
    { t: 5 * 60, top: 0x0a1630, bottom: 0x243a5e, fog: 0x0d1830 },
    { t: 6.5 * 60, top: 0x3b2b5e, bottom: 0xff9a6a, fog: 0x7d5a6a },
    { t: 8.5 * 60, top: 0x5aa8ff, bottom: 0xcfe9ff, fog: 0xa9c6d8 },
    { t: 13 * 60, top: 0x3f8fe8, bottom: 0xbfe2ff, fog: 0x9fc4d8 },
    { t: 17 * 60, top: 0x5a7fc0, bottom: 0xffd7a8, fog: 0xb59a86 },
    { t: 19 * 60, top: 0x36204a, bottom: 0xff7a5c, fog: 0x6a4050 },
    { t: 21 * 60, top: 0x0a1330, bottom: 0x1d2b4e, fog: 0x0b1428 },
    { t: 24 * 60, top: 0x05070f, bottom: 0x0b1226, fog: 0x070d1a },
  ];
  const cTop = new THREE.Color();
  const cBottom = new THREE.Color();
  const cFog = new THREE.Color();

  function sampleSky(minutes) {
    const m = ((minutes % 1440) + 1440) % 1440;
    let a = stops[0];
    let b = stops[1];
    for (let i = 0; i < stops.length - 1; i++) {
      if (m >= stops[i].t && m <= stops[i + 1].t) { a = stops[i]; b = stops[i + 1]; break; }
    }
    const t = clamp((m - a.t) / Math.max(1, b.t - a.t), 0, 1);
    cTop.setHex(a.top).lerp(new THREE.Color(b.top), t);
    cBottom.setHex(a.bottom).lerp(new THREE.Color(b.bottom), t);
    cFog.setHex(a.fog).lerp(new THREE.Color(b.fog), t);
    return { t, top: cTop, bottom: cBottom, fog: cFog };
  }

  function update(minutes, focus) {
    const skyS = sampleSky(minutes);
    skyUniforms.topColor.value.copy(skyS.top);
    skyUniforms.bottomColor.value.copy(skyS.bottom);
    scene.fog.color.copy(skyS.fog);
    scene.background.copy(skyS.fog);
    hemi.color.copy(skyS.bottom);
    hemi.groundColor.setHex(0x2b2f2a);

    const hour = minutes / 60;
    const day = clamp(Math.sin(((hour - 6) / 12) * Math.PI), 0, 1);
    const night = 1 - clamp((day - 0.05) * 3, 0, 1);
    sun.intensity = 2.1 * day;
    sun.color.setHSL(0.09 + 0.05 * day, 0.55, 0.62);
    moonLight.intensity = 0.35 * night;
    hemi.intensity = 0.28 + 0.75 * day;
    starMat.opacity = night;
    skyUniforms.offset.value = 30;
    stars.visible = night > 0.02;

    const theta = ((hour - 6) / 12) * Math.PI;
    const sx = Math.cos(theta) * 420;
    const sy = Math.sin(theta) * 420;
    sunSprite.position.set(sx, sy, 200);
    sunSprite.visible = sy > -30;
    sunSprite.material.color.setHex(day > 0.35 ? 0xfff4c8 : 0xffb46a);
    sun.position.set(sx, Math.max(30, sy), 200);

    const mTheta = (((hour + 12) % 24 - 6) / 12) * Math.PI;
    moonSprite.position.set(Math.cos(mTheta) * 420, Math.max(20, Math.sin(mTheta) * 420), -240);
    moonSprite.visible = night > 0.25;

    for (const mat of facadeMats) mat.emissiveIntensity = 0.15 + night * 1.0;
    for (const mat of lampMats) mat.emissiveIntensity = 0.4 + night * 2.2;
    for (const light of interiorLights) light.intensity = 0.7 + night * 0.5;

    if (focus) {
      sun.target.position.copy(focus);
      sun.target.updateMatrixWorld();
    }
  }

  // -------------------------------------------------------------------------
  // collision API
  // -------------------------------------------------------------------------
  function groundAt(x, z, y) {
    let g = 0;
    for (const c of near(x, z, 0.6)) {
      if (c.maxY <= y + 0.62 && c.maxY > g) {
        if (x >= c.minX - 0.25 && x <= c.maxX + 0.25 && z >= c.minZ - 0.25 && z <= c.maxZ + 0.25) g = c.maxY;
      }
    }
    return g;
  }

  function collide(pos, radius, height) {
    let hitWall = false;
    for (let pass = 0; pass < 2; pass++) {
      for (const c of near(pos.x, pos.z, radius + 2)) {
        if (c.deck) continue;
        if (pos.y + height <= c.minY + 0.06) continue;
        if (pos.y >= c.maxY - 0.06) continue;
        const cx = clamp(pos.x, c.minX, c.maxX);
        const cz = clamp(pos.z, c.minZ, c.maxZ);
        let dx = pos.x - cx;
        let dz = pos.z - cz;
        let d = Math.hypot(dx, dz);
        if (d >= radius) continue;
        hitWall = true;
        if (d < 0.0001) {
          const left = pos.x - c.minX;
          const right = c.maxX - pos.x;
          const back = pos.z - c.minZ;
          const front = c.maxZ - pos.z;
          const m = Math.min(left, right, back, front);
          if (m === left) pos.x = c.minX - radius;
          else if (m === right) pos.x = c.maxX + radius;
          else if (m === back) pos.z = c.minZ - radius;
          else pos.z = c.maxZ + radius;
        } else {
          pos.x = cx + (dx / d) * (radius + 0.002);
          pos.z = cz + (dz / d) * (radius + 0.002);
        }
      }
    }
    return { ground: groundAt(pos.x, pos.z, pos.y), hitWall };
  }

  function interiorAt(x, z) {
    for (const key of ['school', 'home']) {
      const it = city.interiors[key];
      if (!it) continue;
      if (x > it.minX && x < it.maxX && z > it.minZ && z < it.maxZ) return { key, ...it };
    }
    return null;
  }

  function raycastDistance(origin, dir, maxDist) {
    // cheap march for camera collision
    for (let d = 1; d < maxDist; d += 0.8) {
      const x = origin.x + dir.x * d;
      const y = origin.y + dir.y * d;
      const z = origin.z + dir.z * d;
      for (const c of near(x, z, 0.2)) {
        if (x > c.minX && x < c.maxX && z > c.minZ && z < c.maxZ && y > c.minY && y < c.maxY) return Math.max(1, d - 0.6);
      }
      if (y < 0.3) return Math.max(1, d - 0.6);
    }
    return maxDist;
  }

  function setTV(texture) {
    if (!tvMaterial) return;
    tvMaterial.map = texture;
    tvMaterial.needsUpdate = true;
  }

  function blink(dt) {
    // subtle pulse on rooftop beacons is handled by materials, cheap and skip-heavy
  }

  return {
    city, scene, root, colliders, M,
    castSpots,
    schoolSeat: city.interiors.school ? { x: city.interiors.school.seat.x, z: city.interiors.school.seat.z } : { x: 0, z: 0 },
    schoolDoor: city.interiors.school ? { x: city.interiors.school.door.x, z: city.interiors.school.door.z } : { x: 0, z: 0 },
    homeBed: city.interiors.home ? { ...city.interiors.home.bed } : { x: 0, z: 0 },
    homeDoor: city.interiors.home ? { x: city.interiors.home.door.x, z: city.interiors.home.door.z } : { x: 0, z: 0 },
    tvMesh,
    update,
    collide,
    groundAt,
    near,
    interiorAt,
    raycastDistance,
    setTV,
    blink,
  };
}
