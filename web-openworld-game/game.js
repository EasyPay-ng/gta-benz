// NOVA HIGH: DOUBLE LIFE — entry point.
// Boots the renderer, builds Meridian City, runs the clock, school, crimes,
// story, vehicles and the UI. All simulation rules live in src/.

import * as THREE from 'three';
import { GAME, TIME, PLAYER, POWERS, SUITS, CAST, CAST_LIST, SCHEDULE, CRIME_TYPES, PLACES } from './src/data.js';
import { generateCity, zoneName, nearestCover } from './src/worldgen.js';
import { createWorld } from './src/world.js';
import { createPlayer } from './src/player.js';
import { createEnemies } from './src/enemies.js';
import { createVehicles } from './src/vehicles.js';
import { createFX } from './src/fx.js';
import { createAudio } from './src/audio.js';
import { createUI } from './src/ui.js';
import { createInput } from './src/input.js';
import { createCharacter } from './src/character.js';
import * as School from './src/school.js';
import * as Crimes from './src/crimes.js';
import * as Story from './src/story.js';
import { newGame, loadSave, writeSave, rollDay, maxStats, isWeekend } from './src/state.js';
import {
  addXp, addRep, addTrust, addAffinity, equipSuit, buySkill, unlockedPowers, hasPower,
  heroScore, heroRank, repTier, currentSuit, xpProgress, checkPerks, suspicionMult, disguiseMult,
} from './src/progression.js';
import { punchDamage, blastDamage, slamPower, difficultyFor, BLAST_ARC, BLAST_RANGE, PUNCH_RANGE } from './src/combat.js';
import { clamp, formatClock, formatDuration, dist2D, bearing, mulberry32, dayName, money } from './src/util.js';

// ---------------------------------------------------------------------------
// module state
// ---------------------------------------------------------------------------
let renderer = null;
let scene = null;
let world = null;
let city = null;
let player = null;
let fx = null;
let enemies = null;
let vehicles = null;
let ui = null;
let input = null;
let audio = null;
let state = null;

let crimes = [];
let pedestrians = [];
let markers = [];
let crimeRng = mulberry32(9137);
let spawnTimer = 18;
let clock = 0;
let hudTimer = 0;
let autosaveTimer = 0;
let lastPeriodId = null;
let arrivedToday = false;
let modalCount = 0;
let running = false;
let started = false;
let lastFrame = 0;
let tvVideo = null;
let tvTexture = null;
let tvTimer = 0;
let bossRec = null;
let shake = 0;
let firstVoicePlayed = false;

const phoneHandlers = {
  buySkill(id) {
    const res = buySkill(state, id);
    if (res.ok) {
      audio.sfx('pickup');
      ui.toast(`Skill upgraded: ${id} rank ${res.rank}`, 'good');
      player.refreshMax(state);
    } else {
      audio.sfx('deny');
      ui.toast(res.reason, 'warn');
    }
    ui.refreshPhone(state);
  },
  equipSuit(id) {
    const res = equipSuit(state, id);
    if (res.ok) {
      audio.sfx('transform');
      ui.toast(`${res.suit.name} equipped`, 'hero');
      if (state.hero) player.hero.setSuit(res.suit);
      ui.refreshPhone(state);
    } else {
      audio.sfx('deny');
      ui.toast(res.reason, 'warn');
    }
  },
  save() {
    saveGame();
    ui.refreshPhone(state);
  },
  toggleMute() {
    state.settings.sfx = !state.settings.sfx;
    audio.setMuted(!state.settings.sfx);
    ui.refreshPhone(state);
  },
  toggleMusic() {
    state.settings.music = !state.settings.music;
    if (state.settings.music) audio.startMusic();
    else audio.stopMusic();
    ui.refreshPhone(state);
  },
  newGame() {
    location.reload();
  },
  title() {
    ui.closePhone();
    running = false;
    started = false;
    ui.showTitle();
    ui.bindTitle(titleHandlers);
  },
};

const titleHandlers = {
  hasSave: false,
  onContinue: () => startGame(loadSave(localStorage).state || newGame(), false),
  onNew: () => startNewGame(),
  onIntro: () => watchIntro(),
};

// ---------------------------------------------------------------------------
// boot
// ---------------------------------------------------------------------------
function boot() {
  ui = createUI(null);
  ui.setLoading(8, 'Waking up in Meridian…');

  setTimeout(() => {
    try {
      city = generateCity(20251230);
      ui.setLoading(24, 'Laying streets and rooftops…');

      const canvas = document.getElementById('game');
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(window.innerWidth, window.innerHeight);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;

      scene = new THREE.Scene();
      world = createWorld(scene, city);
      ui.setCity(city);
      ui.setLoading(52, 'Hanging the skyline…');

      audio = createAudio('media/audio/');
      fx = createFX(scene);
      enemies = createEnemies(scene, world, fx, audio, {
        onKill: onEnemyKilled,
        onPlayerHit: (dmg, kind) => {
          const res = player.damage(dmg);
          if (res.dead) onPlayerDown();
          void kind;
        },
      });
      vehicles = createVehicles(scene, world, city, fx, audio);
      player = createPlayer(scene, world, audio, {
        onPunch: (origin, dir, combo) => doPunch(origin, dir, combo),
        onBlast: (origin, dir) => doBlast(origin, dir),
        onSlam: (pos) => doSlam(pos),
        onDash: (pos) => fx.ring(pos, 0x38f2ff, 4, 0.35),
        onLand: (pos) => { fx.puff(pos, 0xd7d2c4, 1.6); },
        onDoubleJump: (pos) => fx.ring(pos, 0x7ff6ff, 2.6, 0.3),
        onFootstep: () => {},
      });
      player.api.setHero(false, newGame());

      input = createInput(canvas, document.getElementById('touch'));
      if (input.isTouch) ui.setTouchVisible(true);

      buildPedestrians();
      setupTV();

      ui.setLoading(78, 'Hiring the cast…');
      const loaded = loadSave(localStorage);
      state = loaded.state || newGame();
      titleHandlers.hasSave = !!loaded.state;
      ui.bindTitle(titleHandlers);
      ui.setLoading(100, 'Ready.');
      setTimeout(() => {
        ui.hideLoading();
        ui.showTitle();
        requestAnimationFrame(frame);
      }, 220);
    } catch (err) {
      console.error(err);
      const text = document.getElementById('load-text');
      if (text) {
        text.textContent = 'No WebGL? This browser cannot run the 3D city. Try Chrome, Edge, Firefox or Safari.';
        text.style.color = '#ff9b9b';
      }
    }
  }, 60);

  window.addEventListener('resize', () => {
    if (!renderer || !player) return;
    renderer.setSize(window.innerWidth, window.innerHeight);
    player.camera.aspect = window.innerWidth / window.innerHeight;
    player.camera.updateProjectionMatrix();
  });
}

// ---------------------------------------------------------------------------
// title / intro / start
// ---------------------------------------------------------------------------
async function watchIntro() {
  audio.ensure();
  await ui.playCinema('media/cinematics/intro.mp4');
  ui.showTitle();
}

async function startNewGame() {
  state = newGame('Kai Cole');
  audio.ensure();
  await ui.playCinema('media/cinematics/intro.mp4');
  startGame(state, true);
}

function startGame(s, isNew) {
  state = s;
  checkPerks(state);
  if (!state.settings.sfx) audio.setMuted(true);
  ui.hideTitle();
  ui.hideEndScreens();
  ui.setTouchVisible(input.isTouch);
  audio.ensure();
  if (state.settings.music) audio.startMusic();

  const pos = state.position || PLAYER.spawn;
  player.resetTo(pos.x, pos.z, state);
  player.api.setHero(false, state);
  player.hero.setSuit(currentSuit(state));
  player.refreshMax(state);

  // fresh day starts at the apartment door
  arrivedToday = false;
  lastPeriodId = null;
  crimes.forEach(cleanupCrime);
  crimes = [];
  markers = [];
  enemies.clear();
  player.p.inCar = false;
  player.p.car = null;
  spawnTimer = isNew ? 25 : 12;
  clock = 0;
  hudTimer = 0;
  autosaveTimer = 0;
  running = true;
  started = true;
  lastFrame = performance.now();

  ui.banner('NOVA HIGH', 'DOUBLE LIFE', 2600);
  setTimeout(() => {
    ui.toast('WASD move · Space jump · R change · E interact', '');
    ui.toast('Be at Northgate High before 08:15.', 'warn');
  }, 1400);
  if (isNew) state.flags.tutorialSeen = true;
  saveGame(true);
}

function saveGame(silent = false) {
  if (!state || !player) return;
  state.position = { x: player.p.pos.x, z: player.p.pos.z };
  state.minutes = Math.floor(state.minutes) % 1440;
  state.hero = state.hero;
  state.playtime = Math.round((state.playtime || 0) + clock);
  clock = 0;
  const ok = writeSave(localStorage, state);
  if (!silent) {
    audio.sfx(ok ? 'pickup' : 'deny');
    ui.toast(ok ? 'Game saved.' : 'Save failed — storage blocked.', ok ? 'good' : 'bad');
  }
}

// ---------------------------------------------------------------------------
// main loop
// ---------------------------------------------------------------------------
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0.001, (now - lastFrame) / 1000));
  lastFrame = now;
  if (!renderer || !scene) return;

  if (running && started) {
    const snap = input.read();
    handleShell(snap);
    if (!isPaused()) update(dt, snap);
    else updateHud(0);
  }
  if (state && player) {
    world.update(state.minutes, player.p.pos);
    if (tvVideo && !tvVideo.paused) {
      tvTimer -= dt;
      if (tvTimer <= 0) {
        tvVideo.pause();
        tvVideo.muted = true;
      }
    }
  }
  if (player) {
    if (shake > 0) {
      shake = Math.max(0, shake - dt * 3);
      player.camera.position.x += (Math.random() - 0.5) * shake * 0.25;
      player.camera.position.y += (Math.random() - 0.5) * shake * 0.25;
    }
    renderer.render(scene, player.camera);
  }
}

function isPaused() {
  return modalCount > 0 || (ui && ui.isPhoneOpen());
}

// Keys that must work even while the game is paused (phone, help, save/load).
function handleShell(snap) {
  if (snap.menu && modalCount === 0) {
    if (ui.isPhoneOpen()) ui.closePhone();
    else {
      audio.sfx('click');
      ui.openPhone(state, phoneHandlers);
    }
  }
  if (snap.escape) {
    if (ui.isPhoneOpen()) ui.closePhone();
    else if (!ui.el.help.classList.contains('hidden')) ui.closeHelp();
  }
  if (snap.help && modalCount === 0) {
    if (ui.el.help.classList.contains('hidden')) ui.openHelp();
    else ui.closeHelp();
  }
  if (snap.save) saveGame();
  if (snap.load) {
    const loaded = loadSave(localStorage);
    if (loaded.state) {
      state = loaded.state;
      player.resetTo(state.position.x, state.position.z, state);
      player.refreshMax(state);
      ui.toast('Save loaded.', 'good');
    } else ui.toast('No save found.', 'warn');
  }
}

function update(dt, snap) {
  if (!started) return;

  // ---- clock -------------------------------------------------------------
  state.minutes += dt * TIME.minutesPerSecond;
  if (state.minutes >= 1440) {
    state.minutes -= 1440;
    advanceDay('midnight');
  }
  clock += dt;
  autosaveTimer += dt;
  if (autosaveTimer > 45) {
    autosaveTimer = 0;
    saveGame(true);
  }

  handleBells();

  // ---- player ------------------------------------------------------------
  player.update(dt, snap, state);
  if (snap.transform) toggleHero();
  if (snap.vehicle) toggleVehicle();
  if (snap.camera) player.setFirstPerson(!player.p.firstPerson);

  if (snap.interact) doInteract();

  // ---- world systems -----------------------------------------------------
  enemies.update(dt, player.api, state);
  vehicles.updateTraffic(dt, player.api);
  updatePedestrians(dt);
  updateCrimes(dt, snap);
  updateSuspicion(dt);
  updateStoryArrival();
  fx.update(dt);

  // driving
  if (player.p.inCar && player.p.car) {
    const drive = vehicles.drive(player.p.car, snap, dt);
    if (drive.hit && drive.speed < -1) shake = 1;
    player.p.pos.set(player.p.car.x, 0, player.p.car.z);
    player.p.vel.set(0, 0, 0);
    if (player.p.car.hp <= 0) exitCar(true);
  }

  // ---- hud ---------------------------------------------------------------
  hudTimer += dt;
  if (hudTimer > 0.1) {
    hudTimer = 0;
    updateHud(dt);
  }

  if (state.suspicion >= 100) expose();
}

// ---------------------------------------------------------------------------
// clock / school
// ---------------------------------------------------------------------------
function handleBells() {
  const period = School.periodAt(state.minutes);
  const id = period ? period.id : null;
  if (id === lastPeriodId) return;

  // leaving the old period without attending it
  if (lastPeriodId) {
    const old = SCHEDULE.find((p) => p.id === lastPeriodId);
    if (old && !old.free && School.isSchoolDay(state)) {
      const rec = state.school.periods[old.id];
      if (!rec || !rec.attended) {
        School.markMissed(state, old);
        ui.toast(`Missed ${old.name}. Suspicion +7.`, 'bad');
      }
    }
  }
  lastPeriodId = id;
  if (period && School.isSchoolDay(state) && !period.free) {
    audio.sfx('bell');
    ui.banner(period.name.toUpperCase(), `${period.room} · ${period.subject}`, 2200);
    if (!isWeekend(state.day)) {
      setTimeout(() => ui.toast(`Sit at your desk in ${period.room} for the pop quiz.`, 'warn'), 800);
    }
  } else if (period && period.free) {
    ui.toast('Lunch. The city is still out there.', '');
  }
}

function attendClass() {
  const period = School.periodAt(state.minutes);
  if (!period || period.free) {
    ui.toast('No class right now.', 'warn');
    return;
  }
  if (state.hero) {
    ui.toast('You cannot sit in class in full costume.', 'bad');
    return;
  }
  if (!School.isSchoolDay(state)) {
    ui.toast('It is the weekend. No classes.', 'warn');
    return;
  }
  const rec = state.school.periods[period.id];
  if (rec && rec.attended) {
    ui.toast('Attendance already logged for this period.', '');
    return;
  }
  modalCount += 1;
  const quiz = School.makeQuiz(period.subject, state.day * 977 + period.start);
  ui.showQuiz(quiz).then((result) => {
    modalCount = Math.max(0, modalCount - 1);
    School.markAttended(state, period);
    School.gradeQuiz(state, quiz, result.correct, result.total);
    state.school.attended += 1;
    addXp(state, 16 + result.correct * 12);
    if (result.correct === result.total) {
      audio.sfx('success');
      ui.toast(`${period.subject}: perfect. Suspicion down.`, 'good');
    } else {
      audio.sfx('pickup');
      ui.toast(`${period.subject}: ${result.correct}/${result.total}. Grades updated.`, '');
    }
    storyEvent('class-attended', { subject: period.subject });
    ui.banner(period.name.toUpperCase(), 'ATTENDED', 1500);
    saveGame(true);
  });
}

// ---------------------------------------------------------------------------
// identity
// ---------------------------------------------------------------------------
function transformSafe() {
  const interior = world.interiorAt(player.p.pos.x, player.p.pos.z);
  if (interior && interior.key === 'home') return { safe: true, why: 'inside your flat' };
  const { cover, distance } = nearestCover(city, player.p.pos.x, player.p.pos.z);
  if (cover && distance < 6.5) return { safe: true, why: cover.name };
  let witness = null;
  for (const ped of pedestrians) {
    if (dist2D(ped.x, ped.z, player.p.pos.x, player.p.pos.z) < 15) { witness = ped; break; }
  }
  return { safe: false, why: witness ? 'someone is watching' : 'out in the open' };
}

function toggleHero() {
  if (player.p.inCar) {
    ui.toast('Get out of the car first.', 'warn');
    return;
  }
  const safety = transformSafe();
  if (!state.hero) {
    state.hero = true;
    player.setHero(true, state);
    player.hero.setSuit(currentSuit(state));
    audio.sfx('transform');
    fx.ring(player.p.pos, currentSuit(state).accent, 5, 0.5);
    if (!safety.safe) {
      const amount = 24 * suspicionMult(state) * disguiseMult(state);
      School.addSuspicion(state, amount, 'Seen transforming');
      ui.toast(`You changed in the open (${safety.why}). Suspicion +${Math.round(amount)}.`, 'bad');
    } else {
      ui.toast(`Changed unseen — ${safety.why}.`, 'good');
    }
    storyEvent('transform', {});
    if (!firstVoicePlayed) {
      firstVoicePlayed = true;
      audio.voice('vo_intro_3', { volume: 0.6 });
    }
  } else {
    state.hero = false;
    player.setHero(false, state);
    audio.sfx('transform');
    fx.ring(player.p.pos, 0x7ff6ff, 4, 0.45);
    ui.toast('Back in the school uniform.', '');
  }
}

function updateSuspicion(dt) {
  // At 100 the cover is blown: let the exposure check fire this frame instead
  // of cooling the meter back under the threshold.
  if (state.suspicion >= 100) return;
  const interior = world.interiorAt(player.p.pos.x, player.p.pos.z);
  const atSchool = interior && interior.key === 'school';
  const atHome = interior && interior.key === 'home';
  const period = School.periodAt(state.minutes);
  const heroOnCampus = state.hero && (atSchool || (player.p.pos.z > -220 && player.p.pos.z < -140 && player.p.pos.x > -220 && player.p.pos.x < -140));
  if (heroOnCampus) {
    School.addSuspicion(state, 2.2 * dt, 'Costume on campus');
    if (Math.random() < dt * 0.4) ui.toast('Someone on campus spotted the suit!', 'bad');
  } else if (atSchool && period && !period.free && !state.hero) {
    School.cool(state, dt, true);
  } else if (atHome) {
    School.cool(state, dt, true);
  } else {
    School.cool(state, dt, false);
  }
  const { cover, distance } = nearestCover(city, player.p.pos.x, player.p.pos.z);
  if (!state.hero && cover && distance < 6 && Math.random() < dt * 0.25) {
    ui.toast(`Hidden spot: ${cover.name} — press R to change safely.`, '');
  }
}

function expose() {
  if (!running) return;
  running = false;
  const rank = heroRank(state);
  ui.showGameOver({
    title: 'EXPOSED',
    text: `${state.student.name} was named on Meridian News 9. Northgate High has suspended you, your aunt has stopped asking questions, and every villain in the city knows where you live.`,
    stats: [
      { label: 'Days', value: state.stats.daysPlayed },
      { label: 'Crimes stopped', value: state.stats.crimes },
      { label: 'Rescues', value: state.stats.rescues },
      { label: 'Reputation', value: state.rep },
      { label: 'Rank', value: rank.grade },
    ],
    onRetry: () => location.reload(),
    onTitle: () => location.reload(),
  });
  audio.sfx('fail');
}

// ---------------------------------------------------------------------------
// interaction
// ---------------------------------------------------------------------------
function interactables() {
  const out = [];
  const p = player.p.pos;
  const push = (x, z, r, label, act, priority = 0) => {
    if (dist2D(p.x, p.z, x, z) <= r) out.push({ d: dist2D(p.x, p.z, x, z), label, act, priority });
  };
  const period = School.periodAt(state.minutes);
  const seat = world.schoolSeat;
  if (seat) push(seat.x, seat.z, 2.6, 'Sit in class', attendClass, period && !period.free ? 5 : 0);
  const bed = world.homeBed;
  if (bed) push(bed.x, bed.z, 2.6, 'Sleep until morning', sleep, 2);
  const it = city.interiors.home;
  if (it) push(it.desk.x, it.desk.z, 2.4, 'Do homework', homework, 1);
  if (it) push(it.minX + 4.5, it.minZ + 2.2, 2.8, 'Watch Meridian News 9', watchNews, 1);

  for (const id of CAST_LIST) {
    const spot = world.castSpots[id === 'ada' ? 'schoolGate' : id === 'tob' ? 'schoolLab' : 'schoolCourt'];
    if (!spot) continue;
    const cast = CAST[id];
    push(spot.x, spot.z, 3.2, `Talk to ${cast.name.split(' ')[0]}`, () => talkTo(id), 3);
  }
  if (world.castSpots.teacher) push(world.castSpots.teacher.x, world.castSpots.teacher.z, 4, 'Ask the teacher about the quiz', () => ui.toast('Teacher: "Sit down and answer. The bell is not waiting for you."', ''), 0);
  if (world.castSpots.schoolPrincipal) push(world.castSpots.schoolPrincipal.x, world.castSpots.schoolPrincipal.z, 3.4, 'Talk to Principal Okoro', () => talkTo('principal'), 1);

  const tower = city.landmarks.tower;
  if (tower) push(tower.x, tower.z + 23, 4, 'Ride the tower lift to the roof', () => rideLift(tower), 2);

  // burning buildings: extinguish by hand
  for (const rec of crimes) {
    if (rec.crime.status !== 'active') continue;
    for (const f of rec.crime.fires) {
      if (!f.out) push(f.x, f.z, 3, 'Smother the fire', () => extinguish(rec, f), 4);
    }
  }
  return out.sort((a, b) => (b.priority - a.priority) || (a.d - b.d));
}

function doInteract() {
  if (player.p.inCar) {
    exitCar();
    return;
  }
  const list = interactables();
  if (!list.length) {
    ui.toast('Nothing to interact with here.', '');
    return;
  }
  list[0].act();
}

function talkTo(id) {
  const cast = CAST[id];
  modalCount += 1;
  const choices = cast.lines.map((l) => ({ label: l.text, hint: '' }));
  ui.showDialog({ title: cast.name, sub: cast.role, text: cast.greet, choices })
    .then((choice) => {
      modalCount = Math.max(0, modalCount - 1);
      if (choice == null) return;
      const line = cast.lines[choice];
      const res = addAffinity(state, id, line.aff);
      ui.toast(`${cast.name}: “${line.reply}”`, '');
      ui.toast(`Affinity ${res.affinity}/100${res.unlocked.length ? ' · PERK UNLOCKED' : ''}`, 'good');
      if (id === 'ada' && state.relationships.ada < 30) audio.voice('vo_ada_hint', { volume: 0.7 });
      storyEvent('talked', { who: id });
      saveGame(true);
    });
}

function homework() {
  if (state.minutes < 15 * 60 && !isWeekend(state.day)) {
    ui.toast('Homework is for after school.', 'warn');
    return;
  }
  const res = School.homework(state);
  if (!res.ok) {
    ui.toast(res.reason, 'warn');
    return;
  }
  addXp(state, 25);
  audio.sfx('pickup');
  ui.toast(`Homework done (${res.done}/3). Grades up.`, 'good');
  saveGame(true);
}

function watchNews() {
  if (!tvVideo) {
    ui.toast('The TV is dead. No signal.', 'warn');
    return;
  }
  tvVideo.muted = false;
  tvVideo.currentTime = 0;
  const p = tvVideo.play();
  if (p && p.catch) p.catch(() => {});
  tvTimer = 26;
  ui.banner('MERIDIAN NEWS 9', 'LIVE · ADA OBI', 2000);
}

function rideLift(tower) {
  ui.flash('#38f2ff');
  audio.sfx('transform');
  player.p.pos.set(tower.x + 4, city.towerTop + 0.2, tower.z + 8);
  player.p.vel.set(0, 0, 0);
  setTimeout(() => {
    ui.toast('Meridian Tower · roof deck', '');
    if (bossRec && bossRec.crime.status === 'active') {
      audio.voice('vo_hollow_taunt', { volume: 0.9 });
      ui.banner('THE HOLLOW', '“Little hero. You came up.”', 2600);
    }
  }, 350);
}

// ---------------------------------------------------------------------------
// vehicles
// ---------------------------------------------------------------------------
function toggleVehicle() {
  if (player.p.inCar) exitCar();
  else {
    const car = vehicles.nearest(player.p.pos.x, player.p.pos.z, 4.5);
    if (!car) {
      ui.toast('No car nearby.', 'warn');
      return;
    }
    enterCar(car);
  }
}

function enterCar(car) {
  player.p.inCar = true;
  player.p.car = car;
  car.occupied = true;
  player.student.group.visible = false;
  player.hero.group.visible = false;
  audio.sfx('engine');
  ui.toast('WASD to drive · Shift boost · F to get out.', '');
  if (state) state.stats.drives += 1;
}

function exitCar(forced = false) {
  const car = player.p.car;
  if (!car) return;
  car.occupied = false;
  player.p.inCar = false;
  player.p.car = null;
  const side = car.heading + Math.PI / 2;
  player.p.pos.set(car.x + Math.sin(side) * 2.2, 0, car.z + Math.cos(side) * 2.2);
  player.p.vel.set(0, 0, 0);
  player.student.group.visible = !state.hero;
  player.hero.group.visible = state.hero;
  if (forced) {
    ui.toast('The car is wrecked. You climb out.', 'bad');
    car.dead = true;
    car.group.visible = false;
  }
}

// ---------------------------------------------------------------------------
// combat
// ---------------------------------------------------------------------------
function doPunch(origin, dir, combo) {
  const dmg = punchDamage(state, combo);
  const hits = enemies.hitTest(origin, dir, PUNCH_RANGE, 0.2, dmg, 'punch');
  if (hits.length) {
    state.stats.bestCombo = Math.max(state.stats.bestCombo || 0, combo);
    if (combo >= 2) ui.toast(`Combo x${combo}`, 'good');
  }
  damageGetawayNear(origin, 4, dmg);
  void hits;
}

function doBlast(origin, dir) {
  const dmg = blastDamage(state);
  const from = new THREE.Vector3(origin.x, origin.y + 1.25, origin.z);
  let best = null;
  let bestD = BLAST_RANGE;
  for (const rec of enemies.active) {
    const d = rec.data;
    if (d.dead) continue;
    const dx = d.x - from.x;
    const dz = d.z - from.z;
    const dist = Math.hypot(dx, dz);
    if (dist > BLAST_RANGE) continue;
    const dot = (dx * dir.x + dz * dir.z) / (dist || 1);
    if (dot < BLAST_ARC) continue;
    if (dist < bestD) { bestD = dist; best = rec; }
  }
  const to = best
    ? new THREE.Vector3(best.data.x, (best.data.y || 0) + 1.2, best.data.z)
    : from.clone().addScaledVector(dir, BLAST_RANGE);
  fx.beam(from, to, currentSuit(state).accent);
  fx.sparks(to, currentSuit(state).accent, 10, 4);
  if (best) {
    const d = best.data;
    d.hp = Math.max(0, d.hp - dmg);
    best.rig.hurt();
    if (d.hp <= 0) {
      d.dead = true;
      onEnemyKilled(d, 'blast');
      fx.explosion(to, 0xff9a3d);
    } else {
      ui.toast(`${d.kind} hit for ${dmg}`, '');
    }
  }
  damageGetawayNear(to, 4, dmg);
}

function doSlam(pos) {
  const { damage, radius } = slamPower(state);
  enemies.damageRadius(pos, radius, damage, 'slam');
  fx.ring(pos, currentSuit(state).accent, radius * 2.2, 0.6);
  fx.explosion(pos, currentSuit(state).accent);
  fx.puff(pos, 0xd7d2c4, 2.4);
  shake = 2.2;
  audio.sfx('slam');
  for (const rec of crimes) {
    if (rec.crime.status !== 'active') continue;
    const out = Crimes.dampenFires(rec.crime, pos.x, pos.z, radius);
    if (out) {
      for (const f of rec.crime.fires) {
        if (f.out) {
          const handle = rec.fires.find((h) => h.f === f);
          if (handle && handle.handle) fx.extinguish(handle.handle);
        }
      }
      state.stats.fires += out;
      ui.toast(`Fire smothered (${out})`, 'good');
    }
    if (rec.crime.getaway) {
      const d = dist2D(rec.car.x, rec.car.z, pos.x, pos.z);
      if (d < radius + 3) destroyGetaway(rec, damage);
    }
  }
}

function extinguish(rec, fire) {
  const idx = rec.crime.fires.indexOf(fire);
  if (idx < 0) return;
  if (Crimes.extinguishFire(rec.crime, idx)) {
    const found = rec.fires.find((f) => f.data === fire);
    if (found && found.handle) fx.extinguish(found.handle);
    fire.out = true;
    state.stats.fires += 1;
    addXp(state, 20);
    addTrust(state, 1);
    audio.sfx('pickup');
    ui.toast('Fire out. +20 XP', 'good');
    fx.puff(new THREE.Vector3(fire.x, 1, fire.z), 0xdfe9f2, 2.2);
  }
}

function damageGetawayNear(pos, radius, dmg) {
  for (const rec of crimes) {
    if (!rec.car || !rec.crime.getaway) continue;
    const d = dist2D(rec.car.x, rec.car.z, pos.x, pos.z);
    if (d < radius + 2.5) destroyGetaway(rec, dmg);
  }
}

function destroyGetaway(rec, dmg) {
  const dead = Crimes.damageGetaway(rec.crime, dmg);
  vehicles.damageCar(rec.car, dmg * 0.6);
  if (dead) {
    ui.toast('Getaway car stopped.', 'good');
    state.stats.crimes += 0;
    rec.car.dead = true;
    rec.car.group.visible = false;
    fx.explosion(new THREE.Vector3(rec.car.x, 1, rec.car.z), 0xff7a2a);
  }
}

function onEnemyKilled(data, how) {
  const def = data.kind;
  const xp = { thug: 18, gunner: 24, brute: 45, drone: 26, boss: 400 }[def] || 15;
  addXp(state, xp);
  state.stats.enemies += 1;
  audio.sfx('punchHeavy');
  storyEvent('enemy-defeated', { kind: def });
  if (def === 'boss') {
    state.flags.bossDefeated = true;
    bossRec = null;
    ui.banner('THE HOLLOW FALLS', 'The grid goes quiet', 3000);
    fx.explosion(player.p.pos.clone().add(new THREE.Vector3(0, 3, 0)), 0xb56bff);
  }
  void how;
}

function onPlayerDown() {
  if (!running) return;
  const penalty = Math.round(state.cash * 0.15);
  state.cash = Math.max(0, state.cash - penalty);
  addTrust(state, -3);
  School.addSuspicion(state, 4, 'Hospitalised');
  player.resetTo(city.landmarks.home.x, city.landmarks.home.z + 10, state);
  player.api.setHero(false, state);
  state.hero = false;
  audio.sfx('fail');
  ui.flash('rgba(255,40,70,0.55)');
  ui.banner('YOU WAKE UP AT HOME', `Hospital bill ${money(penalty)}`, 2800);
  ui.toast('You blacked out. Someone carried you home.', 'bad');
}

// ---------------------------------------------------------------------------
// crimes
// ---------------------------------------------------------------------------
function pickAnchor(minDist = 55, maxDist = 240) {
  const p = player.p.pos;
  const options = city.streetPoints.filter((s) => {
    const d = dist2D(s.x, s.z, p.x, p.z);
    return d > minDist && d < maxDist;
  });
  const pool = options.length ? options : city.streetPoints;
  const s = pool[Math.floor(crimeRng() * pool.length) % pool.length];
  return { x: s.x, z: s.z, district: s.district };
}

function spawnCrime(type, anchorOverride, opts = {}) {
  const anchor = anchorOverride || pickAnchor();
  const crime = Crimes.createCrime(type, anchor, crimeRng, state, { difficulty: difficultyFor(state) });
  crime.anchorY = anchor.y || 0;
  const rec = { crime, group: new THREE.Group(), hostages: [], fires: [], car: null };
  scene.add(rec.group);
  enemies.spawnForCrime(crime);

  for (const h of crime.hostages) {
    const rig = createCharacter({ kind: 'hostage' });
    rig.group.position.set(h.x, crime.anchorY, h.z);
    rec.group.add(rig.group);
    rec.hostages.push({ data: h, rig });
  }
  for (const f of crime.fires) {
    const handle = fx.addFire(f.x, f.z);
    rec.fires.push({ data: f, handle });
  }
  if (crime.getaway) {
    rec.car = vehicles.spawnGetaway(crime.x + 6, crime.z + 4);
    rec.car.kind = 'getaway';
    rec.car.heading = Math.atan2(crime.x - player.p.pos.x, crime.z - player.p.pos.z);
    rec.car.speed = 12;
  }

  // beacon so you can find it
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xff3d8a, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false });
  const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 2.2, 60, 12, 1, true), beaconMat);
  beacon.position.set(crime.x, 30 + crime.anchorY, crime.z);
  rec.group.add(beacon);
  rec.beacon = beacon;

  crimes.push(rec);
  if (crime.boss) bossRec = rec;

  audio.sfx('alarm');
  ui.toast(`${crime.icon} ${crime.name} — ${crime.brief}`, crime.special ? 'hero' : 'warn');
  ui.banner('CITY ALERT', crime.name.toUpperCase(), 2200);
  if (crime.boss) {
    ui.banner('THE HOLLOW', 'Meridian Tower rooftop', 3000);
    audio.voice('vo_hollow_taunt', { volume: 0.9 });
  }
  void opts;
  return rec;
}

function cleanupCrime(rec) {
  enemies.active.filter((e) => e.data.crimeId === rec.crime.id).forEach((e) => {
    e.data.dead = true;
  });
  scene.remove(rec.group);
  for (const h of rec.hostages) rec.group.remove(h.rig.group);
  for (const f of rec.fires) if (f.handle) fx.extinguish(f.handle);
  if (rec.car && !rec.car.dead) {
    rec.car.dead = true;
    rec.car.group.visible = false;
  }
  markers = markers.filter((m) => !(Math.abs(m.x - rec.crime.x) < 0.01 && Math.abs(m.z - rec.crime.z) < 0.01));
  if (bossRec === rec) bossRec = null;
}

function updateCrimes(dt) {
  for (let i = crimes.length - 1; i >= 0; i--) {
    const rec = crimes[i];
    const crime = rec.crime;
    if (crime.status === 'active') {
      if (rec.beacon) {
        rec.beacon.material.opacity = 0.22 + Math.sin(performance.now() * 0.003) * 0.12;
        rec.beacon.rotation.y += dt * 0.4;
      }
      // hostages: walk close to free them
      for (const h of rec.hostages) {
        if (h.data.rescued || !h.rig.group.visible) continue;
        if (dist2D(h.data.x, h.data.z, player.p.pos.x, player.p.pos.z) < 2.4 && Math.abs(player.p.pos.y - crime.anchorY) < 3) {
          Crimes.rescueHostage(crime, crime.hostages.indexOf(h.data));
          h.rig.group.visible = false;
          state.stats.rescues += 1;
          addXp(state, 30);
          addTrust(state, 2);
          audio.sfx('pickup');
          fx.ring(new THREE.Vector3(h.data.x, crime.anchorY + 1, h.data.z), 0x7dffb0, 3, 0.4);
          ui.toast('Hostage rescued. +30 XP', 'good');
        } else {
          const face = Math.atan2(player.p.pos.x - h.data.x, player.p.pos.z - h.data.z);
          h.rig.group.rotation.y = face;
          h.rig.update(dt, { speed: 0, grounded: true });
        }
      }
      // getaway car drives away
      if (rec.car && !rec.car.dead) {
        const away = Math.atan2(rec.car.x - player.p.pos.x, rec.car.z - player.p.pos.z);
        let diff = away - rec.car.heading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        rec.car.heading += clamp(diff, -1, 1) * dt * 1.2;
        rec.car.speed = Math.min(20, rec.car.speed + dt * 3);
        const nx = rec.car.x + Math.sin(rec.car.heading) * rec.car.speed * dt;
        const nz = rec.car.z + Math.cos(rec.car.heading) * rec.car.speed * dt;
        const probe = new THREE.Vector3(nx, 0.8, nz);
        if (!world.collide(probe, 1.6, 1.4).hitWall) {
          rec.car.x = probe.x;
          rec.car.z = probe.z;
        } else {
          rec.car.heading += 1.4;
          rec.car.hp = Math.max(0, rec.car.hp - 2);
        }
        rec.car.group.position.set(rec.car.x, 0, rec.car.z);
        rec.car.group.rotation.y = rec.car.heading;
        // ramming it with your own car
        if (player.p.inCar && player.p.car) {
          const d = dist2D(player.p.car.x, player.p.car.z, rec.car.x, rec.car.z);
          if (d < 3.6) {
            destroyGetaway(rec, 22 + Math.abs(player.p.car.speed) * 2);
            player.p.car.speed *= 0.4;
          }
        }
      }
      const before = crime.timer;
      const status = Crimes.tickCrime(crime, dt);
      if (status === 'cleared') {
        completeCrime(rec);
      } else if (status === 'failed') {
        failCrime(rec);
      }
      if (before > 15 && crime.timer <= 15) ui.toast(`${crime.name} — 15 seconds left!`, 'bad');
    }
    if (crime.status !== 'active') {
      cleanupCrime(rec);
      crimes.splice(i, 1);
    }
  }

  spawnTimer -= dt;
  const activeCount = crimes.filter((r) => r.crime.status === 'active').length;
  const schoolTime = School.isSchoolTime(state.minutes) && School.isSchoolDay(state);
  const maxActive = schoolTime ? 1 : 3;
  if (spawnTimer <= 0 && activeCount < maxActive && state.minutes > 6 * 60 && state.minutes < 23.5 * 60) {
    spawnTimer = (schoolTime ? 55 : 34) + Math.random() * 26;
    const special = Story.pendingSpecial(state, state.flags);
    if (special && !crimes.some((r) => r.crime.type === special.type && r.crime.status === 'active')) {
      spawnSpecial(special);
    } else if (activeCount === 0 || Math.random() < 0.7) {
      spawnCrime(Crimes.chooseCrimeType(state, Math.random));
    }
  }
}

function spawnSpecial(special) {
  if (special.type === 'copycat') {
    const mall = city.landmarks.mall;
    if (!mall) return;
    state.flags.copycatSpawned = true;
    spawnCrime('copycat', { x: mall.x, z: mall.z + 22, district: 'commercial' });
  } else if (special.type === 'schoolRaid') {
    const school = city.landmarks.school;
    if (!school) return;
    state.flags.raidSpawned = true;
    spawnCrime('schoolRaid', { x: school.x, z: school.z + 16 });
  } else if (special.type === 'hollow') {
    const tower = city.landmarks.tower;
    if (!tower) return;
    state.flags.bossSpawned = true;
    const rec = spawnCrime('hollow', { x: tower.x, z: tower.z, y: city.towerTop });
    ui.toast('Take the tower lift (south face) to the roof.', 'hero');
    void rec;
  }
}

function completeCrime(rec) {
  const crime = rec.crime;
  const reward = Crimes.rewardFor(crime, state);
  state.stats.crimes += 1;
  addXp(state, reward.xp);
  state.cash += reward.cash;
  const rep = addRep(state, reward.rep);
  addTrust(state, 3);
  audio.sfx('success');
  ui.flash('rgba(56,242,255,0.35)');
  ui.banner('CRIME STOPPED', crime.name.toUpperCase(), 2200);
  ui.toast(`+${reward.xp} XP · +${reward.rep} REP · ${money(reward.cash)}`, 'good');
  if (rep.tierUp) ui.banner('REPUTATION UP', rep.tier.name, 2600);
  storyEvent('crime-resolved', { type: crime.type });
  storyEvent('rep-changed', {});
  cleanupCrime(rec);
}

function failCrime(rec) {
  const crime = rec.crime;
  if (crime.type === 'copycat') state.flags.copycatSpawned = false;
  if (crime.type === 'schoolRaid') state.flags.raidSpawned = false;
  if (crime.type === 'hollow') state.flags.bossSpawned = false;
  addTrust(state, crime.def.trust);
  addRep(state, -Math.round(crime.def.reward.rep * 0.2));
  ui.banner('TOO LATE', crime.name.toUpperCase(), 2200);
  ui.toast(`The ${crime.name.toLowerCase()} ended badly. Public trust ${crime.def.trust}.`, 'bad');
  audio.sfx('fail');
  cleanupCrime(rec);
}

// ---------------------------------------------------------------------------
// pedstrians
// ---------------------------------------------------------------------------
function buildPedestrians() {
  const routes = city.npcRoutes;
  for (let i = 0; i < 12; i++) {
    const route = routes[i % routes.length];
    if (!route) continue;
    const rig = createCharacter({ kind: 'civilian' });
    const p = route.points[0];
    rig.group.position.set(p.x + Math.random() * 4, 0, p.z + Math.random() * 4);
    scene.add(rig.group);
    pedestrians.push({
      rig, route, idx: 1, x: rig.group.position.x, z: rig.group.position.z,
      speed: 1.1 + Math.random() * 0.7, wait: Math.random() * 2,
    });
  }
}

function updatePedestrians(dt) {
  for (const ped of pedestrians) {
    if (ped.wait > 0) {
      ped.wait -= dt;
      ped.rig.update(dt, { speed: 0, grounded: true });
      continue;
    }
    const target = ped.route.points[ped.idx];
    const dx = target.x - ped.x;
    const dz = target.z - ped.z;
    const d = Math.hypot(dx, dz);
    if (d < 1.2) {
      ped.idx = (ped.idx + 1) % ped.route.points.length;
      ped.wait = Math.random() * 1.4;
      continue;
    }
    ped.x += (dx / d) * ped.speed * dt;
    ped.z += (dz / d) * ped.speed * dt;
    ped.rig.group.position.x = ped.x;
    ped.rig.group.position.z = ped.z;
    ped.rig.group.rotation.y = Math.atan2(dx, dz);
    ped.rig.update(dt, { speed: ped.speed, grounded: true });
  }
}

// ---------------------------------------------------------------------------
// story / day
// ---------------------------------------------------------------------------
function storyEvent(type, payload) {
  const result = Story.recordEvent(state, type, payload || {});
  if (result.completed) {
    const r = result.reward;
    state.cash += r.cash;
    addXp(state, r.xp);
    addRep(state, r.rep);
    audio.sfx('success');
    ui.flash('rgba(255,211,74,0.35)');
    ui.banner('CHAPTER COMPLETE', result.completed.title, 3200);
    ui.toast(`+${r.xp} XP · +${r.rep} REP · ${money(r.cash)}`, 'good');
    saveGame(true);
    if (result.storyDone) victory();
  }
  if (result.advanced) ui.refreshPhone(state);
}

function updateStoryArrival() {
  if (arrivedToday) return;
  const school = city.landmarks.school;
  if (!school) return;
  const d = dist2D(player.p.pos.x, player.p.pos.z, school.x, school.z);
  if (d < 42) {
    arrivedToday = true;
    storyEvent('arrive-school', {});
    ui.toast('Northgate High. Mind the gate.', '');
  }
}

function advanceDay(reason) {
  const report = School.dayReport(state);
  if (report.perfect) state.school.perfectDays += 1;
  if (reason === 'sleep' || reason === 'midnight') {
    storyEvent('day-ended', {});
  }
  state = Object.assign(state, rollDay(state));
  player.resetTo(city.landmarks.home.x, city.landmarks.home.z + 9, state);
  player.api.setHero(false, state);
  arrivedToday = false;
  lastPeriodId = null;
  ui.banner(`DAY ${state.day}`, `${dayName(state.day)} · Meridian City`, 2600);
  if (report.attended) ui.toast(`Yesterday: ${report.attended}/${report.total} classes · average ${report.average}%`, '');
  saveGame(true);
}

function sleep() {
  if (state.hero) {
    ui.toast('Change back before you sleep.', 'warn');
    return;
  }
  if (player.p.inCar) {
    ui.toast('Get out of the car first.', 'warn');
    return;
  }
  modalCount += 1;
  const report = School.dayReport(state);
  const perfect = report.perfect;
  const cards = [
    { label: 'Classes', value: `${report.attended}/${report.total}` },
    { label: 'Average', value: `${report.average}%` },
    { label: 'Suspicion', value: `${report.suspicion}%` },
    { label: 'Rep', value: state.rep },
  ];
  ui.showDialog({
    title: `DAY ${state.day} COMPLETE`,
    sub: `${dayName(state.day)} · ${perfect ? 'PERFECT DAY' : 'Meridian sleeps'}`,
    text: perfect
      ? 'Every class attended and your average is above 80. For one night, both lives are in balance.'
      : `You attended ${report.attended} of ${report.total} classes. Average ${report.average}%. Suspicion ${report.suspicion}%.`,
    choices: [{ label: 'Sleep until morning', hint: 'Save and start the next school day' }],
  }).then(() => {
    modalCount = Math.max(0, modalCount - 1);
    if (perfect) state.school.perfectDays += 1;
    storyEvent('day-ended', {});
    state = Object.assign(state, rollDay(state));
    player.resetTo(city.landmarks.home.x, city.landmarks.home.z + 9, state);
    player.api.setHero(false, state);
    player.p.health = maxStats(state).health;
    player.p.stamina = maxStats(state).stamina;
    arrivedToday = false;
    lastPeriodId = null;
    ui.banner(`DAY ${state.day}`, `${dayName(state.day)} · 07:20`, 2600);
    ui.toast(perfect ? 'Perfect day banked. Reputation holds.' : 'New day. Be at school by 08:15.', perfect ? 'good' : '');
    audio.sfx('bell');
    saveGame(true);
    void cards;
  });
}

function victory() {
  if (!running) return;
  running = false;
  const rank = heroRank(state);
  audio.sfx('success');
  ui.showVictory({
    text: `The Hollow is gone and Meridian’s grid is steady. Kai Cole still has a chemistry test on Monday — but for the first time, both lives fit in the same body.`,
    stats: [
      { label: 'Final rank', value: rank.grade },
      { label: 'Crimes', value: state.stats.crimes },
      { label: 'Rescues', value: state.stats.rescues },
      { label: 'Reputation', value: state.rep },
      { label: 'School avg', value: `${Math.round(School.average(state))}%` },
      { label: 'Days', value: state.stats.daysPlayed },
    ],
    onFreeplay: () => {
      running = true;
      ui.hideEndScreens();
      ui.toast('Freeplay: the city still needs you.', 'hero');
    },
    onTitle: () => {
      running = false;
      started = false;
      ui.hideEndScreens();
      ui.showTitle();
    },
  });
}

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------
function updateHud() {
  if (!state || !player) return;
  const xp = xpProgress(state);
  const period = School.periodAt(state.minutes);
  let zone = zoneName(city, player.p.pos.x, player.p.pos.z);
  const interior = world.interiorAt(player.p.pos.x, player.p.pos.z);
  if (interior) zone = interior.key === 'school' ? 'Northgate High · corridor' : 'Apartment 4B';
  if (player.p.pos.y > 40) zone = 'Rooftops';
  const tier = repTier(state.rep);
  const markersNow = markers.slice();
  for (const rec of crimes) {
    if (rec.crime.status === 'active') markersNow.push({ x: rec.crime.x, z: rec.crime.z, color: rec.crime.boss ? '#b56bff' : '#ff3d8a', boss: rec.crime.boss });
  }

  ui.setHUD({
    health: player.p.health,
    maxHealth: player.p.max.health,
    stamina: player.p.stamina,
    maxStamina: player.p.max.stamina,
    energy: player.p.energy,
    level: state.level,
    xpPct: xp.pct,
    studentName: state.student.name,
    hero: state.hero,
    minutes: state.minutes,
    phase: School.dayPhase(state.minutes) + (period && !period.free ? ` · ${period.name}` : ''),
    day: state.day,
    zone,
    suspicion: state.suspicion,
    trust: state.trust,
    rep: state.rep,
    repTier: tier,
    bearing: bearing(-Math.sin(player.p.camYaw), -Math.cos(player.p.camYaw)),
    combo: player.p.combo,
    boss: bossRec && bossRec.crime.status === 'active' ? {
      name: 'THE HOLLOW',
      pct: (bossRec.crime.enemies.find((e) => e.kind === 'boss')?.hp || 0) / (bossRec.crime.enemies.find((e) => e.kind === 'boss')?.maxHp || 1),
    } : null,
    powers: unlockedPowers(state),
    cooldowns: { blast: player.p.blastCd, dash: player.p.dashCd / 1.1 },
  });

  const chapter = Story.chapterProgress(state);
  ui.setObjectives(Story.objectives(state), `${chapter.title} · ${chapter.chapter}/${chapter.total}`);

  const alerts = crimes.filter((r) => r.crime.status === 'active').map((r) => {
    const c = r.crime;
    const dx = c.x - player.p.pos.x;
    const dz = c.z - player.p.pos.z;
    return {
      id: c.id,
      name: c.name,
      icon: c.icon,
      danger: c.danger,
      timer: c.timer,
      limit: c.limit,
      enemies: c.enemies.filter((e) => !e.dead).length,
      hostages: c.hostages.filter((h) => !h.rescued).length,
      fires: c.fires.filter((f) => !f.out).length,
      getaway: !!c.getaway && !c.getaway.dead,
      distance: Math.round(Math.hypot(dx, dz)),
      bearing: bearing(dx, dz),
    };
  });
  ui.setAlerts(alerts);

  const list = interactables();
  if (player.p.inCar) ui.setPrompt('F · Get out of the car');
  else ui.setPrompt(list.length ? `${interactKey()} · ${list[0].label}` : null);

  ui.drawMinimap(player.p.pos.x, player.p.pos.z, player.p.yaw, markersNow);
  ui.refreshPhone(state);
}

function interactKey() {
  return input.isTouch ? 'E' : 'E';
}

// ---------------------------------------------------------------------------
// tv
// ---------------------------------------------------------------------------
function setupTV() {
  try {
    tvVideo = document.createElement('video');
    tvVideo.src = 'media/cinematics/news_bulletin.mp4';
    tvVideo.loop = true;
    tvVideo.muted = true;
    tvVideo.playsInline = true;
    tvVideo.preload = 'auto';
    tvVideo.addEventListener('canplay', () => {
      tvTexture = new THREE.VideoTexture(tvVideo);
      tvTexture.colorSpace = THREE.SRGBColorSpace;
      world.setTV(tvTexture);
    });
    tvVideo.load();
  } catch (err) {
    tvVideo = null;
  }
}

// ---------------------------------------------------------------------------
// debug handle (harmless in play, used by tools/smoke-game.mjs)
// ---------------------------------------------------------------------------
try {
  window.NOVA = {
    get state() { return state; },
    get player() { return player; },
    get world() { return world; },
    get city() { return city; },
    get crimes() { return crimes; },
    get enemies() { return enemies; },
    get vehicles() { return vehicles; },
    get ui() { return ui; },
    get markers() { return markers; },
    startGame,
    newGame,
    spawnCrime,
    doInteract,
    interactables,
    toggleHero,
    updateHud,
    saveGame,
    setMinutes(m) { state.minutes = m; },
    teleport(x, z) { player.resetTo(x, z, state); },
  };
} catch (err) { /* no window */ }

// ---------------------------------------------------------------------------
// go
// ---------------------------------------------------------------------------
boot();
