/**
 * Tests for the Spelling bee (spelling.js): word lists, scrambling, spelling a word right, a wrong
 * try and a retry, the answer shown after the last try, Undo, stars, and the narrator lines.
 * Run: node --test
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('./spelling.js');
const TT = require('./logic.js');

const rng = (seed = 7) => TT.makeRng(seed);

/** Taps the tray tiles that spell `letters`, in order, starting from state `s`. */
function spell(s, letters) {
  for (const ch of letters) {
    const w = S.current(s);
    const k = w.tray.findIndex((t, idx) => t === ch && !s.typed.includes(idx));
    assert.ok(k >= 0, `letter ${ch} is in the tray`);
    s = S.tap(s, k);
  }
  return s;
}

test('word lists: four levels, lower-case words of the right length, sentences that use each word', () => {
  assert.deepEqual(S.LEVELS.map((l) => l.id), ['easy', 'medium', 'hard', 'hardest']);
  const lengths = { easy: [3, 3], medium: [4, 4], hard: [5, 5], hardest: [7, 9] };
  const all = [];
  for (const [lv, list] of Object.entries(S.WORDS)) {
    assert.ok(list.length >= 10, `${lv} has enough words for two different games`);
    for (const [w, sentence] of list) {
      assert.match(w, /^[a-z]+$/, w);
      assert.ok(w.length >= lengths[lv][0] && w.length <= lengths[lv][1], `${w} fits ${lv}`);
      assert.ok(/[.!?]$/.test(sentence) && sentence.toLowerCase().includes(w), `the sentence for ${w} uses it`);
      all.push(w);
    }
  }
  assert.equal(new Set(all).size, all.length, 'no word appears twice');
});

test('scramble: same letters, never the word itself', () => {
  for (const list of Object.values(S.WORDS)) {
    for (const [w] of list) {
      for (let seed = 1; seed <= 20; seed++) {
        const out = S.scramble(w, rng(seed));
        assert.equal(out.slice().sort().join(''), w.split('').sort().join(''), w);
        assert.notEqual(out.join(''), w, `${w} starts mixed up`);
      }
    }
  }
});

test('a new game has five different words from the chosen level, and avoids recent words', () => {
  const g = S.newGame(rng(), 'medium');
  assert.equal(g.words.length, S.WORDS_PER_GAME);
  assert.equal(new Set(g.words.map((w) => w.word)).size, 5);
  assert.ok(g.words.every((w) => w.word.length === 4));
  const recent = S.WORDS.easy.slice(0, 7).map(([w]) => w);
  const g2 = S.newGame(rng(3), 'easy', recent);
  assert.ok(g2.words.every((w) => !recent.includes(w.word)), 'fresh words when there are enough');
  assert.equal(S.newGame(rng(), 'nonsense').level, 'easy', 'unknown level falls back to Easy');
});

test('spelling a word right on the first try, then moving on', () => {
  let s = S.newGame(rng(), 'easy');
  const word = S.current(s).word;
  s = spell(s, word);
  assert.equal(s.status, 'right');
  assert.equal(s.firstTry, 1);
  assert.ok(S.slots(s).every((x) => x.ok === true));
  s = S.next(s);
  assert.equal(s.i, 1);
  assert.equal(s.status, 'playing');
  assert.deepEqual(s.typed, []);
});

test('a wrong spelling marks the wrong letters; retry clears it; the second miss shows the answer', () => {
  let s = S.newGame(rng(5), 'hard');
  const word = S.current(s).word;
  const wrong = word.split('').reverse().join('') === word ? word.slice(1) + word[0] : word.split('').reverse().join('');
  s = spell(s, wrong);
  assert.equal(s.status, 'wrong');
  assert.equal(s.misses, 1);
  assert.ok(S.slots(s).some((x) => x.ok === false), 'at least one slot is marked wrong');
  assert.equal(S.tap(s, 0), s, 'no tapping until retry');
  s = S.retry(s);
  assert.equal(s.status, 'playing');
  assert.deepEqual(s.typed, []);
  s = spell(s, wrong);
  assert.equal(s.status, 'shown');
  assert.equal(S.slots(s).map((x) => x.ch).join(''), word, 'the right spelling is shown');
  s = S.next(s);
  assert.equal(s.i, 1, 'the game moves on after the answer is shown');
  assert.equal(s.firstTry, 0);
});

test('undo takes back the last letter; a used tile cannot be tapped twice', () => {
  let s = S.newGame(rng(), 'hardest');
  const before = s;
  s = S.tap(s, 0);
  assert.deepEqual(s.typed, [0]);
  assert.equal(S.tap(s, 0), s, 'the same tile twice does nothing');
  s = S.undo(s);
  assert.deepEqual(s.typed, []);
  assert.equal(S.undo(s), s, 'nothing to undo');
  assert.deepEqual(before.typed, [], 'the old state is untouched (reducer)');
});

test('finishing all five words ends the game; stars follow the misses', () => {
  let s = S.newGame(rng(), 'easy');
  for (let k = 0; k < 5; k++) s = S.next(spell(s, S.current(s).word));
  assert.equal(s.status, 'done');
  assert.equal(S.stars(s), 3);
  assert.equal(S.stars({ misses: 2 }), 2);
  assert.equal(S.stars({ misses: 4 }), 1);
});

test('narrator lines: the word, a sentence and the word again; spelled out letter by letter', () => {
  const s = S.newGame(rng(), 'easy');
  const w = S.current(s);
  assert.equal(S.prompt(s), `${w.word}. ${w.sentence} ${w.word}.`);
  // Only the word is read out, never its letters.
  assert.equal(S.spellOut('cat'), 'Yes! cat!');
  assert.equal(S.showLine('cat'), 'This is how we spell cat.');
  const lines = S.lines();
  assert.ok(lines.includes(S.prompt(s)) && lines.includes('Not quite. Try again!'));
});

test('no-letters mode gives a full keyboard and lets a key be used twice', () => {
  let s = S.newGame(rng(), 'hard', [], 'keyboard');
  assert.equal(s.mode, 'keyboard');
  const w = S.current(s);
  assert.deepEqual(w.tray, S.KEYBOARD);
  for (const ch of w.word) s = S.tap(s, S.KEYBOARD.indexOf(ch));
  assert.equal(s.status, 'right', w.word);
  // A word with a repeated letter needs the same key twice.
  let t = S.newGame(rng(), 'hard', [], 'keyboard');
  t = { ...t, words: [{ word: 'sheep', sentence: '', tray: S.KEYBOARD.slice() }] };
  for (const ch of 'sheep') t = S.tap(t, S.KEYBOARD.indexOf(ch));
  assert.equal(t.status, 'right');
});

test('the letters mode still uses each tile once', () => {
  let s = S.newGame(rng(), 'easy');
  assert.equal(s.mode, 'letters');
  s = S.tap(s, 0);
  assert.equal(S.tap(s, 0), s);
});

test('nothing Pip says in the Spelling bee spells a word out letter by letter', () => {
  for (const line of S.lines()) assert.doesNotMatch(line, /\b[a-z], [a-z]\b/, line);
});
