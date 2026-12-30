// NOVA HIGH — game state, save serialisation and safe loading.
// Pure: no DOM. The renderer never writes directly to localStorage.

import { GAME, PLAYER, SUBJECTS, MAX_HEALTH, MAX_STAMINA, MAX_ENERGY } from './data.js';
import { clamp } from './util.js';

export function newGame(name = 'Kai Cole') {
  return {
    version: GAME.saveVersion,
    day: 1,
    minutes: 7 * 60 + 20,
    cash: 120,
    xp: 0,
    level: 1,
    skillPoints: 0,
    skills: {},
    rep: 0,
    trust: 70,
    suspicion: 0,
    suspicionReason: '',
    student: { name: name || 'Kai Cole', school: 'Northgate High', year: 'Junior' },
    suitId: 'nova',
    hero: false,
    position: { x: PLAYER.spawn.x, z: PLAYER.spawn.z },
    school: {
      grades: Object.fromEntries(SUBJECTS.map((s) => [s, 70])),
      periods: {},
      quizzes: 0,
      correct: 0,
      attended: 0,
      missed: 0,
      homework: 0,
      perfectDays: 0,
      weekGrades: [],
    },
    story: { chapter: 0, steps: {} },
    relationships: { ada: 0, tob: 0, zainab: 0, principal: 0 },
    perks: { tips: false, gadget: false, lungs: false },
    stats: {
      crimes: 0, enemies: 0, rescues: 0, fires: 0, distance: 0, daysPlayed: 1,
      bestCombo: 0, exposureWarnings: 0, drives: 0,
    },
    consumables: { medkits: 1 },
    flags: {
      arrivedSchool: false, firstTransform: false, tutorialSeen: false,
      metAda: false, metTob: false, metZainab: false, bossDefeated: false, victory: false,
    },
    settings: { music: true, sfx: true, quality: 'high', invertY: false },
    playtime: 0,
    lastSaved: 0,
    createdAt: Date.now(),
  };
}

export const clone = (v) => JSON.parse(JSON.stringify(v));

/** Fill in anything a partial/older save is missing. */
export function migrateState(raw) {
  const base = newGame();
  if (!raw || typeof raw !== 'object') return base;
  const out = { ...base, ...raw };
  out.student = { ...base.student, ...(raw.student || {}) };
  out.school = { ...base.school, ...(raw.school || {}) };
  out.school.grades = { ...base.school.grades, ...((raw.school && raw.school.grades) || {}) };
  out.school.periods = (raw.school && raw.school.periods) || {};
  out.story = { ...base.story, ...(raw.story || {}) };
  out.story.steps = (raw.story && raw.story.steps) || {};
  out.relationships = { ...base.relationships, ...(raw.relationships || {}) };
  out.perks = { ...base.perks, ...(raw.perks || {}) };
  out.stats = { ...base.stats, ...(raw.stats || {}) };
  out.consumables = { ...base.consumables, ...(raw.consumables || {}) };
  out.flags = { ...base.flags, ...(raw.flags || {}) };
  out.settings = { ...base.settings, ...(raw.settings || {}) };
  out.skills = { ...(raw.skills || {}) };
  out.position = { ...base.position, ...(raw.position || {}) };
  out.suspicion = clamp(Number(out.suspicion) || 0, 0, 100);
  out.trust = clamp(Number(out.trust) || 0, 0, 100);
  out.level = Math.max(1, Math.floor(Number(out.level) || 1));
  out.version = GAME.saveVersion;
  return out;
}

export function serialize(state) {
  return JSON.stringify({ ...state, lastSaved: Date.now() }, null, 0);
}

export function deserialize(json) {
  const parsed = JSON.parse(json);
  return migrateState(parsed);
}

export const BACKUP_KEY = `${GAME.saveKey}_backup`;

/** Read the main slot, fall back to the backup, never throw. */
export function loadSave(storage) {
  const read = (key) => {
    try {
      const raw = storage.getItem(key);
      return raw ? deserialize(raw) : null;
    } catch (err) {
      return null;
    }
  };
  const main = read(GAME.saveKey);
  if (main) return { state: main, source: 'main' };
  const backup = read(BACKUP_KEY);
  if (backup) return { state: backup, source: 'backup' };
  return { state: null, source: 'none' };
}

export function writeSave(storage, state) {
  try {
    const prev = storage.getItem(GAME.saveKey);
    const json = serialize(state);
    // Keep a second copy in the backup slot so a corrupt main save is never fatal —
    // including on the very first save of a new game.
    storage.setItem(BACKUP_KEY, prev || json);
    storage.setItem(GAME.saveKey, json);
    return true;
  } catch (err) {
    return false;
  }
}

export function clearSave(storage) {
  try {
    storage.removeItem(GAME.saveKey);
    storage.removeItem(BACKUP_KEY);
    return true;
  } catch (err) {
    return false;
  }
}

/** Fresh stats used when a day rolls over without resetting progression. */
export function rollDay(state) {
  const day = state.day + 1;
  const weekend = (day - 1) % 7 >= 5;
  return {
    ...state,
    day,
    minutes: 7 * 60 + 20,
    hero: false,
    suspicion: Math.max(0, state.suspicion - 6),
    school: {
      ...state.school,
      periods: {},
      homework: 0,
      skipped: weekend,
    },
    flags: { ...state.flags, arrivedSchool: false },
    stats: { ...state.stats, daysPlayed: state.stats.daysPlayed + 1 },
  };
}

export const isWeekend = (day) => (day - 1) % 7 >= 5;

export function maxStats(state) {
  const vit = state.skills.vitality || 0;
  const stam = state.skills.stamina || 0;
  return {
    health: MAX_HEALTH + vit * 15,
    stamina: MAX_STAMINA + stam * 15 + (state.perks.lungs ? 15 : 0),
    energy: MAX_ENERGY,
  };
}
