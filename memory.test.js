/**
 * Tests for the Memory game rules (memory.js). Run: node --test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('./memory.js');

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Plays a perfect game: always flips a card and its twin. */
function playPerfect(state) {
  let s = M.endPeek(state);
  for (let i = 0; i < s.cards.length; i++) {
    if (s.cards[i].matched) continue;
    const twin = s.cards.findIndex((c, j) => j !== i && c.face === s.cards[i].face);
    s = M.flip(M.flip(s, i), twin);
  }
  return s;
}

test('every level deals each face exactly twice; the game opens with every card face up (preview)', () => {
  for (const L of M.LEVELS) {
    const s = M.deal(L.id, rng(L.pairs));
    assert.equal(s.cards.length, L.pairs * 2);
    const counts = {};
    for (const c of s.cards) counts[c.face] = (counts[c.face] || 0) + 1;
    assert.equal(Object.keys(counts).length, L.pairs);
    assert.ok(Object.values(counts).every((n) => n === 2));
    assert.ok(s.peeking && s.cards.every((c) => c.up && !c.matched), 'preview: all face up');
    const hidden = M.endPeek(s);
    assert.ok(!hidden.peeking && hidden.cards.every((c) => !c.up), 'after the preview: all face down');
    assert.ok(M.FACES.length >= L.pairs);
  }
});

test('each age group starts on its own board size', () => {
  assert.deepEqual(M.DEFAULT_FOR_AGE, { '2-3': 'p3', '4-5': 'p6', '6-8': 'p8' });
  for (const id of Object.values(M.DEFAULT_FOR_AGE)) assert.ok(M.LEVELS.some((l) => l.id === id));
});

test('a matching pair stays up and counts one move', () => {
  const s0 = M.endPeek(M.deal('p3', rng(1)));
  const twin = s0.cards.findIndex((c, j) => j !== 0 && c.face === s0.cards[0].face);
  const s1 = M.flip(s0, 0);
  assert.equal(s1.cards[0].up, true);
  assert.equal(s1.moves, 0);
  const s2 = M.flip(s1, twin);
  assert.ok(s2.cards[0].matched && s2.cards[twin].matched);
  assert.equal(s2.moves, 1);
  assert.deepEqual(s2.open, []);
  assert.equal(s0.cards[0].up, false, 'old state untouched');
});

test('a wrong pair waits, blocks a third flip, then turns back down', () => {
  const s0 = M.endPeek(M.deal('p3', rng(2)));
  const other = s0.cards.findIndex((c) => c.face !== s0.cards[0].face);
  const s1 = M.flip(M.flip(s0, 0), other);
  assert.ok(M.waiting(s1));
  const third = s1.cards.findIndex((c, j) => j !== 0 && j !== other);
  assert.equal(M.flip(s1, third), s1, 'no third card while two are showing');
  const s2 = M.settle(s1);
  assert.ok(!s2.cards[0].up && !s2.cards[other].up);
  assert.equal(s2.moves, 1);
  assert.ok(!M.waiting(s2));
});

test('flipping the same card twice or a matched card does nothing', () => {
  const s1 = M.flip(M.endPeek(M.deal('p2', rng(3))), 0);
  assert.equal(M.flip(s1, 0), s1);
  const done = playPerfect(M.deal('p2', rng(3)));
  assert.equal(M.flip(done, 0), done);
});

test('a perfect game finishes with 3 stars; a slow game gets fewer', () => {
  for (const L of M.LEVELS) {
    const s = playPerfect(M.deal(L.id, rng(9)));
    assert.ok(s.done);
    assert.equal(s.moves, L.pairs);
    assert.equal(M.starsFor(s), 3);
  }
  const fake = { done: true, cards: Array(12).fill({}), moves: 14 };
  assert.equal(M.starsFor(fake), 2);
  assert.equal(M.starsFor({ ...fake, moves: 30 }), 1);
  assert.equal(M.starsFor({ ...fake, done: false }), 0);
});

test('cards cannot be flipped while the preview is showing', () => {
  const s0 = M.deal('p3', rng(4));
  assert.equal(M.flip(s0, 0), s0);
  assert.notEqual(M.flip(M.endPeek(s0), 0), M.endPeek(s0));
});

test('peek again: once per game, costs 2 moves, matched pairs stay up afterwards', () => {
  let s = M.endPeek(M.deal('p3', rng(5)));
  const twin = s.cards.findIndex((c, j) => j !== 0 && c.face === s.cards[0].face);
  s = M.flip(M.flip(s, 0), twin); // one matched pair, 1 move
  const p = M.peek(s);
  assert.ok(p.peeking && p.cards.every((c) => c.up));
  assert.equal(p.moves, s.moves + M.PEEK_COST);
  assert.equal(p.peeksLeft, M.PEEKS - 1);
  const after = M.endPeek(p);
  assert.equal(after.cards.filter((c) => c.up).length, 2, 'only the matched pair stays up');
  assert.equal(M.peek(after), after, 'no peeks left');
});

test('no peeking while two cards are being compared, or after the game is over', () => {
  const s0 = M.endPeek(M.deal('p3', rng(6)));
  const other = s0.cards.findIndex((c) => c.face !== s0.cards[0].face);
  const waiting = M.flip(M.flip(s0, 0), other);
  assert.equal(M.peek(waiting), waiting);
  const done = playPerfect(M.deal('p2', rng(6)));
  assert.equal(M.peek(done), done);
});

test('bigger boards get a longer preview', () => {
  const t = M.LEVELS.map((l) => M.peekMs(l.pairs));
  for (let i = 1; i < t.length; i++) assert.ok(t[i] > t[i - 1]);
  assert.ok(t[0] >= 2500 && t[t.length - 1] <= 10000);
});
