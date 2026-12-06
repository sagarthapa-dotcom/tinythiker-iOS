/**
 * Tiny Thinkers — classic sudoku (9×9 grid of 3×3 boxes), generated on the device.
 *
 * - generate(level, rng): builds a random complete grid (the solution), then removes numbers one by one,
 *   keeping a removal only if the puzzle still has exactly ONE solution. So every puzzle is fair and the
 *   stored solution is the only answer.
 * - Fast solver with bitmasks (row/column/box "used numbers") and "most constrained cell first" search.
 * - Hint helpers: which cells are in the same row / column / box ("pod") as the selected cell, so the page
 *   can highlight any one, any two, or all three.
 *
 * Cells are numbered 0..80 left-to-right, top-to-bottom; 0 means empty.
 * UMD: Node (tests) and browser (inlined).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TTSudoku = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /** Levels: how many numbers are given at the start (more given = easier). */
  const LEVELS = [
    { id: 'beginner', title: 'Beginner', givens: 50 },
    { id: 'easy', title: 'Easy', givens: 40 },
    { id: 'medium', title: 'Medium', givens: 33 },
    { id: 'hard', title: 'Hard', givens: 28 },
    { id: 'expert', title: 'Expert', givens: 25 }
  ];

  const rowOf = (i) => Math.floor(i / 9);
  const colOf = (i) => i % 9;
  const boxOf = (i) => Math.floor(rowOf(i) / 3) * 3 + Math.floor(colOf(i) / 3);

  /** For every cell, its 20 "peers" (cells sharing a row, column or box). Precomputed once. */
  const PEERS = Array.from({ length: 81 }, (_, i) => {
    const out = [];
    for (let j = 0; j < 81; j++) if (j !== i && (rowOf(j) === rowOf(i) || colOf(j) === colOf(i) || boxOf(j) === boxOf(i))) out.push(j);
    return out;
  });

  /** Fisher–Yates shuffle (new array). */
  function shuffle(arr, rng) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  /** Bit for digit d (1..9). */
  const bit = (d) => 1 << d;
  /** Count of set bits. */
  const popcount = (x) => { let c = 0; while (x) { x &= x - 1; c++; } return c; };

  /**
   * Counts solutions of a grid, stopping at `limit` (2 is enough to know "unique or not").
   * If `fillOrder` is given, digits are tried in that order (used to build random grids).
   * @param {number[]} grid 81 numbers, 0 = empty (left unchanged)
   * @param {number} [limit]
   * @param {(() => number)} [rng] when set, tries digits in random order and returns the first solution found
   * @returns {{count: number, solution: number[]|null}}
   */
  function solve(grid, limit = 2, rng = null) {
    const g = grid.slice();
    const rows = Array(9).fill(0), cols = Array(9).fill(0), boxes = Array(9).fill(0);
    for (let i = 0; i < 81; i++) {
      const d = g[i];
      if (!d) continue;
      const b = bit(d);
      // A clash in the givens means there is no solution at all.
      if (rows[rowOf(i)] & b || cols[colOf(i)] & b || boxes[boxOf(i)] & b) return { count: 0, solution: null };
      rows[rowOf(i)] |= b; cols[colOf(i)] |= b; boxes[boxOf(i)] |= b;
    }
    let count = 0, first = null;
    const ALL = 0b1111111110;
    (function search() {
      if (count >= limit) return;
      // Pick the empty cell with the fewest options (fails fast, keeps the search small).
      let best = -1, bestMask = 0, bestN = 10;
      for (let i = 0; i < 81; i++) {
        if (g[i]) continue;
        const mask = ALL & ~(rows[rowOf(i)] | cols[colOf(i)] | boxes[boxOf(i)]);
        const n = popcount(mask);
        if (n < bestN) { best = i; bestMask = mask; bestN = n; if (n <= 1) break; }
      }
      if (best === -1) { count++; if (!first) first = g.slice(); return; }
      if (bestN === 0) return;
      let digits = [];
      for (let d = 1; d <= 9; d++) if (bestMask & bit(d)) digits.push(d);
      if (rng) digits = shuffle(digits, rng);
      const r = rowOf(best), c = colOf(best), bx = boxOf(best);
      for (const d of digits) {
        const b = bit(d);
        g[best] = d; rows[r] |= b; cols[c] |= b; boxes[bx] |= b;
        search();
        g[best] = 0; rows[r] &= ~b; cols[c] &= ~b; boxes[bx] &= ~b;
        if (count >= limit) return;
      }
    })();
    return { count, solution: first };
  }

  /** A random complete, valid grid. */
  const randomSolution = (rng) => solve(Array(81).fill(0), 1, rng).solution;

  /**
   * New puzzle for a level.
   * @param {string} levelId one of LEVELS ids
   * @param {() => number} rng random source
   * @returns {{ level: string, puzzle: number[], solution: number[], givens: number }}
   */
  function generate(levelId, rng) {
    const level = LEVELS.find((l) => l.id === levelId) || LEVELS[1];
    let best = null;
    // A few attempts: some full grids allow fewer clues than others. Keep the attempt closest to the target.
    for (let attempt = 0; attempt < 6; attempt++) {
      const solution = randomSolution(rng);
      const puzzle = solution.slice();
      let filled = 81;
      // Pass 1: remove cells in symmetric pairs (like printed sudokus). Pass 2: single cells, to reach the target.
      for (const pairs of [true, false]) {
        for (const i of shuffle([...Array(81).keys()], rng)) {
          if (filled <= level.givens) break;
          if (!puzzle[i]) continue;
          const j = 80 - i, pair = pairs && j !== i && puzzle[j] && filled - 2 >= level.givens;
          const keepI = puzzle[i], keepJ = puzzle[j];
          puzzle[i] = 0; if (pair) puzzle[j] = 0;
          // Keep the removal only if the puzzle still has exactly one solution.
          if (solve(puzzle, 2).count === 1) filled -= pair ? 2 : 1;
          else { puzzle[i] = keepI; if (pair) puzzle[j] = keepJ; }
        }
      }
      if (!best || filled < best.givens) best = { level: level.id, puzzle, solution, givens: filled };
      if (filled <= level.givens + 1) break;
    }
    return best;
  }

  /** True when `grid` is complete and follows the rules. */
  function isSolved(grid) {
    if (grid.length !== 81 || grid.some((d) => !(d >= 1 && d <= 9))) return false;
    for (let i = 0; i < 81; i++) for (const j of PEERS[i]) if (grid[i] === grid[j]) return false;
    return true;
  }

  /** Cells whose entry clashes with another number in the same row, column or box. */
  function conflicts(grid) {
    const out = new Set();
    for (let i = 0; i < 81; i++) if (grid[i]) for (const j of PEERS[i]) if (grid[j] === grid[i]) out.add(i);
    return [...out].sort((a, b) => a - b);
  }

  /** Cells the player filled that don't match the solution (the "Check" button). */
  const mistakes = (entries, solution) => entries.map((d, i) => (d && d !== solution[i] ? i : -1)).filter((i) => i >= 0);

  /**
   * Cells to highlight for a hint around `cell`. `parts` is any combination of 'row', 'col', 'box'
   * (one, two, or all three).
   */
  function hintCells(cell, parts) {
    const out = new Set();
    for (let j = 0; j < 81; j++) {
      if ((parts.includes('row') && rowOf(j) === rowOf(cell)) || (parts.includes('col') && colOf(j) === colOf(cell)) || (parts.includes('box') && boxOf(j) === boxOf(cell))) out.add(j);
    }
    return [...out].sort((a, b) => a - b);
  }

  /** Numbers that could still go in `cell` given what is on the board. */
  function candidates(grid, cell) {
    if (grid[cell]) return [];
    const used = new Set(PEERS[cell].map((j) => grid[j]));
    return [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => !used.has(d));
  }

  /** Validates a saved game (from storage) so a broken save can't break the page. */
  function cleanSave(sv) {
    const okGrid = (g) => Array.isArray(g) && g.length === 81 && g.every((d) => Number.isInteger(d) && d >= 0 && d <= 9);
    if (!sv || !okGrid(sv.puzzle) || !okGrid(sv.solution) || !okGrid(sv.entries || []) && sv.entries !== undefined) return null;
    if (!isSolved(sv.solution) || sv.puzzle.some((d, i) => d && d !== sv.solution[i])) return null;
    const entries = okGrid(sv.entries) ? sv.entries.map((d, i) => (sv.puzzle[i] ? 0 : d)) : Array(81).fill(0);
    return { level: LEVELS.some((l) => l.id === sv.level) ? sv.level : 'easy', puzzle: sv.puzzle, solution: sv.solution, entries, done: !!sv.done };
  }

  return { LEVELS, rowOf, colOf, boxOf, PEERS, solve, generate, isSolved, conflicts, mistakes, hintCells, candidates, cleanSave };
});
