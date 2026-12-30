/**
 * Tests for the Reading path curriculum (curriculum.js): the 21-level map, unit shape, the one guided
 * distractor rule, phoneme notation, Set A / Set B split, determinism and that every playable unit can be
 * played through the engine.
 * Run: node --test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('./curriculum.js');
const R = require('./reading.js');
const ART = require('./art.js');

const playable = C.LEVELS.filter((l) => l.playable);
const allUnits = playable.flatMap((l) => l.activities.flatMap((a) => a.units.map((u) => C.getUnit(u._id))));

test('21 levels, 5 activities each, levels 1 and 2 playable', () => {
  assert.equal(C.LEVELS.length, 21);
  assert.deepEqual(C.LEVELS.map((l) => l.levelNumber), Array.from({ length: 21 }, (_, i) => i + 1));
  for (const l of C.LEVELS) {
    assert.equal(l.activities.length, 5, l.title);
    for (const a of l.activities) assert.ok(C.MECHANICS.includes(a.mechanicType), `${l.title} ${a.title}`);
  }
  assert.deepEqual(playable.map((l) => l.levelNumber), [1, 2]);
  assert.equal(new Set(C.LEVELS.map((l) => l.theme)).size, 21, 'themes are all different');
});

test('grades rise from pre-K to grade 5', () => {
  const grades = C.LEVELS.map((l) => l.grade);
  assert.equal(grades[0], -1);
  assert.equal(grades[20], 5);
  for (let i = 1; i < grades.length; i++) assert.ok(grades[i] >= grades[i - 1]);
});

test('every playable unit matches the curriculum_units shape', () => {
  assert.equal(allUnits.length, 2 * 5 * C.UNITS_PER_ACTIVITY);
  for (const u of allUnits) {
    assert.match(u._id, /^L\d\d_A\d\d_U\d\d$/);
    for (const k of ['levelNumber', 'levelTheme', 'gradeEquivalence', 'activityNumber', 'activityTitle', 'unitNumber', 'unitSet', 'mechanicType', 'targetSkillTag', 'masteryConfig', 'directInstruction', 'items']) {
      assert.ok(k in u, `${u._id} has ${k}`);
    }
    assert.equal(u.items.length, 10, u._id);
    assert.ok(u.directInstruction.transcript.length > 20);
    assert.equal(u.directInstruction.workedExamples.length, 2, `${u._id} has 2 worked examples`);
  }
});

test('each item has 4 options, 1 right answer and exactly 1 guided distractor that is wrong', () => {
  for (const u of allUnits) {
    for (const it of u.items) {
      assert.equal(it.options.length, 4, it.id);
      assert.equal(new Set(it.options.map((o) => o.id)).size, 4, `${it.id} option ids`);
      assert.equal(it.options.filter((o) => o.id === it.correctOptionId).length, 1, `${it.id} answer`);
      const guided = it.options.filter((o) => o.isGuidedDistractor);
      assert.equal(guided.length, 1, `${it.id} guided`);
      assert.notEqual(guided[0].id, it.correctOptionId);
      assert.equal(new Set(it.options.map((o) => o.label)).size, 4, `${it.id} labels differ: ${it.options.map((o) => o.label)}`);
      for (const o of it.options) assert.ok(o.art || o.glyph, `${it.id} option has something to show`);
    }
  }
});

test('Set A and Set B split each activity evenly', () => {
  for (const l of playable) for (const a of l.activities) {
    const a1 = a.units.filter((u) => u.unitSet === 'A').length;
    const b1 = a.units.filter((u) => u.unitSet === 'B').length;
    assert.equal(a1, b1);
    assert.ok(a.units.slice(0, a1).every((u) => u.unitSet === 'A'), 'Set A is the first half');
  }
});

test('the same unit id always makes the same questions', () => {
  const a = JSON.stringify(C.getUnit('L02_A01_U03'));
  const fresh = require('node:child_process').execFileSync(process.execPath, ['-e', "process.stdout.write(JSON.stringify(require('./curriculum.js').getUnit('L02_A01_U03')))"], { cwd: __dirname }).toString();
  assert.equal(a, fresh);
});

test('phonemes are written in slashes and every one can be spoken', () => {
  const blend = C.getUnit('L02_A01_U01');
  for (const it of blend.items) {
    const ph = R.segments(it.promptText).filter((s) => s.ph);
    assert.ok(ph.length >= 3, it.promptText);
    for (const p of ph) assert.ok(R.SOUND_TEXT[p.ph], `sound for /${p.ph}/`);
  }
  for (const it of C.getUnit('L02_A02_U01').items) {
    for (const p of R.segments(it.promptText).filter((s) => s.ph)) assert.ok(R.SOUND_TEXT[p.ph], `sound for /${p.ph}/`);
  }
});

test('rhyming answers rhyme and the other choices do not', () => {
  for (const u of [1, 2, 3, 4].map((n) => C.getUnit(`L01_A01_U0${n}`))) {
    for (const it of u.items) {
      const target = /rhymes with (.+)\?/.exec(it.promptText)[1];
      const right = it.options.find((o) => o.id === it.correctOptionId).label;
      assert.equal(C.RIME[target], C.RIME[right], `${target} / ${right}`);
      for (const o of it.options.filter((x) => x.id !== it.correctOptionId)) assert.notEqual(C.RIME[o.label] || o.label, C.RIME[target]);
    }
  }
});

test('beginning sounds: the answer starts with the sound and the others do not', () => {
  const first = (w) => C.WORDS.find((x) => x.word === w).ph[0];
  for (const it of C.getUnit('L02_A02_U01').items) {
    const sound = /\/(\w+)\//.exec(it.promptText)[1];
    for (const o of it.options) assert.equal(first(o.label) === sound, o.id === it.correctOptionId, `${it.promptText} ${o.label}`);
  }
});

test('every picture in the word bank can be drawn and described', () => {
  for (const w of C.WORDS) {
    assert.match(ART.svg(w.art), /^<svg/, w.word);
  }
});

test('every playable unit can be completed through the engine', () => {
  for (const u of allUnits) {
    let s = R.newSession(u, undefined, 0);
    for (const it of u.items) s = R.answer(s, true, 500, 1);
    assert.equal(s.done && s.passed, true, u._id);
  }
});

test('warm-up questions come from completed units', () => {
  const items = C.warmupItems(['L01_A02_U01'], 42, 12);
  assert.equal(items.length, 12);
  assert.ok(items.every((it) => it.id.startsWith('L01_A02_U01')));
  assert.equal(C.warmupItems([], 1, 5).length, 5);
});

test('getUnit refuses unknown and not-yet-playable ids', () => {
  assert.equal(C.getUnit('nope'), null);
  assert.equal(C.getUnit('L03_A01_U01'), null);
  assert.equal(C.getUnit('L01_A01_U09'), null);
});

test('lines() lists every spoken prompt and lesson line', () => {
  const lines = C.lines();
  assert.ok(lines.includes('Level 1: Teddy Bear Meadow'));
  assert.ok(lines.includes(C.getUnit('L01_A03_U02').items[0].promptText));
  assert.ok(lines.includes(C.getUnit('L02_A05_U01').directInstruction.transcript));
});
