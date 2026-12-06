/**
 * Tests for the word game: word list quality, guessing, winning and losing, hints, stars,
 * avoiding recent words, and the narrator lines.
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const W = require('./words.js');
const TT = require('./logic.js');

const play = (s, letters) => letters.split('').reduce(W.guess, s);
const game = (word, levelId = 'medium') => ({ ...W.newGame(() => 0, levelId), word, meaning: 'm', guessed: W.levelById(levelId).firstLetter ? [word[0]] : [] });

test('word lists: lower-case letters only, right lengths per level, no duplicates, every word has a meaning', () => {
  const all = [];
  for (const [lv, list] of Object.entries(W.WORDS)) {
    assert.ok(list.length >= 25, `${lv} has plenty of words`);
    for (const [w, m] of list) {
      assert.match(w, /^[a-z]+$/, w);
      assert.ok(m.length > 10 && /[.!?]$/.test(m), `${w} has a sentence meaning`);
      assert.ok(!m.toLowerCase().includes(w), `the meaning of ${w} doesn't give the word away`);
      all.push(w);
    }
  }
  assert.ok(W.WORDS.easy.every(([w]) => w.length === 3));
  assert.ok(W.WORDS.medium.every(([w]) => w.length >= 4 && w.length <= 5));
  assert.ok(W.WORDS.hard.every(([w]) => w.length >= 6));
  assert.equal(new Set(all).size, all.length, 'no word appears twice');
});

test('easy games start with the first letter shown', () => {
  const s = W.newGame(TT.makeRng(1), 'easy');
  assert.deepEqual(s.guessed, [s.word[0]]);
  assert.deepEqual(W.newGame(TT.makeRng(1), 'hard').guessed, []);
});

test('right letters fill every matching blank; finding them all wins', () => {
  let s = game('apple');
  s = W.guess(s, 'P');
  assert.deepEqual(W.masked(s), ['', 'p', 'p', '', '']);
  s = play(s, 'ale');
  assert.equal(s.status, 'won');
  assert.equal(W.starsFor(s), 3);
});

test('wrong letters cost a balloon; running out loses and shows the word', () => {
  let s = game('cake', 'hard');
  s = play(s, 'zxqvwy');
  assert.equal(s.status, 'lost');
  assert.equal(W.balloonsLeft(s), 0);
  assert.deepEqual(W.masked(s), ['c', 'a', 'k', 'e'], 'the word is shown when the game is lost');
  assert.equal(W.starsFor(s), 0);
});

test('repeated, invalid and after-the-end guesses change nothing', () => {
  let s = game('frog');
  s = W.guess(s, 'z');
  assert.equal(W.guess(s, 'z'), s, 'same wrong letter twice');
  assert.equal(W.guess(s, '1'), s, 'not a letter');
  const won = play(s, 'frog');
  assert.equal(W.guess(won, 'q'), won, 'game over');
});

test('meaning hint is free; letter hint costs a balloon and never uses the last one', () => {
  let s = game('rocket', 'hard');
  s = W.showMeaning(s);
  assert.ok(s.shownMeaning);
  assert.equal(W.balloonsLeft(s), 6);
  s = W.giveLetter(s);
  assert.deepEqual(W.masked(s), ['r', '', '', '', '', '']);
  assert.equal(W.balloonsLeft(s), 5);
  s = play(s, 'zxqv'); // 4 wrong + 1 letter hint: 1 balloon left
  assert.equal(W.balloonsLeft(s), 1);
  assert.equal(W.canGiveLetter(s), false, 'the last balloon is never spent on a hint');
  assert.equal(W.giveLetter(s), s);
  assert.equal(s.status, 'playing');
});

test('a letter hint never finishes the word for the child', () => {
  let s = play(game('cat'), 'ca'); // only "t" left
  assert.equal(W.canGiveLetter(s), false);
  assert.equal(W.giveLetter(s), s);
});

test('stars go down with wrong guesses and letter hints', () => {
  assert.equal(W.starsFor(play(game('duck'), 'zduck')), 3);
  assert.equal(W.starsFor(play(game('duck'), 'zyxduck')), 2);
  assert.equal(W.starsFor(play(game('duck'), 'zyxwduck')), 1);
});

test('recent words are avoided while there are others', () => {
  const recent = W.WORDS.easy.slice(0, -1).map(([w]) => w);
  for (let seed = 1; seed < 20; seed++) assert.equal(W.newGame(TT.makeRng(seed), 'easy', recent).word, W.WORDS.easy.at(-1)[0]);
});

test('narrator lines cover every word', () => {
  const lines = new Set(W.allSpoken());
  for (const list of Object.values(W.WORDS)) for (const [w, m] of list) {
    const s = { word: w };
    assert.ok(lines.has(m) && lines.has(W.lines.start(s)) && lines.has(W.lines.won(s)) && lines.has(W.lines.lost(s)), w);
  }
});
