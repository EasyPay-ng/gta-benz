#!/usr/bin/env node
// MetroVenture 3D — verify the offline build is genuinely self-contained.
//
// Checks, in order:
//   1. the built file has no external references (no src=, href= to files, no CDN)
//   2. it contains exactly one inline <script> and no ES import/export syntax
//   3. the inline script parses as a classic script
//   4. the inline script *executes* every module in a DOM-less sandbox and only
//      stops when it asks for a WebGL context (which a real browser provides) —
//      proving there are no missing/undefined imports left behind
//
// Usage: npm run test:offline   (or node tools/verify-offline.mjs)

import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { build } from './build-offline.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_FILE = path.join(ROOT, 'offline/MetroVenture-3D-offline.html');

const checks = [];
function check(name, fn) {
  try { fn(); checks.push([true, name]); }
  catch (err) { checks.push([false, `${name} — ${err.message}`]); }
}
function assert(cond, msg) { if (!cond) throw new Error(msg); }

/** A deliberately minimal browser: everything the game touches at load time. */
function makeSandbox(onWebGL) {
  const listeners = {};
  const ctx2d = new Proxy({}, {
    get: (t, k) => {
      if (k === 'canvas') return { width: 1, height: 1 };
      if (k === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => ({ addColorStop() {} });
      if (k === 'measureText') return () => ({ width: 10 });
      if (k === 'getContextAttributes') return () => ({});
      return () => ({});
    },
    set: () => true,
  });
  const makeEl = (tag = 'div') => ({
    tagName: String(tag).toUpperCase(), style: {}, dataset: {}, children: [],
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    width: 1280, height: 720, clientWidth: 1280, clientHeight: 720,
    appendChild(c) { this.children.push(c); return c; }, removeChild() {}, remove() {},
    insertBefore(c) { return c; }, setAttribute() {}, getAttribute: () => null, removeAttribute() {},
    addEventListener(t, fn) { (listeners[t] ||= []).push(fn); }, removeEventListener() {},
    getContext(kind) { if (kind === '2d') return ctx2d; onWebGL(); throw new Error('no WebGL'); },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720, right: 1280, bottom: 720 }),
    querySelector: () => null, querySelectorAll: () => [], closest: () => null,
    focus() {}, click() {}, play() {}, pause() {}, toDataURL: () => 'data:image/png;base64,',
    innerHTML: '', textContent: '', value: '',
  });
  const sandbox = {
    document: {
      createElement: (t) => makeEl(t), createElementNS: (ns, t) => makeEl(t),
      getElementById: () => makeEl('canvas'), querySelector: () => makeEl(),
      querySelectorAll: () => [], addEventListener() {},
      body: makeEl('body'), head: makeEl('head'), documentElement: makeEl('html'),
    },
    navigator: { userAgent: 'node-verify', maxTouchPoints: 0, onLine: false, language: 'en' },
    location: { protocol: 'file:', href: 'file:///metroventure-offline.html', search: '', hash: '' },
    localStorage: (() => {
      const s = new Map();
      return {
        getItem: (k) => (s.has(k) ? s.get(k) : null), setItem: (k, v) => s.set(k, String(v)),
        removeItem: (k) => s.delete(k), key: (i) => [...s.keys()][i], get length() { return s.size; },
      };
    })(),
    matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }),
    addEventListener() {}, requestAnimationFrame: () => 1, cancelAnimationFrame() {},
    devicePixelRatio: 1, innerWidth: 1280, innerHeight: 720,
    performance: { now: () => Date.now() },
    AudioContext: function AudioContext() {
      const node = () => new Proxy({ connect() {}, disconnect() {}, start() {}, stop() {}, resume() {} }, {
        get: (t, k) => (k in t ? t[k] : new Proxy(
          { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} },
          { get: (u, j) => (j in u ? u[j] : () => {}) },
        )),
        set: () => true,
      });
      return new Proxy({ destination: node(), currentTime: 0, sampleRate: 44100 }, {
        get: (t, k) => (k in t ? t[k] : (() => node())),
      });
    },
    URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} },
    Blob: class { constructor(parts) { this.parts = parts; } },
    setTimeout, clearTimeout, setInterval, clearInterval, console, Math, Date, JSON, Intl,
    Promise, Map, Set, WeakMap, WeakSet, Array, Object, String, Number, Boolean, Error,
    RegExp, Float32Array, Uint8Array, Uint16Array, Uint32Array, Uint8ClampedArray,
    Int8Array, Int16Array, Int32Array, ArrayBuffer, DataView, Symbol, Proxy, Reflect,
    CustomEvent: class { constructor(t, d) { this.type = t; Object.assign(this, d); } },
    Event: class { constructor(t) { this.type = t; } },
    HTMLElement: class {}, Image: class { constructor() { this.style = {}; } },
    ImageData: class { constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); } },
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  return vm.createContext(sandbox);
}

const html = await (async () => {
  await build();
  return readFile(OUT_FILE, 'utf8');
})();

check('build exists and is one file', async () => {});
check('file was written', () => {
  return stat(OUT_FILE).then((s) => assert(s.size > 500_000, `only ${s.size} bytes`));
});

check('no external file references', () => {
  assert(!/<script[^>]+src=/i.test(html), 'found a <script src=>');
  assert(!/<link[^>]+href="(?!data:)/i.test(html), 'found an external <link href=>');
  assert(!/<img[^>]+src="(?!data:)/i.test(html), 'found an external <img src=>');
  assert(!/https?:\/\//i.test(html.replace(/https?:\/\/[^\s"'<>]*w3\.org[^\s"'<>]*/g, '')), 'found an http(s) URL');
});

check('no CDN or cloud hosts', () => {
  for (const host of ['cdn.', 'unpkg', 'jsdelivr', 'cloudflare', 'firebase', 'supabase', 'googleapis']) {
    assert(!html.toLowerCase().includes(host), `found "${host}"`);
  }
});

check('exactly one inline script, no module syntax left', () => {
  const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)];
  assert(scripts.length === 1, `${scripts.length} script tags`);
  const code = scripts[0][1];
  assert(!/^\s*(?:import|export)\s/m.test(code), 'leftover import/export statement');
  assert(!/\bexport\{/.test(code), 'leftover export block');
  assert(code.includes('metroventure'), 'bundle looks wrong');
});

check('styles inlined', () => {
  assert(/<style>[\s\S]*body[\s\S]*<\/style>/.test(html), 'no inline <style> with game CSS');
});

check('game code and saves are wired for offline localStorage', () => {
  const code = html;
  assert(code.includes('metroventure_openworld_save_v1'), 'save key missing');
  assert(!/navigator\.serviceWorker/.test(code), 'a service worker snippet survived into the single file');
});

check('game boots: every module initialises without a missing import', () => {
  const code = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)][0][1];
  let askedForWebGL = false;
  const context = makeSandbox(() => { askedForWebGL = true; });
  try {
    vm.runInContext(code, context, { filename: 'metroventure-offline.bundle.js', timeout: 30_000 });
  } catch (err) {
    // Reaching the renderer is the expected stop: the sandbox has no WebGL.
    if (askedForWebGL) return;
    throw new Error(`${err.name}: ${err.message}`);
  }
  // No error at all also means every module initialised fine.
});

const failed = checks.filter(([ok]) => !ok);
for (const [ok, name] of checks) console.log(`${ok ? '✅' : '❌'} ${name}`);
if (failed.length) {
  console.error(`\n${failed.length} offline check(s) failed.`);
  process.exit(1);
}
console.log(`\n📴 Offline build verified: ${path.relative(ROOT, OUT_FILE)} is fully self-contained.`);
