/**
 * Tests for the Word search game (wordsearch.js): grids are the right size, every word is hidden once,
 * forwards, along the level's directions; tapping first-then-last (or last-then-first) finds a word;
 * misses, stars and the end of the game.
 * Run: node --test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const WS = require('./wordsearch.js');
const ART = require('./art.js');

/** mulberry32, so every test run makes the same grids. */
function rng(seed = 7) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('every level and theme makes a full grid with each word hidden exactly once', () => {
  for (const lv of WS.LEVELS) for (const th of WS.THEMES) for (let seed = 1; seed <= 25; seed++) {
    const g = WS.newGame(rng(seed), lv.id, th.id);
    assert.equal(g.grid.length, lv.size);
    assert.ok(g.grid.every((row) => row.length === lv.size && row.every((ch) => /^[A-Z]$/.test(ch))));
    assert.equal(g.words.length, lv.count, `${lv.id} ${th.id}`);
    for (const w of g.words) {
      assert.equal(w.cells.map(([r, c]) => g.grid[r][c]).join(''), w.word.toUpperCase(), 'letters are in the grid');
      assert.equal(WS.countWord(g.grid, w.word.toUpperCase(), lv.dirs), 1, `${w.word} appears once`);
      // Forwards only: the step is one of the level's directions.
      const step = [w.cells[1][0] - w.cells[0][0], w.cells[1][1] - w.cells[0][1]];
      assert.ok(lv.dirs.some(([dr, dc]) => dr === step[0] && dc === step[1]), `${w.word} direction`);
    }
  }
});

test('easy and medium only go across and down', () => {
  for (const id of ['easy', 'medium']) {
    const g = WS.newGame(rng(3), id, 'animals');
    for (const w of g.words) assert.ok(w.cells[0][0] === w.cells[1][0] || w.cells[0][1] === w.cells[1][1]);
  }
});

test('first letter then last letter finds a word; either end first works', () => {
  let g = WS.newGame(rng(11), 'easy', 'animals');
  const [a, b] = g.words;
  const first = a.cells[0], last = a.cells[a.cells.length - 1];
  g = WS.tap(g, ...first);
  assert.deepEqual(g.sel, first);
  g = WS.tap(g, ...last);
  assert.deepEqual(g.last, { found: a.word });
  assert.equal(g.words[0].found, true);
  assert.ok(WS.foundAt(g, ...first) === 0);
  // The second word, tapped from its end.
  g = WS.tap(WS.tap(g, ...b.cells[b.cells.length - 1]), ...b.cells[0]);
  assert.deepEqual(g.last, { found: b.word });
});

test('a wrong line is a miss and clears the start; tapping the start again cancels', () => {
  let g = WS.newGame(rng(5), 'easy', 'food');
  g = WS.tap(g, 0, 0);
  assert.deepEqual(WS.tap(g, 0, 0).sel, null);
  // Find a pair of cells that isn't any word.
  const w = g.words[0];
  const notWord = [w.cells[0], w.cells[w.cells.length - 2]];
  g = WS.tap(WS.tap({ ...g, sel: null }, ...notWord[0]), ...notWord[1]);
  assert.deepEqual(g.last, { miss: true });
  assert.equal(g.misses, 1);
  assert.equal(g.sel, null);
});

test('a found word cannot be found twice', () => {
  let g = WS.newGame(rng(9), 'easy', 'things');
  const w = g.words[0], ends = [w.cells[0], w.cells[w.cells.length - 1]];
  g = WS.tap(WS.tap(g, ...ends[0]), ...ends[1]);
  g = WS.tap(WS.tap(g, ...ends[0]), ...ends[1]);
  assert.deepEqual(g.last, { miss: true });
});

test('finding every word ends the game, and stars depend on misses', () => {
  let g = WS.newGame(rng(2), 'medium', 'animals');
  for (const w of g.words) g = WS.tap(WS.tap(g, ...w.cells[0]), ...w.cells[w.cells.length - 1]);
  assert.equal(g.status, 'done');
  assert.equal(WS.stars(g), 3);
  assert.equal(WS.stars({ ...g, misses: 3 }), 2);
  assert.equal(WS.stars({ ...g, misses: 9 }), 1);
  assert.equal(WS.tap(g, 0, 0), g, 'no taps after the end');
});

test('lineCells: straight lines only', () => {
  assert.deepEqual(WS.lineCells([0, 0], [0, 2]), [[0, 0], [0, 1], [0, 2]]);
  assert.deepEqual(WS.lineCells([2, 0], [0, 2]), [[2, 0], [1, 1], [0, 2]]);
  assert.equal(WS.lineCells([0, 0], [1, 2]), null);
});

test('every word has a picture that can be drawn', () => {
  for (const t of WS.THEMES) for (const [w, art] of t.words) assert.match(ART.svg(art), /^<svg/, w);
});
