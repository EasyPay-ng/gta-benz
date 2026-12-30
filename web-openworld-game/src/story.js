// NOVA HIGH — the six-chapter story spine.
// Chapter steps listen for game events; the HUD reads objectives from here.

import { STORY } from './data.js';
import { average } from './school.js';

export const chapters = () => STORY.slice();
export const currentChapter = (state) => STORY[state.story.chapter] || null;
export const storyDone = (state) => state.story.chapter >= STORY.length;

export function stepDone(state, step) {
  return (state.story.steps[step.id] || 0) >= step.count;
}

export function objectives(state) {
  const chapter = currentChapter(state);
  if (!chapter) return [];
  return chapter.steps.map((step) => ({
    id: step.id,
    text: step.text,
    done: stepDone(state, step),
    have: state.story.steps[step.id] || 0,
    need: step.count,
  }));
}

function matches(step, type, payload) {
  if (step.event !== type) return false;
  if (!step.match) return true;
  return Object.entries(step.match).every(([key, value]) => payload && payload[key] === value);
}

function checkPasses(step, state) {
  if (!step.check) return true;
  if (step.check === 'grades') return average(state) >= 65;
  if (step.check === 'rep') return state.rep >= 250;
  if (step.check === 'suspicion') return state.suspicion < 70;
  return true;
}

/**
 * Feed an event into the story. Returns any chapter that was completed.
 * Events: arrive-school, class-attended, transform, crime-resolved, rep-changed,
 * day-ended, talked, enemy-defeated, boss-defeated.
 */
export function recordEvent(state, type, payload = {}) {
  const chapter = currentChapter(state);
  if (!chapter) return { completed: null, advanced: false };
  let advanced = false;
  for (const step of chapter.steps) {
    if (stepDone(state, step)) continue;
    if (!matches(step, type, payload)) continue;
    if (!checkPasses(step, state)) continue;
    state.story.steps[step.id] = (state.story.steps[step.id] || 0) + 1;
    advanced = true;
  }
  const done = chapter.steps.every((step) => stepDone(state, step));
  if (!done) return { completed: null, advanced };
  state.story.chapter += 1;
  state.story.steps = {};
  if (state.story.chapter >= STORY.length) state.flags.victory = true;
  return { completed: chapter, advanced: true, reward: chapter.reward, storyDone: state.story.chapter >= STORY.length };
}

/** Which story special should interrupt freeplay right now, if any. */
export function pendingSpecial(state, flags) {
  if (state.story.chapter === 3 && !flags.copycatSpawned) return { type: 'copycat', at: 'mall' };
  if (state.story.chapter === 4 && !flags.raidSpawned) return { type: 'schoolRaid', at: 'school' };
  if (state.story.chapter === 5 && !flags.bossSpawned) return { type: 'hollow', at: 'tower' };
  return null;
}

export const chapterProgress = (state) => ({
  chapter: state.story.chapter + 1,
  total: STORY.length,
  title: currentChapter(state) ? currentChapter(state).title : 'Freeplay',
});
