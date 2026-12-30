// NOVA HIGH — the player: student on foot, hero in the air.
// Movement, powers, camera and collision; combat resolution lives in the game.

import * as THREE from 'three';
import { PLAYER } from './data.js';
import { clamp, damp, wrapAngle, angleDamp } from './util.js';
import { createCharacter } from './character.js';
import { hasPower, speedMult, energyRegen, staminaRegen, blastCooldown } from './progression.js';
import { maxStats } from './state.js';

export function createPlayer(scene, world, audio, hooks = {}) {
  const student = createCharacter({ kind: 'student' });
  const hero = createCharacter({ kind: 'hero' });
  scene.add(student.group);
  scene.add(hero.group);
  hero.group.visible = false;

  const p = {
    pos: new THREE.Vector3(PLAYER.spawn.x, 0, PLAYER.spawn.z),
    vel: new THREE.Vector3(),
    yaw: Math.PI,
    camYaw: Math.PI,
    camPitch: 0.22,
    camDist: 7.5,
    firstPerson: false,
    hero: false,
    grounded: true,
    wasGrounded: true,
    health: 100,
    stamina: 100,
    energy: 100,
    max: { health: 100, stamina: 100, energy: 100 },
    aura: 0,
    dashCd: 0,
    blastCd: 0,
    dashTime: 0,
    dashDir: new THREE.Vector3(),
    gliding: false,
    slamming: false,
    jumpTime: 0,
    airJumps: 0,
    coyote: 0,
    combo: 0,
    comboTimer: 0,
    punchCd: 0,
    invuln: 0,
    hurtFlash: 0,
    speed: 0,
    facingTarget: Math.PI,
    prevSprint: false,
    sprinting: false,
    footstep: 0,
    inCar: false,
    dead: false,
    spawn: { ...PLAYER.spawn },
  };

  p.max = maxStats({ skills: {}, perks: {} });
  p.health = p.max.health;
  p.stamina = p.max.stamina;
  p.energy = p.max.energy;

  const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 1400);
  const camTarget = new THREE.Vector3();
  const camPos = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const fwd = new THREE.Vector3();
  const right = new THREE.Vector3();
  let camInit = false;

  function rig() {
    return p.hero ? hero : student;
  }

  function refreshMax(state) {
    p.max = maxStats(state);
    p.health = Math.min(p.health, p.max.health);
    p.stamina = Math.min(p.stamina, p.max.stamina);
    p.energy = Math.min(p.energy, p.max.energy);
  }

  function resetTo(x, z, state) {
    p.pos.set(x, 0, z);
    p.vel.set(0, 0, 0);
    p.health = maxStats(state).health;
    p.stamina = maxStats(state).stamina;
    p.energy = 100;
    p.dead = false;
    p.invuln = 1.2;
    p.slamming = false;
    p.gliding = false;
    p.combo = 0;
    p.grounded = true;
    p.spawn = { x, z };
  }

  function setHero(value, state) {
    p.hero = value;
    hero.group.visible = value && !p.inCar && !p.firstPerson;
    student.group.visible = !value && !p.inCar && !p.firstPerson;
    if (state) refreshMax(state);
  }

  function useEnergy(n) {
    if (p.energy < n) return false;
    p.energy -= n;
    return true;
  }

  function doDash(dir) {
    p.dashTime = PLAYER.dashTime;
    p.dashDir.copy(dir).normalize();
    p.dashCd = PLAYER.dashCooldown;
    if (hooks.onDash) hooks.onDash(p.pos);
    if (audio) audio.sfx('dash');
  }

  function update(dt, input, state, opts = {}) {
    p.invuln = Math.max(0, p.invuln - dt);
    p.hurtFlash = Math.max(0, p.hurtFlash - dt);
    p.dashCd = Math.max(0, p.dashCd - dt);
    p.blastCd = Math.max(0, p.blastCd - dt);
    p.punchCd = Math.max(0, p.punchCd - dt);
    p.comboTimer = Math.max(0, p.comboTimer - dt);
    if (p.comboTimer <= 0) p.combo = 0;

    // --- camera orbit ------------------------------------------------------
    p.camYaw -= input.lookX;
    p.camPitch = clamp(p.camPitch + input.lookY, -0.45, 1.05);
    if (input.wheel) p.camDist = clamp(p.camDist + input.wheel * 0.8, 3.5, 14);

    fwd.set(Math.sin(p.camYaw), 0, -Math.cos(p.camYaw));
    right.set(Math.cos(p.camYaw), 0, Math.sin(p.camYaw));

    const moving = Math.abs(input.mx) + Math.abs(input.mz) > 0.05;
    const wish = tmp.set(
      fwd.x * input.mz + right.x * input.mx,
      0,
      fwd.z * input.mz + right.z * input.mx,
    );
    if (wish.lengthSq() > 1) wish.normalize();

    const base = p.hero ? PLAYER.heroRun : PLAYER.runSpeed;
    const walk = p.hero ? PLAYER.heroWalk : PLAYER.walkSpeed;
    const canSprint = p.stamina > 4 && moving && p.grounded && !p.inCar;
    p.sprinting = input.sprint && canSprint;
    let targetSpeed = (p.sprinting ? base : walk) * speedMult(state);
    if (p.inCar) targetSpeed = 0;
    const targetVelX = wish.x * targetSpeed;
    const targetVelZ = wish.z * targetSpeed;

    const accel = (p.grounded ? PLAYER.accel : PLAYER.airAccel) * (p.dashTime > 0 ? 0.1 : 1);
    p.vel.x = damp(p.vel.x, targetVelX, accel * 0.12, dt);
    p.vel.z = damp(p.vel.z, targetVelZ, accel * 0.12, dt);

    if (p.sprinting) p.stamina = Math.max(0, p.stamina - 13 * dt);
    else p.stamina = Math.min(p.max.stamina, p.stamina + staminaRegen(state) * dt);

    // --- dash --------------------------------------------------------------
    const sprintPressed = input.sprint && !p.prevSprint;
    p.prevSprint = input.sprint;
    if (p.hero && hasPower(state, 'dash') && sprintPressed && p.dashCd <= 0 && useEnergy(10) && (moving || !p.grounded)) {
      doDash(wish.lengthSq() > 0.01 ? wish : tmp.set(Math.sin(p.yaw), 0, Math.cos(p.yaw)));
      p.vel.y = Math.max(p.vel.y, 1.5);
    }
    if (p.dashTime > 0) {
      p.dashTime -= dt;
      p.vel.x = p.dashDir.x * PLAYER.dashSpeed;
      p.vel.z = p.dashDir.z * PLAYER.dashSpeed;
      if (p.dashTime <= 0) {
        p.vel.x *= 0.45;
        p.vel.z *= 0.45;
      }
    }

    // --- jump / glide / slam ----------------------------------------------
    if (p.grounded) {
      p.coyote = 0.12;
      p.airJumps = 0;
    } else {
      p.coyote = Math.max(0, p.coyote - dt);
    }
    if (input.jump && !p.inCar) {
      if (p.grounded || p.coyote > 0) {
        p.vel.y = p.hero ? PLAYER.superJump : PLAYER.jump;
        p.grounded = false;
        p.coyote = 0;
        p.jumpTime = 0;
        p.slamming = false;
        if (audio) audio.sfx('jump');
      } else if (p.hero && hasPower(state, 'doubleJump') && p.airJumps < 1) {
        p.airJumps += 1;
        p.vel.y = PLAYER.superJump * 0.82;
        p.jumpTime = 0;
        p.slamming = false;
        if (hooks.onDoubleJump) hooks.onDoubleJump(p.pos);
        if (audio) audio.sfx('jump');
      }
    }
    p.jumpTime += dt;
    if (p.hero && input.jumpHeld && !p.grounded && p.vel.y > 0 && p.jumpTime < 0.35 && p.jumpTime > 0.02) {
      p.vel.y += 15 * dt;
    }

    p.gliding = false;
    if (p.hero && hasPower(state, 'glide') && !p.grounded && input.jumpHeld && p.vel.y < 0 && p.energy > 1 && !p.slamming) {
      p.gliding = true;
      p.vel.y = Math.max(p.vel.y, -PLAYER.glideFall);
      if (moving) {
        p.vel.x += wish.x * PLAYER.glideSpeed * dt * 1.6;
        p.vel.z += wish.z * PLAYER.glideSpeed * dt * 1.6;
      }
      p.energy -= 3 * dt;
      if (hooks.onGlide) hooks.onGlide(p.pos);
    }

    if (input.slam && p.hero && hasPower(state, 'slam') && !p.grounded && !p.slamming && p.vel.y < 6) {
      p.slamming = true;
      p.vel.y = -PLAYER.slamSpeed;
      p.vel.x *= 0.2;
      p.vel.z *= 0.2;
      if (audio) audio.sfx('dash');
    }

    // --- gravity + integration --------------------------------------------
    p.vel.y = Math.max(-PLAYER.maxFall, p.vel.y - PLAYER.gravity * dt);
    p.pos.addScaledVector(p.vel, dt);

    const wasGrounded = p.grounded;
    const result = world.collide(p.pos, PLAYER.radius, PLAYER.height);
    const interior = world.interiorAt(p.pos.x, p.pos.z);
    if (interior && p.pos.y < interior.ceilY && p.pos.y + PLAYER.height > interior.ceilY) {
      p.pos.y = interior.ceilY - PLAYER.height - 0.02;
      p.vel.y = Math.min(0, p.vel.y);
    }
    if (p.pos.y <= result.ground + 0.001) {
      p.pos.y = result.ground;
      if (p.vel.y <= 0) {
        const impact = -p.vel.y;
        p.vel.y = 0;
        p.grounded = true;
        if (!wasGrounded) {
          if (audio && impact > 3) audio.sfx('land');
          if (p.slamming) {
            p.slamming = false;
            if (hooks.onSlam) hooks.onSlam(p.pos, state);
            if (audio) audio.sfx('slam');
          } else if (hooks.onLand && impact > 12) {
            hooks.onLand(p.pos, impact);
          }
        }
      }
    } else {
      p.grounded = false;
    }
    if (p.pos.y < -20) resetTo(p.spawn.x, p.spawn.z, state);

    // --- energy regen ------------------------------------------------------
    if (!p.gliding) p.energy = Math.min(p.max.energy, p.energy + energyRegen(state) * dt);
    if (p.grounded && !p.sprinting) p.health = Math.min(p.max.health, p.health + 1.4 * dt);

    // --- facing & footsteps ------------------------------------------------
    if (moving && p.dashTime <= 0) {
      p.facingTarget = Math.atan2(wish.x, wish.z);
    } else if (p.firstPerson || p.hero) {
      p.facingTarget = Math.atan2(fwd.x, fwd.z);
    }
    p.facingTarget = wrapAngle(p.facingTarget);
    p.yaw = angleDamp(p.yaw, p.facingTarget, 14, dt);
    p.speed = Math.hypot(p.vel.x, p.vel.z);
    if (p.grounded && p.speed > 1.5) {
      p.footstep += p.speed * dt;
      if (p.footstep > 2.4) {
        p.footstep = 0;
        if (hooks.onFootstep) hooks.onFootstep(p.pos);
      }
    }

    // --- attacks -----------------------------------------------------------
    if (!p.inCar && p.hero) {
      if (input.punch && p.punchCd <= 0) {
        p.punchCd = 0.28;
        p.combo = p.comboTimer > 0 ? Math.min(4, p.combo + 1) : 1;
        p.comboTimer = 1.1;
        const dir = new THREE.Vector3(Math.sin(p.yaw), 0, Math.cos(p.yaw));
        rig().punch();
        if (hooks.onPunch) hooks.onPunch(p.pos, dir, p.combo, state);
        if (audio) audio.sfx(p.combo >= 3 ? 'punchHeavy' : 'punch');
      }
      if (input.blast && p.blastCd <= 0 && hasPower(state, 'blast')) {
        if (p.energy >= 14) {
          p.energy -= 14;
          p.blastCd = blastCooldown(state);
          const dir = new THREE.Vector3(
            Math.sin(p.camYaw) * Math.cos(p.camPitch),
            -Math.sin(p.camPitch) * 1.1,
            -Math.cos(p.camYaw) * Math.cos(p.camPitch),
          ).normalize();
          if (hooks.onBlast) hooks.onBlast(p.pos, dir, state);
          if (audio) audio.sfx('blast');
        } else if (audio) {
          audio.sfx('deny');
        }
      }
    }

    // --- visuals -----------------------------------------------------------
    const active = rig();
    active.group.position.copy(p.pos);
    active.group.rotation.y = p.yaw;
    active.update(dt, { speed: p.speed, grounded: p.grounded, gliding: p.gliding });
    if (student.group.visible !== (!p.hero && !p.inCar && !p.firstPerson)) student.group.visible = !p.hero && !p.inCar && !p.firstPerson;
    if (hero.group.visible !== (p.hero && !p.inCar && !p.firstPerson)) hero.group.visible = p.hero && !p.inCar && !p.firstPerson;
    const other = p.hero ? student : hero;
    other.group.visible = false;

    updateCamera(dt, state);
    return p;
  }

  function updateCamera(dt, state) {
    camTarget.set(p.pos.x, p.pos.y + 1.55, p.pos.z);
    if (p.firstPerson) {
      const eye = new THREE.Vector3(
        p.pos.x + Math.sin(p.camYaw) * 0.12,
        p.pos.y + 1.68,
        p.pos.z - Math.cos(p.camYaw) * 0.12,
      );
      camera.position.copy(eye);
      camera.rotation.order = 'YXZ';
      camera.rotation.set(-p.camPitch * 0.9, p.camYaw + Math.PI, 0);
      return;
    }
    const pitch = p.camPitch;
    const dist = p.camDist;
    const offset = new THREE.Vector3(
      -Math.sin(p.camYaw) * Math.cos(pitch),
      Math.sin(pitch) + 0.12,
      Math.cos(p.camYaw) * Math.cos(pitch),
    );
    const dir = offset.clone().normalize();
    const hit = world.raycastDistance(camTarget, dir, dist);
    const useDist = Math.max(1.6, Math.min(dist, hit));
    camPos.copy(camTarget).addScaledVector(dir, useDist);
    if (camPos.y < 0.6) camPos.y = 0.6;
    if (!camInit) {
      camera.position.copy(camPos);
      camInit = true;
    } else {
      camera.position.lerp(camPos, 1 - Math.exp(-14 * dt));
    }
    camera.lookAt(camTarget);
    camera.fov = clamp(58 + p.speed * 0.7, 58, 74);
    camera.updateProjectionMatrix();
    void state;
  }

  function punchOrigin() {
    return new THREE.Vector3(p.pos.x, p.pos.y + 1.2, p.pos.z);
  }

  function damage(amount) {
    if (p.invuln > 0 || p.dead) return { dead: false };
    p.health = Math.max(0, p.health - amount);
    p.invuln = 0.6;
    p.hurtFlash = 0.3;
    rig().hurt();
    if (audio) audio.sfx('hurt');
    if (p.health <= 0) p.dead = true;
    return { dead: p.dead, hp: p.health };
  }

  function heal(n) {
    p.health = Math.min(p.max.health, p.health + n);
  }

  function setFirstPerson(on) {
    p.firstPerson = on;
  }

  return {
    api: {
      p, camera, update, resetTo, setHero, damage, heal, refreshMax, setFirstPerson,
      punchOrigin, rig,
      get position() { return p.pos; },
      get hero() { return p.hero; },
      get health() { return p.health; },
      get maxHealth() { return p.max.health; },
      get stamina() { return p.stamina; },
      get energy() { return p.energy; },
    },
    p,
    camera,
    student,
    hero,
    update,
    resetTo,
    setHero,
    damage,
    heal,
    refreshMax,
    setFirstPerson,
    punchOrigin,
    rig,
  };
}
