/**
 * Tiny Thinkers — pure game logic (no DOM).
 *
 * Patterns used:
 *  - Strategy: every game is an object with the same shape ({ id, title, makeRound }),
 *    so the UI can play any game without knowing its rules.
 *  - Pure functions + immutable state: progress updates return a NEW state object,
 *    which makes the logic trivially unit-testable and safe to persist.
 *  - Dependency injection of randomness: generators receive an `rng` function, so
 *    tests can pass a seeded RNG and get repeatable rounds.
 *
 *  - Two kinds of world share one interface: "procedural" games invent rounds on the fly (colours, counting…),
 *    "bank" topics serve hand-checked picture questions from bank.js, preferring ones the child hasn't seen.
 *
 * Exported as UMD so the same file runs in Node (tests) and in the browser (inlined).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./bank.js'));
  else root.TT = factory(root.TTBank);
})(typeof self !== 'undefined' ? self : this, function (Bank) {
  'use strict';

  /** Number of questions in one lesson. Kept short for a 3-year-old's attention span. */
  const ROUNDS_PER_LESSON = 5;
  /** Number of lessons a child completes to finish one world on the map. */
  const LESSONS_PER_WORLD = 3;
  /** Difficulty levels for every game (1 Easy, 2 Medium, 3 Hard). */
  const LEVELS = [1, 2, 3];
  const LEVEL_NAMES = { 1: 'Easy', 2: 'Medium', 3: 'Hard' };

  /**
   * Which level a child plays in a game.
   *  'auto' (default): grows with practice — lessons 1–3 Easy, 4–6 Medium, 7+ Hard.
   *  1 / 2 / 3: a grown-up picked a fixed level in the Grown-ups corner.
   * @param {number} lessonsDone lessons already finished in this topic
   * @param {'auto'|1|2|3} [setting]
   */
  function levelFor(lessonsDone, setting = 'auto') {
    if (LEVELS.includes(Number(setting))) return Number(setting);
    return Math.min(3, 1 + Math.floor(Math.max(0, lessonsDone) / LESSONS_PER_WORLD));
  }

  /**
   * Age groups. Every game exists for every group; the group decides the level (cards, numbers, subtlety).
   * Like the reference app's age menu: pick the child's age and all courses adapt.
   */
  const AGE_GROUPS = [
    { id: '2-3', title: 'Age 2–3', level: 1, blurb: 'Two big pictures, first colours, shapes and counting to 3' },
    { id: '4-5', title: 'Age 4–5', level: 2, blurb: 'Three pictures, counting to 5–10, closer look-alikes' },
    { id: '6-8', title: 'Age 6–8', level: 3, blurb: 'Four pictures, numbers to 20, sudoku and two-step puzzles' }
  ];

  /**
   * Level for a game in an age group. With `grow` on, a game moves up one level every
   * LESSONS_PER_WORLD lessons (never above Hard); otherwise it stays at the group's level.
   * @param {number} lessonsDone lessons finished in this game
   * @param {string} ageId one of AGE_GROUPS ids (unknown → the youngest group)
   * @param {boolean} [grow] move up with practice
   */
  function levelForAge(lessonsDone, ageId, grow = false) {
    const g = AGE_GROUPS.find((x) => x.id === ageId) || AGE_GROUPS[0];
    if (!grow) return g.level;
    return Math.min(3, g.level + Math.floor(Math.max(0, lessonsDone) / LESSONS_PER_WORLD));
  }

  /** A new sticker unlocks every this many stars. */
  const STARS_PER_STICKER = 5;

  /** Child-friendly colours with spoken names. The first four are the Easy set. */
  const COLORS = [
    { name: 'red', hex: '#e8453c' },
    { name: 'blue', hex: '#2f7de1' },
    { name: 'yellow', hex: '#f6c52b' },
    { name: 'green', hex: '#3bb273' },
    { name: 'purple', hex: '#8e5bd6' },
    { name: 'orange', hex: '#f38a24' },
    { name: 'pink', hex: '#f27eb0' },
    { name: 'brown', hex: '#8b5a2b' }
  ];
  /** How many colours each level draws from (Easy: the four basics). */
  const COLOR_POOL = { 1: 4, 2: 6, 3: 8 };

  /** Shapes, easiest first. The UI knows how to draw each of these. */
  const SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'oval', 'diamond'];
  const SHAPE_POOL = { 1: 3, 2: 5, 3: 7 };

  /**
   * Creates a small, fast, seeded pseudo-random generator (mulberry32).
   * @param {number} seed any 32-bit integer
   * @returns {() => number} function returning floats in [0, 1)
   */
  function makeRng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * Picks a random integer in [min, max] inclusive.
   * @param {() => number} rng random source
   */
  function randInt(rng, min, max) {
    return min + Math.floor(rng() * (max - min + 1));
  }

  /**
   * Returns a shuffled copy of an array (Fisher–Yates), leaving the input untouched.
   * @template T
   * @param {T[]} arr source array
   * @param {() => number} rng random source
   * @returns {T[]}
   */
  function shuffle(arr, rng) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  /**
   * Takes `n` distinct items from an array in random order.
   * @template T
   */
  function sample(arr, n, rng) {
    return shuffle(arr, rng).slice(0, n);
  }

  /**
   * Assigns stable ids ("o0", "o1", …) to options after shuffling, and records which id is correct.
   * @param {object[]} options option objects; exactly one has `correct: true`
   * @param {() => number} rng random source
   * @returns {{options: object[], answer: string}}
   */
  function finalize(options, rng) {
    const mixed = shuffle(options, rng).map((o, i) => ({ ...o, id: 'o' + i }));
    const answer = mixed.find((o) => o.correct).id;
    // Strip the `correct` flag so the UI cannot accidentally reveal the answer.
    return { options: mixed.map(({ correct, ...rest }) => rest), answer };
  }

  // ---------------------------------------------------------------------------
  // Early-skills games (Strategy objects). Each makeRound(rng, level) returns:
  //   { prompt, speak?, options: Option[], answer: optionId, show?: object }
  // Levels: 1 Easy (age 2–3) · 2 Medium (age 3–4) · 3 Hard (age 4–5) — more cards, finer differences,
  // bigger numbers. CARDS[gameId][level] documents how many cards each level shows (the tests check it).
  // ---------------------------------------------------------------------------

  const CARDS = {
    colors: { 1: 3, 2: 4, 3: 6 }, shapes: { 1: 3, 2: 4, 3: 4 }, size: { 1: 2, 2: 3, 3: 4 }, count: { 1: 3, 2: 3, 3: 4 },
    numbers: { 1: 3, 2: 3, 3: 4 }, letters: { 1: 3, 2: 4, 3: 4 }, odd: { 1: 4, 2: 4, 3: 6 }, pattern: { 1: 3, 2: 3, 3: 4 },
    sounds: { 1: 2, 2: 3, 3: 4 }, colormatch: { 1: 2, 2: 3, 3: 4 }
  };
  const lv = (level) => (level === 2 || level === 3 ? level : 1);
  const pickOne = (arr, rng) => arr[randInt(rng, 0, arr.length - 1)];

  /** Colours: "Tap the red one!" — 3 basic colours on Easy, up to 6 of 8 colours on Hard. */
  const colorGame = {
    id: 'colors', course: 'early', title: 'Colours',
    makeRound(rng, level = 1) {
      const L = lv(level), picks = sample(COLORS.slice(0, COLOR_POOL[L]), CARDS.colors[L], rng), target = picks[0];
      const opts = picks.map((c) => ({ kind: 'shape', shape: 'circle', color: c.hex, correct: c === target }));
      return { prompt: `Tap the ${target.name} one!`, ...finalize(opts, rng) };
    }
  };

  /** Shapes: "Find the triangle!" — same colour for all, so only the shape differs. Hard adds oval vs circle, diamond. */
  const shapeGame = {
    id: 'shapes', course: 'early', title: 'Shapes',
    makeRound(rng, level = 1) {
      const L = lv(level), picks = sample(SHAPES.slice(0, SHAPE_POOL[L]), CARDS.shapes[L], rng), target = picks[0];
      const color = pickOne(COLORS.slice(0, 6), rng).hex;
      const opts = picks.map((sh) => ({ kind: 'shape', shape: sh, color, correct: sh === target }));
      return { prompt: `Find the ${target}!`, ...finalize(opts, rng) };
    }
  };

  /** Counting: N apples → tap the matching card. Easy 1–3 (dots), Medium 1–5 (dots), Hard 4–10 (numerals). */
  const countGame = {
    id: 'count', course: 'early', title: 'Counting',
    makeRound(rng, level = 1) {
      const L = lv(level), k = CARDS.count[L];
      if (L === 3) {
        const n = randInt(rng, 4, 10);
        // Close numbers make it hard: wrong cards are within 3 of the right answer.
        const near = [];
        for (let x = Math.max(1, n - 3); x <= Math.min(10, n + 3); x++) if (x !== n) near.push(x);
        const picks = [n, ...sample(near, k - 1, rng)];
        return { prompt: 'How many apples?', speak: 'Count the apples carefully. How many are there?', show: { kind: 'apples', n }, ...finalize(glyphOptions(picks.map(String), rng), rng) };
      }
      const max = L === 1 ? 3 : 5, n = randInt(rng, 1, max);
      const others = sample(Array.from({ length: max }, (_, i) => i + 1).filter((x) => x !== n), k - 1, rng);
      const opts = [n, ...others].map((v) => ({ kind: 'dots', n: v, correct: v === n }));
      return { prompt: 'How many apples?', show: { kind: 'apples', n }, ...finalize(opts, rng) };
    }
  };

  /** Size: Easy BIG vs small; Medium biggest/smallest of 3; Hard biggest/smallest of 4 close sizes. */
  const SIZE_SCALES = { 1: [1, 0.45], 2: [1, 0.7, 0.45], 3: [1, 0.85, 0.7, 0.55] };
  const sizeGame = {
    id: 'size', course: 'early', title: 'Big & Small',
    makeRound(rng, level = 1) {
      const L = lv(level), wantBig = rng() < 0.5;
      const shape = pickOne(SHAPES.slice(0, 5), rng), color = pickOne(COLORS.slice(0, 6), rng).hex;
      const scales = SIZE_SCALES[L], goal = wantBig ? Math.max(...scales) : Math.min(...scales);
      const opts = scales.map((sc) => ({ kind: 'shape', shape, color, scale: sc, correct: sc === goal }));
      const prompt = L === 1 ? (wantBig ? 'Tap the BIG one!' : 'Tap the small one!') : (wantBig ? 'Tap the BIGGEST one!' : 'Tap the SMALLEST one!');
      return { prompt, ...finalize(opts, rng) };
    }
  };

  /**
   * Odd one out: Easy — the odd one differs in shape AND colour; Medium — in shape OR colour;
   * Hard — six cards, the odd one is a bit smaller or differs in one thing.
   */
  const oddGame = {
    id: 'odd', course: 'early', title: 'Odd One Out',
    makeRound(rng, level = 1) {
      const L = lv(level);
      const [a, b] = sample(SHAPES.slice(0, 5), 2, rng), [c1, c2] = sample(COLORS.slice(0, 6), 2, rng);
      const same = { kind: 'shape', shape: a, color: c1.hex, correct: false };
      let odd;
      if (L === 1) odd = { kind: 'shape', shape: b, color: c2.hex, correct: true };
      else {
        const how = L === 3 ? pickOne(['shape', 'colour', 'size'], rng) : pickOne(['shape', 'colour'], rng);
        odd = how === 'shape' ? { ...same, shape: b, correct: true } : how === 'colour' ? { ...same, color: c2.hex, correct: true } : { ...same, scale: 0.7, correct: true };
      }
      const opts = [...Array.from({ length: CARDS.odd[L] - 1 }, () => ({ ...same })), odd];
      return { prompt: 'Which one is different?', ...finalize(opts, rng) };
    }
  };

  /** Patterns of coloured shapes: Easy ABAB, Medium AAB / ABB, Hard ABC. */
  const PATTERN_UNITS = { 1: ['AB'], 2: ['AAB', 'ABB'], 3: ['ABC'] };
  const patternGame = {
    id: 'pattern', course: 'early', title: 'Patterns',
    makeRound(rng, level = 1) {
      const L = lv(level), unit = pickOne(PATTERN_UNITS[L], rng);
      const cols = sample(COLORS.slice(0, 6), CARDS.pattern[L] + 1, rng);
      const shape = pickOne(SHAPES.slice(0, 5), rng);
      const letterColor = Object.fromEntries([...new Set(unit)].map((Lt, i) => [Lt, cols[i]]));
      const shown = Array.from({ length: L === 1 ? 4 : 5 }, (_, i) => letterColor[unit[i % unit.length]]);
      const next = letterColor[unit[shown.length % unit.length]];
      const item = (c) => ({ kind: 'shape', shape, color: c.hex });
      // Wrong cards: the pattern's other colours first (the tempting ones), then a new colour.
      const wrong = [...new Set([...Object.values(letterColor), ...cols])].filter((c) => c !== next).slice(0, CARDS.pattern[L] - 1);
      const opts = [{ ...item(next), correct: true }, ...wrong.map((c) => ({ ...item(c), correct: false }))];
      return { prompt: 'What comes next?', show: { kind: 'sequence', items: shown.map(item) }, ...finalize(opts, rng) };
    }
  };

  /** A word for each letter, spoken as a hint ("B, like ball"). Picked so the letter's sound starts the word. */
  const LETTER_WORDS = {
    A: 'apple', B: 'ball', C: 'cat', D: 'dog', E: 'egg', F: 'fish', G: 'goat', H: 'hat', I: 'igloo',
    J: 'jam', K: 'kite', L: 'lion', M: 'moon', N: 'nest', O: 'octopus', P: 'pig', Q: 'queen', R: 'rain',
    S: 'sun', T: 'tree', U: 'umbrella', V: 'van', W: 'whale', X: 'x-ray', Y: 'yo-yo', Z: 'zebra'
  };
  const LETTERS = Object.keys(LETTER_WORDS);
  /** Lower-case letters that look alike — Hard level puts them side by side. */
  const LOOKALIKE_LOWER = ['b', 'd', 'p', 'q'];

  /** Word names for numbers, used in spoken prompts so text-to-speech says them clearly. */
  const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
    'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];

  /**
   * Builds glyph options (big letters or numerals on coloured tiles). Each tile gets a different colour,
   * so colour can never be used as a clue — only the symbol matters.
   * @param {string[]} glyphs symbols to show; the first one is the correct answer
   */
  function glyphOptions(glyphs, rng) {
    const colors = sample(COLORS, glyphs.length, rng);
    return glyphs.map((text, i) => ({ kind: 'glyph', text, color: colors[i].hex, correct: i === 0 }));
  }

  /**
   * Letters: Easy/Medium — "Find the letter B!" among 3/4 capitals.
   * Hard — big B is shown, find its small letter "b" among 4 (with b/d/p/q look-alikes when it's one of them).
   */
  const letterGame = {
    id: 'letters', course: 'early', title: 'Letters',
    makeRound(rng, level = 1) {
      const L = lv(level), k = CARDS.letters[L];
      if (L === 3) {
        const target = pickOne(LETTERS, rng), lower = target.toLowerCase();
        const pool = LOOKALIKE_LOWER.includes(lower)
          ? LOOKALIKE_LOWER.filter((x) => x !== lower)
          : sample(LETTERS.map((x) => x.toLowerCase()).filter((x) => x !== lower), k - 1, rng);
        const picks = [lower, ...sample(pool, k - 1, rng)];
        return {
          prompt: `Find the small letter for ${target}!`,
          speak: `This is a big ${target}. Can you find the small ${target}? ${target}, like ${LETTER_WORDS[target]}!`,
          show: { kind: 'glyph', text: target, color: '#1d2a44' },
          ...finalize(glyphOptions(picks, rng), rng)
        };
      }
      const picks = sample(LETTERS, k, rng), target = picks[0];
      return { prompt: `Find the letter ${target}!`, speak: `Find the letter ${target}. ${target}, like ${LETTER_WORDS[target]}!`, ...finalize(glyphOptions(picks, rng), rng) };
    }
  };

  /**
   * Numbers, two kinds of round: "Find the number 7!" and "How many stars?" (quantity → numeral).
   * Easy: numbers 1–5, stars 1–3 · Medium: 1–10, stars 1–5 · Hard: 1–20, stars 1–10, four cards.
   */
  const NUMBER_RANGE = { 1: [5, 3], 2: [10, 5], 3: [20, 10] };
  const numberGame = {
    id: 'numbers', course: 'early', title: 'Numbers',
    makeRound(rng, level = 1) {
      const L = lv(level), k = CARDS.numbers[L], [maxFind, maxStars] = NUMBER_RANGE[L];
      const range = (max) => Array.from({ length: max }, (_, i) => i + 1);
      if (rng() < 0.5) {
        const picks = sample(range(maxFind), k, rng), n = picks[0];
        return { prompt: `Find the number ${n}!`, speak: `Find the number ${NUMBER_WORDS[n]}!`, ...finalize(glyphOptions(picks.map(String), rng), rng) };
      }
      const picks = sample(range(maxStars), k, rng), n = picks[0];
      return { prompt: 'How many stars?', show: { kind: 'stars', n }, ...finalize(glyphOptions(picks.map(String), rng), rng) };
    }
  };

  /** Animal sounds (said by the voice): "Who says moo?" */
  const SOUNDS = {
    cat: 'meow', dog: 'woof woof', cow: 'moo', pig: 'oink oink', sheep: 'baa', duck: 'quack quack', hen: 'cluck cluck',
    lion: 'roar', mouse: 'squeak', frog: 'ribbit', owl: 'hoo hoo', elephant: 'toot', monkey: 'ooh ooh ah ah'
  };
  const soundGame = {
    id: 'sounds', course: 'early', title: 'Animal Sounds',
    makeRound(rng, level = 1) {
      const L = lv(level), picks = sample(Object.keys(SOUNDS), CARDS.sounds[L], rng), s = picks[0];
      const word = SOUNDS[s];
      const opts = picks.map((x) => ({ kind: 'art', spec: { t: 'animal', s: x }, correct: x === s }));
      // `sound`: the page plays this animal's sound first, then asks the question.
      return { prompt: `Who says “${word[0].toUpperCase() + word.slice(1)}”?`, speak: `Who says ${word}?`, sound: s, ...finalize(opts, rng) };
    }
  };

  /**
   * Colour match: a coloured thing is shown; find the OTHER thing with the same colour.
   * Hard uses colours from the same family (red/orange/pink…) so it takes a careful look.
   */
  const MATCH_COLORS = { red: '#e8453c', orange: '#f38a24', pink: '#f27eb0', yellow: '#f6c52b', blue: '#2f7de1', purple: '#8e5bd6', teal: '#22aeb0', green: '#3bb273' };
  const WARM = ['red', 'orange', 'pink', 'yellow'], COOL = ['blue', 'purple', 'teal', 'green'];
  const MATCH_THINGS = ['ball', 'balloon', 'car', 'star', 'flower', 'icecream', 'cupcake', 'umbrella', 'kite', 'gift', 'block', 'partyhat', 'clock', 'button', 'fish'];
  const colorMatchGame = {
    id: 'colormatch', course: 'early', title: 'Colour Match',
    makeRound(rng, level = 1) {
      const L = lv(level), k = CARDS.colormatch[L];
      const family = L === 3 ? pickOne([WARM, COOL], rng) : Object.keys(MATCH_COLORS);
      const [c, ...others] = sample(family, k, rng);
      const [model, ...things] = sample(MATCH_THINGS, k + 1, rng); // all different things, so only colour links them
      const opts = [{ c, correct: true }, ...others.map((x) => ({ c: x, correct: false }))]
        .map((o, i) => ({ kind: 'art', spec: { t: 'obj', o: things[i], color: MATCH_COLORS[o.c] }, correct: o.correct }));
      return {
        prompt: 'Find the same colour!', speak: `Look at this ${c} one. Find something else that is ${c}!`,
        show: { kind: 'art', spec: { t: 'obj', o: model, color: MATCH_COLORS[c] } }, ...finalize(opts, rng)
      };
    }
  };

  /**
   * Picture Logic topics: each one serves questions from the bank. makeRound picks a question,
   * preferring ones not in `seen`, and turns it into the same round shape the procedural games use.
   */
  const pictureTopics = Bank.TOPICS.map((T) => ({
    id: T.id,
    title: T.title,
    course: T.course || 'picture',
    color: T.color,
    bank: true,
    makeRound(rng, seen = [], level = 1) {
      const all = Bank.byTopic(T.id, level);
      const fresh = all.filter((q) => !seen.includes(q.id));
      const q = (fresh.length ? fresh : all)[Math.floor(rng() * (fresh.length ? fresh.length : all.length))];
      return toRound(q, rng);
    }
  }));

  /** Converts a bank question into a playable round (cards shuffled, answer hidden behind an id). */
  function toRound(q, rng) {
    const opts = q.options.map((spec, i) => ({ kind: 'art', spec, correct: i === q.answer }));
    return { qid: q.id, prompt: q.prompt, speak: q.speak, scene: q.scene, ...finalize(opts, rng) };
  }

  /** Courses shown as tabs on the dashboard. Unlocking runs in order inside each course. */
  const COURSES = [
    { id: 'picture', title: 'Picture logic' },
    { id: 'brain', title: 'Brain teasers' },
    // Early skills (colours, shapes, first letters and numbers) is for the younger groups only.
    { id: 'early', title: 'Early skills', ages: ['2-3', '4-5'] }
  ];

  /** Courses shown for an age group (a course without `ages` is for everyone). */
  const coursesFor = (ageId) => COURSES.filter((c) => !c.ages || c.ages.includes(ageId));

  /** Ordered list of worlds on the map. Order = suggested learning path within each course. */
  const GAMES = [colorGame, shapeGame, sizeGame, countGame, numberGame, letterGame, oddGame, patternGame, soundGame, colorMatchGame, ...pictureTopics];

  /** Worlds of one course, in order. */
  const courseGames = (courseId) => GAMES.filter((g) => g.course === courseId);

  /** Looks up a game by id; throws on unknown ids to surface bugs early. */
  function getGame(id) {
    const g = GAMES.find((x) => x.id === id);
    if (!g) throw new Error('Unknown game: ' + id);
    return g;
  }

  /**
   * Builds a full lesson of ROUNDS_PER_LESSON rounds.
   *  - Bank topics: distinct questions, unseen ones first (only repeats once every question has been played).
   *  - Procedural games: fresh random rounds, avoiding an identical round twice in a row.
   * @param {string} gameId which game
   * @param {() => number} rng random source
   * @param {string[]} [seen] question ids this child already played in this topic
   * @param {number} [level] difficulty 1–3 (Easy / Medium / Hard)
   */
  function makeLesson(gameId, rng, seen = [], level = 1) {
    const game = getGame(gameId);
    if (game.bank) {
      const all = Bank.byTopic(gameId, level);
      const fresh = shuffle(all.filter((q) => !seen.includes(q.id)), rng);
      const old = shuffle(all.filter((q) => seen.includes(q.id)), rng);
      return [...fresh, ...old].slice(0, ROUNDS_PER_LESSON).map((q) => toRound(q, rng));
    }
    // Signature of a round = prompt + what is shown + the correct option's look (ids are positional, so ignored).
    const sig = (r) => {
      const { id, ...look } = r.options.find((o) => o.id === r.answer);
      return JSON.stringify([r.prompt, r.show || null, look]);
    };
    const rounds = [];
    let guard = 0;
    while (rounds.length < ROUNDS_PER_LESSON) {
      const r = game.makeRound(rng, level);
      const prev = rounds[rounds.length - 1];
      // Skip an exact repeat of the previous round, but never loop forever.
      if (prev && sig(prev) === sig(r) && guard++ < 50) continue;
      rounds.push(r);
    }
    return rounds;
  }

  /** True if the tapped option id is the right answer for this round. */
  function checkAnswer(round, optionId) {
    return round.answer === optionId;
  }

  // ---------------------------------------------------------------------------
  // Progress state (immutable updates)
  // ---------------------------------------------------------------------------

  /** Fresh state for a new child profile. */
  function initialState() {
    return {
      stars: 0,
      lessons: Object.fromEntries(GAMES.map((g) => [g.id, 0])), // lessons finished per world
      daily: {}, // { 'YYYY-MM-DD': [gameId, ...] } — games finished on that day
      firstTry: 0, // answers right on the first tap (shown to parents)
      answered: 0, // total questions finished
      seen: {}, // { topicId: [questionId, ...] } — bank questions already played
      learn: {}, // { learnTopicId: highest card index seen }
      games: {}, // { sudoku: saved game, memoryBest: { levelId: fewest moves } }
      art: {}, // { coloringPageId: record } — the child's coloured pictures (see coloring.js)
      unlocked: [] // course ids a grown-up unlocked completely (every island open)
    };
  }

  /**
   * Fills any keys missing from a saved state (e.g. after adding a new game), so old saves keep working.
   * @param {object|null} saved parsed state from storage, or null
   */
  function migrate(saved) {
    const base = initialState();
    if (!saved || typeof saved !== 'object') return base;
    return {
      ...base,
      ...saved,
      lessons: { ...base.lessons, ...(saved.lessons || {}) },
      daily: { ...(saved.daily || {}) },
      seen: { ...(saved.seen || {}) },
      learn: saved.learn && typeof saved.learn === 'object' ? { ...saved.learn } : {},
      games: saved.games && typeof saved.games === 'object' ? { ...saved.games } : {},
      art: saved.art && typeof saved.art === 'object' ? { ...saved.art } : {},
      unlocked: Array.isArray(saved.unlocked) ? saved.unlocked.filter((id) => COURSES.some((c) => c.id === id)) : []
    };
  }

  /**
   * Opens every island of a course at once (or goes back to opening them one by one).
   * Grown-ups do this from the Grown-ups corner, section by section.
   * @param {object} state current state
   * @param {string} courseId course to change
   * @param {boolean} on true to unlock everything in it, false to return to step-by-step unlocking
   * @returns {object} new state
   */
  function setCourseUnlocked(state, courseId, on) {
    if (!COURSES.some((c) => c.id === courseId)) throw new Error(`Unknown course: ${courseId}`);
    const rest = (state.unlocked || []).filter((id) => id !== courseId);
    return { ...state, unlocked: on ? [...rest, courseId] : rest };
  }

  /** True when a grown-up unlocked the whole course. */
  const isCourseUnlocked = (state, courseId) => (state.unlocked || []).includes(courseId);

  /**
   * Records a finished lesson and returns the new state.
   * Stars: per first-try correct answer, 1 on Easy / 2 on Medium / 3 on Hard; minimum 1 for finishing.
   * @param {object} state current state
   * @param {string} gameId finished game
   * @param {number} firstTryCorrect how many rounds were right on the first tap (0..ROUNDS_PER_LESSON)
   * @param {string} day local date key 'YYYY-MM-DD'
   * @param {string[]} [qids] bank question ids played in this lesson (remembered so they aren't repeated soon)
   * @param {number} [level] difficulty played (multiplies the stars)
   * @returns {{state: object, earned: number}}
   */
  function completeLesson(state, gameId, firstTryCorrect, day, qids = [], level = 1) {
    getGame(gameId); // validate id
    const ftc = Math.max(0, Math.min(ROUNDS_PER_LESSON, firstTryCorrect | 0));
    const earned = Math.max(1, ftc * (LEVELS.includes(level) ? level : 1));
    const doneToday = state.daily[day] || [];
    return {
      earned,
      state: {
        ...state,
        stars: state.stars + earned,
        lessons: { ...state.lessons, [gameId]: state.lessons[gameId] + 1 },
        daily: { ...state.daily, [day]: doneToday.includes(gameId) ? doneToday : [...doneToday, gameId] },
        firstTry: state.firstTry + ftc,
        answered: state.answered + ROUNDS_PER_LESSON,
        seen: qids.length ? { ...state.seen, [gameId]: [...new Set([...(state.seen[gameId] || []), ...qids])] } : state.seen
      }
    };
  }

  /** World progress 0..1 for the map: LESSONS_PER_WORLD lessons per level, so 9 lessons fill the ring. */
  function worldProgress(state, gameId) {
    getGame(gameId);
    return Math.min(1, (state.lessons[gameId] || 0) / (LESSONS_PER_WORLD * LEVELS.length));
  }

  /**
   * A world unlocks when the previous world has at least one finished lesson.
   * The first world is always open — no child should ever face a fully locked screen.
   * A world the child has already played stays open, so inserting new worlds into the path
   * (as Numbers and Letters were) never re-locks islands from an older saved game.
   */
  function isUnlocked(state, gameId) {
    if (isCourseUnlocked(state, getGame(gameId).course)) return true; // a grown-up opened the whole section
    const list = courseGames(getGame(gameId).course);
    const i = list.findIndex((g) => g.id === gameId);
    if (i === 0) return true;
    if ((state.lessons[gameId] || 0) > 0) return true;
    return (state.lessons[list[i - 1].id] || 0) > 0;
  }

  /**
   * Today's three tasks. Deterministic per date (same tasks all day) and limited to unlocked worlds,
   * always including the next world to unlock if it is open.
   * @param {object} state current state
   * @param {string} day 'YYYY-MM-DD'
   * @param {string} [ageId] only games from courses meant for this age group
   * @returns {string[]} up to 3 game ids
   */
  function dailyTasks(state, day, ageId) {
    const allowed = ageId ? coursesFor(ageId).map((c) => c.id) : COURSES.map((c) => c.id);
    const open = GAMES.filter((g) => allowed.includes(g.course) && isUnlocked(state, g.id)).map((g) => g.id);
    const seed = day.split('-').reduce((acc, p) => acc * 100 + Number(p), 0);
    const picks = shuffle(open, makeRng(seed)).slice(0, 3);
    return picks;
  }

  /** Number of stickers unlocked for a star total. */
  function stickersUnlocked(stars) {
    return Math.floor(Math.max(0, stars) / STARS_PER_STICKER);
  }

  /** Local date key 'YYYY-MM-DD' (never toISOString, which is UTC). */
  function dayKey(d) {
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  return {
    ROUNDS_PER_LESSON, LESSONS_PER_WORLD, STARS_PER_STICKER, LEVELS, LEVEL_NAMES, levelFor, AGE_GROUPS, levelForAge, coursesFor, CARDS, SOUNDS, MATCH_COLORS, LOOKALIKE_LOWER, COLORS, SHAPES, GAMES, COURSES, LETTER_WORDS, NUMBER_WORDS, courseGames,
    makeRng, shuffle, sample, getGame, makeLesson, checkAnswer,
    initialState, migrate, completeLesson, worldProgress, isUnlocked, setCourseUnlocked, isCourseUnlocked, dailyTasks, stickersUnlocked, dayKey
  };
});
