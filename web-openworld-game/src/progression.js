// NOVA HIGH — levelling, powers, skills, reputation and suits.
// All pure logic; the HUD and 3D layer read from here.

import { POWERS, SKILLS, REPUTATION_TIERS, SUITS, CAST_LIST, CAST } from './data.js';
import { clamp } from './util.js';

/** XP needed to go from `level` to `level + 1`. */
export const xpForLevel = (level) => Math.round(140 * Math.pow(Math.max(1, level), 1.35));

export function xpProgress(state) {
  const need = xpForLevel(state.level);
  return { have: state.xp, need, pct: clamp(state.xp / need, 0, 1) };
}

/**
 * Award XP, levelling up as far as the total allows.
 * Mutates state (xp, level, skillPoints) and returns a report.
 */
export function addXp(state, amount) {
  const gained = Math.max(0, Math.round(amount));
  state.xp += gained;
  const levels = [];
  let guard = 0;
  while (state.xp >= xpForLevel(state.level) && guard++ < 100) {
    state.xp -= xpForLevel(state.level);
    state.level += 1;
    state.skillPoints += 1;
    levels.push(state.level);
  }
  return { gained, levels, xp: state.xp };
}

export const powerList = () => POWERS.slice();
export const skillList = () => SKILLS.slice();
export const powerById = (id) => POWERS.find((p) => p.id === id) || null;
export const skillById = (id) => SKILLS.find((s) => s.id === id) || null;

export function unlockedPowers(state) {
  return POWERS.filter((p) => state.level >= p.level).map((p) => p.id);
}

export function hasPower(state, id) {
  const p = powerById(id);
  return !!p && state.level >= p.level;
}

export function nextPower(state) {
  return POWERS.filter((p) => state.level < p.level).sort((a, b) => a.level - b.level)[0] || null;
}

export function skillRank(state, id) {
  return (state.skills && state.skills[id]) || 0;
}

export function buySkill(state, id) {
  const def = skillById(id);
  if (!def) return { ok: false, reason: 'Unknown skill.' };
  const rank = skillRank(state, id);
  if (rank >= def.max) return { ok: false, reason: 'Already maxed.' };
  if (state.skillPoints < 1) return { ok: false, reason: 'No skill points. Level up.' };
  state.skillPoints -= 1;
  state.skills[id] = rank + 1;
  return { ok: true, rank: rank + 1 };
}

// --- derived combat / movement stats --------------------------------------
export const damageMult = (state) => 1 + 0.12 * skillRank(state, 'power');
export const speedMult = (state) => 1 + 0.07 * skillRank(state, 'agility');
export const suspicionMult = (state) => Math.max(0.1, 1 - 0.18 * skillRank(state, 'stealth'));
export const disguiseMult = (state) => Math.max(0.2, 1 - 0.4 * skillRank(state, 'disguise'));
export const slamMult = (state) => 1 + 0.35 * skillRank(state, 'impact');
export const energyRegen = (state) => 14 * (1 + 0.2 * skillRank(state, 'energy'));
export const staminaRegen = (state) => 18 + (state.perks.lungs ? 5 : 0) + 2 * skillRank(state, 'stamina');
export const blastCooldown = (state) => 0.95 * (state.perks.gadget ? 0.75 : 1);

// --- reputation ------------------------------------------------------------
export function repTier(rep) {
  let tier = REPUTATION_TIERS[0];
  let index = 0;
  REPUTATION_TIERS.forEach((t, i) => {
    if (rep >= t.at) { tier = t; index = i; }
  });
  return { ...tier, index, next: REPUTATION_TIERS[index + 1] || null };
}

export function addRep(state, amount) {
  const before = repTier(state.rep);
  state.rep = Math.max(0, state.rep + Math.round(amount));
  const after = repTier(state.rep);
  return { gained: Math.round(amount), tierUp: after.index > before.index, tier: after, before };
}

export function addTrust(state, amount) {
  const before = state.trust;
  state.trust = clamp(state.trust + amount, 0, 100);
  return { gained: state.trust - before, trust: state.trust };
}

// --- perks from friendships -------------------------------------------------
export function checkPerks(state) {
  const unlocked = [];
  for (const id of CAST_LIST) {
    const cast = CAST[id];
    if (!cast || !cast.perk) continue;
    const aff = (state.relationships && state.relationships[id]) || 0;
    if (aff >= 20 && !state.perks[cast.perk]) {
      state.perks[cast.perk] = true;
      unlocked.push(cast);
    }
  }
  return unlocked;
}

export function addAffinity(state, id, amount) {
  if (!CAST[id]) return { affinity: 0, unlocked: [] };
  state.relationships[id] = clamp((state.relationships[id] || 0) + amount, 0, 100);
  const unlocked = checkPerks(state);
  return { affinity: state.relationships[id], unlocked };
}

// --- suits ------------------------------------------------------------------
export function suitById(id) {
  return SUITS.find((s) => s.id === id) || SUITS[0];
}
export const currentSuit = (state) => suitById(state.suitId);
export function suitUnlocked(state, suit) {
  return state.level >= suit.level && state.rep >= suit.rep;
}
export function unlockedSuits(state) {
  return SUITS.filter((s) => suitUnlocked(state, s));
}
export function equipSuit(state, id) {
  const suit = suitById(id);
  if (!suitUnlocked(state, suit)) return { ok: false, reason: `Requires level ${suit.level} and ${suit.rep} reputation.` };
  state.suitId = suit.id;
  return { ok: true, suit };
}

/** A single 0–1000 "how is the double life going" score for end screens. */
export function heroScore(state) {
  return Math.round(
    state.rep * 0.8
    + state.level * 40
    + state.stats.crimes * 12
    + state.trust * 2
    + state.school.perfectDays * 25
    - state.suspicion,
  );
}

/** Letter summary of the whole run. */
export function heroRank(state) {
  const s = heroScore(state);
  if (s >= 2400) return { grade: 'S', title: 'Meridian’s Legend' };
  if (s >= 1600) return { grade: 'A', title: 'City Guardian' };
  if (s >= 1000) return { grade: 'B', title: 'Local Hero' };
  if (s >= 550) return { grade: 'C', title: 'Rookie Vigilante' };
  if (s >= 250) return { grade: 'D', title: 'Masked Beginner' };
  return { grade: 'E', title: 'Just a Student' };
}
