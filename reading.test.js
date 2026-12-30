/**
 * Tests for the Reading path engine (reading.js): the GREEN → BLUE → YELLOW → BLUE → GREEN machine,
 * unit completion, Set A / Set B gating, level unlocking, warm-ups, usage tracking and speech helpers.
 * Run: node --test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('./reading.js');

/** A unit with 10 items; option 'a' is always right and 'b' is the guided distractor. */
function fakeUnit(id = 'L01_A01_U01') {
  const items = Array.from({ length: 10 }, (_, i) => ({
    id: `${id}_I${i + 1}`,
    promptText: 'Which one?',
    correctOptionId: 'a',
    options: [
      { id: 'c', label: 'c' },
      { id: 'a', label: 'a' },
      { id: 'd', label: 'd' },
      { id: 'b', label: 'b', isGuidedDistractor: true }
    ]
  }));
  return { _id: id, items };
}

/** Plays a list of answers (true = right) and returns the final state. */
const play = (s, answers) => answers.reduce((st, ok) => R.answer(st, ok, 900, 1000), s);

test('GREEN → BLUE → YELLOW → BLUE → GREEN', () => {
  const u = fakeUnit();
  let s = R.newSession(u, undefined, 0);
  assert.equal(s.fsm, 'GREEN');

  s = play(s, [false, false]); // 2 mistakes in the last 4 GREEN answers
  assert.equal(s.fsm, 'BLUE');
  assert.equal(s.blueEntries, 1);

  s = play(s, [false, false]); // 2 mistakes in BLUE
  assert.equal(s.fsm, 'YELLOW');
  assert.equal(s.yellowEntries, 1);
  assert.equal(s.needsSkillBuilder, false);

  // Answers are ignored during the lesson.
  const same = R.answer(s, true, 100, 1);
  assert.equal(same, s);

  s = R.lessonNext(s); // rule → example 1
  s = R.lessonNext(s); // example 1 → example 2
  assert.equal(s.fsm, 'YELLOW');
  assert.equal(s.lessonStep, 2);
  s = R.lessonNext(s); // example 2 → back to BLUE
  assert.equal(s.fsm, 'BLUE');
  assert.equal(s.blueErrors, 0);

  s = play(s, [true, true, true]); // 3 right in a row
  assert.equal(s.fsm, 'GREEN');

  const transitions = s.events.filter((e) => e.type === 'STATE_TRANSITION').map((e) => `${e.from}>${e.to}`);
  assert.deepEqual(transitions, ['GREEN>BLUE', 'BLUE>YELLOW', 'YELLOW>BLUE', 'BLUE>GREEN']);
});

test('GREEN only counts the last 4 answers', () => {
  let s = R.newSession(fakeUnit(), undefined, 0);
  s = play(s, [false, true, true, true, false]); // the first mistake has left the window of 4
  assert.equal(s.fsm, 'GREEN');
  s = play(s, [false]); // now 2 mistakes in the last 4
  assert.equal(s.fsm, 'BLUE');
});

test('a mistake in BLUE resets the streak', () => {
  let s = R.newSession(fakeUnit(), undefined, 0);
  s = play(s, [false, false, true, true, false, true, true]);
  assert.equal(s.fsm, 'BLUE'); // only 2 right since the mistake, so not back to GREEN yet
  s = play(s, [false]);
  assert.equal(s.fsm, 'YELLOW'); // the second BLUE mistake
});

test('BLUE shows only the answer and the guided distractor, in order', () => {
  const u = fakeUnit();
  let s = R.newSession(u, undefined, 0);
  assert.equal(R.visibleOptions(s, u.items[0]).length, 4);
  s = play(s, [false, false]);
  assert.deepEqual(R.visibleOptions(s, u.items[2]).map((o) => o.id), ['a', 'b']);
});

test('10 answers with at most 1 mistake completes the unit', () => {
  let s = R.newSession(fakeUnit(), undefined, 0);
  s = play(s, [true, true, false, true, true, true, true, true, true, true]);
  assert.equal(s.done, true);
  assert.equal(s.passed, true);
  assert.ok(s.events.some((e) => e.type === 'UNIT_COMPLETED' && e.accuracy === 0.9));
  const p = R.mergeProgress(undefined, s, 120);
  assert.equal(p.status, 'COMPLETED');
  assert.equal(p.metrics.attemptsTotal, 10);
  assert.equal(p.metrics.timeSpentSeconds, 120);
});

test('a run under 90% ends without completing, and the unit is marked STRUGGLING', () => {
  let s = R.newSession(fakeUnit(), undefined, 0);
  s = play(s, [false, false, true, true, true, true, true, true, true, true]);
  assert.equal(s.done, true);
  assert.equal(s.passed, false);
  assert.equal(R.mergeProgress(undefined, s, 60).status, 'STRUGGLING');
});

test('a run that reaches question 10 during a lesson ends after the lesson', () => {
  let s = R.newSession(fakeUnit(), undefined, 0);
  s = play(s, [true, true, true, true, true, true, false, false, false, false]);
  assert.equal(s.fsm, 'YELLOW');
  assert.equal(s.done, false);
  s = R.lessonNext(R.lessonNext(R.lessonNext(s)));
  assert.equal(s.done, true);
  assert.equal(s.passed, false);
});

test('YELLOW twice on the same unit, across runs, raises the skill builder flag', () => {
  const u = fakeUnit();
  let s = play(R.newSession(u, undefined, 0), [false, false, false, false]);
  let saved = R.mergeProgress(undefined, s, 30);
  assert.equal(saved.interventionFlag.needsSkillBuilder, false);
  assert.equal(saved.metrics.yellowStateEntries, 1);

  s = play(R.newSession(u, saved, 0), [false, false, false, false]);
  assert.equal(s.needsSkillBuilder, true);
  saved = R.mergeProgress(saved, s, 30);
  assert.equal(saved.interventionFlag.needsSkillBuilder, true);
  assert.equal(saved.interventionFlag.teacherAcknowledged, false);

  const marked = R.acknowledgeSkillBuilder(saved, true);
  assert.equal(marked.interventionFlag.teacherAcknowledged, true);
  // A later run keeps the grown-up's mark on the same flag.
  const later = R.mergeProgress(marked, R.newSession(u, marked, 0), 5);
  assert.equal(later.interventionFlag.teacherAcknowledged, true);
});

test('a completed unit stays completed after a weaker replay', () => {
  let s = play(R.newSession(fakeUnit(), undefined, 0), Array(10).fill(true));
  const done = R.mergeProgress(undefined, s, 10);
  s = play(R.newSession(fakeUnit(), done, 0), [false, false]);
  assert.equal(R.mergeProgress(done, s, 10).status, 'COMPLETED');
});

test('Set B stays locked across all activities until every Set A unit is completed', () => {
  const unit = (id, set) => ({ _id: id, unitSet: set });
  const level = {
    activities: [
      { units: [unit('a1', 'A'), unit('b1', 'B')] },
      { units: [unit('a2', 'A'), unit('b2', 'B')] }
    ]
  };
  let st = R.unitStatuses(level, { a1: { status: 'COMPLETED' } });
  assert.equal(st.b1, 'LOCKED');
  assert.equal(st.b2, 'LOCKED');
  assert.equal(R.nextUnit(level.activities[0], st), null); // a1 done, b1 locked
  assert.equal(R.nextUnit(level.activities[1], st)._id, 'a2');

  st = R.unitStatuses(level, { a1: { status: 'COMPLETED' }, a2: { status: 'COMPLETED' } });
  assert.equal(st.b1, 'IN_PROGRESS');
  assert.equal(R.nextUnit(level.activities[0], st)._id, 'b1');
  assert.deepEqual(R.setCounts(level.activities[0], st), { a: { done: 1, total: 1 }, b: { done: 0, total: 1 } });
});

test('levels open by age and by finishing the level before', () => {
  const lv = (n, ids, playable = true) => ({ levelNumber: n, playable, activities: [{ units: ids.map((id) => ({ _id: id, unitSet: 'A' })) }] });
  const levels = [lv(1, ['x']), lv(2, ['y']), lv(3, ['z']), lv(4, [], false)];
  assert.deepEqual([...R.openLevels(levels, {}, 1)], [1]);
  assert.deepEqual([...R.openLevels(levels, {}, 2)], [1, 2]);
  assert.deepEqual([...R.openLevels(levels, { x: { status: 'COMPLETED' } }, 1)], [1, 2]);
  // A level without content never opens.
  assert.deepEqual([...R.openLevels(levels, { x: { status: 'COMPLETED' }, y: { status: 'COMPLETED' }, z: { status: 'COMPLETED' } }, 1)], [1, 2, 3]);
});

test('a warm-up is due every 4 hours of reading', () => {
  assert.equal(R.warmupDue({ totalUsageMinutes: 239 }), false);
  assert.equal(R.warmupDue({ totalUsageMinutes: 240 }), true);
  const after = R.warmupDone({ totalUsageMinutes: 250 });
  assert.equal(R.warmupDue(after), false);
  assert.equal(R.warmupDue({ ...after, totalUsageMinutes: 490 }), true);
});

test('usage adds weekly minutes and counts the daily streak', () => {
  const day = (d) => new Date(2026, 11, d, 10).getTime(); // December 2026, local time
  let ls = R.addUsage({}, 10, day(28)); // Monday
  assert.equal(ls.streakDays, 1);
  ls = R.addUsage(ls, 5, day(28));
  assert.equal(ls.streakDays, 1);
  assert.equal(ls.weeklyUsageMinutes, 15);
  ls = R.addUsage(ls, 5, day(29));
  assert.equal(ls.streakDays, 2);
  ls = R.addUsage(ls, 5, day(31)); // skipped a day
  assert.equal(ls.streakDays, 1);
  assert.equal(ls.weeklyUsageMinutes, 25);
  ls = R.addUsage(ls, 5, new Date(2027, 0, 4, 10).getTime()); // next Monday: a new week
  assert.equal(ls.weeklyUsageMinutes, 5);
  assert.equal(ls.totalUsageMinutes, 30);
});

test('weekly targets by grade band', () => {
  assert.equal(R.weeklyTarget(R.bandForGrade(-1)), 40);
  assert.equal(R.weeklyTarget(R.bandForGrade(1)), 60);
  assert.equal(R.weeklyTarget(R.bandForGrade(4)), 80);
});

test('phonemes split into clip segments and spoken fallbacks', () => {
  assert.deepEqual(R.segments('Find the picture that starts with /sh/.'), [
    { say: 'Find the picture that starts with' }, { ph: 'sh' }, { say: '.' }
  ]);
  assert.deepEqual(R.segments('/k/ /ă/ /t/'), [{ ph: 'k' }, { ph: 'a' }, { ph: 't' }]);
  assert.equal(R.speakable('Which one starts with /m/?'), 'Which one starts with mmm?');
  assert.deepEqual(R.segments('No sounds here.'), [{ say: 'No sounds here.' }]);
});
