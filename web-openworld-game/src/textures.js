// NOVA HIGH — procedural textures, generated on canvases at load time.
// No image files, no network: every surface is drawn in code.

import * as THREE from 'three';

const cache = new Map();

function canvas(size = 256) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return c;
}

function tex(c, repeatX = 1, repeatY = 1) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = 4;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function rnd(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function asphaltTexture() {
  if (cache.has('asphalt')) return cache.get('asphalt');
  const c = canvas(512);
  const g = c.getContext('2d');
  const r = rnd(7);
  g.fillStyle = '#2b2f36';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    const v = 30 + r() * 40;
    g.fillStyle = `rgba(${v},${v + 4},${v + 8},${0.25 + r() * 0.5})`;
    g.fillRect(r() * 512, r() * 512, 1 + r() * 2, 1 + r() * 2);
  }
  for (let i = 0; i < 8; i++) {
    g.strokeStyle = 'rgba(18,20,24,0.55)';
    g.lineWidth = 1 + r() * 2;
    g.beginPath();
    let x = r() * 512;
    let y = r() * 512;
    g.moveTo(x, y);
    for (let k = 0; k < 6; k++) {
      x += (r() - 0.5) * 60;
      y += (r() - 0.5) * 60;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  const t = tex(c, 40, 40);
  cache.set('asphalt', t);
  return t;
}

export function pavementTexture() {
  if (cache.has('pavement')) return cache.get('pavement');
  const c = canvas(256);
  const g = c.getContext('2d');
  const r = rnd(19);
  g.fillStyle = '#9b9a93';
  g.fillRect(0, 0, 256, 256);
  const tile = 64;
  for (let y = 0; y < 256; y += tile) {
    for (let x = 0; x < 256; x += tile) {
      const shade = 145 + Math.floor(r() * 22);
      g.fillStyle = `rgb(${shade},${shade - 2},${shade - 8})`;
      g.fillRect(x + 2, y + 2, tile - 4, tile - 4);
      g.strokeStyle = 'rgba(70,68,62,0.35)';
      g.lineWidth = 2;
      g.strokeRect(x + 2, y + 2, tile - 4, tile - 4);
    }
  }
  for (let i = 0; i < 500; i++) {
    g.fillStyle = `rgba(60,60,58,${0.06 + r() * 0.1})`;
    g.fillRect(r() * 256, r() * 256, 2, 2);
  }
  const t = tex(c, 6, 6);
  cache.set('pavement', t);
  return t;
}

export function grassTexture() {
  if (cache.has('grass')) return cache.get('grass');
  const c = canvas(256);
  const g = c.getContext('2d');
  const r = rnd(31);
  g.fillStyle = '#4e7a43';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5000; i++) {
    const v = 50 + r() * 60;
    g.fillStyle = `rgba(${v * 0.7},${v + 30},${v * 0.6},${0.3 + r() * 0.5})`;
    g.fillRect(r() * 256, r() * 256, 1 + r() * 2, 2 + r() * 3);
  }
  const t = tex(c, 8, 8);
  cache.set('grass', t);
  return t;
}

export function roofTexture() {
  if (cache.has('roof')) return cache.get('roof');
  const c = canvas(256);
  const g = c.getContext('2d');
  const r = rnd(53);
  g.fillStyle = '#3a3d42';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1200; i++) {
    const v = 48 + r() * 26;
    g.fillStyle = `rgba(${v},${v},${v + 4},0.4)`;
    g.fillRect(r() * 256, r() * 256, 3, 3);
  }
  g.strokeStyle = 'rgba(24,26,30,0.7)';
  g.lineWidth = 3;
  for (let i = 0; i <= 256; i += 64) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke();
  }
  const t = tex(c, 2, 2);
  cache.set('roof', t);
  return t;
}

/** Facade with lit windows. `variant` changes the palette. */
export function facadeTexture(variant = 0) {
  const key = `facade${variant}`;
  if (cache.has(key)) return cache.get(key);
  const c = canvas(512);
  const g = c.getContext('2d');
  const r = rnd(101 + variant * 17);
  const base = ['#39445a', '#514440', '#6a5040', '#43514a', '#4b4f63'][variant % 5];
  g.fillStyle = base;
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2500; i++) {
    g.fillStyle = `rgba(255,255,255,${r() * 0.05})`;
    g.fillRect(r() * 512, r() * 512, 2, 2);
  }
  const cols = 8;
  const rows = 12;
  const cw = 512 / cols;
  const ch = 512 / rows;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const lit = r() < 0.55;
      const wx = x * cw + cw * 0.18;
      const wy = y * ch + ch * 0.18;
      const ww = cw * 0.64;
      const wh = ch * 0.55;
      g.fillStyle = lit ? `rgba(255,${190 + r() * 50},${120 + r() * 60},0.95)` : 'rgba(22,28,38,0.9)';
      g.fillRect(wx, wy, ww, wh);
      g.strokeStyle = 'rgba(12,14,20,0.75)';
      g.lineWidth = 2;
      g.strokeRect(wx, wy, ww, wh);
      if (lit && r() < 0.4) {
        g.fillStyle = 'rgba(20,24,34,0.55)';
        g.fillRect(wx, wy, ww, wh * 0.45);
      }
    }
  }
  // floor bands
  g.fillStyle = 'rgba(0,0,0,0.18)';
  for (let y = 0; y < rows; y++) g.fillRect(0, y * ch + ch * 0.92, 512, 4);
  const t = tex(c, 1, 1);
  cache.set(key, t);
  return t;
}

export function courtTexture() {
  if (cache.has('court')) return cache.get('court');
  const c = canvas(256);
  const g = c.getContext('2d');
  g.fillStyle = '#a8523f';
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(240,240,230,0.85)';
  g.lineWidth = 4;
  g.strokeRect(18, 18, 220, 220);
  g.beginPath(); g.moveTo(128, 18); g.lineTo(128, 238); g.stroke();
  g.beginPath(); g.arc(128, 128, 38, 0, Math.PI * 2); g.stroke();
  const t = tex(c, 1, 1);
  cache.set('court', t);
  return t;
}

export function interiorFloorTexture() {
  if (cache.has('floor')) return cache.get('floor');
  const c = canvas(256);
  const g = c.getContext('2d');
  const r = rnd(77);
  g.fillStyle = '#7d6a52';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 8; i++) {
    g.fillStyle = `rgba(${90 + r() * 40},${75 + r() * 30},${55 + r() * 25},0.9)`;
    g.fillRect(0, i * 32, 256, 30);
    g.fillStyle = 'rgba(40,30,20,0.35)';
    g.fillRect(0, i * 32 + 30, 256, 2);
  }
  const t = tex(c, 5, 5);
  cache.set('floor', t);
  return t;
}

export function glowTexture() {
  if (cache.has('glow')) return cache.get('glow');
  const c = canvas(128);
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.65)');
  grad.addColorStop(0.6, 'rgba(255,255,255,0.15)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  cache.set('glow', t);
  return t;
}

/** Sign / banner text on a transparent canvas. */
export function signTexture(text, bg = '#0b1220', fg = '#f6efe2', sub = '') {
  const key = `sign:${text}:${bg}:${sub}`;
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, 512, 160);
  g.strokeStyle = fg;
  g.lineWidth = 6;
  g.strokeRect(8, 8, 496, 144);
  g.fillStyle = fg;
  g.font = 'bold 54px "Arial Narrow", Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 256, sub ? 66 : 84);
  if (sub) {
    g.font = 'bold 26px Arial, sans-serif';
    g.fillStyle = '#38f2ff';
    g.fillText(sub, 256, 114);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, t);
  return t;
}

export function posterTexture(title, sub, accent = '#38f2ff') {
  const key = `poster:${title}`;
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 384;
  const g = c.getContext('2d');
  g.fillStyle = '#101a2e';
  g.fillRect(0, 0, 256, 384);
  g.fillStyle = accent;
  g.fillRect(0, 0, 256, 10);
  g.fillStyle = '#f6efe2';
  g.font = 'bold 30px Arial, sans-serif';
  g.textAlign = 'center';
  const words = String(title).split(' ');
  words.forEach((w, i) => g.fillText(w, 128, 90 + i * 34));
  g.fillStyle = '#8fb3c8';
  g.font = '16px Arial, sans-serif';
  g.fillText(sub, 128, 340);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, t);
  return t;
}
