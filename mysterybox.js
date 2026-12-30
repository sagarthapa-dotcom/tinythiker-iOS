/**
 * Teeny-tiny Thinkers — What's in the box? Pip hides something in a box and gives clues; the child
 * picks the picture they think is inside. Pure logic, no DOM.
 *
 * Each round starts with one clue. The Hint button (or a wrong guess) shows the next clue; clues go
 * from general ("It is an animal") to specific ("It says moo"). After the three clues comes a peek:
 * the box opens a crack and shows the thing's shape. A right guess opens the box.
 *
 * Child-friendly on purpose: a wrong guess just greys out that picture and gives another clue, so
 * every round ends with the box open and the thing named.
 *
 * Levels: Easy (3 pictures to choose from), Medium (4) and Hard (6). A game is 5 boxes.
 *
 * Pattern: Reducer — every action returns a NEW state; the page only renders the state it holds.
 *
 * UMD: Node (tests) and browser (inlined).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TTMysteryBox = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const A = (s) => ({ t: 'animal', s });
  const O = (o) => ({ t: 'obj', o });
  const X = (o) => ({ t: 'xobj', o });

  /** Boxes per game. */
  const ROUNDS = 5;
  /** Hints per box: 3 clues, then the peek. */
  const MAX_HINTS = 4;

  const LEVELS = [
    { id: 'easy', title: 'Easy', choices: 3 },
    { id: 'medium', title: 'Medium', choices: 4 },
    { id: 'hard', title: 'Hard', choices: 6 }
  ];
  /** Starting level per age group. */
  const DEFAULT_FOR_AGE = { '2-3': 'easy', '4-5': 'medium', '6-8': 'hard' };

  /** What can be in the box: [word, picture, group, three clues from general to specific]. */
  const ITEMS = [
    ['cow', A('cow'), 'animal', ['It is an animal.', 'It lives on a farm.', 'It says moo.']],
    ['dog', A('dog'), 'animal', ['It is an animal.', 'It is a pet that wags its tail.', 'It says woof.']],
    ['cat', A('cat'), 'animal', ['It is an animal.', 'It is a pet with soft fur and whiskers.', 'It says meow.']],
    ['duck', A('duck'), 'animal', ['It is an animal with feathers.', 'It swims on the pond.', 'It says quack.']],
    ['frog', A('frog'), 'animal', ['It is an animal.', 'It is green and hops.', 'It says ribbit.']],
    ['elephant', A('elephant'), 'animal', ['It is an animal.', 'It is very, very big.', 'It has a long trunk.']],
    ['lion', A('lion'), 'animal', ['It is a wild animal.', 'It has a big fluffy mane.', 'It roars.']],
    ['fish', O('fish'), 'animal', ['It is an animal.', 'It lives in the water.', 'It has fins and swims.']],
    ['owl', A('owl'), 'animal', ['It is a bird.', 'It is awake at night.', 'It says hoo, hoo.']],
    ['apple', O('apple'), 'food', ['You can eat it.', 'It is a fruit that grows on a tree.', 'It is round and red.']],
    ['banana', O('banana'), 'food', ['You can eat it.', 'It is a fruit.', 'It is long and yellow, and you peel it.']],
    ['carrot', O('carrot'), 'food', ['You can eat it.', 'It grows under the ground.', 'It is orange, and rabbits love it.']],
    ['egg', O('egg'), 'food', ['You can eat it.', 'A hen lays it.', 'It has a shell that can crack.']],
    ['pizza', O('pizza'), 'food', ['You can eat it.', 'It is cut into slices.', 'It has cheese and tomato on top.']],
    ['ice cream', O('icecream'), 'food', ['You can eat it.', 'It is very cold and sweet.', 'It comes in a cone.']],
    ['ball', O('ball'), 'toy', ['You can play with it.', 'It is round.', 'You can kick it or throw it.']],
    ['kite', O('kite'), 'toy', ['You can play with it outside.', 'It flies high in the wind.', 'You hold it on a long string.']],
    ['balloon', O('balloon'), 'toy', ['You can play with it.', 'It is full of air and floats up.', 'It can go pop!']],
    ['car', O('car'), 'go', ['It can go.', 'It has four wheels.', 'You ride in it on the road.']],
    ['boat', X('boat'), 'go', ['It can go.', 'It floats on the water.', 'It has a sail.']],
    ['umbrella', O('umbrella'), 'thing', ['You use it outside.', 'You open it when it rains.', 'It keeps you dry.']],
    ['clock', O('clock'), 'thing', ['It hangs on the wall.', 'It has hands but no fingers.', 'It tells the time.']],
    ['shoe', X('shoe'), 'thing', ['You wear it.', 'You put it on your foot.', 'They come in pairs.']],
    ['star', O('star'), 'sky', ['It is up in the sky.', 'You see it at night.', 'It twinkles.']],
    ['sun', X('sun'), 'sky', ['It is up in the sky.', 'You see it in the daytime.', 'It is hot and bright.']],
    ['moon', X('moon'), 'sky', ['It is up in the sky.', 'You see it at night.', 'It can be round or thin like a smile.']],
    ['igloo', X('igloo'), 'thing', ['It is a kind of house.', 'It is very cold outside it.', 'It is made of snow.']],
    ['present', O('gift'), 'thing', ['Something is hidden inside it.', 'It is wrapped with a bow.', 'You get it on your birthday.']],
    ['tent', O('tent'), 'thing', ['You can sleep in it.', 'You take it camping.', 'It is made of cloth and poles.']]
  ].map(([word, art, group, clues]) => ({ word, art, group, clues }));

  const levelById = (id) => LEVELS.find((l) => l.id === id) || LEVELS[0];

  /** Fisher–Yates shuffle of a copy. */
  function shuffle(list, rng) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  /**
   * Picks the choices for a box: the hidden thing plus others. On Hard, some choices share its group
   * (other animals for an animal), so the later clues matter.
   */
  function choicesFor(item, n, level, rng) {
    const others = ITEMS.filter((x) => x !== item);
    const same = shuffle(others.filter((x) => x.group === item.group), rng);
    const diff = shuffle(others.filter((x) => x.group !== item.group), rng);
    const nSame = level === 'hard' ? Math.min(same.length, Math.floor((n - 1) / 2)) : level === 'medium' ? Math.min(same.length, 1) : 0;
    return shuffle([item, ...same.slice(0, nSame), ...diff.slice(0, n - 1 - nSame)], rng).map((x) => x.word);
  }

  /**
   * Makes a new game of 5 boxes, preferring things not seen recently.
   * @param {() => number} rng random source in [0, 1)
   * @param {string} levelId easy | medium | hard
   * @param {string[]} [recent] words shown lately
   */
  function newGame(rng, levelId, recent = []) {
    const level = levelById(levelId);
    const fresh = ITEMS.filter((x) => !recent.includes(x.word));
    const picked = shuffle(fresh.length >= ROUNDS ? fresh : ITEMS, rng).slice(0, ROUNDS);
    const rounds = picked.map((item) => ({ word: item.word, choices: choicesFor(item, level.choices, level.id, rng) }));
    return { level: level.id, rounds, i: 0, hints: 1, tried: [], extra: 0, status: 'playing' };
  }

  /** The item for a word. */
  const item = (word) => ITEMS.find((x) => x.word === word);
  /** The hidden thing in the current box. */
  const current = (s) => item(s.rounds[s.i].word);
  /** The clues showing now (1 to 3). */
  const clues = (s) => current(s).clues.slice(0, Math.min(s.hints, 3));
  /** True when the peek (the thing's shape) is showing. */
  const peeking = (s) => s.hints >= MAX_HINTS;

  /** Shows the next clue, or the peek after the third clue. */
  function hint(s) {
    if (s.status !== 'playing' || s.hints >= MAX_HINTS) return s;
    return { ...s, hints: s.hints + 1, extra: s.extra + 1 };
  }

  /**
   * A guess. Right → the box opens ('open'). Wrong → that picture is greyed out and the next clue shows.
   * @param {object} s state
   * @param {string} word the picture tapped
   */
  function guess(s, word) {
    if (s.status !== 'playing' || s.tried.includes(word) || !s.rounds[s.i].choices.includes(word)) return s;
    if (word === s.rounds[s.i].word) return { ...s, status: 'open' };
    const more = hint({ ...s, extra: s.extra + 1 });
    return { ...more, tried: [...s.tried, word] };
  }

  /** After an open box: the next box, or the end of the game. */
  function next(s) {
    if (s.status !== 'open') return s;
    const i = s.i + 1;
    if (i >= s.rounds.length) return { ...s, status: 'done' };
    return { ...s, i, hints: 1, tried: [], status: 'playing' };
  }

  /** Stars: 3 when few extra clues or wrong guesses were needed, then 2, then 1. */
  const stars = (s) => (s.extra <= 3 ? 3 : s.extra <= 8 ? 2 : 1);

  /** Every line the game can say (for the recorded narrator, tools/phrases.js). */
  function lines() {
    const out = ["What's in the box? Listen to the clue!", 'Here is another clue.', 'Take a peek!', 'Not that one. Here is another clue.'];
    for (const x of ITEMS) { out.push(...x.clues); out.push(`It's ${/^[aeiou]/.test(x.word) ? 'an' : 'a'} ${x.word}!`); }
    for (const n of [1, 2, 3]) out.push(`You opened every box! ${n} star${n > 1 ? 's' : ''}!`);
    return out;
  }

  /** What Pip says when the box opens. */
  const reveal = (word) => `It's ${/^[aeiou]/.test(word) ? 'an' : 'a'} ${word}!`;

  return { LEVELS, ITEMS, ROUNDS, MAX_HINTS, DEFAULT_FOR_AGE, levelById, newGame, item, current, clues, peeking, hint, guess, next, stars, reveal, lines };
});
