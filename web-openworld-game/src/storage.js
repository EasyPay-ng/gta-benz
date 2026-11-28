// MetroVenture 3D — localStorage-only save layer.
//
// The game is completely offline: there is no server, no cloud account and no
// network call anywhere. The save lives in exactly one place — the browser's
// `localStorage` — under `SAVE_KEY`, with the previous save kept in
// `BACKUP_KEY` so a corrupt write can never wipe a city, and a timestamp in
// `SAVE_AT_KEY` for the "last saved" display.
//
// Every function takes an optional `backend` (anything with getItem/setItem/
// removeItem) so the logic is unit-testable in Node without a browser. When
// `localStorage` is unavailable (private mode, quota, disabled storage) the
// layer falls back to an in-memory map so the game still runs for the session
// instead of crashing — the save simply won't survive a reload, and the UI
// says so.

import { SAVE_KEY } from './data.js';

export const SAVE_AT_KEY = 'metroventure_openworld_save_at';
export const BACKUP_KEY = `${SAVE_KEY}_backup`;
export const BACKUP_AT_KEY = `${SAVE_AT_KEY}_backup`;

// In-memory fallback used only when real storage is unavailable.
const memory = new Map();
const memoryBackend = {
  getItem: (k) => (memory.has(k) ? memory.get(k) : null),
  setItem: (k, v) => { memory.set(k, String(v)); },
  removeItem: (k) => { memory.delete(k); },
};

function defaultBackend() {
  try {
    const ls = globalThis.localStorage;
    if (!ls) return memoryBackend;
    // Probe: some browsers expose localStorage but throw on write.
    const probe = '__metroventure_probe__';
    ls.setItem(probe, '1');
    ls.removeItem(probe);
    return ls;
  } catch {
    return memoryBackend;
  }
}

/** True when saves persist across reloads (real localStorage, not the fallback). */
export function isPersistent(backend = defaultBackend()) {
  return backend !== memoryBackend;
}

/**
 * Write the save. The previous main save is first copied into the backup slot
 * so a half-written or corrupt main save can always be rolled back.
 * Returns { ok: true } or { ok: false, error } — never throws.
 */
export function saveState(state, backend = defaultBackend()) {
  try {
    const json = JSON.stringify(state);
    const prev = backend.getItem(SAVE_KEY);
    if (prev != null) {
      backend.setItem(BACKUP_KEY, prev);
      const prevAt = backend.getItem(SAVE_AT_KEY);
      if (prevAt != null) backend.setItem(BACKUP_AT_KEY, prevAt);
    }
    backend.setItem(SAVE_KEY, json);
    backend.setItem(SAVE_AT_KEY, String(Date.now()));
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || String(err) };
  }
}

/** Parse a raw save string. Returns { ok, state } or { ok: false, error }. */
export function parseSave(raw) {
  if (raw == null || raw === '') return { ok: false, error: 'empty' };
  try {
    const state = JSON.parse(raw);
    if (!state || typeof state !== 'object' || Array.isArray(state)) {
      return { ok: false, error: 'save is not a game state object' };
    }
    return { ok: true, state };
  } catch (err) {
    return { ok: false, error: `invalid JSON (${err.message})` };
  }
}

function safeGet(backend, key) {
  try { return backend.getItem(key); } catch { return null; }
}

/**
 * Read the save. If the main slot is missing or corrupt, falls back to the
 * backup slot. Returns { ok, state, source: 'main' | 'backup' | null, error }.
 * Never throws, even when storage itself is broken.
 */
export function loadState(backend = defaultBackend()) {
  const main = parseSave(safeGet(backend, SAVE_KEY));
  if (main.ok) return { ok: true, state: main.state, source: 'main' };
  const backup = parseSave(safeGet(backend, BACKUP_KEY));
  if (backup.ok) return { ok: true, state: backup.state, source: 'backup' };
  return { ok: false, source: null, error: main.error === 'empty' && backup.error === 'empty' ? 'empty' : main.error };
}

/** True when any save (main or backup) exists. */
export function hasSave(backend = defaultBackend()) {
  return safeGet(backend, SAVE_KEY) != null || safeGet(backend, BACKUP_KEY) != null;
}

/** Timestamp (ms) of the last successful save, or null. */
export function saveTimestamp(backend = defaultBackend()) {
  const raw = safeGet(backend, SAVE_AT_KEY);
  const n = raw == null ? NaN : Number(raw);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Delete main + backup saves. Never throws. */
export function clearSave(backend = defaultBackend()) {
  for (const k of [SAVE_KEY, SAVE_AT_KEY, BACKUP_KEY, BACKUP_AT_KEY]) {
    try { backend.removeItem(k); } catch { /* private mode */ }
  }
}

// ---------------------------------------------------------------------------
// Local file export / import — the only "backup" the game offers. No cloud:
// the player downloads a JSON file (or picks one back up) entirely on-device.
// ---------------------------------------------------------------------------

/** Serialize the current state for download as a local file. */
export function exportSave(state) {
  return JSON.stringify(state, null, 2);
}

/**
 * Validate an imported save file's text. Returns { ok, state } or
 * { ok: false, error }. The caller still runs the state through
 * `migrateState()` before applying it, exactly like a localStorage load.
 */
export function parseImport(text) {
  if (typeof text !== 'string' || !text.trim()) return { ok: false, error: 'That file is empty.' };
  const parsed = parseSave(text);
  if (!parsed.ok) return { ok: false, error: `That file is not a MetroVenture save (${parsed.error}).` };
  return { ok: true, state: parsed.state };
}

/** Filename for an exported save, e.g. metroventure-save-2026-11-28.json */
export function exportFilename(now = new Date()) {
  const d = now instanceof Date ? now : new Date(now);
  const pad = (n) => String(n).padStart(2, '0');
  return `metroventure-save-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
}
