#!/usr/bin/env node
// NOVA HIGH — play the game headlessly.
//
// Boots the real game.js in Node with a stubbed WebGL renderer (see
// tools/smoke/three-shim.mjs), then drives real frames with real input events:
// walking, jumping, transforming, the phone, a pop quiz, a street crime, the
// boss and a day rollover. Any runtime error in the simulation fails the run.
//
// Usage: node tools/smoke-game.mjs

import { register } from 'node:module';

// surface where a warning comes from (used while polishing material colours)
if (process.env.NOVA_TRACE_WARN) {
  const warn = console.warn;
  console.warn = (...args) => { warn(...args); warn(new Error('warning origin').stack.split('\n').slice(1, 6).join('\n')); };
}
import { readFile } from 'node:fs/promises';
import { writeSync } from 'node:fs';
const syncLog = (line) => { try { writeSync(1, `${line}\n`); } catch { /* ignore */ } };
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GAME_DIR = path.join(ROOT, 'web-openworld-game');

// ---------------------------------------------------------------------------
// browser stubs
// ---------------------------------------------------------------------------
const listeners = new Map();
function listen(type, fn) {
  if (!listeners.has(type)) listeners.set(type, []);
  listeners.get(type).push(fn);
}
function emit(type, event = {}) {
  for (const fn of listeners.get(type) || []) fn({ preventDefault() {}, stopPropagation() {}, ...event });
}

function makeCtx(canvas) {
  return new Proxy({ canvas }, {
    get(target, key) {
      if (key in target) return target[key];
      if (key === 'createLinearGradient' || key === 'createRadialGradient') return () => ({ addColorStop() {} });
      if (key === 'measureText') return () => ({ width: 12 });
      if (key === 'getImageData' || key === 'createImageData') {
        return (x, y, w = 1, h = 1) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
      }
      return () => {};
    },
    set(target, key, value) { target[key] = value; return true; },
  });
}

function makeEl(tag = 'div', id = '') {
  const classes = new Set();
  const el = {
    tagName: String(tag).toUpperCase(), id, children: [], style: {}, dataset: {}, _handlers: {},
    width: 1280, height: 720, clientWidth: 1280, clientHeight: 720, offsetWidth: 300, offsetHeight: 150,
    textContent: '', value: '', disabled: false, hidden: false, checked: false,
    muted: true, paused: true, loop: false, currentTime: 0, duration: 30, volume: 1, src: '', playsInline: false, preload: '',
    scrollTop: 0, scrollHeight: 100,
    classList: {
      add: (...c) => c.forEach((x) => classes.add(x)),
      remove: (...c) => c.forEach((x) => classes.delete(x)),
      toggle: (c) => (classes.has(c) ? (classes.delete(c), false) : (classes.add(c), true)),
      contains: (c) => classes.has(c),
      replace: (a, b) => { classes.delete(a); classes.add(b); },
    },
    appendChild(c) { this.children.push(c); c.parentNode = this; return c; },
    removeChild(c) { this.children = this.children.filter((x) => x !== c); return c; },
    replaceChildren(...cs) { this.children = cs; },
    insertBefore(c) { this.children.push(c); return c; },
    remove() {},
    setAttribute() {}, getAttribute: () => null, removeAttribute() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720, right: 1280, bottom: 720 }),
    querySelector(sel) {
      if (sel.startsWith('#')) return document.getElementById(sel.slice(1));
      const found = this.querySelectorAll(sel)[0];
      if (found) return found;
      // the real markup has children this stub does not parse: materialise one
      this._virtual ||= new Map();
      if (!this._virtual.has(sel)) {
        const child = makeEl(sel.replace(/[^a-z0-9-]/gi, '') || 'span');
        this.children.push(child);
        this._virtual.set(sel, child);
      }
      return this._virtual.get(sel);
    },
    querySelectorAll(sel) {
      const t = sel.replace(/[^a-z]/gi, '').toLowerCase();
      if (!t) return [];
      return this.children.filter((c) => c.tagName.toLowerCase() === t);
    },
    closest: () => null,
    addEventListener(type, fn) { (this._handlers[type] ||= []).push(fn); },
    removeEventListener() {},
    click() {
      if (typeof this.onclick === 'function') this.onclick({ target: this });
      for (const fn of this._handlers.click || []) fn({ target: this, preventDefault() {} });
    },
    focus() {}, blur() {}, select() {}, scrollTo() {},
    play() { this.paused = false; return Promise.resolve(); },
    pause() { this.paused = true; },
    load() {}, canPlayType: () => 'maybe',
    requestPointerLock() {}, releasePointerLock() {},
    getContext(kind) {
      if (kind === '2d') { this._ctx ||= makeCtx(this); return this._ctx; }
      throw new Error('no WebGL in smoke harness');
    },
    toDataURL: () => 'data:image/png;base64,',
  };
  Object.defineProperty(el, 'firstChild', { get: () => el.children[0] || null });
  Object.defineProperty(el, 'lastChild', { get: () => el.children[el.children.length - 1] || null });
  let innerHTML = '';
  Object.defineProperty(el, 'innerHTML', {
    get: () => innerHTML,
    set: (v) => { innerHTML = v; if (v === '') el.children = []; },
  });
  Object.defineProperty(el, 'className', {
    get: () => [...classes].join(' '),
    set: (v) => { classes.clear(); String(v).split(/\s+/).filter(Boolean).forEach((c) => classes.add(c)); },
  });
  return el;
}

const htmlSource = await readFile(path.join(GAME_DIR, 'index.html'), 'utf8');
const elements = new Map();
// Seed element classes from the real markup so "hidden" overlays start hidden.
for (const m of htmlSource.matchAll(/<[a-z0-9-]+\b[^>]*\bid="([^"]+)"[^>]*>/gi)) {
  const tag = m[0];
  const el = makeEl(tag.match(/^<([a-z0-9-]+)/i)[1], m[1]);
  const cls = tag.match(/\bclass="([^"]*)"/i);
  if (cls) el.className = cls[1];
  elements.set(m[1], el);
}

const documentStub = {
  getElementById(id) {
    if (!elements.has(id)) elements.set(id, makeEl(id === 'game' || id === 'minimap' ? 'canvas' : 'div', id));
    return elements.get(id);
  },
  createElement: (tag) => makeEl(tag),
  createElementNS: (ns, tag) => makeEl(tag),
  querySelector: (sel) => (sel.startsWith('#') ? documentStub.getElementById(sel.slice(1)) : null),
  querySelectorAll: () => [],
  addEventListener: listen,
  removeEventListener() {},
  body: makeEl('body'),
  head: makeEl('head'),
  documentElement: makeEl('html'),
  pointerLockElement: null,
  exitPointerLock() {},
  visibilityState: 'visible',
  fullscreenElement: null,
  fonts: { ready: Promise.resolve() },
};

const storage = new Map();
globalThis.window = globalThis;
globalThis.self = globalThis;
globalThis.document = documentStub;
Object.defineProperty(globalThis, 'navigator', {
  value: { userAgent: 'nova-smoke', maxTouchPoints: 0, language: 'en', onLine: false },
  configurable: true, writable: true,
});
globalThis.location = { protocol: 'http:', host: 'localhost', href: 'http://localhost/', search: '', hash: '', reload() {} };
globalThis.localStorage = {
  getItem: (k) => (storage.has(k) ? storage.get(k) : null),
  setItem: (k, v) => storage.set(k, String(v)),
  removeItem: (k) => storage.delete(k),
  key: (i) => [...storage.keys()][i],
  get length() { return storage.size; },
};
globalThis.matchMedia = () => ({ matches: false, addEventListener() {}, addListener() {}, removeEventListener() {} });
globalThis.devicePixelRatio = 1;
globalThis.innerWidth = 1280;
globalThis.innerHeight = 720;
globalThis.addEventListener = listen;
globalThis.removeEventListener = () => {};
globalThis.dispatchEvent = () => true;
globalThis.getComputedStyle = () => ({ getPropertyValue: () => '' });
globalThis.HTMLElement = class {};
globalThis.HTMLCanvasElement = class {};
globalThis.HTMLVideoElement = class {};
globalThis.ImageData = class { constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); } };
globalThis.Image = class { constructor() { this.style = {}; } };
globalThis.URL.createObjectURL = () => 'blob:nova';
globalThis.URL.revokeObjectURL = () => {};
globalThis.Audio = class {
  constructor(src = '') { this.src = src; this.volume = 1; this.muted = false; }
  play() { return Promise.resolve(); }
  pause() {}
  load() {}
  addEventListener() {}
  removeEventListener() {}
  cloneNode() { return new globalThis.Audio(this.src); }
};
globalThis.AudioContext = function AudioContext() {
  const param = () => ({ value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {} });
  const node = () => new Proxy({ connect() { return this; }, disconnect() {}, start() {}, stop() {}, gain: param(), frequency: param(), Q: param(), detune: param() }, {
    get: (t, k) => (k in t ? t[k] : param()),
    set: () => true,
  });
  return new Proxy({ destination: node(), currentTime: 0, sampleRate: 44100, state: 'running', resume: () => Promise.resolve(), createGain: node, createOscillator: node, createBiquadFilter: node, createDynamicsCompressor: node, createBuffer: () => ({ getChannelData: () => new Float32Array(64) }), createBufferSource: node, createStereoPanner: node },
    { get: (t, k) => (k in t ? t[k] : () => node()) });
};

if (process.env.NOVA_TRACE_TIMERS) {
  const realSetTimeout = globalThis.setTimeout;
  globalThis.setTimeout = (fn, ms, ...args) => {
    const origin = (new Error().stack.split('\n').slice(3, 5) || []).join(' ← ').trim();
    if (ms >= 300) syncLog(`   ⏱ scheduled ${ms}ms`);
    return realSetTimeout(() => {
      if (ms >= 300) syncLog(`   ⏱ running ${ms}ms (${origin})`);
      fn(...args);
      if (ms >= 300) syncLog(`   ⏱ done ${ms}ms`);
    }, ms, ...args);
  };
}

let now = 0;
let rafCb = null;
globalThis.requestAnimationFrame = (cb) => { rafCb = cb; return 1; };
globalThis.cancelAnimationFrame = () => {};
Object.defineProperty(globalThis, 'performance', { value: { now: () => now }, configurable: true, writable: true });

// ---------------------------------------------------------------------------
// boot the real game
// ---------------------------------------------------------------------------
register('./smoke/hooks.mjs', import.meta.url);
await import('../web-openworld-game/game.js');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
process.on('unhandledRejection', (err) => {
  console.error('\n💥 Unhandled promise rejection inside the game:');
  console.error(err);
  process.exit(1);
});
process.on('uncaughtException', (err) => {
  console.error('\n💥 Uncaught exception inside the game:');
  console.error(err);
  process.exit(1);
});
const fail = (msg) => { throw new Error(msg); };
const assert = (cond, msg) => { if (!cond) fail(msg); };

let NOVA = null;
for (let i = 0; i < 300; i++) {
  NOVA = globalThis.NOVA;
  if (NOVA && NOVA.state && NOVA.ui && rafCb) break;
  await sleep(50);
}
const loadText = elements.get('load-text');
assert(NOVA, 'game never finished booting (window.NOVA missing)');
assert(NOVA.ui, 'UI failed to initialise');
assert(rafCb, `frame loop never started — boot error: ${loadText ? loadText.textContent : 'unknown'}`);

function tick(n = 1) {
  for (let i = 0; i < n; i++) {
    const cb = rafCb;
    if (!cb) fail('frame loop stopped — requestAnimationFrame was not re-armed');
    rafCb = null;
    now += 16.7;
    cb(now);
  }
}
function keyDown(code, extra = {}) { emit('keydown', { code, key: code, repeat: false, ...extra }); }
function mouse(type, button = 0) {
  const canvasEl = elements.get('game');
  for (const fn of (canvasEl && canvasEl._handlers[type]) || []) {
    fn({ button, clientX: 640, clientY: 360, movementX: 0, movementY: 0, deltaY: 0, preventDefault() {} });
  }
}
function click(button = 0) { mouse('mousedown', button); tick(3); emit('mouseup', { button }); tick(2); }
function keyUp(code) { emit('keyup', { code, key: code }); }
function tap(code, holdFrames = 2) { keyDown(code); tick(holdFrames); keyUp(code); tick(1); }
const results = [];
function phase(name, fn) {
  return (async () => {
    const t0 = Date.now();
    if (process.env.NOVA_VERBOSE) syncLog(`… ${name}`);
    try {
      await fn();
      results.push(`✅ ${name} (${Date.now() - t0}ms)`);
    } catch (err) {
      results.push(`❌ ${name} — ${err && err.message}`);
      throw err;
    }
  })();
}

try {
  const setHero = (on) => {
    NOVA.state.hero = on;
    NOVA.player.api.setHero(on, NOVA.state);
    NOVA.player.hero.setSuit(NOVA.state.suitId || 'nova');
  };

  const actAt = (x, z, re) => {
    NOVA.teleport(x, z);
    tick(3);
    const list = NOVA.interactables();
    const found = list.find((i) => re.test(i.label || ''));
    assert(found, `no action matching ${re} at ${x.toFixed(0)},${z.toFixed(0)} — offered: ${list.map((i) => i.label).join(' | ') || 'none'}`);
    found.act();
    tick(2);
    return found;
  };

  await phase('boot → title screen', async () => {
    tick(10);
    assert(NOVA.ui.el.title, 'title element missing');
  });

  await phase('start a new game', async () => {
    NOVA.startGame(NOVA.newGame('Kai Cole'), true);
    tick(5);
    assert(NOVA.state.student.name === 'Kai Cole', 'player name not set');
    assert(NOVA.player.p, 'player rig missing');
    assert(NOVA.crimes.length === 0, 'crimes should start empty');
  });

  await phase('walk, sprint, jump, look', async () => {
    const p0 = NOVA.player.p.pos.clone();
    keyDown('KeyW', { shiftKey: true });
    tick(120);
    keyUp('KeyW');
    tick(10);
    const moved = Math.hypot(NOVA.player.p.pos.x - p0.x, NOVA.player.p.pos.z - p0.z);
    assert(moved > 1, `player did not move (${moved.toFixed(2)}m)`);
    tap('Space', 6);
    tick(40);
    assert(NOVA.player.p.pos.y >= -0.01, `player fell through the world (y=${NOVA.player.p.pos.y})`);
    keyDown('KeyD'); tick(40); keyUp('KeyD'); tick(5);
    emit('mousemove', { movementX: 30, movementY: 4 });
    tick(5);
  });

  await phase('transform into Nova and back', async () => {
    const before = NOVA.state.hero;
    tap('KeyR', 3);
    tick(4);
    assert(NOVA.state.hero !== before, 'R did not toggle the secret identity');
    assert(NOVA.player.hero.group.visible === NOVA.state.hero, 'hero rig visibility out of sync');
    assert(NOVA.player.student.group.visible !== NOVA.state.hero, 'student rig should hide in costume');
    tap('KeyR', 3);
    tick(4);
  });

  await phase('phone and help overlays', async () => {
    tap('Tab', 2);
    tick(4);
    assert(NOVA.ui.isPhoneOpen(), 'Tab did not open the phone');
    tick(10);
    tap('Tab', 2);
    tick(4);
    assert(!NOVA.ui.isPhoneOpen(), 'Tab did not close the phone');
    tap('KeyH', 2);
    tick(4);
    tap('Escape', 2);
    tick(4);
  });

  await phase('attend science: sit down, answer a pop quiz', async () => {
    NOVA.setMinutes(9 * 60 + 25); // science period
    const seat = NOVA.world.schoolSeat;
    actAt(seat.x, seat.z, /sit in class/i);
    assert(!NOVA.ui.el.dialog.classList.contains('hidden'), 'quiz dialog did not open');
    for (let q = 0; q < 6; q++) {
      const buttons = NOVA.ui.el['dialog-choices'].querySelectorAll('button');
      if (!buttons.length) break;
      buttons[0].click();
      await sleep(760);
      tick(2);
    }
    const rec = NOVA.state.school.periods.science;
    assert(rec && rec.attended, 'attendance was not recorded');
    assert(NOVA.state.school.quizzes > 0, 'quiz result was not graded');
    assert(NOVA.state.school.grades.Science > 70, 'science grade did not improve');
  });

  await phase('combat: punches hurt a thug, crime leaves the world', async () => {
    setHero(true);
    NOVA.spawnCrime('mugging');
    tick(3);
    assert(NOVA.crimes.length === 1, 'crime did not spawn');
    const { crime } = NOVA.crimes[0];
    const target = crime.enemies.find((e) => !e.dead);
    assert(target, 'crime spawned with no enemies');
    const hp0 = target.hp;
    for (let i = 0; i < 30 && !target.dead; i++) {
      NOVA.teleport(target.x - 1.5, target.z);
      const p = NOVA.player.p;
      const yaw = Math.atan2(target.x - p.pos.x, target.z - p.pos.z);
      p.yaw = yaw;
      p.facingTarget = yaw;
      click(0);
      tick(4);
    }
    assert(target.dead || target.hp < hp0, `punch did not hurt the thug (hp ${hp0} → ${target.hp})`);
    // finish the rescue so the crime resolves through the real completion path
    crime.enemies.forEach((e) => { e.dead = true; });
    crime.hostages.forEach((h) => { h.rescued = true; });
    crime.fires.forEach((f) => { f.out = true; });
    if (crime.getaway) crime.getaway.dead = true;
    tick(40);
    assert(NOVA.crimes.length === 0, `crime never left the world (status ${crime.status})`);
    assert(NOVA.state.stats.crimes >= 1, 'resolved crime was not counted');
    assert(NOVA.state.story.chapter >= 1,
      `story stalled at chapter ${NOVA.state.story.chapter + 1} (steps: ${Object.keys(NOVA.state.story.steps).join(',') || 'none'}, arrived=${NOVA.state.flags.arrivedSchool})`);
  });

  await phase('driving: get in a car, drive it, get out', async () => {
    const p = NOVA.player.p.pos;
    const car = NOVA.vehicles.nearest(p.x, p.z, 600);
    assert(car, 'there is no car anywhere in Meridian');
    NOVA.teleport(car.x + 2.2, car.z);
    tick(3);
    tap('KeyF', 2);
    tick(3);
    assert(NOVA.player.p.inCar, 'F did not put the player in the car');
    const cx = car.x;
    const cz = car.z;
    keyDown('KeyW', { shiftKey: true });
    tick(100);
    keyUp('KeyW');
    tick(5);
    const drove = Math.hypot(car.x - cx, car.z - cz);
    assert(drove > 2, `the car did not move (${drove.toFixed(2)}m)`);
    tap('KeyF', 2);
    tick(3);
    assert(!NOVA.player.p.inCar, 'F did not get the player out');
  });

  await phase('boss encounter on Meridian Tower', async () => {
    setHero(true);
    NOVA.spawnCrime('hollow');
    tick(3);
    assert(NOVA.crimes.length === 1, 'boss crime did not spawn');
    const tower = NOVA.city.landmarks.tower;
    actAt(tower.x, tower.z + 23, /lift|roof/i);
    tick(20);
    assert(NOVA.player.p.pos.y > 100, `lift did not put the player on the roof (y=${NOVA.player.p.pos.y.toFixed(1)})`);
    const boss = NOVA.crimes[0].crime.enemies.find((e) => e.kind === 'boss');
    assert(boss && boss.hp > 100, 'no boss on the roof');
    const hp0 = boss.hp;
    for (let i = 0; i < 80 && NOVA.crimes.length; i++) {
      const p = NOVA.player.p;
      if (Math.hypot(boss.x - p.pos.x, boss.z - p.pos.z) > 3) {
        p.pos.set(boss.x - 1.6, p.pos.y, boss.z);
      }
      const yaw = Math.atan2(boss.x - p.pos.x, boss.z - p.pos.z);
      p.yaw = yaw;
      p.facingTarget = yaw;
      click(0);
      if (i % 10 === 0) click(2);
      tick(3);
    }
    assert(boss.dead || boss.hp < hp0, `punches did nothing to the Hollow (hp ${hp0} → ${boss.hp})`);
    if (NOVA.crimes.length) NOVA.crimes[0].crime.timer = 0.2;
    tick(40);
  });

  await phase('sleep at the apartment bed rolls the day', async () => {
    setHero(false);
    const day = NOVA.state.day;
    const bed = NOVA.world.homeBed;
    actAt(bed.x, bed.z, /sleep/i);
    const buttons = NOVA.ui.el['dialog-choices'].querySelectorAll('button');
    assert(buttons.length, 'sleep dialog had no continue button');
    buttons[0].click();
    await sleep(20); // let the dialog promise resolve
    tick(10);
    assert(NOVA.state.day !== day, `sleep did not advance the day (still ${NOVA.state.day})`);
    assert(NOVA.state.minutes < 8 * 60, `clock did not reset to morning (${NOVA.state.minutes})`);
  });

  await phase('save and load restore the day', async () => {
    NOVA.saveGame();
    assert(globalThis.localStorage.getItem('novahigh_save_v1'), 'save was not written');
    const day = NOVA.state.day;
    NOVA.state.day = day + 3;
    tap('F9', 1);
    tick(4);
    assert(NOVA.state.day === day, `load did not restore the saved day (${NOVA.state.day} vs ${day})`);
  });

  await phase('a blown cover ends the run', async () => {
    NOVA.state.suspicion = 100;
    tick(3);
    assert(!NOVA.ui.el.gameover.classList.contains('hidden'), 'exposure never showed the game-over screen');
    tick(5); // a dead run must not crash the loop
  });

  await phase('restart and long soak: 1500 frames with input', async () => {
    NOVA.startGame(NOVA.newGame('Kai Cole'), true);
    tick(10);
    const keys = ['KeyW', 'KeyA', 'KeyS', 'KeyD'];
    for (let i = 0; i < 1500; i++) {
      if (i % 40 === 0) { keys.forEach(keyUp); keyDown(keys[(i / 40) % 4]); }
      if (i % 97 === 0) tap('Space', 1);
      if (i % 151 === 0) click(0);
      if (i % 211 === 0) click(2);
      if (i % 251 === 0) tap('KeyF', 1);
      if (i % 301 === 0) tap('KeyE', 1);
      if (i % 401 === 0) tap('KeyQ', 1);
      tick(1);
    }
    keys.forEach(keyUp);
    tick(10);
    assert(Number.isFinite(NOVA.state.suspicion), 'suspicion became NaN');
    assert(Number.isFinite(NOVA.player.p.pos.x), 'player position became NaN');
    assert(NOVA.crimes.length <= 6, `crime list leaked (${NOVA.crimes.length})`);
  });

  for (const line of results) console.log(line);
  console.log('\n🎮 Headless play-through passed — the game runs, not just parses.');
  process.exit(0);
} catch (err) {
  for (const line of results) console.log(line);
  console.error('\n💥 Headless play-through failed:');
  console.error(err);
  process.exit(1);
}
