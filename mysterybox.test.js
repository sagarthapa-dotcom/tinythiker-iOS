/**
 * Tests for "What's in the box?" (mysterybox.js): choices per level, clues and the peek, wrong guesses
 * giving another clue, opening the box, the end of the game and stars.
 * Run: node --test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const MB = require('./mysterybox.js');
const ART = require('./art.js');

/** mulberry32, so every run makes the same games. */
function rng(seed = 7) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('each level gives the right number of different choices, including the answer', () => {
  for (const lv of MB.LEVELS) for (let seed = 1; seed <= 20; seed++) {
    const g = MB.newGame(rng(seed), lv.id);
    assert.equal(g.rounds.length, MB.ROUNDS);
    assert.equal(new Set(g.rounds.map((r) => r.word)).size, MB.ROUNDS, 'no box twice in a game');
    for (const r of g.rounds) {
      assert.equal(r.choices.length, lv.choices);
      assert.equal(new Set(r.choices).size, lv.choices);
      assert.ok(r.choices.includes(r.word));
    }
  }
});

test('every thing has 3 clues and a picture', () => {
  for (const x of MB.ITEMS) {
    assert.equal(x.clues.length, 3, x.word);
    assert.match(ART.svg(x.art), /^<svg/, x.word);
    // The clues never say the word itself.
    for (const c of x.clues) assert.doesNotMatch(c.toLowerCase(), new RegExp(`\\b${x.word}\\b`), `${x.word}: ${c}`);
  }
});

test('hints show the clues one by one, then the peek', () => {
  let g = MB.newGame(rng(2), 'medium');
  assert.equal(MB.clues(g).length, 1);
  g = MB.hint(g);
  assert.equal(MB.clues(g).length, 2);
  g = MB.hint(MB.hint(g));
  assert.equal(MB.clues(g).length, 3);
  assert.equal(MB.peeking(g), true);
  assert.equal(MB.hint(g), g, 'nothing after the peek');
  assert.equal(g.extra, 3);
});

test('a wrong guess greys that picture out and gives another clue', () => {
  let g = MB.newGame(rng(5), 'hard');
  const wrong = g.rounds[0].choices.find((w) => w !== g.rounds[0].word);
  g = MB.guess(g, wrong);
  assert.deepEqual(g.tried, [wrong]);
  assert.equal(g.hints, 2);
  assert.equal(MB.guess(g, wrong), g, 'the same wrong picture cannot be tapped again');
  assert.equal(MB.guess(g, 'not-a-choice'), g);
});

test('a right guess opens the box; five boxes end the game', () => {
  let g = MB.newGame(rng(9), 'easy');
  for (let k = 0; k < MB.ROUNDS; k++) {
    g = MB.guess(g, g.rounds[g.i].word);
    assert.equal(g.status, 'open');
    g = MB.next(g);
  }
  assert.equal(g.status, 'done');
  assert.equal(MB.stars(g), 3);
  assert.equal(MB.stars({ ...g, extra: 6 }), 2);
  assert.equal(MB.stars({ ...g, extra: 12 }), 1);
});

test('hard puts some look-alike choices from the same group', () => {
  let sameGroup = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const g = MB.newGame(rng(seed), 'hard');
    for (const r of g.rounds) {
      const grp = MB.item(r.word).group;
      sameGroup += r.choices.filter((w) => w !== r.word && MB.item(w).group === grp).length;
    }
  }
  assert.ok(sameGroup > 50, `look-alikes: ${sameGroup}`);
});

test('recent things are avoided', () => {
  const recent = MB.ITEMS.slice(0, 20).map((x) => x.word);
  const g = MB.newGame(rng(1), 'easy', recent);
  for (const r of g.rounds) assert.ok(!recent.includes(r.word));
});

test('the reveal line uses a or an', () => {
  assert.equal(MB.reveal('cow'), "It's a cow!");
  assert.equal(MB.reveal('owl'), "It's an owl!");
});
