/**
 * Unit tests for logic.js using Node's built-in test runner (no dependencies).
 * Run: node --test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const TT = require('./logic.js');

// Runs each game many times with different seeds to catch rare bad rounds.
const SEEDS = Array.from({ length: 200 }, (_, i) => i + 1);

test('seeded RNG is deterministic and in [0,1)', () => {
  const a = TT.makeRng(42), b = TT.makeRng(42);
  for (let i = 0; i < 100; i++) {
    const x = a();
    assert.equal(x, b());
    assert.ok(x >= 0 && x < 1);
  }
});

test('shuffle keeps all items and does not mutate input', () => {
  const src = [1, 2, 3, 4, 5];
  const out = TT.shuffle(src, TT.makeRng(7));
  assert.deepEqual(src, [1, 2, 3, 4, 5]);
  assert.deepEqual([...out].sort(), [1, 2, 3, 4, 5]);
});

for (const game of TT.GAMES.filter((g) => !g.bank)) {
  test(`${game.id}: every round has exactly one valid answer and unique option ids`, () => {
    for (const seed of SEEDS) {
      const r = game.makeRound(TT.makeRng(seed));
      assert.ok(r.prompt.length > 0);
      assert.ok(r.options.length >= 2 && r.options.length <= 4, 'toddler-sized choice count');
      const ids = r.options.map((o) => o.id);
      assert.equal(new Set(ids).size, ids.length);
      assert.ok(ids.includes(r.answer));
      assert.ok(r.options.every((o) => !('correct' in o)), 'answer flag must not leak to UI');
    }
  });
}

test('colors: answer is the named colour', () => {
  for (const seed of SEEDS) {
    const r = TT.getGame('colors').makeRound(TT.makeRng(seed));
    const name = r.prompt.match(/the (\w+) one/)[1];
    const hex = TT.COLORS.find((c) => c.name === name).hex;
    const ans = r.options.find((o) => o.id === r.answer);
    assert.equal(ans.color, hex);
    assert.equal(r.options.filter((o) => o.color === hex).length, 1);
  }
});

test('shapes: answer is the named shape and is unique', () => {
  for (const seed of SEEDS) {
    const r = TT.getGame('shapes').makeRound(TT.makeRng(seed));
    const shape = r.prompt.match(/Find the (\w+)/)[1];
    assert.equal(r.options.find((o) => o.id === r.answer).shape, shape);
    assert.equal(r.options.filter((o) => o.shape === shape).length, 1);
  }
});

test('count: answer dot-count equals apples shown, all within 1..5', () => {
  for (const seed of SEEDS) {
    const r = TT.getGame('count').makeRound(TT.makeRng(seed));
    assert.equal(r.options.find((o) => o.id === r.answer).n, r.show.n);
    assert.ok(r.options.every((o) => o.n >= 1 && o.n <= 5));
    assert.equal(new Set(r.options.map((o) => o.n)).size, r.options.length);
  }
});

test('size: answer matches BIG/small prompt', () => {
  for (const seed of SEEDS) {
    const r = TT.getGame('size').makeRound(TT.makeRng(seed));
    const ans = r.options.find((o) => o.id === r.answer);
    const other = r.options.find((o) => o.id !== r.answer);
    if (/BIG/.test(r.prompt)) assert.ok(ans.scale > other.scale);
    else assert.ok(ans.scale < other.scale);
  }
});

test('odd: exactly one option differs from the other three', () => {
  for (const seed of SEEDS) {
    const r = TT.getGame('odd').makeRound(TT.makeRng(seed));
    const key = (o) => o.shape + o.color;
    const ans = r.options.find((o) => o.id === r.answer);
    const rest = r.options.filter((o) => o.id !== r.answer);
    assert.equal(new Set(rest.map(key)).size, 1);
    assert.notEqual(key(ans), key(rest[0]));
  }
});

test('pattern: answer continues the ABAB sequence', () => {
  for (const seed of SEEDS) {
    const r = TT.getGame('pattern').makeRound(TT.makeRng(seed));
    const seq = r.show.items;
    assert.equal(seq[0].color, seq[2].color);
    assert.equal(r.options.find((o) => o.id === r.answer).color, seq[0].color);
  }
});

test('letters: answer is the named capital letter, unique, with a spoken word hint', () => {
  for (const seed of SEEDS) {
    const r = TT.getGame('letters').makeRound(TT.makeRng(seed));
    const letter = r.prompt.match(/letter ([A-Z])!/)[1];
    assert.equal(r.options.find((o) => o.id === r.answer).text, letter);
    assert.equal(r.options.filter((o) => o.text === letter).length, 1);
    assert.ok(r.options.every((o) => /^[A-Z]$/.test(o.text)));
    assert.ok(r.speak.includes(TT.LETTER_WORDS[letter]));
  }
});

test('letters: every letter A–Z has a hint word starting with that letter', () => {
  assert.equal(Object.keys(TT.LETTER_WORDS).length, 26);
  for (const [l, w] of Object.entries(TT.LETTER_WORDS)) assert.equal(w[0].toUpperCase(), l);
});

test('numbers: "find" rounds pick the named numeral within 1..10', () => {
  let seen = 0;
  for (const seed of SEEDS) {
    const r = TT.getGame('numbers').makeRound(TT.makeRng(seed));
    if (r.show) continue;
    seen++;
    const n = r.prompt.match(/number (\d+)!/)[1];
    assert.equal(r.options.find((o) => o.id === r.answer).text, n);
    assert.ok(r.options.every((o) => +o.text >= 1 && +o.text <= 10));
    assert.ok(r.speak.includes(TT.NUMBER_WORDS[+n]));
  }
  assert.ok(seen > 20, 'variant appears often');
});

test('numbers: "match" rounds answer equals stars shown, all within 1..5', () => {
  let seen = 0;
  for (const seed of SEEDS) {
    const r = TT.getGame('numbers').makeRound(TT.makeRng(seed));
    if (!r.show) continue;
    seen++;
    assert.equal(r.show.kind, 'stars');
    assert.equal(+r.options.find((o) => o.id === r.answer).text, r.show.n);
    assert.equal(new Set(r.options.map((o) => o.text)).size, 3);
    assert.ok(r.options.every((o) => +o.text >= 1 && +o.text <= 5));
  }
  assert.ok(seen > 20, 'variant appears often');
});

test('glyph tiles all have different colours so colour is never a clue', () => {
  for (const id of ['letters', 'numbers']) {
    for (const seed of SEEDS) {
      const r = TT.getGame(id).makeRound(TT.makeRng(seed));
      assert.equal(new Set(r.options.map((o) => o.color)).size, r.options.length);
    }
  }
});

test('a world already played stays unlocked when new worlds are inserted before it', () => {
  // Older save: odd was played but numbers/letters did not exist yet.
  const s = TT.migrate({ stars: 10, lessons: { colors: 1, shapes: 1, size: 1, count: 1, odd: 1 } });
  assert.equal(TT.isUnlocked(s, 'numbers'), true, 'count was played');
  assert.equal(TT.isUnlocked(s, 'letters'), false, 'numbers not yet played');
  assert.equal(TT.isUnlocked(s, 'odd'), true, 'already played → stays open');
  assert.equal(TT.isUnlocked(s, 'pattern'), true, 'odd played → next open');
});

test('makeLesson builds ROUNDS_PER_LESSON rounds; unknown game throws', () => {
  for (const g of TT.GAMES) assert.equal(TT.makeLesson(g.id, TT.makeRng(3)).length, TT.ROUNDS_PER_LESSON);
  assert.throws(() => TT.makeLesson('nope', TT.makeRng(1)));
});

test('checkAnswer', () => {
  const r = TT.getGame('colors').makeRound(TT.makeRng(9));
  assert.equal(TT.checkAnswer(r, r.answer), true);
  assert.equal(TT.checkAnswer(r, r.options.find((o) => o.id !== r.answer).id), false);
});

test('completeLesson awards stars, at least 1, and is immutable', () => {
  const s0 = TT.initialState();
  const { state: s1, earned } = TT.completeLesson(s0, 'colors', 4, '2026-12-03');
  assert.equal(earned, 4);
  assert.equal(s1.stars, 4);
  assert.equal(s1.lessons.colors, 1);
  assert.deepEqual(s1.daily['2026-12-03'], ['colors']);
  assert.equal(s0.stars, 0, 'original untouched');
  const { earned: e2, state: s2 } = TT.completeLesson(s1, 'colors', 0, '2026-12-03');
  assert.equal(e2, 1, 'finishing always earns a star');
  assert.deepEqual(s2.daily['2026-12-03'], ['colors'], 'no duplicate daily entry');
  assert.equal(TT.completeLesson(s0, 'colors', 99, 'd').earned, TT.ROUNDS_PER_LESSON, 'clamped');
});

test('unlocking: first world open, next opens after one lesson', () => {
  const s0 = TT.initialState();
  assert.equal(TT.isUnlocked(s0, 'colors'), true);
  assert.equal(TT.isUnlocked(s0, 'shapes'), false);
  const s1 = TT.completeLesson(s0, 'colors', 5, 'd').state;
  assert.equal(TT.isUnlocked(s1, 'shapes'), true);
  assert.equal(TT.isUnlocked(s1, 'size'), false);
});

test('worldProgress caps at 1', () => {
  let s = TT.initialState();
  for (let i = 0; i < 5; i++) s = TT.completeLesson(s, 'colors', 5, 'd').state;
  assert.equal(TT.worldProgress(s, 'colors'), 5 / 9, '3 lessons per level, 3 levels');
  for (let i = 0; i < 9; i++) s = TT.completeLesson(s, 'colors', 5, 'd').state;
  assert.equal(TT.worldProgress(s, 'colors'), 1);
  assert.equal(TT.worldProgress(s, 'shapes'), 0);
});

test('dailyTasks: stable per day, only unlocked worlds, max 3', () => {
  const s0 = TT.initialState();
  assert.deepEqual([...TT.dailyTasks(s0, '2026-12-03')].sort(), ['colors', 'mama', 'piece'], 'first world of each course');
  let s = s0;
  for (const g of TT.GAMES) s = TT.completeLesson(s, g.id, 5, 'd').state;
  const t = TT.dailyTasks(s, '2026-12-03');
  assert.equal(t.length, 3);
  assert.deepEqual(t, TT.dailyTasks(s, '2026-12-03'));
});

test('stickersUnlocked and migrate', () => {
  assert.equal(TT.stickersUnlocked(0), 0);
  assert.equal(TT.stickersUnlocked(9), 1);
  assert.equal(TT.stickersUnlocked(10), 2);
  const m = TT.migrate({ stars: 3, lessons: { colors: 2 } });
  assert.equal(m.stars, 3);
  assert.equal(m.lessons.colors, 2);
  assert.equal(m.lessons.pattern, 0);
  assert.deepEqual(TT.migrate(null), TT.initialState());
});

test('dayKey uses local date parts', () => {
  assert.equal(TT.dayKey(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
});

// ---------------------------------------------------------------- courses & picture-logic topics

test('two courses; every world belongs to one; first world of each course is open', () => {
  assert.deepEqual(TT.COURSES.map((c) => c.id), ['picture', 'brain', 'early']);
  for (const g of TT.GAMES) assert.ok(TT.COURSES.some((c) => c.id === g.course), g.id);
  const s0 = TT.initialState();
  for (const c of TT.COURSES) {
    const list = TT.courseGames(c.id);
    assert.equal(TT.isUnlocked(s0, list[0].id), true, c.id);
    assert.ok(list.slice(1).every((g) => !TT.isUnlocked(s0, g.id)), c.id);
  }
});

test('unlocking is per course: finishing Colours does not open Picture Logic topics', () => {
  const s1 = TT.completeLesson(TT.initialState(), 'colors', 5, 'd').state;
  assert.equal(TT.isUnlocked(s1, 'food'), false);
  const s2 = TT.completeLesson(s1, 'mama', 5, 'd').state;
  assert.equal(TT.isUnlocked(s2, 'food'), true);
});

test('bank lesson: 5 different questions of the asked level, one hidden answer per round', () => {
  const B = require('./bank.js');
  for (const g of TT.courseGames('picture')) for (const level of TT.LEVELS) {
    const rounds = TT.makeLesson(g.id, TT.makeRng(11), [], level);
    assert.equal(rounds.length, TT.ROUNDS_PER_LESSON, g.id);
    assert.equal(new Set(rounds.map((r) => r.qid)).size, rounds.length, g.id);
    for (const r of rounds) {
      assert.equal(B.QUESTIONS.find((q) => q.id === r.qid).level, level, `${r.qid} wrong level`);
      assert.ok(r.options.length >= 2 && r.options.length <= 4);
      assert.ok(r.options.some((o) => o.id === r.answer));
      assert.ok(r.options.every((o) => o.kind === 'art' && !('correct' in o)));
    }
  }
});

test('bank lesson: unseen questions come first; repeats only after all are seen', () => {
  const all = require('./bank.js').byTopic('mama', 1).map((q) => q.id); // easy level
  const seen = all.slice(0, all.length - 3); // only 3 unseen left
  const rounds = TT.makeLesson('mama', TT.makeRng(5), seen);
  const unseen = rounds.filter((r) => !seen.includes(r.qid));
  assert.equal(unseen.length, 3, 'all 3 unseen questions are used');
  assert.equal(rounds.length, 5);
});

test('completeLesson remembers played bank questions without duplicates', () => {
  let s = TT.completeLesson(TT.initialState(), 'mama', 5, 'd', ['mama-001', 'mama-002']).state;
  s = TT.completeLesson(s, 'mama', 5, 'd', ['mama-002', 'mama-003']).state;
  assert.deepEqual(s.seen.mama, ['mama-001', 'mama-002', 'mama-003']);
  assert.deepEqual(TT.migrate({ stars: 1 }).seen, {}, 'old saves get an empty seen list');
});

test('the correct card in a bank round is the bank\'s correct option', () => {
  const B = require('./bank.js');
  for (let seed = 1; seed < 40; seed++) {
    const r = TT.getGame('food').makeRound(TT.makeRng(seed));
    const q = B.QUESTIONS.find((x) => x.id === r.qid);
    assert.deepEqual(r.options.find((o) => o.id === r.answer).spec, q.options[q.answer]);
  }
});

test('levelFor: auto grows Easy → Medium → Hard every 3 lessons; a fixed choice wins', () => {
  assert.deepEqual([0, 2, 3, 5, 6, 40].map((n) => TT.levelFor(n)), [1, 1, 2, 2, 3, 3]);
  assert.equal(TT.levelFor(0, 3), 3);
  assert.equal(TT.levelFor(9, '1'), 1, 'settings saved as text still work');
  assert.equal(TT.levelFor(4, 'bogus'), 2, 'unknown setting falls back to auto');
});

test('harder levels earn more stars per first-try answer', () => {
  const s0 = TT.initialState();
  assert.equal(TT.completeLesson(s0, 'mama', 4, 'd', [], 1).earned, 4);
  assert.equal(TT.completeLesson(s0, 'mama', 4, 'd', [], 2).earned, 8);
  assert.equal(TT.completeLesson(s0, 'mama', 4, 'd', [], 3).earned, 12);
  assert.equal(TT.completeLesson(s0, 'mama', 0, 'd', [], 3).earned, 1, 'finishing still earns one');
});

test('Picture Logic map progress counts lessons across all three levels', () => {
  let s = TT.initialState();
  for (let i = 0; i < 3; i++) s = TT.completeLesson(s, 'mama', 5, 'd').state;
  assert.equal(TT.worldProgress(s, 'mama'), 1 / 3);
  for (let i = 0; i < 6; i++) s = TT.completeLesson(s, 'mama', 5, 'd').state;
  assert.equal(TT.worldProgress(s, 'mama'), 1);
});

test('the three new topics are in the Picture Logic course, after the original eleven', () => {
  assert.deepEqual(TT.courseGames('picture').map((g) => g.id).slice(-3), ['shadow', 'oddone', 'next']);
  assert.equal(TT.courseGames('picture').length, 14);
});

test('every course has at least 10 games, and every game plays on every level', () => {
  for (const c of TT.COURSES) {
    const games = TT.courseGames(c.id);
    assert.ok(games.length >= 10, `${c.id}: ${games.length}`);
    for (const g of games) for (const L of TT.LEVELS) assert.equal(TT.makeLesson(g.id, TT.makeRng(3), [], L).length, TT.ROUNDS_PER_LESSON, `${g.id} L${L}`);
  }
});

test('Brain teasers: 10 games, unlocking in order inside the course', () => {
  const ids = TT.courseGames('brain').map((g) => g.id);
  assert.deepEqual(ids, ['piece', 'missingnum', 'analogy', 'blocks', 'half', 'sudoku', 'otherway', 'sizesteps', 'samecount', 'belongs']);
  const s0 = TT.initialState();
  assert.equal(TT.isUnlocked(s0, 'piece'), true);
  assert.equal(TT.isUnlocked(s0, 'missingnum'), false);
  assert.equal(TT.isUnlocked(TT.completeLesson(s0, 'piece', 5, 'd').state, 'missingnum'), true);
});

test('age groups: 2–3 → Easy, 4–5 → Medium, 6–8 → Hard; "grow" moves up every 3 lessons, never past Hard', () => {
  assert.deepEqual(TT.AGE_GROUPS.map((g) => [g.id, g.level]), [['2-3', 1], ['4-5', 2], ['6-8', 3]]);
  assert.deepEqual([0, 5, 20].map((n) => TT.levelForAge(n, '2-3')), [1, 1, 1], 'fixed without grow');
  assert.deepEqual([0, 2, 3, 6, 30].map((n) => TT.levelForAge(n, '2-3', true)), [1, 1, 2, 3, 3]);
  assert.deepEqual([0, 3, 9].map((n) => TT.levelForAge(n, '4-5', true)), [2, 3, 3]);
  assert.equal(TT.levelForAge(0, '6-8'), 3);
  assert.equal(TT.levelForAge(0, 'nonsense'), 1, 'unknown age → youngest group');
});

test('saved games without coloring pictures get an empty art book', () => {
  assert.deepEqual(TT.migrate({ stars: 2 }).art, {});
  assert.deepEqual(TT.migrate({ art: 'junk' }).art, {});
  assert.deepEqual(TT.migrate({ art: { 'a-cat': { f: {} } } }).art, { 'a-cat': { f: {} } });
});

// ---------------------------------------------------------------- Early skills: 10 games × 3 levels

const EARLY = TT.courseGames('early');
const SEEDS3 = Array.from({ length: 150 }, (_, i) => i + 1);
const answerOf = (r) => r.options.find((o) => o.id === r.answer);

test('Early skills has at least 10 games, and every one plays on all three levels', () => {
  assert.ok(EARLY.length >= 10, String(EARLY.length));
  assert.ok(TT.courseGames('picture').length >= 10);
  for (const g of EARLY) for (const L of TT.LEVELS) {
    const lesson = TT.makeLesson(g.id, TT.makeRng(L * 7), [], L);
    assert.equal(lesson.length, TT.ROUNDS_PER_LESSON, `${g.id} L${L}`);
  }
});

test('every Early skills round: right number of cards for its level, unique ids, one hidden answer', () => {
  for (const g of EARLY) for (const L of TT.LEVELS) for (const seed of SEEDS3) {
    const r = g.makeRound(TT.makeRng(seed), L);
    assert.equal(r.options.length, TT.CARDS[g.id][L], `${g.id} L${L}`);
    assert.equal(new Set(r.options.map((o) => o.id)).size, r.options.length);
    assert.ok(answerOf(r), `${g.id} L${L} answer missing`);
    assert.ok(r.options.every((o) => !('correct' in o)));
  }
});

test('levels get harder: never fewer cards, and Hard always has more cards than Easy', () => {
  for (const g of EARLY) {
    const c = TT.CARDS[g.id];
    assert.ok(c[1] <= c[2] && c[2] <= c[3] && c[1] < c[3], `${g.id}: ${c[1]}/${c[2]}/${c[3]}`);
  }
});

test('colours: Easy uses only red/blue/yellow/green; the named colour is the only match', () => {
  for (const L of TT.LEVELS) for (const seed of SEEDS3) {
    const r = TT.getGame('colors').makeRound(TT.makeRng(seed), L);
    const name = r.prompt.match(/the (\w+) one/)[1];
    const hex = TT.COLORS.find((c) => c.name === name).hex;
    assert.equal(answerOf(r).color, hex);
    assert.equal(r.options.filter((o) => o.color === hex).length, 1);
    if (L === 1) assert.ok(r.options.every((o) => TT.COLORS.slice(0, 4).some((c) => c.hex === o.color)));
  }
});

test('shapes: named shape is the only match; Easy only circle/square/triangle', () => {
  for (const L of TT.LEVELS) for (const seed of SEEDS3) {
    const r = TT.getGame('shapes').makeRound(TT.makeRng(seed), L);
    const shape = r.prompt.match(/Find the (\w+)/)[1];
    assert.equal(answerOf(r).shape, shape);
    assert.equal(r.options.filter((o) => o.shape === shape).length, 1);
    if (L === 1) assert.ok(r.options.every((o) => ['circle', 'square', 'triangle'].includes(o.shape)));
  }
});

test('size: biggest/smallest is right on every level and sizes are all different', () => {
  for (const L of TT.LEVELS) for (const seed of SEEDS3) {
    const r = TT.getGame('size').makeRound(TT.makeRng(seed), L);
    const sizes = r.options.map((o) => o.scale);
    assert.equal(new Set(sizes).size, sizes.length);
    assert.equal(answerOf(r).scale, /BIG/.test(r.prompt) ? Math.max(...sizes) : Math.min(...sizes));
  }
});

test('counting: Easy 1–3 and Medium 1–5 with dot cards; Hard 4–10 with close numerals', () => {
  for (const L of TT.LEVELS) for (const seed of SEEDS3) {
    const r = TT.getGame('count').makeRound(TT.makeRng(seed), L), n = r.show.n, a = answerOf(r);
    if (L === 3) {
      assert.ok(n >= 4 && n <= 10);
      assert.equal(a.text, String(n));
      assert.ok(r.options.every((o) => Math.abs(+o.text - n) <= 3));
    } else {
      assert.ok(n >= 1 && n <= (L === 1 ? 3 : 5));
      assert.equal(a.n, n);
    }
  }
});

test('numbers: right numeral on every level; Hard reaches 20 (find) and 10 stars', () => {
  const max = { 1: [5, 3], 2: [10, 5], 3: [20, 10] };
  for (const L of TT.LEVELS) for (const seed of SEEDS3) {
    const r = TT.getGame('numbers').makeRound(TT.makeRng(seed), L);
    const want = r.show ? r.show.n : +r.prompt.match(/number (\d+)!/)[1];
    assert.equal(answerOf(r).text, String(want));
    assert.ok(r.options.every((o) => +o.text <= max[L][r.show ? 1 : 0]));
  }
});

test('letters: capitals on Easy/Medium; Hard matches big to small letters with b/d/p/q look-alikes', () => {
  for (const L of TT.LEVELS) for (const seed of SEEDS3) {
    const r = TT.getGame('letters').makeRound(TT.makeRng(seed), L);
    if (L < 3) {
      assert.equal(answerOf(r).text, r.prompt.match(/letter ([A-Z])!/)[1]);
    } else {
      const big = r.show.text;
      assert.equal(answerOf(r).text, big.toLowerCase());
      assert.ok(r.options.every((o) => /^[a-z]$/.test(o.text)));
      if (TT.LOOKALIKE_LOWER.includes(big.toLowerCase())) assert.ok(r.options.every((o) => TT.LOOKALIKE_LOWER.includes(o.text)));
    }
  }
});

test('odd one out: all other cards identical; Easy odd differs in shape AND colour; Hard has 6 cards', () => {
  const key = (o) => `${o.shape}|${o.color}|${o.scale || 1}`;
  for (const L of TT.LEVELS) for (const seed of SEEDS3) {
    const r = TT.getGame('odd').makeRound(TT.makeRng(seed), L), a = answerOf(r);
    const rest = r.options.filter((o) => o.id !== r.answer);
    assert.equal(new Set(rest.map(key)).size, 1);
    assert.notEqual(key(a), key(rest[0]));
    if (L === 1) assert.ok(a.shape !== rest[0].shape && a.color !== rest[0].color);
  }
});

test('patterns: the answer continues ABAB / AAB / ABB / ABC; the pattern colours are offered as wrong cards', () => {
  for (const L of TT.LEVELS) for (const seed of SEEDS3) {
    const r = TT.getGame('pattern').makeRound(TT.makeRng(seed), L), seq = r.show.items.map((o) => o.color);
    const units = { 1: ['AB'], 2: ['AAB', 'ABB'], 3: ['ABC'] }[L];
    const fits = units.some((u) => {
      const map = {};
      const ok = seq.every((c, i) => { const Lt = u[i % u.length]; if (map[Lt] && map[Lt] !== c) return false; map[Lt] = c; return true; });
      return ok && new Set(Object.values(map)).size === new Set(u).size && map[u[seq.length % u.length]] === answerOf(r).color;
    });
    assert.ok(fits, `L${L}: ${seq} → ${answerOf(r).color}`);
    for (const c of new Set(seq)) if (c !== answerOf(r).color) assert.ok(r.options.some((o) => o.color === c));
  }
});

test('animal sounds: the right animal makes the sound; every card is a different animal', () => {
  for (const L of TT.LEVELS) for (const seed of SEEDS3) {
    const r = TT.getGame('sounds').makeRound(TT.makeRng(seed), L);
    const s = answerOf(r).spec.s;
    assert.ok(r.speak.includes(TT.SOUNDS[s]));
    assert.equal(r.sound, s, 'the sound played is the right animal');
    assert.ok(require('./sounds.js').has(s), `${s} needs a synthesized sound`);
    assert.equal(new Set(r.options.map((o) => o.spec.s)).size, r.options.length);
  }
});

test('colour match: only the right card shares the model colour; all things differ; Hard stays in one colour family', () => {
  const warm = ['#e8453c', '#f38a24', '#f27eb0', '#f6c52b'];
  for (const L of TT.LEVELS) for (const seed of SEEDS3) {
    const r = TT.getGame('colormatch').makeRound(TT.makeRng(seed), L), c = r.show.spec.color;
    assert.equal(answerOf(r).spec.color, c);
    assert.equal(r.options.filter((o) => o.spec.color === c).length, 1);
    const things = [r.show.spec.o, ...r.options.map((o) => o.spec.o)];
    assert.equal(new Set(things).size, things.length, 'all different things');
    if (L === 3) {
      const isWarm = warm.includes(c);
      assert.ok(r.options.every((o) => warm.includes(o.spec.color) === isWarm));
    }
  }
});

test('Early skills is only for ages 2–3 and 4–5; the other courses are for everyone', () => {
  assert.deepEqual(TT.coursesFor('2-3').map((c) => c.id), ['picture', 'brain', 'early']);
  assert.deepEqual(TT.coursesFor('4-5').map((c) => c.id), ['picture', 'brain', 'early']);
  assert.deepEqual(TT.coursesFor('6-8').map((c) => c.id), ['picture', 'brain']);
});

test("today's games for 6–8 never include Early skills", () => {
  let s = TT.initialState();
  for (const g of TT.GAMES) s = TT.completeLesson(s, g.id, 5, 'd').state;
  for (let d = 1; d <= 28; d++) {
    const day = `2026-12-${String(d).padStart(2, '0')}`;
    assert.ok(TT.dailyTasks(s, day, '6-8').every((id) => TT.getGame(id).course !== 'early'), day);
  }
  assert.ok([...Array(28).keys()].some((d) => TT.dailyTasks(s, `2026-12-${String(d + 1).padStart(2, '0')}`, '2-3').some((id) => TT.getGame(id).course === 'early')), 'but they do appear for 2–3');
});

test('saved games get Learn progress and Games saves (old saves start empty)', () => {
  const m = TT.migrate({ stars: 1 });
  assert.deepEqual(m.learn, {});
  assert.deepEqual(m.games, {});
  assert.deepEqual(TT.migrate({ learn: 'x', games: 5 }).learn, {});
});

// ---- Grown-ups: unlock a whole section ----
test('a grown-up can unlock a whole section, and put it back to step by step', () => {
  let s = TT.initialState();
  const games = TT.courseGames('picture');
  assert.equal(TT.isUnlocked(s, games[games.length - 1].id), false, 'last island starts locked');
  s = TT.setCourseUnlocked(s, 'picture', true);
  assert.ok(games.every((g) => TT.isUnlocked(s, g.id)), 'every island open');
  assert.ok(TT.isCourseUnlocked(s, 'picture'));
  const brain = TT.courseGames('brain');
  assert.equal(TT.isUnlocked(s, brain[brain.length - 1].id), false, 'other sections unchanged');
  s = TT.setCourseUnlocked(s, 'picture', false);
  assert.equal(TT.isUnlocked(s, games[games.length - 1].id), false, 'back to step by step');
  assert.deepEqual(TT.setCourseUnlocked(TT.setCourseUnlocked(s, 'picture', true), 'picture', true).unlocked, ['picture'], 'no duplicates');
  assert.throws(() => TT.setCourseUnlocked(s, 'nope', true));
});

test('unlocked sections survive saving and loading; unknown ids are dropped', () => {
  const s = TT.setCourseUnlocked(TT.initialState(), 'brain', true);
  const back = TT.migrate(JSON.parse(JSON.stringify({ ...s, unlocked: ['brain', 'gone'] })));
  assert.deepEqual(back.unlocked, ['brain']);
  assert.deepEqual(TT.migrate({ stars: 3 }).unlocked, [], 'old saves have nothing unlocked');
});
