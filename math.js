/**
 * Tiny Thinkers — Math practice: addition, subtraction, multiplication and division, written the way
 * they are on a worksheet: numbers stacked in a column, right-aligned, the sign on the last line, a rule,
 * and an answer box. Pure logic, no DOM.
 *
 * A round is ROUND_SIZE questions of one operation (or a mix) at one level:
 *   Easy    + and − within 10; × and ÷ with tables up to 5 × 5             (counting dots for + and −)
 *   Medium  + and − within 20; × and ÷ with tables up to 10 × 5
 *   Hard    three 2-digit numbers to add; 3-digit − 2/3-digit; 2-digit × 1-digit; 2-digit ÷ 1-digit
 *   Super   four numbers up to 5 digits to add; 5-digit − 4-digit; 3-digit × 1-digit or 2-digit × 2-digit;
 *           3-digit ÷ 1-digit
 * Subtraction never goes below zero and division always comes out exact (no remainders).
 * Questions in a round don't repeat.
 *
 * Patterns: data-driven level table + one generator per operation (Strategy), with an injected random
 * number generator so rounds are reproducible in tests.
 *
 * UMD: Node (tests) and browser (inlined).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TTMath = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /** Questions per round. */
  const ROUND_SIZE = 10;

  /** Levels. `digits` is the longest answer that can come up (sizes the answer box, limits typing). */
  const LEVELS = [
    { id: 'easy', title: 'Easy', digits: 2, dots: true },
    { id: 'medium', title: 'Medium', digits: 2, dots: false },
    { id: 'hard', title: 'Hard', digits: 3, dots: false },
    { id: 'super', title: 'Super', digits: 6, dots: false }
  ];

  /** Operations; "mix" draws each question from the four. */
  const OPS = [
    { id: 'add', title: 'Add', sign: '+', word: 'plus' },
    { id: 'sub', title: 'Subtract', sign: '−', word: 'minus' },
    { id: 'mul', title: 'Multiply', sign: '×', word: 'times' },
    { id: 'div', title: 'Divide', sign: '÷', word: 'divided by' },
    { id: 'mix', title: 'Mix', sign: '?', word: '' }
  ];
  const SINGLE_OPS = ['add', 'sub', 'mul', 'div'];

  /** Starting level per age group (the child or a grown-up can change it). */
  const DEFAULT_FOR_AGE = { '2-3': 'easy', '4-5': 'easy', '6-8': 'medium' };

  const levelById = (id) => LEVELS.find((l) => l.id === id) || LEVELS[0];
  const opById = (id) => OPS.find((o) => o.id === id) || OPS[0];

  /** Integer in [lo, hi] from rng() in [0, 1). */
  const between = (rng, lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));

  /** A number with exactly `d` digits. */
  const ofDigits = (rng, d) => between(rng, d === 1 ? 1 : 10 ** (d - 1), 10 ** d - 1);

  /** Two numbers that add up to at most `max`. */
  function sumWithin(rng, max) {
    const a = between(rng, 0, max);
    return [a, between(rng, 0, max - a)];
  }

  /** a − b with 0 ≤ b ≤ a ≤ max. */
  function diffWithin(rng, max) {
    const a = between(rng, 1, max);
    return [a, between(rng, 0, a)];
  }

  /** A table fact: [table, times] for × ; ÷ uses it backwards (product ÷ table). */
  const fact = (rng, tables, times) => [between(rng, 1, tables), between(rng, 1, times)];

  /**
   * Operand rules per operation and level (Strategy pattern): each returns the list of numbers, top to
   * bottom, as they appear in the column.
   */
  const OPERANDS = {
    add: {
      easy: (rng) => sumWithin(rng, 10),
      medium: (rng) => sumWithin(rng, 20),
      hard: (rng) => [ofDigits(rng, 2), ofDigits(rng, 2), ofDigits(rng, 2)],
      // Like a worksheet: a big number on top, then smaller ones of mixed lengths.
      super: (rng) => [ofDigits(rng, 5), ofDigits(rng, 4), ofDigits(rng, between(rng, 2, 3)), ofDigits(rng, 4)]
    },
    sub: {
      easy: (rng) => diffWithin(rng, 10),
      medium: (rng) => diffWithin(rng, 20),
      hard: (rng) => { const a = ofDigits(rng, 3); return [a, between(rng, 10, a)]; },
      super: (rng) => [ofDigits(rng, 5), ofDigits(rng, 4)]
    },
    mul: {
      easy: (rng) => fact(rng, 5, 5),
      medium: (rng) => fact(rng, 10, 5),
      hard: (rng) => [ofDigits(rng, 2), between(rng, 2, 9)],
      super: (rng) => (rng() < 0.5 ? [ofDigits(rng, 3), between(rng, 2, 9)] : [ofDigits(rng, 2), ofDigits(rng, 2)])
    },
    div: {
      easy: (rng) => { const [t, x] = fact(rng, 5, 5); return [t * x, t]; },
      medium: (rng) => { const [t, x] = fact(rng, 10, 5); return [t * x, t]; },
      hard: (rng) => { const d = between(rng, 2, 9), q = between(rng, Math.ceil(10 / d), Math.floor(99 / d)); return [d * q, d]; },
      super: (rng) => { const d = between(rng, 2, 9), q = between(rng, Math.ceil(100 / d), Math.floor(999 / d)); return [d * q, d]; }
    }
  };

  /** The answer for an operation over its numbers (left to right, like the column). */
  function compute(opId, nums) {
    switch (opId) {
      case 'add': return nums.reduce((s, n) => s + n, 0);
      case 'sub': return nums.slice(1).reduce((s, n) => s - n, nums[0]);
      case 'mul': return nums.reduce((s, n) => s * n, 1);
      case 'div': return nums.slice(1).reduce((s, n) => s / n, nums[0]);
      default: throw new Error(`Unknown operation: ${opId}`);
    }
  }

  /** A number with thousands separators: 74609 → "74,609". */
  const format = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

  /** What the narrator says, e.g. "What is 7 plus 5?" (numbers without separators below 1,000). */
  const spoken = (opId, nums) => `What is ${nums.map(format).join(` ${opById(opId).word} `)}?`;

  /**
   * One question.
   * @param {() => number} rng random numbers in [0, 1)
   * @param {string} opId 'add' | 'sub' | 'mul' | 'div' (not 'mix')
   * @param {string} levelId level id
   * @returns {{ op: string, nums: number[], answer: number, say: string, key: string, dots: boolean }}
   */
  function makeQuestion(rng, opId, levelId) {
    const lv = levelById(levelId), op = opById(opId);
    if (!OPERANDS[op.id]) throw new Error(`Not a single operation: ${opId}`);
    const nums = OPERANDS[op.id][lv.id](rng);
    return {
      op: op.id, nums, answer: compute(op.id, nums),
      say: spoken(op.id, nums),
      key: `${op.id}:${nums.join(':')}`,
      dots: lv.dots && (op.id === 'add' || op.id === 'sub')
    };
  }

  /**
   * The column as rows, top to bottom: every number right-aligned, with the sign beside the last one.
   * @returns {{ sign: string, text: string }[]}
   */
  const column = (q) => q.nums.map((n, i) => ({ sign: i === q.nums.length - 1 ? opById(q.op).sign : '', text: format(n) }));

  /**
   * A round of distinct questions.
   * @param {() => number} rng
   * @param {string} opId 'add' | 'sub' | 'mul' | 'div' | 'mix'
   * @param {string} levelId
   * @param {number} [size]
   */
  function makeRound(rng, opId, levelId, size = ROUND_SIZE) {
    const ops = opId === 'mix' ? SINGLE_OPS : [opById(opId).id];
    const out = [], seen = new Set();
    for (let tries = 0; out.length < size && tries < size * 50; tries++) {
      const q = makeQuestion(rng, ops[out.length % ops.length], levelId);
      if (seen.has(q.key)) continue;
      seen.add(q.key); out.push(q);
    }
    return out;
  }

  /** True when the typed text is the right answer (spaces and thousands commas ignored). */
  function check(q, typed) {
    const t = String(typed).replace(/[\s,]/g, '');
    return t !== '' && /^\d+$/.test(t) && Number(t) === q.answer;
  }

  /** Longest answer that can come up at a level. */
  const maxDigits = (levelId) => levelById(levelId).digits;

  /** Stars for a finished round: 3 for 9–10 right first time, 2 for 6–8, otherwise 1. */
  const starsFor = (firstTry, size = ROUND_SIZE) => (firstTry >= size - 1 ? 3 : firstTry >= Math.ceil(size * 0.6) ? 2 : 1);

  /**
   * Every question an Easy or Medium level can produce, as spoken lines (for pre-recording the narrator;
   * Hard and Super are read by the device voice).
   */
  function allSpoken(levelId) {
    const lv = levelById(levelId).id;
    if (lv !== 'easy' && lv !== 'medium') throw new Error('Only Easy and Medium are pre-recorded');
    const max = lv === 'easy' ? 10 : 20, tables = lv === 'easy' ? 5 : 10, times = 5, lines = new Set();
    for (let a = 0; a <= max; a++) for (let b = 0; a + b <= max; b++) lines.add(spoken('add', [a, b]));
    for (let a = 1; a <= max; a++) for (let b = 0; b <= a; b++) lines.add(spoken('sub', [a, b]));
    for (let t = 1; t <= tables; t++) for (let x = 1; x <= times; x++) { lines.add(spoken('mul', [t, x])); lines.add(spoken('div', [t * x, t])); }
    return [...lines];
  }

  /** Remembers the best score per operation and level: { 'add:easy': 10, … }. Returns a new object. */
  function recordBest(best, opId, levelId, firstTry) {
    const key = `${opId}:${levelId}`, prev = (best || {})[key] || 0;
    return firstTry > prev ? { ...(best || {}), [key]: firstTry } : { ...(best || {}) };
  }

  return { ROUND_SIZE, LEVELS, OPS, DEFAULT_FOR_AGE, levelById, opById, makeQuestion, makeRound, column, compute, format, check, maxDigits, starsFor, allSpoken, recordBest, spoken };
});
