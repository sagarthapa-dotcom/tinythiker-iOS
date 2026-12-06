/**
 * Tests for math practice: level rules for all four operations, exact division, no negative answers,
 * the worksheet column, distinct questions per round, mixing, answer checking, stars, best scores and the
 * list of lines to pre-record.
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('./math.js');
const TT = require('./logic.js');

const roundsFor = (op, level, n = 40) => Array.from({ length: n }, (_, s) => M.makeRound(TT.makeRng(s + 1), op, level)).flat();
const digits = (n) => String(n).length;

test('answers are always right, never negative, and division is always exact', () => {
  for (const lv of M.LEVELS) for (const op of ['add', 'sub', 'mul', 'div']) {
    for (const q of roundsFor(op, lv.id)) {
      assert.equal(q.answer, M.compute(op, q.nums), `${lv.id} ${q.key}`);
      assert.ok(Number.isInteger(q.answer) && q.answer >= 0, `${lv.id} ${q.key}`);
      assert.ok(digits(q.answer) <= lv.digits, `${lv.id} ${q.key}: answer fits the answer box`);
      if (op === 'div') assert.ok(q.nums[1] > 0 && q.nums[0] % q.nums[1] === 0, `${q.key} divides exactly`);
    }
  }
});

test('Easy and Medium stay small', () => {
  for (const q of roundsFor('add', 'easy')) assert.ok(q.answer <= 10);
  for (const q of roundsFor('add', 'medium')) assert.ok(q.answer <= 20);
  for (const q of roundsFor('mul', 'easy')) assert.ok(q.nums.every((n) => n <= 5));
  for (const q of roundsFor('div', 'medium')) assert.ok(q.nums[1] <= 10 && q.answer <= 5);
});

test('Hard and Super look like the worksheet: more and bigger numbers', () => {
  for (const q of roundsFor('add', 'hard')) assert.ok(q.nums.length === 3 && q.nums.every((n) => digits(n) === 2));
  for (const q of roundsFor('add', 'super')) {
    assert.equal(q.nums.length, 4);
    assert.equal(digits(q.nums[0]), 5, 'a five-digit number on top');
  }
  for (const q of roundsFor('sub', 'super')) assert.ok(digits(q.nums[0]) === 5 && digits(q.nums[1]) === 4);
  for (const q of roundsFor('div', 'super')) assert.ok(digits(q.nums[0]) === 3 && digits(q.nums[1]) === 1 && q.answer >= 10);
});

test('the column: numbers right-aligned with commas, sign on the last line', () => {
  const q = { op: 'add', nums: [74609, 7229, 128, 1663], answer: 83629 };
  assert.deepEqual(M.column(q), [
    { sign: '', text: '74,609' }, { sign: '', text: '7,229' }, { sign: '', text: '128' }, { sign: '+', text: '1,663' }
  ]);
  assert.equal(M.compute('add', q.nums), 83629);
  assert.equal(M.column({ op: 'div', nums: [84, 7] })[1].sign, '÷');
  assert.equal(M.format(1234567), '1,234,567');
});

test('a round has ROUND_SIZE distinct questions; mix uses all four operations', () => {
  for (const op of ['add', 'sub', 'mul', 'div', 'mix']) for (const lv of M.LEVELS) {
    const r = M.makeRound(TT.makeRng(7), op, lv.id);
    assert.equal(r.length, M.ROUND_SIZE, `${op} ${lv.id}`);
    assert.equal(new Set(r.map((q) => q.key)).size, r.length, `${op} ${lv.id} has no repeats`);
  }
  assert.deepEqual(new Set(M.makeRound(TT.makeRng(3), 'mix', 'easy').map((q) => q.op)), new Set(['add', 'sub', 'mul', 'div']));
});

test('rounds are reproducible from the seed', () => {
  assert.deepEqual(M.makeRound(TT.makeRng(42), 'mix', 'super'), M.makeRound(TT.makeRng(42), 'mix', 'super'));
});

test('spoken line and counting dots', () => {
  assert.equal(M.spoken('div', [12, 3]), 'What is 12 divided by 3?');
  assert.equal(M.spoken('add', [74609, 128]), 'What is 74,609 plus 128?');
  assert.ok(roundsFor('add', 'easy', 5).every((q) => q.dots));
  assert.ok(roundsFor('div', 'easy', 5).every((q) => !q.dots));
  assert.ok(roundsFor('add', 'medium', 5).every((q) => !q.dots));
  assert.throws(() => M.makeQuestion(() => 0.5, 'mix', 'easy'));
});

test('answers are checked as whole numbers, commas allowed', () => {
  const q = { answer: 83629 };
  assert.ok(M.check(q, '83629') && M.check(q, '83,629') && M.check(q, ' 83629 '));
  assert.ok(!M.check(q, '') && !M.check(q, '8362') && !M.check(q, '83629.0') && !M.check(q, 'abc'));
  assert.ok(M.check({ answer: 0 }, '0') && !M.check({ answer: 0 }, ''));
});

test('stars and best scores', () => {
  assert.deepEqual([10, 9, 8, 6, 5, 0].map((n) => M.starsFor(n)), [3, 3, 2, 2, 1, 1]);
  let best = M.recordBest({}, 'div', 'easy', 7);
  best = M.recordBest(best, 'div', 'easy', 5);
  assert.deepEqual(best, { 'div:easy': 7 }, 'keeps the higher score');
});

test('every Easy and Medium question has a spoken line to pre-record', () => {
  const lines = new Set([...M.allSpoken('easy'), ...M.allSpoken('medium')]);
  for (const lv of ['easy', 'medium']) for (const op of ['add', 'sub', 'mul', 'div']) {
    for (const q of roundsFor(op, lv, 20)) assert.ok(lines.has(q.say), q.say);
  }
  assert.throws(() => M.allSpoken('super'));
});
