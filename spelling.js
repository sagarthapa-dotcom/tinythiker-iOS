/**
 * Teeny-tiny Thinkers — Spelling bee: Pip says a word and a sentence, the word's own letters appear
 * mixed up, and the child taps them into the right order. Pure logic, no DOM.
 *
 * Levels: Easy (3 letters), Medium (4), Hard (5) and Hardest (7 to 9). A game is five words picked
 * at random from the level's list, avoiding the words played most recently.
 *
 * Child-friendly on purpose: the tray holds exactly the word's letters (nothing to trick them), a
 * letter can be taken back with Undo, the first wrong spelling just clears the word to try again, and
 * the second shows the right spelling and reads it out, so every word ends with the child seeing it.
 *
 * Pattern: Reducer — every action returns a NEW state; the page only renders the state it holds.
 *
 * UMD: Node (tests) and browser (inlined).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TTSpelling = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /** How many words make one game. */
  const WORDS_PER_GAME = 5;
  /** Wrong spellings allowed per word before the answer is shown. */
  const TRIES = 2;

  /** The four levels, easiest first. */
  const LEVELS = [
    { id: 'easy', title: 'Easy', blurb: '3-letter words like cat and sun' },
    { id: 'medium', title: 'Medium', blurb: '4-letter words like frog and star' },
    { id: 'hard', title: 'Hard', blurb: '5-letter words like apple and house' },
    { id: 'hardest', title: 'Hardest', blurb: 'Long words like rainbow and penguin' }
  ];

  /**
   * How the letters are given. 'letters': only the word's own letters, mixed up. 'keyboard': no letters
   * are given; the child picks each letter from a full a–z keyboard (keys can be used more than once).
   */
  const MODES = [
    { id: 'letters', title: 'Letters given' },
    { id: 'keyboard', title: 'No letters (A to Z)' }
  ];
  /** The keyboard used when no letters are given. */
  const KEYBOARD = 'abcdefghijklmnopqrstuvwxyz'.split('');

  /** Starting level per age group (the Spelling bee is shown from 4–5 up). */
  const DEFAULT_FOR_AGE = { '2-3': 'easy', '4-5': 'easy', '6-8': 'medium' };

  /** The words, each with a sentence that gives its meaning without spelling it out. [word, sentence] */
  const WORDS = {
    easy: [
      ['cat', 'The cat naps in the sun.'], ['dog', 'The dog can run fast.'], ['sun', 'The sun keeps us warm.'],
      ['hat', 'Pip has a red hat.'], ['pig', 'The pig likes the mud.'], ['bus', 'We ride the bus to school.'],
      ['cup', 'I drink milk from a cup.'], ['red', 'An apple can be red.'], ['bed', 'I sleep in my bed.'],
      ['fox', 'The fox has a bushy tail.'], ['hen', 'The hen lays an egg.'], ['map', 'The map shows the way.']
    ],
    medium: [
      ['frog', 'The frog can jump.'], ['fish', 'A fish swims in the sea.'], ['milk', 'I drink cold milk.'],
      ['duck', 'The duck says quack.'], ['star', 'I see a star at night.'], ['tree', 'The bird sits in the tree.'],
      ['ship', 'The ship sails on the sea.'], ['cake', 'We ate a birthday cake.'], ['jump', 'I can jump high.'],
      ['rain', 'The rain makes puddles.'], ['bird', 'A bird can fly.'], ['moon', 'The moon shines at night.']
    ],
    hard: [
      ['apple', 'I eat a green apple.'], ['house', 'We live in a blue house.'], ['happy', 'I feel happy today.'],
      ['water', 'Plants need water to grow.'], ['train', 'The train goes choo choo.'], ['snake', 'The snake is long.'],
      ['plant', 'We plant seeds in spring.'], ['smile', 'Pip has a big smile.'], ['cloud', 'A cloud floats in the sky.'],
      ['horse', 'The horse can run fast.'], ['sheep', 'The sheep says baa.'], ['bread', 'We make toast from bread.']
    ],
    hardest: [
      ['rainbow', 'A rainbow has many colours.'], ['elephant', 'The elephant has a long trunk.'],
      ['butterfly', 'A butterfly has pretty wings.'], ['umbrella', 'Take an umbrella in the rain.'],
      ['dinosaur', 'The dinosaur was very big.'], ['birthday', 'Today is my birthday.'],
      ['pumpkin', 'We carve a big orange pumpkin.'], ['penguin', 'A penguin lives where it is cold.'],
      ['balloon', 'The balloon floats up high.'], ['kitchen', 'We cook in the kitchen.'],
      ['sandwich', 'I eat a sandwich for lunch.'], ['blanket', 'A warm blanket keeps me cosy.']
    ]
  };

  /** A level by id; unknown ids fall back to Easy. */
  const levelById = (id) => LEVELS.find((l) => l.id === id) || LEVELS[0];

  /**
   * Shuffles a copy of an array (Fisher–Yates) with the given random source.
   * @param {Array} list
   * @param {() => number} rng returns a number in [0, 1)
   */
  function shuffle(list, rng) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  /**
   * The word's letters in a random order that is never the word itself (a word like "sheep" still has
   * other orders; a single-letter word, which no level uses, would come back as is).
   * @param {string} word
   * @param {() => number} rng
   * @returns {string[]}
   */
  function scramble(word, rng) {
    const letters = word.split('');
    if (new Set(letters).size < 2) return letters;
    for (let k = 0; k < 50; k++) {
      const out = shuffle(letters, rng);
      if (out.join('') !== word) return out;
    }
    return letters.slice(1).concat(letters[0]); // a rotation always differs when two letters differ
  }

  /**
   * Picks a game's words, preferring ones not in `recent`, and builds the first word.
   * @param {() => number} rng
   * @param {string} levelId
   * @param {string[]} [recent] words played lately, newest last
   * @param {string} [mode] 'letters' (default) or 'keyboard'
   * @returns {object} game state
   */
  function newGame(rng, levelId, recent = [], mode = 'letters') {
    const level = levelById(levelId);
    const keyboard = mode === 'keyboard';
    const pool = WORDS[level.id];
    const fresh = pool.filter(([w]) => !recent.includes(w));
    const picked = shuffle(fresh.length >= WORDS_PER_GAME ? fresh : pool, rng).slice(0, WORDS_PER_GAME);
    const words = picked.map(([word, sentence]) => ({ word, sentence, tray: keyboard ? KEYBOARD.slice() : scramble(word, rng) }));
    return { level: level.id, mode: keyboard ? 'keyboard' : 'letters', words, i: 0, typed: [], tries: 0, misses: 0, firstTry: 0, status: 'playing' };
  }

  /** The word being spelled now. */
  const current = (s) => s.words[s.i];

  /**
   * Taps tile `k` of the tray: its letter goes into the next empty slot. With mixed-up letters each tile
   * is used once; on the keyboard a key can be tapped again (for words like "sheep"). When every slot is full the
   * word is checked: right → 'right'; wrong → 'wrong' (retry() clears the slots) or,
   * on the last try, 'shown' with the answer.
   * @param {object} s state
   * @param {number} k tray index
   * @returns {object} new state
   */
  function tap(s, k) {
    const w = current(s);
    if (s.status !== 'playing' || !w || k < 0 || k >= w.tray.length) return s;
    if (s.mode !== 'keyboard' && s.typed.includes(k)) return s;
    const typed = s.typed.concat(k);
    if (typed.length < w.word.length) return { ...s, typed };
    const spelled = typed.map((t) => w.tray[t]).join('');
    if (spelled === w.word) {
      return { ...s, typed, status: 'right', firstTry: s.firstTry + (s.tries === 0 ? 1 : 0) };
    }
    const tries = s.tries + 1;
    return { ...s, typed, tries, misses: s.misses + 1, status: tries >= TRIES ? 'shown' : 'wrong' };
  }

  /** Takes back the last letter placed (only while spelling). */
  function undo(s) {
    if (s.status !== 'playing' || !s.typed.length) return s;
    return { ...s, typed: s.typed.slice(0, -1) };
  }

  /** After a wrong spelling: clears the slots so the child can try again. */
  function retry(s) {
    if (s.status !== 'wrong') return s;
    return { ...s, typed: [], status: 'playing' };
  }

  /** After a right or shown word: moves to the next word, or ends the game. */
  function next(s) {
    if (s.status !== 'right' && s.status !== 'shown') return s;
    const i = s.i + 1;
    if (i >= s.words.length) return { ...s, status: 'done' };
    return { ...s, i, typed: [], tries: 0, status: 'playing' };
  }

  /**
   * Which letter sits in each slot, and whether it is right (for colouring the slots after a check).
   * @returns {{ch: string|null, ok: boolean|null}[]}
   */
  function slots(s) {
    const w = current(s);
    return w.word.split('').map((target, k) => {
      if (s.status === 'shown') return { ch: target, ok: null };
      const t = s.typed[k];
      if (t === undefined) return { ch: null, ok: null };
      const ch = w.tray[t];
      return { ch, ok: s.status === 'playing' ? null : ch === target };
    });
  }

  /** Stars for a finished game: 3 with at most one miss, 2 with up to three, else 1. */
  const stars = (s) => (s.misses <= 1 ? 3 : s.misses <= 3 ? 2 : 1);

  /** What Pip says for the current word: the word, a sentence with it, and the word again. */
  const prompt = (s) => { const w = current(s); return `${w.word}. ${w.sentence} ${w.word}.`; };

  /** What Pip says after a right spelling: only the word (letters are never read out). */
  const spellOut = (word) => `Yes! ${word}!`;

  /** What Pip says when the answer is shown after the last try: only the word. */
  const showLine = (word) => `This is how we spell ${word}.`;

  /** Every line the Spelling bee can say (for the recorded narrator, tools/phrases.js). */
  function lines() {
    const out = ['Not quite. Try again!', 'Put the letters in order.'];
    for (const list of Object.values(WORDS)) {
      for (const [word, sentence] of list) out.push(`${word}. ${sentence} ${word}.`, spellOut(word), showLine(word));
    }
    for (const n of [1, 2, 3]) out.push(`Hooray! You got ${n} star${n > 1 ? 's' : ''}!`);
    return out;
  }

  return {
    LEVELS, MODES, KEYBOARD, WORDS, WORDS_PER_GAME, TRIES, DEFAULT_FOR_AGE, levelById, scramble, newGame, current,
    tap, undo, retry, next, slots, stars, prompt, spellOut, showLine, lines
  };
});
