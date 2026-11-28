// Guards the offline/PWA contract: the service worker must precache every file
// the game actually loads, or a first-run cache install fails and the game is
// not offline-capable. Pure filesystem checks — no browser needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const GAME = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const join = (...p) => path.join(GAME, ...p);

async function exists(p) {
  try { await stat(p); return true; } catch { return false; }
}

test('service worker precaches real files only', async () => {
  const sw = await readFile(join('sw.js'), 'utf8');
  const block = sw.match(/const PRECACHE = \[([\s\S]*?)\];/);
  assert.ok(block, 'sw.js must define a PRECACHE array');

  const entries = [...block[1].matchAll(/'(\.\/[^']*)'/g)].map((m) => m[1]);
  assert.ok(entries.length > 20, `expected the whole game, got ${entries.length} entries`);

  for (const entry of entries) {
    const rel = entry.replace(/^\.\//, '');
    if (rel === '') continue; // './' is the page itself
    assert.ok(await exists(join(rel)), `sw.js precaches "${entry}" but that file does not exist`);
  }
});

test('every game module is precached (no missing file offline)', async () => {
  const sw = await readFile(join('sw.js'), 'utf8');
  const precached = new Set([...sw.matchAll(/'(\.\/[^']*)'/g)].map((m) => m[1].replace(/^\.\//, '')));
  const srcDir = join('src');
  const { readdir } = await import('node:fs/promises');
  for (const f of await readdir(srcDir)) {
    if (!f.endsWith('.js')) continue;
    assert.ok(precached.has(`src/${f}`), `src/${f} is not precached — it would fail offline`);
  }
  for (const required of ['index.html', 'style.css', 'game.js', 'vendor/three.module.min.js', 'manifest.webmanifest']) {
    assert.ok(precached.has(required), `${required} is not precached`);
  }
});

test('manifest is valid JSON with icons that exist', async () => {
  const manifest = JSON.parse(await readFile(join('manifest.webmanifest'), 'utf8'));
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, './');
  assert.ok(manifest.name && manifest.short_name);
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 3);
  for (const icon of manifest.icons) {
    assert.ok(await exists(join(icon.src)), `manifest icon ${icon.src} is missing`);
  }
  assert.ok(manifest.icons.some((i) => i.purpose === 'maskable'), 'needs a maskable icon');
});

test('index.html links the manifest and registers the service worker', async () => {
  const html = await readFile(join('index.html'), 'utf8');
  assert.match(html, /<link rel="manifest" href="manifest\.webmanifest"/);
  assert.match(html, /serviceWorker/);
  assert.match(html, /register\('sw\.js'\)/);
  // Only over http(s): file:// must keep working without it.
  assert.match(html, /\^https\?:\$/);
});

test('the game has no external network dependencies', async () => {
  const files = ['index.html', 'game.js', 'style.css', 'sw.js'];
  const check = async (rel) => {
    const text = await readFile(join(rel), 'utf8');
    for (const bad of ['cloudflare', 'jsdelivr', 'unpkg', 'cdn.js', 'firebase', 'supabase']) {
      assert.ok(!text.toLowerCase().includes(bad), `${rel} references "${bad}"`);
    }
    for (const m of text.matchAll(/https?:\/\/[^\s"'`)]+/g)) {
      const url = m[0];
      // Allow only spec/comment URLs (w3.org in SVG namespaces etc.), never fetches.
      assert.match(url, /w3\.org|threejs\.org|opensource\.org|github\.com/, `${rel} has an external URL: ${url}`);
    }
  };
  for (const rel of files) await check(rel);
});
