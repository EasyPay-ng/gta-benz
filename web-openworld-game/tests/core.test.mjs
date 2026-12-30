// NOVA HIGH — unit tests for the pure simulation core.
// Run with: npm test

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  clamp, lerp, wrapAngle, dist2D, mulberry32, pick, shuffle, formatClock, money,
  bearing, formatGrade, gpaOf, angleDamp,
} from '../src/util.js';
import {
  GAME, SCHEDULE, SUBJECTS, POWERS, SKILLS, CRIME_TYPES, ENEMY_TYPES, QUIZ_BANK,
  REPUTATION_TIERS, SUITS, STORY, CAST, CAST_LIST,
} from '../src/data.js';
import { generateCity, blockCenter, districtFor, roofHeightAt, zoneName, nearestCover, pickAlertSpot } from '../src/worldgen.js';
import {
  newGame, migrateState, serialize, deserialize, loadSave, writeSave, BACKUP_KEY,
  maxStats, isWeekend, rollDay,
} from '../src/state.js';
import {
  xpForLevel, addXp, unlockedPowers, hasPower, buySkill, skillRank, damageMult,
  addRep, repTier, addTrust, checkPerks, addAffinity, equipSuit, suitUnlocked,
  heroScore, heroRank, blastCooldown,
} from '../src/progression.js';

// ---------------------------------------------------------------------------
// util
// ---------------------------------------------------------------------------
test('util: clamp, wrap and formatting helpers behave', () => {
  assert.equal(clamp(5, 0, 3), 3);
  assert.equal(clamp(-2, 0, 3), 0);
  assert.equal(lerp(0, 10, 0.25), 2.5);
  assert.ok(Math.abs(wrapAngle(Math.PI * 3) + Math.PI) < 1e-9);
  assert.equal(dist2D(0, 0, 3, 4), 5);
  assert.equal(formatClock(8 * 60 + 5), '08:05');
  assert.equal(formatClock(23 * 60 + 59), '23:59');
  assert.equal(money(1500), '$1,500');
  assert.equal(money(1_200_000), '$1.2m');
  assert.equal(formatGrade(92), 'A');
  assert.equal(formatGrade(41), 'F');
  assert.equal(gpaOf(95), 4);
  assert.equal(bearing(0, -10), 'N');
  assert.equal(bearing(10, 0), 'E');
});

test('util: seeded RNG is deterministic and shuffle keeps contents', () => {
  const a = mulberry32(42);
  const b = mulberry32(42);
  const seqA = [a(), a(), a()];
  const seqB = [b(), b(), b()];
  assert.deepEqual(seqA, seqB);
  const rng = mulberry32(7);
  assert.deepEqual(shuffle(rng, [1, 2, 3]).sort(), [1, 2, 3]);
  assert.ok([1, 2, 3].includes(pick(rng, [1, 2, 3])));
  assert.ok(angleDamp(0, 1, 20, 1) > 0.99);
});

// ---------------------------------------------------------------------------
// data integrity
// ---------------------------------------------------------------------------
test('data: schedule is ordered, complete and uses known subjects', () => {
  assert.equal(GAME.title, 'NOVA HIGH');
  let last = 0;
  for (const p of SCHEDULE) {
    assert.ok(p.start >= last, `${p.id} starts before the previous period ends`);
    assert.ok(p.end > p.start);
    last = p.end;
  }
  for (const p of SCHEDULE) {
    if (p.free) continue;
    assert.ok(SUBJECTS.includes(p.subject) || p.subject === 'Homeroom', `${p.id} has unknown subject ${p.subject}`);
  }
  for (const subject of ['Science', 'Literature', 'PE']) {
    for (const q of QUIZ_BANK[subject]) {
      assert.ok(q.correct >= 0 && q.correct < q.a.length, `${subject} question has a bad answer index`);
    }
  }
});

test('data: powers, skills and suits are internally consistent', () => {
  let level = 0;
  for (const p of POWERS) {
    assert.ok(p.level >= level, 'power unlock levels must not go backwards');
    level = p.level;
  }
  for (const s of SKILLS) assert.ok(s.max >= 1);
  for (const suit of SUITS) {
    assert.ok(suit.level >= 1);
    assert.ok(/^#[0-9a-f]{6}$/i.test(suit.accent), 'suit accent must be a hex colour');
  }
  for (const c of CAST_LIST) {
    assert.ok(CAST[c], `${c} missing from CAST`);
    assert.ok(CAST[c].perk, `${c} should grant a perk`);
  }
});

test('data: every crime type is fully defined and every enemy exists', () => {
  for (const [id, crime] of Object.entries(CRIME_TYPES)) {
    assert.ok(crime.name, `${id} has no name`);
    assert.ok(crime.duration > 0, `${id} has no duration`);
    assert.ok(crime.reward && crime.reward.rep > 0, `${id} pays no reputation`);
    for (const kind of crime.enemies) {
      assert.ok(ENEMY_TYPES[kind], `${id} spawns unknown enemy ${kind}`);
    }
    assert.ok(typeof crime.brief === 'string' && crime.brief.length > 10);
  }
});

test('data: story events are formed from known event names', () => {
  const known = new Set(['arrive-school', 'class-attended', 'transform', 'crime-resolved', 'rep-changed', 'day-ended', 'talked', 'enemy-defeated', 'boss-defeated']);
  for (const chapter of STORY) {
    assert.ok(chapter.steps.length > 0);
    for (const step of chapter.steps) {
      assert.ok(known.has(step.event), `${chapter.id}/${step.id} uses unknown event ${step.event}`);
      assert.ok(chapter.reward && chapter.reward.xp > 0);
    }
  }
  assert.ok(REPUTATION_TIERS[0].at === 0);
});

// ---------------------------------------------------------------------------
// world generation
// ---------------------------------------------------------------------------
const city = generateCity(1234);

test('worldgen: streets, blocks and landmarks are laid out consistently', () => {
  assert.equal(city.blocks.length, 36);
  assert.equal(city.roads.xs.length, 7);
  assert.equal(city.roads.xs[0], -216);
  const school = city.buildings.find((b) => b.id === 'school');
  assert.ok(school, 'school building missing');
  assert.equal(school.label, 'Northgate High');
  assert.ok(city.interiors.school, 'school interior missing');
  assert.ok(city.interiors.home, 'home interior missing');
  assert.ok(city.towerTop >= 100, 'Meridian Tower should be the tallest thing in town');
  assert.ok(city.covers.length > 20, 'not enough places to change unseen');
  assert.ok(city.streetPoints.length >= 100, 'not enough alert locations');
  assert.ok(city.parking.length >= 4);
  assert.ok(city.lamps.length > 20);
});

test('worldgen: buildings stay inside their blocks and off the roads', () => {
  const roads = new Set(city.roads.xs);
  for (const b of city.buildings) {
    const dx = Math.min(...city.blocks.map((bl) => Math.abs(bl.x - b.x)));
    assert.ok(dx <= 29, `${b.id} is not inside a block`);
    if (b.kind === 'school-gate') continue;
    // a building centre must never sit on a road centreline
    for (const r of roads) {
      assert.ok(Math.abs(r - b.x) > 1, `${b.id} sits on a road`);
      assert.ok(Math.abs(r - b.z) > 1, `${b.id} sits on a road`);
    }
  }
});

test('worldgen: roofs are walkable and zones are named', () => {
  const tower = city.landmarks.tower;
  assert.equal(roofHeightAt(city, tower.x, tower.z), city.towerTop);
  assert.equal(roofHeightAt(city, 0, -60), 0, 'open street should have no roof');
  const school = city.landmarks.school;
  assert.equal(zoneName(city, school.x, school.z), 'Northgate High');
  const cover = nearestCover(city, city.covers[0].x, city.covers[0].z);
  assert.equal(cover.distance, 0);
});

test('worldgen: alerts spawn away from the player and generation is deterministic', () => {
  const rng = mulberry32(99);
  const spot = pickAlertSpot(city, rng, -36, -180, 55, 300);
  const d = Math.hypot(spot.x + 36, spot.z + 180);
  assert.ok(d >= 55, `alert spawned ${d.toFixed(1)}m away`);
  const again = generateCity(1234);
  assert.equal(JSON.stringify(again.buildings), JSON.stringify(city.buildings));
  assert.equal(blockCenter(0, 0).x, -180);
  assert.equal(districtFor(3, 3), 'downtown');
});

// ---------------------------------------------------------------------------
// state & saves
// ---------------------------------------------------------------------------
test('state: a new game starts as a believable school morning', () => {
  const s = newGame('Kai Cole');
  assert.equal(s.day, 1);
  assert.equal(s.minutes, 7 * 60 + 20);
  assert.equal(s.hero, false);
  assert.equal(s.level, 1);
  assert.equal(s.suspicion, 0);
  assert.equal(s.student.name, 'Kai Cole');
  for (const subject of SUBJECTS) assert.equal(s.school.grades[subject], 70);
  assert.deepEqual(maxStats(s), { health: 100, stamina: 100, energy: 100 });
  assert.equal(isWeekend(1), false);
  assert.equal(isWeekend(6), true);
});

test('state: save round-trips and older saves are migrated', () => {
  const s = newGame();
  s.cash = 1234;
  s.school.grades.Science = 88;
  const copy = deserialize(serialize(s));
  assert.equal(copy.cash, 1234);
  assert.equal(copy.school.grades.Science, 88);
  assert.equal(copy.version, GAME.saveVersion);

  const partial = migrateState({ cash: 50, level: 3, school: { grades: { PE: 91 } }, skills: { power: 2 } });
  assert.equal(partial.cash, 50);
  assert.equal(partial.level, 3);
  assert.equal(partial.school.grades.PE, 91);
  assert.equal(partial.school.grades.Science, 70, 'missing grade filled from defaults');
  assert.equal(partial.skills.power, 2);
  assert.ok(partial.stats && partial.settings && Array.isArray(partial.stats.crimes) === false);
});

test('state: loading prefers the main slot and recovers from a corrupt one', () => {
  const store = (() => {
    const m = new Map();
    return {
      getItem: (k) => (m.has(k) ? m.get(k) : null),
      setItem: (k, v) => m.set(k, String(v)),
      removeItem: (k) => m.delete(k),
    };
  })();
  assert.equal(loadSave(store).source, 'none');

  const s = newGame();
  s.cash = 777;
  assert.equal(writeSave(store, s), true);
  assert.equal(loadSave(store).state.cash, 777);

  store.setItem(GAME.saveKey, '{not json');
  const recovered = loadSave(store);
  assert.equal(recovered.source, 'backup');
  assert.equal(recovered.state.cash, 777);

  store.setItem(BACKUP_KEY, 'also broken');
  assert.equal(loadSave(store).source, 'none');
});

test('state: sleeping advances the day, clears the timetable and keeps progression', () => {
  const s = newGame();
  s.level = 4;
  s.rep = 210;
  s.suspicion = 40;
  s.school.periods = { science: { attended: true } };
  const next = rollDay(s);
  assert.equal(next.day, 2);
  assert.deepEqual(next.school.periods, {});
  assert.equal(next.level, 4);
  assert.equal(next.rep, 210);
  assert.ok(next.suspicion < 40, 'a night at home should calm things down');
});

// ---------------------------------------------------------------------------
// progression
// ---------------------------------------------------------------------------
test('progression: XP levels you up and pays skill points', () => {
  const s = newGame();
  assert.equal(xpForLevel(1), 140);
  assert.ok(xpForLevel(5) > xpForLevel(4));
  const r1 = addXp(s, 139);
  assert.equal(s.level, 1);
  assert.equal(r1.levels.length, 0);
  const r2 = addXp(s, 1);
  assert.equal(s.level, 2);
  assert.deepEqual(r2.levels, [2]);
  assert.equal(s.skillPoints, 1);
  addXp(s, 10_000);
  assert.ok(s.level > 8, 'a big award should unlock the top powers');
  assert.ok(s.skillPoints >= 8);
});

test('progression: powers gate on level and skills cap out', () => {
  const s = newGame();
  assert.deepEqual(unlockedPowers(s), ['superJump']);
  assert.equal(hasPower(s, 'blast'), false);
  s.level = 4;
  assert.equal(hasPower(s, 'blast'), true);
  s.level = 8;
  assert.ok(unlockedPowers(s).includes('overdrive'));

  s.skillPoints = 2;
  assert.equal(buySkill(s, 'power').ok, true);
  assert.equal(buySkill(s, 'power').ok, true);
  assert.equal(skillRank(s, 'power'), 2);
  assert.equal(s.skillPoints, 0);
  assert.equal(buySkill(s, 'power').ok, false, 'no points left');
  assert.ok(damageMult(s) > 1);

  s.skillPoints = 99;
  for (let i = 0; i < 10; i++) buySkill(s, 'vitality');
  assert.equal(skillRank(s, 'vitality'), 5, 'rank is capped at the definition');
});

test('progression: reputation tiers, trust and friendship perks', () => {
  const s = newGame();
  assert.equal(repTier(0).name, 'Unknown');
  const r = addRep(s, 160);
  assert.equal(r.tierUp, true);
  assert.equal(r.tier.name, 'Local Hero');
  addRep(s, 900);
  assert.equal(repTier(s.rep).name, 'City Guardian');

  addTrust(s, 50);
  assert.equal(s.trust, 100, 'trust clamps at 100');
  addTrust(s, -500);
  assert.equal(s.trust, 0);

  assert.deepEqual(checkPerks(s), []);
  addAffinity(s, 'ada', 12);
  assert.equal(s.perks.tips, false);
  const res = addAffinity(s, 'ada', 12);
  assert.equal(s.perks.tips, true, '20 affinity unlocks the Press Pass');
  assert.equal(res.unlocked.length, 1);
  assert.equal(s.relationships.ada, 24);
});

test('progression: suits unlock by level and reputation, and score is ranking', () => {
  const s = newGame();
  const ember = SUITS.find((x) => x.id === 'ember');
  assert.equal(suitUnlocked(s, ember), false);
  const denied = equipSuit(s, 'ember');
  assert.equal(denied.ok, false);
  s.level = 3;
  s.rep = 130;
  assert.equal(equipSuit(s, 'ember').ok, true);
  assert.equal(s.suitId, 'ember');
  assert.ok(blastCooldown(s) > 0);

  const before = heroScore(s);
  s.rep += 500;
  assert.ok(heroScore(s) > before);
  s.rep = 5000;
  s.level = 20;
  s.stats.crimes = 100;
  assert.equal(heroRank(s).grade, 'S');
});
