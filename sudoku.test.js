/**
 * Tests for the 9×9 sudoku generator, solver and hints (sudoku.js). Run: node --test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('./sudoku.js');

/** Seeded random numbers (mulberry32) so failures can be replayed. */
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

test('five levels, fewer given numbers as they get harder', () => {
  const g = S.LEVELS.map((l) => l.givens);
  assert.deepEqual(S.LEVELS.map((l) => l.id), ['beginner', 'easy', 'medium', 'hard', 'expert']);
  for (let i = 1; i < g.length; i++) assert.ok(g[i] < g[i - 1]);
});

test('every generated puzzle: valid solution, givens match it, exactly ONE solution, right difficulty', () => {
  for (const L of S.LEVELS) {
    for (let seed = 1; seed <= 12; seed++) {
      const p = S.generate(L.id, rng(seed * 31 + L.givens));
      assert.ok(S.isSolved(p.solution), `${L.id}/${seed} solution invalid`);
      p.puzzle.forEach((d, i) => { if (d) assert.equal(d, p.solution[i]); });
      const res = S.solve(p.puzzle, 2);
      assert.equal(res.count, 1, `${L.id}/${seed} not unique`);
      assert.deepEqual(res.solution, p.solution, 'the stored solution is the only one');
      const givens = p.puzzle.filter(Boolean).length;
      assert.equal(givens, p.givens);
      assert.ok(givens >= L.givens && givens <= L.givens + 4, `${L.id}/${seed}: ${givens} givens`);
    }
  }
});

test('puzzles are random: different seeds give different puzzles', () => {
  const a = S.generate('easy', rng(1)).puzzle.join(''), b = S.generate('easy', rng(2)).puzzle.join('');
  assert.notEqual(a, b);
});

test('solver: solves, detects no-solution and multiple solutions', () => {
  const p = S.generate('medium', rng(99));
  assert.ok(S.isSolved(S.solve(p.puzzle, 1).solution));
  const clash = p.solution.slice(); clash[1] = clash[0];
  assert.equal(S.solve(clash, 2).count, 0, 'two equal numbers in a row → no solution');
  assert.equal(S.solve(Array(81).fill(0), 2).count, 2, 'empty grid has many solutions');
});

test('isSolved / conflicts / mistakes', () => {
  const p = S.generate('easy', rng(5));
  assert.ok(S.isSolved(p.solution));
  assert.ok(!S.isSolved(p.puzzle), 'a puzzle with blanks is not solved');
  const bad = p.solution.slice(); [bad[0], bad[1]] = [bad[1], bad[0]];
  assert.ok(!S.isSolved(bad));
  assert.ok(S.conflicts(bad).includes(0) && S.conflicts(bad).includes(1));
  const entries = Array(81).fill(0), blank = p.puzzle.indexOf(0);
  entries[blank] = p.solution[blank] === 9 ? 1 : p.solution[blank] + 1;
  assert.deepEqual(S.mistakes(entries, p.solution), [blank]);
  entries[blank] = p.solution[blank];
  assert.deepEqual(S.mistakes(entries, p.solution), []);
});

test('hint highlighting: row, column, box ("pod"), any two, or all three', () => {
  const cell = 40; // centre
  assert.deepEqual(S.hintCells(cell, ['row']), [36, 37, 38, 39, 40, 41, 42, 43, 44]);
  assert.deepEqual(S.hintCells(cell, ['col']), [4, 13, 22, 31, 40, 49, 58, 67, 76]);
  assert.deepEqual(S.hintCells(cell, ['box']), [30, 31, 32, 39, 40, 41, 48, 49, 50]);
  assert.equal(S.hintCells(cell, ['row', 'col']).length, 17);
  assert.equal(S.hintCells(cell, ['row', 'box']).length, 15);
  assert.equal(S.hintCells(cell, ['row', 'col', 'box']).length, 21);
  assert.deepEqual(S.hintCells(cell, []), []);
  assert.equal(S.PEERS[0].length, 20);
});

test('candidates are the numbers not yet in the row, column or box', () => {
  const p = S.generate('beginner', rng(7));
  const blank = p.puzzle.indexOf(0);
  const c = S.candidates(p.puzzle, blank);
  assert.ok(c.includes(p.solution[blank]));
  for (const d of c) for (const j of S.PEERS[blank]) assert.notEqual(p.puzzle[j], d);
  assert.deepEqual(S.candidates(p.puzzle, p.puzzle.findIndex(Boolean)), []);
});

test('cleanSave accepts a real game and rejects broken or tampered ones', () => {
  const p = S.generate('easy', rng(3));
  const ok = S.cleanSave({ ...p, entries: Array(81).fill(0) });
  assert.ok(ok);
  assert.equal(S.cleanSave(null), null);
  assert.equal(S.cleanSave({ ...p, solution: p.solution.slice(0, 80) }), null);
  const wrongGiven = p.puzzle.slice(); const i = wrongGiven.findIndex(Boolean); wrongGiven[i] = wrongGiven[i] % 9 + 1;
  assert.equal(S.cleanSave({ ...p, puzzle: wrongGiven }), null);
  const typed = S.cleanSave({ ...p, entries: p.puzzle.map((d) => (d ? 5 : 0)) });
  assert.ok(typed.entries.every((d) => d === 0), 'players cannot overwrite given numbers');
});
