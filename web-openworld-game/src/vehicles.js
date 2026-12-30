// NOVA HIGH — cars: parked, traffic and getaway vehicles.

import * as THREE from 'three';
import { clamp, randRange } from './util.js';

const COLORS = [0xc0392b, 0x2e6fa8, 0xe0b52c, 0x2f8f6a, 0xd9d9d9, 0x6b4f9e, 0x9a5b32, 0x2b2f3a];

export function createVehicles(scene, world, city, fx, audio) {
  const cars = [];
  const bodyGeo = new THREE.BoxGeometry(1.9, 0.62, 4.1);
  const cabinGeo = new THREE.BoxGeometry(1.66, 0.62, 2.05);
  const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.26, 12);

  function makeCar({ x, z, heading = 0, color = COLORS[0], kind = 'parked' }) {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.45 });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.y = 0.58;
    group.add(body);
    const cabin = new THREE.Mesh(cabinGeo, new THREE.MeshStandardMaterial({ color: 0x101820, roughness: 0.2, metalness: 0.7 }));
    cabin.position.set(0, 1.1, -0.15);
    group.add(cabin);
    for (const [dx, dz] of [[-0.95, 1.3], [0.95, 1.3], [-0.95, -1.35], [0.95, -1.35]]) {
      const wheel = new THREE.Mesh(wheelGeo, new THREE.MeshStandardMaterial({ color: 0x14161a, roughness: 0.9 }));
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(dx, 0.34, dz);
      group.add(wheel);
    }
    const headMat = new THREE.MeshStandardMaterial({ color: 0xfff6d0, emissive: 0xfff0b0, emissiveIntensity: 1.4 });
    for (const dx of [-0.55, 0.55]) {
      const light = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.08), headMat);
      light.position.set(dx, 0.62, 2.06);
      group.add(light);
    }
    const tailMat = new THREE.MeshStandardMaterial({ color: 0xff3b3b, emissive: 0xff2020, emissiveIntensity: 1.1 });
    for (const dx of [-0.62, 0.62]) {
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.06), tailMat);
      tail.position.set(dx, 0.66, -2.06);
      group.add(tail);
    }
    if (kind === 'taxi') {
      const sign = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.26, 0.3), new THREE.MeshStandardMaterial({ color: 0xffd23d, emissive: 0xffb800, emissiveIntensity: 0.8 }));
      sign.position.set(0, 1.5, 0);
      group.add(sign);
    }
    group.position.set(x, 0, z);
    group.rotation.y = heading;
    scene.add(group);
    const car = {
      group, x, z, heading, speed: 0, kind, color, hp: 100, maxHp: 100,
      occupied: false, dead: false, axis: Math.random() < 0.5 ? 'x' : 'z', dir: Math.random() < 0.5 ? 1 : -1,
      color_: color, damageFlash: 0, radius: 1.6,
    };
    cars.push(car);
    return car;
  }

  function spawnParked() {
    city.parking.forEach((spot, i) => {
      makeCar({ x: spot.x, z: spot.z, heading: spot.angle + Math.PI / 2, color: COLORS[i % COLORS.length], kind: i === 2 ? 'taxi' : 'parked' });
    });
  }

  function roadLane(axis, line, dir) {
    const off = 3.2 * dir;
    return axis === 'x' ? { x: line + off, z: 0, heading: dir > 0 ? Math.PI / 2 : -Math.PI / 2, axis } : { x: 0, z: line - off, heading: dir > 0 ? 0 : Math.PI, axis };
  }

  function spawnTraffic(n = 10) {
    for (let i = 0; i < n; i++) {
      const axis = Math.random() < 0.5 ? 'x' : 'z';
      const line = city.roads[axis === 'x' ? 'xs' : 'zs'][Math.floor(Math.random() * 7)];
      const dir = Math.random() < 0.5 ? 1 : -1;
      const pos = roadLane(axis, line, dir);
      const along = randRange(Math.random, -200, 200);
      const car = makeCar({
        x: axis === 'x' ? along : pos.x,
        z: axis === 'z' ? along : pos.z,
        heading: pos.heading,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
        kind: 'traffic',
      });
      car.axis = axis;
      car.line = line;
      car.dir = dir;
      car.speed = randRange(Math.random, 7, 12);
    }
  }

  function spawnGetaway(x, z) {
    return makeCar({ x, z, heading: Math.random() * Math.PI * 2, color: 0x1a1a20, kind: 'getaway' });
  }

  function nearest(x, z, maxDist = 4) {
    let best = null;
    let bestD = maxDist;
    for (const car of cars) {
      if (car.dead) continue;
      const d = Math.hypot(car.x - x, car.z - z);
      if (d < bestD) { bestD = d; best = car; }
    }
    return best;
  }

  function updateTraffic(dt, player) {
    for (const car of cars) {
      car.damageFlash = Math.max(0, car.damageFlash - dt);
      if (car.kind === 'traffic') {
        const p = roadLane(car.axis, car.line, car.dir);
        if (car.axis === 'x') {
          car.x += car.speed * car.dir * dt;
          car.z += (p.z - car.z) * clamp(dt * 2, 0, 1);
          car.heading = car.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        } else {
          car.z += car.speed * car.dir * dt;
          car.x += (p.x - car.x) * clamp(dt * 2, 0, 1);
          car.heading = car.dir > 0 ? 0 : Math.PI;
        }
        if (Math.abs(car.x) > 260 || Math.abs(car.z) > 260) {
          car.dir *= -1;
          car.speed = randRange(Math.random, 7, 12);
        }
        // brake for the player
        const ahead = new THREE.Vector3(Math.sin(car.heading), 0, Math.cos(car.heading));
        const dx = player.p.pos.x - car.x;
        const dz = player.p.pos.z - car.z;
        if (Math.hypot(dx, dz) < 9 && (dx * ahead.x + dz * ahead.z) > 0) car.speed = Math.max(0, car.speed - 26 * dt);
        else car.speed = Math.min(12, car.speed + 8 * dt);
      }
      car.group.position.set(car.x, 0, car.z);
      car.group.rotation.y = car.heading;
    }
  }

  /** Drive the occupied car. Returns {hit, speed} for feedback. */
  function drive(car, input, dt) {
    const throttle = input.mz;
    const steer = input.mx;
    let hit = false;
    car.speed += throttle * 16 * dt;
    car.speed *= 0.994;
    if (input.sprint) car.speed += 10 * dt;
    car.speed = clamp(car.speed, -9, 30);
    if (Math.abs(throttle) < 0.05) car.speed *= 0.985;

    const grip = clamp(Math.abs(car.speed) / 9, 0, 1);
    car.heading -= steer * 1.25 * grip * dt * (car.speed >= 0 ? 1 : -1);

    const nx = car.x + Math.sin(car.heading) * car.speed * dt;
    const nz = car.z + Math.cos(car.heading) * car.speed * dt;
    const probe = new THREE.Vector3(nx, 0.8, nz);
    const res = world.collide(probe, 1.5, 1.4);
    if (res.hitWall) {
      hit = true;
      const impact = Math.abs(car.speed);
      car.hp = Math.max(0, car.hp - impact * 1.2);
      car.speed *= -0.18;
      if (fx && impact > 6) fx.sparks(new THREE.Vector3(car.x, 0.9, car.z), 0xffc46a, 12, 5);
      if (audio && impact > 8) audio.sfx('land');
    }
    car.x = probe.x;
    car.z = probe.z;
    car.group.position.set(car.x, 0, car.z);
    car.group.rotation.y = car.heading;
    return { hit, speed: car.speed };
  }

  function damageCar(car, amount) {
    if (car.dead) return false;
    car.hp = Math.max(0, car.hp - amount);
    if (fx) fx.sparks(new THREE.Vector3(car.x, 1, car.z), 0xffb347, 10, 5);
    if (car.hp <= 0) {
      car.dead = true;
      car.group.visible = false;
      if (fx) fx.explosion(new THREE.Vector3(car.x, 1, car.z), 0xff7a2a);
      if (audio) audio.sfx('slam');
      return true;
    }
    return false;
  }

  spawnParked();
  spawnTraffic(10);

  return { cars, makeCar, spawnGetaway, nearest, updateTraffic, drive, damageCar };
}
