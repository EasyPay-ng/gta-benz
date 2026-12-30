// NOVA HIGH — school life: timetable, pop quizzes, grades, suspicion.
// Pure logic, no DOM.

import { SCHEDULE, SUBJECTS, QUIZ_BANK } from './data.js';
import { clamp, mulberry32, shuffle, randInt } from './util.js';
import { isWeekend } from './state.js';

export const periods = () => SCHEDULE.slice();

export function periodAt(minutes) {
  return SCHEDULE.find((p) => minutes >= p.start && minutes < p.end) || null;
}

export function nextPeriod(minutes) {
  return SCHEDULE.find((p) => p.start > minutes) || null;
}

export function previousPeriod(minutes) {
  let out = null;
  for (const p of SCHEDULE) if (p.end <= minutes) out = p;
  return out;
}

export const isSchoolDay = (state) => !isWeekend(state.day);
export const isSchoolTime = (minutes) => {
  const p = periodAt(minutes);
  return !!p && !p.free;
};

export function dayPhase(minutes) {
  if (minutes < 6 * 60) return 'Night';
  if (minutes < 8 * 60 + 15) return 'Morning';
  if (minutes < 14 * 60 + 45) return 'School';
  if (minutes < 18 * 60) return 'Afternoon';
  if (minutes < 20 * 60) return 'Golden hour';
  return 'Night';
}

/** Build a 3-question quiz. Maths is generated; other subjects come from the bank. */
export function makeQuiz(subject, seed = Date.now(), count = 3) {
  const rng = mulberry32(seed >>> 0);
  const qs = [];
  if (subject === 'Mathematics') {
    for (let i = 0; i < count; i++) {
      const a = randInt(rng, 6, 19);
      const b = randInt(rng, 3, 12);
      const op = rng() < 0.45 ? '×' : '+';
      const answer = op === '×' ? a * b : a + b;
      const options = new Set([answer]);
      while (options.size < 4) {
        const delta = randInt(rng, 1, 12) * (rng() < 0.5 ? -1 : 1);
        const wrong = Math.max(1, answer + delta);
        if (wrong !== answer) options.add(wrong);
      }
      const opts = shuffle(rng, [...options]);
      qs.push({ q: `What is ${a} ${op} ${b}?`, options: opts.map(String), correct: opts.indexOf(answer) });
    }
    return { subject, qs };
  }
  if (subject === 'Homeroom') {
    const pool = Object.values(QUIZ_BANK).flat();
    return { subject: 'Homeroom', qs: pickQuiz(rng, pool, count) };
  }
  const bank = QUIZ_BANK[subject] || QUIZ_BANK.Science;
  return { subject, qs: pickQuiz(rng, bank, count) };
}

function pickQuiz(rng, bank, count) {
  return shuffle(rng, bank).slice(0, count).map((q) => {
    const opts = shuffle(rng, q.a.map((text, i) => ({ text, right: i === q.correct })));
    return { q: q.q, options: opts.map((o) => o.text), correct: opts.findIndex((o) => o.right) };
  });
}

export function markAttended(state, period) {
  if (!state.school.periods[period.id]) state.school.periods[period.id] = { attended: true };
  const rec = state.school.periods[period.id];
  rec.attended = true;
  return rec;
}

/** Apply a quiz result: grade points, counters and suspicion relief. */
export function gradeQuiz(state, quiz, correct, total) {
  const pct = total ? correct / total : 0;
  if (SUBJECTS.includes(quiz.subject)) {
    const gain = Math.round(3 + 6 * pct);
    state.school.grades[quiz.subject] = clamp(state.school.grades[quiz.subject] + gain, 0, 100);
  } else {
    // Homeroom lifts every subject a little
    for (const subject of SUBJECTS) {
      state.school.grades[subject] = clamp(state.school.grades[subject] + (pct >= 0.67 ? 1 : 0), 0, 100);
    }
  }
  state.school.quizzes += 1;
  state.school.correct += correct;
  state.suspicion = Math.max(0, state.suspicion - (pct === 1 ? 12 : 6));
  return { pct, average: average(state) };
}

export function markMissed(state, period) {
  const rec = state.school.periods[period.id] || {};
  if (rec.attended) return false;
  state.school.periods[period.id] = { ...rec, missed: true };
  state.school.missed += 1;
  if (SUBJECTS.includes(period.subject)) {
    state.school.grades[period.subject] = clamp(state.school.grades[period.subject] - 6, 0, 100);
  }
  addSuspicion(state, 7, 'Skipped class');
  return true;
}

export function addSuspicion(state, amount, reason = '') {
  state.suspicion = clamp(state.suspicion + amount, 0, 100);
  if (reason) state.suspicionReason = reason;
  return { suspicion: state.suspicion, exposed: state.suspicion >= 100 };
}

export function cool(state, dt, safe) {
  if (state.suspicion <= 0) return;
  const rate = safe ? 0.9 : 0.08;
  state.suspicion = Math.max(0, state.suspicion - rate * dt);
}

export function average(state) {
  const vals = SUBJECTS.map((s) => state.school.grades[s] || 0);
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

export function letter(points) {
  if (points >= 90) return 'A';
  if (points >= 80) return 'B';
  if (points >= 70) return 'C';
  if (points >= 60) return 'D';
  return 'F';
}

export const gpa = (state) => clamp((average(state) - 55) / 10, 0, 4);

export function homework(state) {
  if (state.school.homework >= 3) return { ok: false, reason: 'Homework is already done for tonight.' };
  state.school.homework += 1;
  for (const subject of SUBJECTS) {
    state.school.grades[subject] = clamp(state.school.grades[subject] + 2, 0, 100);
  }
  return { ok: true, done: state.school.homework };
}

export function isPerfectDay(state) {
  const graded = SCHEDULE.filter((p) => !p.free && SUBJECTS.includes(p.subject));
  const all = graded.every((p) => state.school.periods[p.id] && state.school.periods[p.id].attended);
  return all && average(state) >= 80;
}

export function dayReport(state) {
  const graded = SCHEDULE.filter((p) => !p.free);
  const attended = graded.filter((p) => state.school.periods[p.id] && state.school.periods[p.id].attended).length;
  const missed = graded.filter((p) => state.school.periods[p.id] && state.school.periods[p.id].missed).length;
  return {
    day: state.day,
    attended,
    total: graded.length,
    missed,
    quizzes: state.school.quizzes,
    average: Math.round(average(state)),
    letter: letter(average(state)),
    gpa: Number(gpa(state).toFixed(2)),
    perfect: isPerfectDay(state),
    suspicion: Math.round(state.suspicion),
  };
}
