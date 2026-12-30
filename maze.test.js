/**
 * Tests for the Maze game (maze.js): every maze is a perfect maze (all cells reachable, no loops,
 * walls match on both sides), moving respects walls, walking to a tapped cell, hints follow the
 * shortest way, the trail shrinks when walking back, and stars.
 * Run: node --test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('./maze.js');
const ART = require('./art.js');

/** mulberry32, so every run makes the same mazes. */
function rng(seed = 7) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Walks the hint directions to the food. */
function solve(s) {
  let n = s;
  for (let k = 0; k < 1000 && n.status === 'playing'; k++) n = M.move(n, M.hint(n));
  return n;
}

test('every level makes a perfect maze: all cells reachable, no loops, matching walls', () => {
  for (const lv of M.LEVELS) for (let seed = 1; seed <= 20; seed++) {
    const s = M.newMaze(rng(seed), lv.id);
    assert.equal(s.cells.length, lv.rows);
    assert.equal(s.cells[0].length, lv.cols);
    let openings = 0;
    for (let r = 0; r < lv.rows; r++) for (let c = 0; c < lv.cols; c++) {
      const cell = s.cells[r][c];
      if (cell.e) { openings++; assert.ok(c + 1 < lv.cols && s.cells[r][c + 1].w, 'east wall matches'); }
      if (cell.s) { openings++; assert.ok(r + 1 < lv.rows && s.cells[r + 1][c].n, 'south wall matches'); }
      if (cell.n) assert.ok(r > 0, 'no opening through the outside');
      if (cell.w) assert.ok(c > 0, 'no opening through the outside');
      // Every cell can be reached from the start.
      assert.ok(M.shortestPath(s.cells, [0, 0], [r, c]).length >= 1);
    }
    // A tree with N cells has exactly N - 1 openings: no loops.
    assert.equal(openings, lv.rows * lv.cols - 1, `${lv.id} seed ${seed}`);
    assert.ok(s.shortest >= lv.rows + lv.cols - 2, 'the way is at least the straight distance');
  }
});

test('walls stop the animal; open sides let it move', () => {
  const s = M.newMaze(rng(4), 'easy');
  assert.equal(M.move(s, 'up').bumped, true, 'the top edge is a wall');
  assert.equal(M.move(s, 'left').bumped, true, 'the left edge is a wall');
  const open = Object.keys(M.DIRS).find((d) => M.canMove(s, d));
  const n = M.move(s, open);
  assert.equal(n.moves, 1);
  assert.notDeepEqual(n.pos, s.pos);
});

test('following the hints reaches the food in the shortest number of moves, for 3 stars', () => {
  for (const lv of M.LEVELS) {
    const s = M.newMaze(rng(12), lv.id);
    const done = solve(s);
    assert.equal(done.status, 'done');
    assert.equal(done.moves, s.shortest);
    assert.equal(done.trail.length, s.shortest + 1);
    assert.equal(M.stars(done), 3);
    assert.equal(M.stars(M.usedHint(done)), 2, 'hints cost the third star');
    assert.equal(M.move(done, 'up'), done, 'no moves after the end');
  }
});

test('walking back shortens the trail', () => {
  const s = M.newMaze(rng(3), 'medium');
  const d = M.hint(s);
  const back = { up: 'down', down: 'up', left: 'right', right: 'left' }[d];
  const there = M.move(s, d);
  const again = M.move(there, back);
  assert.deepEqual(again.trail, [[0, 0]]);
  assert.equal(again.moves, 2);
});

test('a tap in the same row or column walks there until a wall', () => {
  const s = M.newMaze(rng(8), 'hard');
  // Find how far the animal can go right from the start.
  let far = 0;
  while (far + 1 < s.cols && s.cells[0][far].e) far++;
  const n = M.walkTo(s, 0, s.cols - 1);
  if (far === 0) assert.equal(n.bumped, true);
  else assert.deepEqual(n.pos, [0, far]);
  assert.equal(M.walkTo(s, 3, 3), s, 'a cell off the row and column does nothing');
});

test('stars drop for long walks', () => {
  const s = M.newMaze(rng(1), 'easy');
  assert.equal(M.stars({ ...s, moves: s.shortest + 1, hints: 0 }), 3);
  assert.equal(M.stars({ ...s, moves: s.shortest * 2, hints: 0 }), 2);
  assert.equal(M.stars({ ...s, moves: s.shortest * 4, hints: 0 }), 1);
});

test('every animal and food picture can be drawn', () => {
  for (const p of M.PAIRS) {
    assert.match(ART.svg(p.who), /^<svg/);
    assert.match(ART.svg(p.goal), /^<svg/);
  }
});
