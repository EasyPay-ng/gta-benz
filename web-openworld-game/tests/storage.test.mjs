// MetroVenture 3D — localStorage-only save layer tests (no browser required).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  SAVE_AT_KEY, BACKUP_KEY,
  saveState, loadState, parseSave, hasSave, saveTimestamp, clearSave,
  exportSave, parseImport, exportFilename, isPersistent,
} from '../src/storage.js';
import { SAVE_KEY } from '../src/data.js';

function fakeBackend() {
  const map = new Map();
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}

test('saveState writes main slot + timestamp and loadState round-trips', () => {
  const b = fakeBackend();
  const state = { version: 10, cash: 1234, player: { x: 1, z: 2 } };
  assert.deepEqual(saveState(state, b), { ok: true });
  assert.equal(b.getItem(SAVE_KEY), JSON.stringify(state));
  assert.ok(Number(b.getItem(SAVE_AT_KEY)) > 0);
  const loaded = loadState(b);
  assert.equal(loaded.ok, true);
  assert.equal(loaded.source, 'main');
  assert.deepEqual(loaded.state, state);
  assert.equal(hasSave(b), true);
  assert.ok(saveTimestamp(b) > 0);
});

test('second save rotates the previous main save into the backup slot', () => {
  const b = fakeBackend();
  saveState({ cash: 1 }, b);
  saveState({ cash: 2 }, b);
  assert.equal(JSON.parse(b.getItem(SAVE_KEY)).cash, 2);
  assert.equal(JSON.parse(b.getItem(BACKUP_KEY)).cash, 1);
});

test('corrupt main save falls back to the backup slot', () => {
  const b = fakeBackend();
  saveState({ cash: 1 }, b);
  saveState({ cash: 2 }, b);
  b.setItem(SAVE_KEY, '{not json');
  const loaded = loadState(b);
  assert.equal(loaded.ok, true);
  assert.equal(loaded.source, 'backup');
  assert.equal(loaded.state.cash, 1);
});

test('empty storage loads as empty, not as an error crash', () => {
  const b = fakeBackend();
  const loaded = loadState(b);
  assert.equal(loaded.ok, false);
  assert.equal(loaded.source, null);
  assert.equal(hasSave(b), false);
  assert.equal(saveTimestamp(b), null);
});

test('clearSave removes main, backup and timestamps', () => {
  const b = fakeBackend();
  saveState({ cash: 1 }, b);
  saveState({ cash: 2 }, b);
  clearSave(b);
  assert.equal(hasSave(b), false);
  assert.equal(b.getItem(SAVE_KEY), null);
  assert.equal(b.getItem(BACKUP_KEY), null);
  assert.equal(b.getItem(SAVE_AT_KEY), null);
});

test('a throwing backend never crashes save/load (private mode / quota)', () => {
  const throwing = {
    getItem: () => { throw new Error('denied'); },
    setItem: () => { throw new Error('quota exceeded'); },
    removeItem: () => { throw new Error('denied'); },
  };
  const res = saveState({ cash: 1 }, throwing);
  assert.equal(res.ok, false);
  assert.match(res.error, /denied|quota/);
  const loaded = loadState(throwing);
  assert.equal(loaded.ok, false);
  clearSave(throwing); // must not throw
});

test('parseSave rejects non-objects and garbage', () => {
  assert.equal(parseSave(null).ok, false);
  assert.equal(parseSave('').ok, false);
  assert.equal(parseSave('[1,2]').ok, false);
  assert.equal(parseSave('"hello"').ok, false);
  assert.equal(parseSave('{bad').ok, false);
  assert.equal(parseSave('{"cash":5}').ok, true);
});

test('export/import round-trip is a plain local JSON file (no cloud)', () => {
  const state = { version: 10, cash: 777 };
  const text = exportSave(state);
  assert.equal(JSON.parse(text).cash, 777);
  const back = parseImport(text);
  assert.equal(back.ok, true);
  assert.deepEqual(back.state, state);
  assert.equal(parseImport('').ok, false);
  assert.equal(parseImport('{"nope":true}').ok, true); // shape checked by migrateState later
  assert.equal(parseImport('not json at all').ok, false);
  assert.match(exportFilename(new Date(2026, 10, 28)), /^metroventure-save-2026-11-28\.json$/);
});

test('default backend is persistent localStorage in a browser-like env, memory in Node', () => {
  // In Node there is no localStorage, so the layer uses its memory fallback
  // and reports non-persistent instead of throwing.
  assert.equal(isPersistent(), false);
  assert.equal(isPersistent(fakeBackend()), true);
});
