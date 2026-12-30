/**
 * Teeny-tiny Thinkers — Maze: help an animal find its way to its food. Pure logic, no DOM.
 *
 * Every maze is made fresh (a "perfect" maze: exactly one path between any two cells, so there is
 * always a way and never a loop). The animal starts top-left and its food waits bottom-right.
 *
 * Moving is made for small hands: arrow buttons, a swipe, the keyboard, or a tap on a cell in the same
 * row or column (the animal walks there in a straight line until a wall stops it). A Hint button lights
 * up the next step on the way. Stars count how close the walk was to the shortest way.
 *
 * Pattern: Reducer — every action returns a NEW state; the page only renders the state it holds.
 * Maze building: iterative depth-first search ("recursive backtracker").
 *
 * UMD: Node (tests) and browser (inlined).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TTMaze = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /** Levels, smallest first. Size is rows × columns. */
  const LEVELS = [
    { id: 'tiny', title: 'Tiny', rows: 3, cols: 4 },
    { id: 'easy', title: 'Easy', rows: 5, cols: 6 },
    { id: 'medium', title: 'Medium', rows: 8, cols: 9 },
    { id: 'hard', title: 'Hard', rows: 12, cols: 12 }
  ];

  /** Starting level per age group. */
  const DEFAULT_FOR_AGE = { '2-3': 'tiny', '4-5': 'easy', '6-8': 'medium' };

  /** Who walks the maze and what they are looking for. [animal, food art, food word] */
  const PAIRS = [
    [{ t: 'animal', s: 'dog', baby: true }, { t: 'obj', o: 'bone' }, 'puppy', 'bone'],
    [{ t: 'animal', s: 'rabbit', baby: true }, { t: 'obj', o: 'carrot' }, 'bunny', 'carrot'],
    [{ t: 'animal', s: 'monkey' }, { t: 'obj', o: 'banana' }, 'monkey', 'banana'],
    [{ t: 'animal', s: 'mouse' }, { t: 'obj', o: 'cheese' }, 'mouse', 'cheese'],
    [{ t: 'animal', s: 'bear' }, { t: 'obj', o: 'honey' }, 'bear', 'honey'],
    [{ t: 'animal', s: 'panda' }, { t: 'obj', o: 'bamboo' }, 'panda', 'bamboo']
  ].map(([who, goal, whoName, goalName]) => ({ who, goal, whoName, goalName }));

  /** The four directions: row step, column step, the wall it goes through and the wall on the other side. */
  const DIRS = {
    up: { dr: -1, dc: 0, wall: 'n', back: 's' },
    right: { dr: 0, dc: 1, wall: 'e', back: 'w' },
    down: { dr: 1, dc: 0, wall: 's', back: 'n' },
    left: { dr: 0, dc: -1, wall: 'w', back: 'e' }
  };

  const levelById = (id) => LEVELS.find((l) => l.id === id) || LEVELS[0];

  /**
   * Builds a perfect maze: every cell starts walled in, then a random walk knocks walls down,
   * backing up when it gets stuck, until every cell has been visited.
   * @returns {Array<Array<{n:boolean,e:boolean,s:boolean,w:boolean}>>} cells; true = open (no wall)
   */
  function carve(rows, cols, rng) {
    const cells = Array.from({ length: rows }, () => Array.from({ length: cols }, () => ({ n: false, e: false, s: false, w: false })));
    const seen = Array.from({ length: rows }, () => Array(cols).fill(false));
    const stack = [[0, 0]];
    seen[0][0] = true;
    while (stack.length) {
      const [r, c] = stack[stack.length - 1];
      const options = Object.values(DIRS).filter((d) => {
        const y = r + d.dr, x = c + d.dc;
        return y >= 0 && x >= 0 && y < rows && x < cols && !seen[y][x];
      });
      if (!options.length) { stack.pop(); continue; }
      const d = options[Math.floor(rng() * options.length)];
      const y = r + d.dr, x = c + d.dc;
      cells[r][c][d.wall] = true;
      cells[y][x][d.back] = true;
      seen[y][x] = true;
      stack.push([y, x]);
    }
    return cells;
  }

  /**
   * Shortest path between two cells (breadth-first search through open walls).
   * @returns {number[][]} cells from `from` to `to`, both included
   */
  function shortestPath(cells, from, to) {
    const rows = cells.length, cols = cells[0].length;
    const prev = new Map();
    const key = (r, c) => r * cols + c;
    const queue = [from];
    prev.set(key(...from), null);
    while (queue.length) {
      const [r, c] = queue.shift();
      if (r === to[0] && c === to[1]) break;
      for (const d of Object.values(DIRS)) {
        if (!cells[r][c][d.wall]) continue;
        const y = r + d.dr, x = c + d.dc;
        if (y < 0 || x < 0 || y >= rows || x >= cols || prev.has(key(y, x))) continue;
        prev.set(key(y, x), [r, c]);
        queue.push([y, x]);
      }
    }
    const path = [];
    for (let at = to; at; at = prev.get(key(...at))) path.unshift(at);
    return path;
  }

  /**
   * Makes a new maze game.
   * @param {() => number} rng random source in [0, 1)
   * @param {string} levelId tiny | easy | medium | hard
   * @returns {object} game state
   */
  function newMaze(rng, levelId) {
    const level = levelById(levelId);
    const cells = carve(level.rows, level.cols, rng);
    const start = [0, 0], goal = [level.rows - 1, level.cols - 1];
    const pair = PAIRS[Math.floor(rng() * PAIRS.length)];
    const shortest = shortestPath(cells, start, goal).length - 1;
    return { level: level.id, rows: level.rows, cols: level.cols, cells, pos: start, goal, pair, trail: [start], moves: 0, shortest, hints: 0, status: 'playing' };
  }

  /** True when the animal can step from its cell in direction `dir`. */
  const canMove = (s, dir) => !!DIRS[dir] && s.cells[s.pos[0]][s.pos[1]][DIRS[dir].wall];

  /**
   * One step in a direction. A wall means nothing happens (bumped: true, so the page can wobble).
   * @param {object} s state
   * @param {string} dir up | right | down | left
   * @returns {object} new state
   */
  function move(s, dir) {
    if (s.status !== 'playing' || !DIRS[dir]) return s;
    if (!canMove(s, dir)) return { ...s, bumped: true };
    const pos = [s.pos[0] + DIRS[dir].dr, s.pos[1] + DIRS[dir].dc];
    // Walking back over the trail shortens it, so the trail always shows the way from the start.
    const back = s.trail.length > 1 && s.trail[s.trail.length - 2][0] === pos[0] && s.trail[s.trail.length - 2][1] === pos[1];
    const trail = back ? s.trail.slice(0, -1) : [...s.trail, pos];
    const done = pos[0] === s.goal[0] && pos[1] === s.goal[1];
    return { ...s, pos, trail, moves: s.moves + 1, bumped: false, status: done ? 'done' : 'playing' };
  }

  /**
   * Walks toward a tapped cell in the same row or column, step by step, until it arrives or a wall
   * is in the way. A tap anywhere else does nothing.
   */
  function walkTo(s, r, c) {
    if (s.status !== 'playing') return s;
    let dir = null;
    if (r === s.pos[0] && c !== s.pos[1]) dir = c > s.pos[1] ? 'right' : 'left';
    else if (c === s.pos[1] && r !== s.pos[0]) dir = r > s.pos[0] ? 'down' : 'up';
    if (!dir) return s;
    let n = s;
    while (n.status === 'playing' && (n.pos[0] !== r || n.pos[1] !== c) && canMove(n, dir)) n = move(n, dir);
    return n === s ? { ...s, bumped: true } : n;
  }

  /** The direction of the next step on the shortest way to the food (for the Hint button). */
  function hint(s) {
    const path = shortestPath(s.cells, s.pos, s.goal);
    if (path.length < 2) return null;
    const [r, c] = path[1];
    return Object.keys(DIRS).find((k) => s.pos[0] + DIRS[k].dr === r && s.pos[1] + DIRS[k].dc === c) || null;
  }

  /** Records that a hint was used. */
  const usedHint = (s) => ({ ...s, hints: s.hints + 1 });

  /** Stars: 3 for (nearly) the shortest way with no hints, 2 for a good walk, else 1. */
  function stars(s) {
    const extra = s.moves - s.shortest;
    if (extra <= Math.max(2, s.shortest * 0.2) && s.hints === 0) return 3;
    if (extra <= s.shortest) return 2;
    return 1;
  }

  /** Every line the game can say (for the recorded narrator, tools/phrases.js). */
  function lines() {
    const out = ['Oops, a wall!', 'Try this way!'];
    for (const p of PAIRS) out.push(`Help the ${p.whoName} find the ${p.goalName}!`, `Yum! The ${p.whoName} found the ${p.goalName}!`);
    return out;
  }

  return { LEVELS, DEFAULT_FOR_AGE, PAIRS, DIRS, levelById, carve, shortestPath, newMaze, canMove, move, walkTo, hint, usedHint, stars, lines };
});
