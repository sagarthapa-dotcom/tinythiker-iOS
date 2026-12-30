/**
 * Teeny-tiny Thinkers — Word search: find the hidden words in a grid of letters. Pure logic, no DOM.
 *
 * Each word in the list has a picture beside it, so children who can't read every word yet can still
 * play. To mark a word the child taps its first letter, then its last letter (either end first works);
 * tapping is easier than dragging for small fingers. A found word is coloured in the grid, crossed off
 * the list, and Pip says it.
 *
 * Levels: Easy (6 × 6, 4 words, across and down), Medium (8 × 8, 6 words, across and down) and
 * Hard (10 × 10, 8 words, across, down and the two forward diagonals). Words always read forwards,
 * left to right or top to bottom, never backwards, so a young reader sees them the right way round.
 *
 * Pattern: Reducer — every action returns a NEW state; the page only renders the state it holds.
 *
 * UMD: Node (tests) and browser (inlined).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TTWordSearch = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const A = (s) => ({ t: 'animal', s });
  const O = (o) => ({ t: 'obj', o });
  const X = (o) => ({ t: 'xobj', o });

  /** Directions as [row step, column step]. */
  const ACROSS = [0, 1], DOWN = [1, 0], DIAG_DOWN = [1, 1], DIAG_UP = [-1, 1];

  /** The three levels. */
  const LEVELS = [
    { id: 'easy', title: 'Easy', size: 6, count: 4, dirs: [ACROSS, DOWN] },
    { id: 'medium', title: 'Medium', size: 8, count: 6, dirs: [ACROSS, DOWN] },
    { id: 'hard', title: 'Hard', size: 10, count: 8, dirs: [ACROSS, DOWN, DIAG_DOWN, DIAG_UP] }
  ];

  /** Starting level per age group (shown from 4–5 up). */
  const DEFAULT_FOR_AGE = { '2-3': 'easy', '4-5': 'easy', '6-8': 'medium' };

  /** Word lists by theme; every word has a picture. [word, art] */
  const THEMES = [
    { id: 'animals', title: 'Animals', words: [['cat', A('cat')], ['dog', A('dog')], ['pig', A('pig')], ['cow', A('cow')], ['hen', A('hen')], ['duck', A('duck')], ['fox', A('fox')], ['owl', A('owl')], ['fish', O('fish')], ['frog', A('frog')], ['bear', A('bear')], ['lion', A('lion')], ['sheep', A('sheep')], ['mouse', A('mouse')], ['zebra', X('zebra')], ['panda', A('panda')]] },
    { id: 'food', title: 'Food', words: [['egg', O('egg')], ['jam', X('jam')], ['bun', X('bun')], ['corn', O('corn')], ['apple', O('apple')], ['pizza', O('pizza')], ['honey', O('honey')], ['cheese', O('cheese')], ['banana', O('banana')], ['carrot', O('carrot')], ['cookie', O('cookie')], ['cupcake', O('cupcake')]] },
    { id: 'things', title: 'Things', words: [['sun', X('sun')], ['car', O('car')], ['van', X('van')], ['kite', O('kite')], ['boat', X('boat')], ['ball', O('ball')], ['moon', X('moon')], ['star', O('star')], ['shoe', X('shoe')], ['tent', O('tent')], ['clock', O('clock')], ['igloo', X('igloo')], ['window', O('window')], ['balloon', O('balloon')], ['umbrella', O('umbrella')]] }
  ];

  const levelById = (id) => LEVELS.find((l) => l.id === id) || LEVELS[0];
  const themeById = (id) => THEMES.find((t) => t.id === id) || THEMES[0];

  /** Fisher–Yates shuffle of a copy. */
  function shuffle(list, rng) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  /**
   * Tries to place every word in an empty grid.
   * @returns {{grid: string[][], placed: Array}|null} null when the words didn't fit this time
   */
  function tryPlace(words, size, dirs, rng) {
    const grid = Array.from({ length: size }, () => Array(size).fill(''));
    const placed = [];
    for (const [word, art] of words) {
      const W = word.toUpperCase();
      let ok = false;
      for (let attempt = 0; attempt < 200 && !ok; attempt++) {
        const [dr, dc] = dirs[Math.floor(rng() * dirs.length)];
        const r0 = Math.floor(rng() * size), c0 = Math.floor(rng() * size);
        const cells = W.split('').map((_, k) => [r0 + dr * k, c0 + dc * k]);
        if (!cells.every(([r, c]) => r >= 0 && r < size && c >= 0 && c < size)) continue;
        // A cell may be shared only when both words need the same letter there.
        if (!cells.every(([r, c], k) => grid[r][c] === '' || grid[r][c] === W[k])) continue;
        cells.forEach(([r, c], k) => { grid[r][c] = W[k]; });
        placed.push({ word, art, cells, found: false });
        ok = true;
      }
      if (!ok) return null;
    }
    return { grid, placed };
  }

  /** How many times a word reads forwards in the grid along the given directions. */
  function countWord(grid, W, dirs) {
    const n = grid.length;
    let count = 0;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) for (const [dr, dc] of dirs) {
      let k = 0;
      while (k < W.length) {
        const y = r + dr * k, x = c + dc * k;
        if (y < 0 || x < 0 || y >= n || x >= n || grid[y][x] !== W[k]) break;
        k++;
      }
      if (k === W.length) count++;
    }
    return count;
  }

  /**
   * Makes a new puzzle.
   * @param {() => number} rng random source in [0, 1)
   * @param {string} levelId easy | medium | hard
   * @param {string} themeId animals | food | things
   * @returns {object} game state
   */
  function newGame(rng, levelId, themeId) {
    const level = levelById(levelId), theme = themeById(themeId);
    const fits = theme.words.filter(([w]) => w.length <= level.size);
    for (let round = 0; round < 100; round++) {
      // Longest words go in first; they are the hardest to fit.
      const picked = shuffle(fits, rng).slice(0, level.count).sort((a, b) => b[0].length - a[0].length);
      const res = tryPlace(picked, level.size, level.dirs, rng);
      if (!res) continue;
      const letters = 'ABCDEFGHIJKLMNOPRSTUW';
      const grid = res.grid.map((row) => row.map((ch) => ch || letters[Math.floor(rng() * letters.length)]));
      // The random letters must not spell a list word a second time somewhere else.
      if (res.placed.some((p) => countWord(grid, p.word.toUpperCase(), level.dirs) > 1)) continue;
      return { level: level.id, theme: theme.id, size: level.size, grid, words: res.placed, sel: null, misses: 0, last: null, status: 'playing' };
    }
    throw new Error('Could not build a word search');
  }

  /**
   * The cells on the straight line from a to b (across, down or diagonal), or null if a and b
   * aren't on one line.
   */
  function lineCells(a, b) {
    const dr = Math.sign(b[0] - a[0]), dc = Math.sign(b[1] - a[1]);
    const len = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
    const straight = a[0] === b[0] || a[1] === b[1] || Math.abs(b[0] - a[0]) === Math.abs(b[1] - a[1]);
    if (!straight) return null;
    return Array.from({ length: len + 1 }, (_, k) => [a[0] + dr * k, a[1] + dc * k]);
  }

  const sameCells = (x, y) => x.length === y.length && x.every(([r, c], k) => r === y[k][0] && c === y[k][1]);

  /**
   * Taps a letter. The first tap marks a start; the second marks the end and checks the line between
   * them against the words not found yet (from either end). Tapping the start again clears it.
   * @param {object} s state
   * @param {number} r row
   * @param {number} c column
   * @returns {object} new state; `last` is { found: word } or { miss: true } after a second tap
   */
  function tap(s, r, c) {
    if (s.status !== 'playing' || r < 0 || c < 0 || r >= s.size || c >= s.size) return s;
    if (!s.sel) return { ...s, sel: [r, c], last: null };
    if (s.sel[0] === r && s.sel[1] === c) return { ...s, sel: null, last: null };
    const line = lineCells(s.sel, [r, c]);
    const hit = line && s.words.find((w) => !w.found && (sameCells(w.cells, line) || sameCells(w.cells, line.slice().reverse())));
    if (!hit) return { ...s, sel: null, misses: s.misses + 1, last: { miss: true } };
    const words = s.words.map((w) => (w === hit ? { ...w, found: true } : w));
    const done = words.every((w) => w.found);
    return { ...s, words, sel: null, last: { found: hit.word }, status: done ? 'done' : 'playing' };
  }

  /** Index of the found word covering a cell (for colouring), or -1. */
  function foundAt(s, r, c) {
    return s.words.findIndex((w) => w.found && w.cells.some(([y, x]) => y === r && x === c));
  }

  /** Stars for a finished puzzle: 3 with at most 1 miss, 2 with up to 4, else 1. */
  const stars = (s) => (s.misses <= 1 ? 3 : s.misses <= 4 ? 2 : 1);

  /** Every line the game can say (for the recorded narrator, tools/phrases.js). */
  function lines() {
    const out = ['Find the words! Tap the first letter, then the last letter.', 'Keep looking!'];
    for (const t of THEMES) for (const [w] of t.words) out.push(`${w}!`);
    for (const n of [1, 2, 3]) out.push(`You found them all! ${n} star${n > 1 ? 's' : ''}!`);
    return out;
  }

  return { LEVELS, THEMES, DEFAULT_FOR_AGE, levelById, themeById, newGame, countWord, lineCells, tap, foundAt, stars, lines };
});
