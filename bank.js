/**
 * Tiny Thinkers — Picture Logic question bank: 14 topics × 3 difficulty levels (1,860 questions), for age 2–5.
 *
 * Levels:
 *   1 Easy   (age 2–3): two cards, clearly different choices.
 *   2 Medium (age 3–4): three cards, closer look-alikes, finer amounts and sizes.
 *   3 Hard   (age 4–5): four cards, subtle differences and two-step thinking
 *                       ("What do the cow AND the sheep both eat?", only the ears peek out, mirror images,
 *                        feelings from a little story, three animals around the table, ABC patterns).
 *
 * Question types follow the style of picture-logic courses for toddlers: a scene is read aloud and the child
 * taps one of two big picture cards. Every question is plain data:
 *
 *   { id: 'mama-001', topic: 'mama', prompt: 'Find the cat's baby!', speak: '…',
 *     scene: <art spec or null>, options: [correctSpec, ...wrongSpecs], answer: 0, level: 1 }
 *
 * Ids: level-1 questions of the first 11 topics keep their original ids ('mama-001') so saved progress stays valid;
 * every other question is '<topic>-L<level>-NNN' ('mama-L2-001', 'shadow-L1-001').
 *
 * The correct option is always options[0] in the bank; the game shuffles the cards each time it is played.
 *
 * How the bank is built (Factory + Pipeline):
 *  1. Each topic has a generator that enumerates every valid question from small data tables
 *     (what each animal eats, which objects are round, …). Rules live in the tables, not in hand-typed questions,
 *     so a whole topic can't contain a wrong answer without a table being wrong — and the tests check the tables.
 *  2. Candidates are de-duplicated, shuffled with a fixed seed (same bank on every build) and capped per topic
 *     so no topic dominates and each keeps variety.
 *  3. Ids are assigned in order: `<topic>-001`, `<topic>-002`, …
 *
 * UMD: Node (tests, export) and browser (inlined).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./art.js'));
  else root.TTBank = factory(root.ART);
})(typeof self !== 'undefined' ? self : this, function (ART) {
  'use strict';

  /** Fixed seed: changing it reshuffles which candidates make the cut, so keep it stable once kids have progress. */
  const SEED = 20261203;

  /** mulberry32 seeded random generator (same algorithm as logic.js, duplicated to keep this module standalone). */
  function makeRng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  /** Fisher–Yates shuffle returning a new array. */
  function shuffle(arr, rng) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
    return out;
  }
  const pick = (arr, rng) => arr[Math.floor(rng() * arr.length)];
  /** 'a' or 'an' before a word, for spoken sentences ("an owl", "a cat"). */
  const an = (w) => (/^[aeiou]/i.test(w) ? 'an ' : 'a ') + w;

  /** Topic catalogue in learning order. `cap` = how many questions the topic keeps; `color` = stage background. */
  const TOPICS = [
    { id: 'mama', title: 'Moms & babies', color: '#c4ebaa', cap: 60, legacy: true },
    { id: 'food', title: 'Who eats what?', color: '#ffe3a6', cap: 60, legacy: true },
    { id: 'outline', title: 'Match the drawing', color: '#ffd7bb', cap: 50, legacy: true },
    { id: 'bigsmall', title: 'Big or small?', color: '#cdeaf5', cap: 45, legacy: true },
    { id: 'sameshape', title: 'Same shape', color: '#f8cdf1', cap: 50, legacy: true },
    { id: 'feelings', title: 'Feelings', color: '#cdbdf6', cap: 55, legacy: true },
    { id: 'where', title: 'On, under & in', color: '#d9cff8', cap: 55, legacy: true },
    { id: 'hiding', title: "Who's hiding?", color: '#fff1a3', cap: 50, legacy: true },
    { id: 'same', title: 'Find the same', color: '#c4f0f3', cap: 45, legacy: true },
    { id: 'more', title: 'More or fewer?', color: '#ffd3e4', cap: 45, legacy: true },
    { id: 'howmany', title: 'How many?', color: '#c0cdf6', cap: 45, legacy: true },
    { id: 'shadow', title: 'Whose shadow?', color: '#d9e1ea' },
    { id: 'oddone', title: 'Odd one out', color: '#ffe0c4' },
    { id: 'next', title: 'What comes next?', color: '#d3f3c8' },
    // Brain teasers (a second group of courses, from the age-group puzzles in the reference app)
    { id: 'piece', title: 'Missing piece', color: '#ffe1d1', course: 'brain' },
    { id: 'missingnum', title: 'Missing number', color: '#c9ecfb', course: 'brain' },
    { id: 'analogy', title: 'Picture pairs', color: '#e5dcfb', course: 'brain' },
    { id: 'blocks', title: 'Count the blocks', color: '#fde7b0', course: 'brain' },
    { id: 'half', title: 'Finish the picture', color: '#d6f2e0', course: 'brain' },
    { id: 'sudoku', title: 'Picture sudoku', color: '#f9d7e8', course: 'brain' },
    { id: 'otherway', title: 'Facing the other way', color: '#d8e6fb', course: 'brain' },
    { id: 'sizesteps', title: 'Growing sizes', color: '#f2f0c4', course: 'brain' },
    { id: 'samecount', title: 'Same number', color: '#ffd9cc', course: 'brain' },
    { id: 'belongs', title: 'Which one belongs?', color: '#d4efe9', course: 'brain' }
  ];
  /** Difficulty levels and how many questions each level keeps per topic (level 1 of legacy topics uses `cap`). */
  const LEVELS = [1, 2, 3];
  const LEVEL_NAMES = { 1: 'Easy', 2: 'Medium', 3: 'Hard' };
  const LEVEL_CAPS = { 1: 40, 2: 45, 3: 40 };

  // ---------------------------------------------------------------------------------------------
  // Data tables (the "rules" every answer is derived from)
  // ---------------------------------------------------------------------------------------------

  const ALL_SPECIES = Object.keys(ART.SPECIES);
  /** Species that have a drawn baby (frogs start as tadpoles — too confusing at this age). */
  const WITH_BABY = ALL_SPECIES.filter((s) => ART.SPECIES[s].baby);
  /** Look-alike groups: never offered as the two choices of one question, so answers stay fair for a 3-year-old. */
  const LOOKALIKE = [['cat', 'fox', 'lion'], ['hen', 'duck'], ['bear', 'monkey']];
  const lookalike = (a, b) => LOOKALIKE.some((g) => g.includes(a) && g.includes(b));

  /**
   * What each animal eats. The first food is the one we ask about; every listed food counts as "eats it",
   * so a wrong option is never something the animal really eats (a bear is never shown fish as the wrong answer).
   */
  const DIET = {
    monkey: ['banana'], rabbit: ['carrot', 'grass'], dog: ['bone', 'meat'], mouse: ['cheese', 'corn'],
    bear: ['honey', 'fish'], cat: ['fish', 'meat'], penguin: ['fish'], cow: ['grass', 'corn'], sheep: ['grass'],
    hen: ['corn'], panda: ['bamboo'], elephant: ['peanut', 'grass', 'banana'], lion: ['meat'], frog: ['fly']
  };
  const FOODS = [...new Set(Object.values(DIET).flat())];
  /** How a food is said in a sentence. */
  const FOOD_WORD = { banana: 'bananas', carrot: 'carrots', bone: 'bones', cheese: 'cheese', honey: 'honey', fish: 'fish', grass: 'grass', corn: 'corn', bamboo: 'bamboo', peanut: 'peanuts', meat: 'meat', fly: 'flies' };

  /** Objects that can be recoloured (used by big/small and find-the-same). */
  const COLORABLE = Object.keys(ART.OBJECTS).filter((o) => ART.OBJECTS[o].color);
  const COLORS = Object.values(ART.PALETTE);
  /** Objects grouped by shape for "Same shape". */
  const SHAPED = { round: [], triangle: [], square: [] };
  for (const [id, O] of Object.entries(ART.OBJECTS)) if (O.shape) SHAPED[O.shape].push(id);
  const SHAPE_PROMPT = { round: 'Find something round, like me!', triangle: 'Find a triangle, like me!', square: 'Find a square, like me!' };

  const MOODS = ['happy', 'sad', 'surprised', 'angry', 'sleepy'];
  const COUNT_WORD = ['zero', 'one', 'two', 'three', 'four', 'five', 'six'];
  const GROUP_IDS = Object.keys(ART.GROUPS);
  /** Covers for hiding questions, and how they're said. */
  const COVERS = { bush: 'behind the bush', rock: 'behind the rock', box: 'behind the box' };
  /** Species whose head-top is distinctive enough to guess from what peeks out. */
  const PEEKERS = ALL_SPECIES.filter((s) => ART.SPECIES[s].ears !== 'none' || s === 'frog');

  const A = (s, extra) => ({ t: 'animal', s, ...extra });
  const O = (o, extra) => ({ t: 'obj', o, ...extra });
  const nameOf = (spec) => spec.t === 'animal' ? ART.SPECIES[spec.s].name : ART.OBJECTS[spec.o].name;

  // ---------------------------------------------------------------------------------------------
  // Generators: each returns every valid candidate for its topic.
  // Candidate shape: { prompt, speak?, scene, options: [correct, wrong] }
  // ---------------------------------------------------------------------------------------------

  const GENERATORS = {
    /** Mom → which baby is hers; baby → which mom is his. */
    mama() {
      const out = [];
      for (const s of WITH_BABY) for (const d of WITH_BABY) {
        if (s === d || lookalike(s, d)) continue;
        const S = ART.SPECIES[s];
        out.push({ prompt: `Find the ${S.name}'s baby!`, speak: `Here is ${an(S.name)}. Can you find the ${S.name}'s baby?`, scene: { t: 'scene', k: 'mama', s }, options: [A(s, { baby: true }), A(d, { baby: true })] });
        out.push({ prompt: `Who is the ${S.baby}'s mom?`, speak: `This is ${an(S.baby)}. Who is the ${S.baby}'s mom?`, scene: { t: 'scene', k: 'mama', s, baby: true }, options: [A(s), A(d)] });
      }
      return out;
    },

    /** What does this animal eat? / Who eats this food? */
    food() {
      const out = [];
      for (const [s, diet] of Object.entries(DIET)) {
        const name = ART.SPECIES[s].name;
        for (const f of FOODS) {
          if (diet.includes(f)) continue;
          out.push({ prompt: `What does the ${name} eat?`, speak: `The ${name} is hungry! What does the ${name} like to eat?`, scene: { t: 'scene', k: 'mama', s }, options: [O(diet[0]), O(f)] });
        }
      }
      for (const f of FOODS) {
        const eaters = Object.keys(DIET).filter((s) => DIET[s].includes(f));
        const others = Object.keys(DIET).filter((s) => !DIET[s].includes(f));
        for (const e of eaters) for (const o of others) {
          if (lookalike(e, o)) continue;
          out.push({ prompt: `Who eats ${FOOD_WORD[f]}?`, speak: `Look! Who likes to eat ${FOOD_WORD[f]}?`, scene: { t: 'scene', k: 'item', item: O(f) }, options: [A(e), A(o)] });
        }
      }
      return out;
    },

    /** Colouring-book outline → the matching coloured picture. */
    outline() {
      const out = [];
      const animals = ALL_SPECIES.map((s) => A(s));
      const objects = Object.keys(ART.OBJECTS).map((o) => O(o));
      for (const pool of [animals, objects]) {
        for (const a of pool) for (const b of pool) {
          if (a === b || (a.t === 'animal' && lookalike(a.s, b.s))) continue;
          out.push({ prompt: 'Which one is in the drawing?', speak: `Look at the drawing. Which picture is the same?`, scene: { t: 'scene', k: 'outline', item: a }, options: [a, b] });
        }
      }
      return out;
    },

    /** Two of the same thing in different sizes. */
    bigsmall() {
      const out = [];
      const items = [...Object.keys(ART.OBJECTS).map((o) => O(o)), ...ALL_SPECIES.map((s) => A(s))];
      for (const it of items) {
        const n = nameOf(it);
        const big = { ...it, scale: 1 }, small = { ...it, scale: 0.5 };
        out.push({ prompt: `Tap the BIG ${n}!`, speak: `Which ${n} is big? Tap the big one!`, scene: null, options: [big, small] });
        out.push({ prompt: `Tap the small ${n}!`, speak: `Which ${n} is small? Tap the small one!`, scene: null, options: [small, big] });
      }
      return out;
    },

    /** A shape friend asks for something with the same shape. */
    sameshape() {
      const out = [];
      for (const shape of Object.keys(SHAPED)) {
        const others = Object.keys(SHAPED).filter((x) => x !== shape).flatMap((x) => SHAPED[x]);
        for (const good of SHAPED[shape]) for (const bad of others) {
          out.push({ prompt: SHAPE_PROMPT[shape], scene: { t: 'scene', k: 'shape', shape, color: '#5568e8' }, options: [O(good), O(bad)] });
        }
      }
      return out;
    },

    /** Two children with different feelings. */
    feelings(rng) {
      const out = [];
      for (const m of MOODS) for (const o of MOODS) {
        if (m === o) continue;
        for (let v = 0; v < 3; v++) {
          const look = () => ({ hair: Math.floor(rng() * 4), hc: Math.floor(rng() * 4), skin: Math.floor(rng() * 4), shirt: pick(COLORS, rng) });
          out.push({ prompt: `Who is ${m}?`, speak: `Look at their faces. Who is ${m}?`, scene: null, options: [{ t: 'kid', mood: m, ...look() }, { t: 'kid', mood: o, ...look() }] });
        }
      }
      return out;
    },

    /** Position words: on / under (chair, table), in / next to (box). */
    where() {
      const out = [];
      const pool = ALL_SPECIES.filter((s) => s !== 'elephant'); // elephants don't fit on chairs, even in picture books
      for (const a of pool) for (const b of pool) {
        if (a === b || lookalike(a, b)) continue;
        for (const k of ['chair', 'table']) {
          out.push({ prompt: `Who is ON the ${k}?`, speak: `Who is sitting on the ${k}?`, scene: { t: 'scene', k, on: a, under: b }, options: [A(a), A(b)] });
          out.push({ prompt: `Who is UNDER the ${k}?`, speak: `Who is under the ${k}?`, scene: { t: 'scene', k, on: b, under: a }, options: [A(a), A(b)] });
        }
        out.push({ prompt: 'Who is IN the box?', speak: 'Who is hiding in the box?', scene: { t: 'scene', k: 'box', inside: a, beside: b }, options: [A(a), A(b)] });
        out.push({ prompt: 'Who is NEXT TO the box?', speak: 'Who is standing next to the box?', scene: { t: 'scene', k: 'box', inside: b, beside: a }, options: [A(a), A(b)] });
      }
      return out;
    },

    /** Only the top of an animal's head peeks out; the wrong choice always has different ears. */
    hiding() {
      const out = [];
      for (const s of PEEKERS) for (const d of PEEKERS) {
        if (s === d || lookalike(s, d) || ART.SPECIES[s].ears === ART.SPECIES[d].ears) continue;
        for (const [cover, words] of Object.entries(COVERS)) {
          out.push({ prompt: `Who is hiding ${words}?`, speak: `Someone is hiding ${words}! Who is it?`, scene: { t: 'scene', k: 'hide', s, cover }, options: [A(s), A(d)] });
        }
      }
      return out;
    },

    /** Same object, one card differs only in colour. */
    same() {
      const out = [];
      for (const o of COLORABLE) for (const c1 of COLORS) for (const c2 of COLORS) {
        if (c1 === c2) continue;
        out.push({ prompt: 'Find the same picture!', speak: 'Look carefully. Which picture is exactly the same?', scene: { t: 'scene', k: 'same', item: O(o, { color: c1 }) }, options: [O(o, { color: c1 }), O(o, { color: c2 })] });
      }
      return out;
    },

    /** Compare two amounts that differ by at least 2, so the difference is visible at a glance. */
    more() {
      const out = [];
      for (const c of GROUP_IDS) {
        const plural = ART.GROUPS[c].plural;
        for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) {
          if (Math.abs(a - b) < 2) continue;
          const [hi, lo] = a > b ? [a, b] : [b, a];
          if (a > b) out.push({ prompt: `Where are MORE ${plural}?`, speak: `Where are there more ${plural}?`, scene: null, options: [{ t: 'group', c, n: hi }, { t: 'group', c, n: lo }] });
          else out.push({ prompt: `Where are FEWER ${plural}?`, speak: `Where are there fewer ${plural}? Fewer means not so many.`, scene: null, options: [{ t: 'group', c, n: lo }, { t: 'group', c, n: hi }] });
        }
      }
      return out;
    },

    /** Find the picture with exactly 1–4 things. */
    howmany() {
      const out = [];
      for (const c of GROUP_IDS) {
        const G = ART.GROUPS[c];
        for (let n = 1; n <= 4; n++) for (let m = 1; m <= 4; m++) {
          if (n === m) continue;
          const thing = n === 1 ? G.item : G.plural;
          const verb = n === 1 ? 'is' : 'are';
          const W = COUNT_WORD[n];
          out.push({ prompt: `Where ${verb} ${W.toUpperCase()} ${thing}?`, speak: `Let's count! Where ${verb} ${W} ${thing}?`, scene: null, options: [{ t: 'group', c, n }, { t: 'group', c, n: m }] });
        }
      }
      return out;
    }
  };

  // ---------------------------------------------------------------------------------------------
  // Harder levels and new topics. These generators *sample* random candidates (enumerating every
  // 4-card combination would be millions); the pipeline then de-duplicates and caps them.
  // Every candidate still follows the same rule tables, and the tests re-check each rule.
  // ---------------------------------------------------------------------------------------------

  const sampleK = (arr, k, rng) => shuffle(arr, rng).slice(0, k);
  /** Calls make() n times and keeps the non-null candidates. */
  const draw = (n, make) => { const out = []; for (let i = 0; i < n; i++) { const q = make(); if (q) out.push(q); } return out; };
  /** Stable 32-bit hash of a string (FNV-1a), used to give each topic/level its own seed. */
  const hashStr = (str) => { let h = 2166136261; for (const ch of str) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
  /** Cards per level: 2 / 3 / 4. */
  const cardsFor = (level) => level + 1;

  /** Animal pairs that share exactly one food — for "What do the X and the Y both eat?". */
  const BOTH = [];
  const eaters = Object.keys(DIET);
  for (let i = 0; i < eaters.length; i++) for (let j = i + 1; j < eaters.length; j++) {
    const shared = DIET[eaters[i]].filter((f) => DIET[eaters[j]].includes(f));
    if (shared.length === 1) BOTH.push([eaters[i], eaters[j], shared[0]]);
  }

  /** Little stories for hard "Feelings" questions; {n} is a child's name. */
  const STORIES = {
    happy: ['{n} got a birthday present.', '{n} is playing with a new puppy.'],
    sad: ['{n} dropped the ice cream on the floor.', '{n} lost a favourite teddy.'],
    surprised: ['A jack-in-the-box just popped up in front of {n}!', '{n} found a frog inside a boot!'],
    angry: ['Someone knocked down the tower {n} was building.', 'Someone grabbed the toy {n} was playing with.'],
    sleepy: ['It is very late and {n} had a long, busy day.', 'It is bedtime and {n} keeps yawning.']
  };
  const NAMES = ['Mia', 'Leo', 'Ava', 'Sam', 'Zoe', 'Max', 'Lily', 'Ben'];
  const look = (rng) => ({ hair: Math.floor(rng() * 4), hc: Math.floor(rng() * 4), skin: Math.floor(rng() * 4), shirt: pick(COLORS, rng) });

  /** Sizes for "biggest / smallest": medium has clear steps, hard has close ones. */
  const SIZE_STEPS = { 2: [1, 0.72, 0.45], 3: [1, 0.86, 0.72, 0.58] };
  const SIZE_ITEMS = [...Object.keys(ART.OBJECTS).map((o) => O(o)), ...ALL_SPECIES.map((s) => A(s))];

  /** Things that look different when mirrored or recoloured (hard "Find the same"). */
  const ASYM_OBJECTS = ['car', 'fish', 'umbrella', 'flower', 'apple'];
  const ASYM_ANIMALS = ['cat', 'dog', 'fox', 'monkey', 'mouse', 'pig', 'lion', 'cow', 'elephant'];
  const FUR_ALT = ['#9a9aa8', '#c48c5c', '#f29b38', '#2f3446'];

  /**
   * Shadows: only things whose outline is unmistakable (a plain circle or square could be many things).
   * SIL_TWINS have identical outlines and are never offered together.
   */
  const SHADOW_OBJECTS = ['banana', 'carrot', 'bone', 'cheese', 'honey', 'fish', 'grass', 'corn', 'bamboo', 'peanut', 'meat', 'fly', 'car', 'star', 'flower', 'icecream', 'cupcake', 'umbrella', 'kite', 'apple', 'balloon', 'partyhat', 'watermelon', 'gift', 'orange'];
  const SIL_TWINS = [['bear', 'panda']];
  const silTwins = (a, b) => SIL_TWINS.some((g) => g.includes(a) && g.includes(b));
  /** Hard shadow groups: similar outlines inside each group. */
  const SHADOW_GROUPS = [
    ['cat', 'fox', 'lion', 'dog'], ['hen', 'duck', 'owl', 'penguin'], ['bear', 'monkey', 'mouse', 'pig'],
    ['rabbit', 'mouse', 'cat', 'sheep'], ['cow', 'elephant', 'pig', 'sheep'],
    ['icecream', 'cupcake', 'balloon', 'apple'], ['banana', 'carrot', 'corn', 'fish'], ['car', 'umbrella', 'kite', 'star'], ['bone', 'cheese', 'meat', 'peanut']
  ];
  const specOf = (id) => ART.SPECIES[id] ? A(id) : O(id);
  const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);

  /** Odd-one-out categories. */
  const CATS = { fruit: ['apple', 'banana', 'orange', 'watermelon'], sweet: ['cookie', 'cupcake', 'icecream'], toy: ['ball', 'kite', 'block', 'balloon'], veg: ['carrot', 'corn'] };
  const THINGS = Object.values(CATS).flat();
  const BIRDS = ALL_SPECIES.filter((s) => ART.SPECIES[s].bird);
  const MAMMALS = ALL_SPECIES.filter((s) => !ART.SPECIES[s].bird && s !== 'frog');

  /** Picture patterns (letters = positions in the repeating unit) and how many pictures are shown before the "?". */
  const PATTERNS = { 1: ['AB'], 2: ['AAB', 'ABB'], 3: ['ABC', 'AABB', 'ABCC'] };
  const SHOWN = { 1: 4, 2: 5, 3: 5 };
  const SEQ_ITEMS = [A('cat'), A('dog'), A('rabbit'), A('pig'), A('frog'), A('penguin'), A('hen'), A('mouse'), O('apple'), O('banana'), O('ball'), O('star'), O('car'), O('flower'), O('fish'), O('icecream')];
  const WHERE_POOL = ALL_SPECIES.filter((s) => s !== 'elephant');
  /** True when no two of the given species are look-alikes. */
  const allDistinct = (list) => list.every((a, i) => list.every((b, j) => i === j || !lookalike(a, b)));

  // ---- Brain-teaser tables ----
  /** Where the hole goes: animals lose their face or tummy, things lose their middle. */
  const HOLES = { face: { x: 30, y: 20, s: 38 }, tummy: { x: 32, y: 58, s: 34 }, middle: { x: 31, y: 34, s: 38 } };
  const PIECE_OBJECTS = ['ball', 'orange', 'cookie', 'clock', 'button', 'gift', 'block', 'cracker', 'frame', 'window', 'apple', 'cupcake', 'icecream', 'pizza', 'watermelon', 'cheese', 'partyhat', 'star'];
  /** Pictures that are the same on both sides (so a half can be finished). Cow, cat… have tails or spots on one side. */
  const SYM_OBJECTS = ['star', 'gift', 'partyhat', 'tent', 'icecream', 'cupcake', 'clock', 'button', 'window', 'block', 'ball'];
  const SYM_ANIMALS = ['bear', 'panda', 'owl', 'frog', 'penguin', 'sheep'];
  const SYM_LOOKS = [['bear', 'panda'], ['owl', 'penguin'], ['clock', 'button'], ['cupcake', 'icecream'], ['partyhat', 'tent'], ['gift', 'block']];
  const symLook = (a, b) => SYM_LOOKS.some((g) => g.includes(a) && g.includes(b));
  const SUDOKU_PICS = [O('apple'), O('star'), O('ball', { color: ART.PALETTE.blue }), O('flower', { color: ART.PALETTE.purple })];
  const FARM = ['cow', 'pig', 'sheep', 'hen', 'duck'], WILD = ['lion', 'elephant', 'monkey', 'panda', 'fox', 'bear'];
  const NUM_COLORS = Object.values(ART.PALETTE);
  const N = (v, i = 0) => ({ t: 'num', v: String(v), color: NUM_COLORS[i % NUM_COLORS.length] });
  /** Numbers near `n` (within `spread`), never `n` itself and never below `min`. */
  const near = (n, spread, min = 0, max = 99) => { const out = []; for (let x = n - spread; x <= n + spread; x++) if (x !== n && x >= min && x <= max) out.push(x); return out; };

  /**
   * Random block tower: `n` cubes in up to `maxCols` columns, no column taller than `maxH`.
   * Every cube sits on the ground or on another cube.
   */
  function tower(n, maxCols, maxH, rng) {
    for (let tries = 0; tries < 50; tries++) {
      const cols = 1 + Math.floor(rng() * maxCols), heights = Array(cols).fill(1);
      let left = n - cols;
      if (left < 0) continue;
      while (left > 0) { const c = Math.floor(rng() * cols); if (heights[c] < maxH) { heights[c]++; left--; } else if (heights.every((h) => h >= maxH)) break; }
      if (left > 0) continue;
      return heights.flatMap((h, c) => Array.from({ length: h }, (_, r) => [c, r]));
    }
    return Array.from({ length: n }, (_, i) => [i, 0]);
  }

  /** Random n×n Latin square (every row and column has each symbol once), as symbol indexes. */
  function latin(n, rng) {
    const rows = shuffle([...Array(n).keys()], rng), cols = shuffle([...Array(n).keys()], rng), sym = shuffle([...Array(n).keys()], rng);
    return rows.flatMap((r) => cols.map((c) => sym[(r + c) % n]));
  }

  /** Generators for levels 2–3 of the original topics and all levels of the new ones: (level, rng) → candidates. */
  const LEVEL_GENERATORS = {
    mama(level, rng) {
      return draw(900, () => {
        const s = pick(WITH_BABY, rng), k = cardsFor(level), S = ART.SPECIES[s];
        const pool = WITH_BABY.filter((x) => x !== s);
        // Hard: bring in the look-alikes first (kitten vs fox cub vs lion cub).
        const near = level === 3 ? sampleK(pool.filter((x) => lookalike(s, x)), 2, rng) : [];
        const ds = [...near, ...sampleK(pool.filter((x) => !near.includes(x)), k - 1 - near.length, rng)];
        return rng() < 0.5
          ? { prompt: `Find the ${S.name}'s baby!`, speak: `Here is ${an(S.name)}. Can you find the ${S.name}'s baby?`, scene: { t: 'scene', k: 'mama', s }, options: [A(s, { baby: true }), ...ds.map((d) => A(d, { baby: true }))] }
          : { prompt: `Who is the ${S.baby}'s mom?`, speak: `This is ${an(S.baby)}. Who is the ${S.baby}'s mom?`, scene: { t: 'scene', k: 'mama', s, baby: true }, options: [A(s), ...ds.map((d) => A(d))] };
      });
    },

    food(level, rng) {
      return draw(900, () => {
        const k = cardsFor(level);
        if (level === 3 && rng() < 0.5) {
          const [a, b, f] = pick(BOTH, rng), na = ART.SPECIES[a].name, nb = ART.SPECIES[b].name;
          // Wrong foods may be eaten by ONE of them — that's the trick — but never by both.
          return { prompt: `What do the ${na} and the ${nb} both eat?`, speak: `Look at the ${na} and the ${nb}. What food do they both like?`, scene: { t: 'scene', k: 'pair', a, b }, options: [O(f), ...sampleK(FOODS.filter((x) => x !== f), 3, rng).map((x) => O(x))] };
        }
        if (rng() < 0.5) {
          const s = pick(eaters, rng), name = ART.SPECIES[s].name;
          return { prompt: `What does the ${name} eat?`, speak: `The ${name} is hungry! What does the ${name} like to eat?`, scene: { t: 'scene', k: 'mama', s }, options: [O(DIET[s][0]), ...sampleK(FOODS.filter((f) => !DIET[s].includes(f)), k - 1, rng).map((x) => O(x))] };
        }
        const f = pick(FOODS, rng);
        const yes = eaters.filter((s) => DIET[s].includes(f)), no = eaters.filter((s) => !DIET[s].includes(f));
        return { prompt: `Who eats ${FOOD_WORD[f]}?`, speak: `Look! Who likes to eat ${FOOD_WORD[f]}?`, scene: { t: 'scene', k: 'item', item: O(f) }, options: [A(pick(yes, rng)), ...sampleK(no, k - 1, rng).map((x) => A(x))] };
      });
    },

    outline(level, rng) {
      const objs = Object.keys(ART.OBJECTS);
      return draw(900, () => {
        const k = cardsFor(level);
        let item, ds;
        if (rng() < 0.5) {
          const s = pick(ALL_SPECIES, rng), pool = ALL_SPECIES.filter((x) => x !== s);
          const near = sampleK(pool.filter((x) => lookalike(s, x)), level === 3 ? 2 : 1, rng);
          ds = [...near, ...sampleK(pool.filter((x) => !near.includes(x)), k - 1 - near.length, rng)].map((x) => A(x));
          item = A(s);
        } else {
          const o = pick(objs, rng), shape = ART.OBJECTS[o].shape;
          // Hard: wrong choices share the outline's shape (a round drawing among round things).
          const near = level === 3 && shape ? sampleK(SHAPED[shape].filter((x) => x !== o), 2, rng) : [];
          ds = [...near, ...sampleK(objs.filter((x) => x !== o && !near.includes(x)), k - 1 - near.length, rng)].map((x) => O(x));
          item = O(o);
        }
        return { prompt: 'Which one is in the drawing?', speak: 'Look at the drawing. Which picture is the same?', scene: { t: 'scene', k: 'outline', item }, options: [item, ...ds] };
      });
    },

    bigsmall(level, rng) {
      return draw(500, () => {
        const it = pick(SIZE_ITEMS, rng), n = nameOf(it), steps = SIZE_STEPS[level], big = rng() < 0.5;
        const order = big ? steps : [...steps].reverse();
        return { prompt: big ? `Tap the BIGGEST ${n}!` : `Tap the SMALLEST ${n}!`, speak: big ? `Which ${n} is the biggest of all?` : `Which ${n} is the smallest of all?`, scene: null, options: order.map((sc) => ({ ...it, scale: sc })) };
      });
    },

    sameshape(level, rng) {
      return draw(800, () => {
        const shape = pick(Object.keys(SHAPED), rng);
        const others = Object.keys(SHAPED).filter((x) => x !== shape).flatMap((x) => SHAPED[x]);
        return { prompt: SHAPE_PROMPT[shape], scene: { t: 'scene', k: 'shape', shape, color: level === 3 ? pick(COLORS, rng) : '#5568e8' }, options: [O(pick(SHAPED[shape], rng)), ...sampleK(others, cardsFor(level) - 1, rng).map((x) => O(x))] };
      });
    },

    feelings(level, rng) {
      return draw(700, () => {
        const m = pick(MOODS, rng), ds = sampleK(MOODS.filter((x) => x !== m), cardsFor(level) - 1, rng);
        const options = [{ t: 'kid', mood: m, ...look(rng) }, ...ds.map((d) => ({ t: 'kid', mood: d, ...look(rng) }))];
        if (level === 2) return { prompt: `Who is ${m}?`, speak: `Look at their faces. Who is ${m}?`, scene: null, options };
        const n = pick(NAMES, rng), story = pick(STORIES[m], rng).replace('{n}', n);
        return { prompt: `${story} How does ${n} feel?`, speak: `${story} How does ${n} feel? Find ${n}'s face.`, scene: null, options, rule: m };
      });
    },

    where(level, rng) {
      return draw(1200, () => {
        const [a, b, c, e] = sampleK(WHERE_POOL, 4, rng);
        if (!allDistinct([a, b, c, e])) return null;
        if (level === 2) {
          const k = pick(['chair', 'table', 'box'], rng), askFirst = rng() < 0.5;
          if (k === 'box') {
            const scene = { t: 'scene', k, inside: a, beside: b };
            return askFirst
              ? { prompt: 'Who is IN the box?', speak: 'Who is hiding in the box?', scene, options: [A(a), A(b), A(e)] }
              : { prompt: 'Who is NEXT TO the box?', speak: 'Who is standing next to the box?', scene, options: [A(b), A(a), A(e)] };
          }
          const scene = { t: 'scene', k, on: a, under: b };
          return askFirst
            ? { prompt: `Who is ON the ${k}?`, speak: `Who is sitting on the ${k}?`, scene, options: [A(a), A(b), A(e)] }
            : { prompt: `Who is UNDER the ${k}?`, speak: `Who is under the ${k}?`, scene, options: [A(b), A(a), A(e)] };
        }
        const k = pick(['chair', 'table'], rng), scene = { t: 'scene', k, on: a, under: b, beside: c };
        const ask = pick(['ON', 'UNDER', 'NEXT TO'], rng), ans = { ON: a, UNDER: b, 'NEXT TO': c }[ask];
        const said = { ON: `Who is sitting on the ${k}?`, UNDER: `Who is under the ${k}?`, 'NEXT TO': `Who is standing next to the ${k}?` }[ask];
        return { prompt: `Who is ${ask} the ${k}?`, speak: said, scene, options: [A(ans), ...[a, b, c].filter((x) => x !== ans).map((x) => A(x)), A(e)] };
      });
    },

    hiding(level, rng) {
      // A wrong animal must not look the same from the part that peeks out (same ears AND same fur).
      const sameTop = (x, y) => ART.SPECIES[x].ears === ART.SPECIES[y].ears && ART.SPECIES[x].fur === ART.SPECIES[y].fur;
      return draw(900, () => {
        const s = pick(PEEKERS, rng), pool = PEEKERS.filter((x) => x !== s && !sameTop(s, x));
        // Tricky choice first: an animal with the same kind of ears, or a look-alike.
        const near = sampleK(pool.filter((x) => ART.SPECIES[x].ears === ART.SPECIES[s].ears || lookalike(s, x)), 1, rng);
        const ds = [...near, ...sampleK(pool.filter((x) => !near.includes(x)), cardsFor(level) - 1 - near.length, rng)];
        const [cover, words] = pick(Object.entries(COVERS), rng);
        const scene = { t: 'scene', k: 'hide', s, cover };
        if (level === 3) scene.peek = 'ears';
        return { prompt: `Who is hiding ${words}?`, speak: level === 3 ? `Only the very top is peeking out ${words}! Who is it?` : `Someone is hiding ${words}! Who is it?`, scene, options: [A(s), ...ds.map((x) => A(x))] };
      });
    },

    same(level, rng) {
      return draw(700, () => {
        if (level === 2) {
          const o = pick(COLORABLE, rng), [c1, ...cs] = sampleK(COLORS, 3, rng);
          return { prompt: 'Find the same picture!', speak: 'Look carefully. Which picture is exactly the same?', scene: { t: 'scene', k: 'same', item: O(o, { color: c1 }) }, options: [O(o, { color: c1 }), ...cs.map((c) => O(o, { color: c }))] };
        }
        // Hard: one card is recoloured, one is a mirror image, one is a little smaller.
        let base, recolour;
        if (rng() < 0.5) {
          const o = pick(ASYM_OBJECTS, rng), [c1, c2] = sampleK(COLORS, 2, rng);
          base = O(o, { color: c1 }); recolour = O(o, { color: c2 });
        } else {
          const s = pick(ASYM_ANIMALS, rng);
          base = A(s); recolour = A(s, { color: pick(FUR_ALT.filter((f) => f !== ART.SPECIES[s].fur), rng) });
        }
        return { prompt: 'Find the same picture!', speak: 'Look very carefully at every little detail. Which picture is exactly the same?', scene: { t: 'scene', k: 'same', item: base }, options: [base, recolour, { ...base, flip: true }, { ...base, scale: 0.82 }] };
      });
    },

    more(level, rng) {
      return draw(700, () => {
        const c = pick(GROUP_IDS, rng), plural = ART.GROUPS[c].plural;
        if (level === 2) {
          // Amounts only one apart: the child has to really count or compare carefully.
          const a = 1 + Math.floor(rng() * 5), b = a + 1, wantMore = rng() < 0.5;
          return wantMore
            ? { prompt: `Where are MORE ${plural}?`, speak: `Where are there more ${plural}? Look closely!`, scene: null, options: [{ t: 'group', c, n: b }, { t: 'group', c, n: a }] }
            : { prompt: `Where are FEWER ${plural}?`, speak: `Where are there fewer ${plural}? Look closely!`, scene: null, options: [{ t: 'group', c, n: a }, { t: 'group', c, n: b }] };
        }
        const ns = sampleK([1, 2, 3, 4, 5, 6], 3, rng).sort((x, y) => x - y);
        if (!(ns[1] - ns[0] === 1 || ns[2] - ns[1] === 1)) return null; // keep at least two neighbours: really hard
        const most = rng() < 0.5;
        const order = most ? [ns[2], ns[0], ns[1]] : [ns[0], ns[1], ns[2]];
        return { prompt: most ? `Where are the MOST ${plural}?` : `Where are the FEWEST ${plural}?`, speak: most ? `Where are there the most ${plural}?` : `Where are there the fewest ${plural}?`, scene: null, options: order.map((n) => ({ t: 'group', c, n })) };
      });
    },

    howmany(level, rng) {
      return draw(700, () => {
        const c = pick(GROUP_IDS, rng), G = ART.GROUPS[c];
        const [lo, hi, nTarget] = level === 2 ? [1, 5, 1 + Math.floor(rng() * 5)] : [2, 6, 3 + Math.floor(rng() * 4)];
        const range = []; for (let i = lo; i <= hi; i++) if (i !== nTarget) range.push(i);
        const ds = sampleK(range, cardsFor(level) - 1, rng);
        const n = nTarget, W = COUNT_WORD[n], thing = n === 1 ? G.item : G.plural, verb = n === 1 ? 'is' : 'are';
        return { prompt: `Where ${verb} ${W.toUpperCase()} ${thing}?`, speak: `Let's count carefully! Where ${verb} ${W} ${thing}?`, scene: null, options: [{ t: 'group', c, n }, ...ds.map((m) => ({ t: 'group', c, n: m }))] };
      });
    },

    /** New: whose shadow is this? */
    shadow(level, rng) {
      const pool = [...ALL_SPECIES, ...SHADOW_OBJECTS];
      return draw(900, () => {
        let id, ds;
        if (level === 3) {
          const g = pick(SHADOW_GROUPS, rng);
          id = pick(g, rng);
          ds = g.filter((x) => x !== id && !silTwins(id, x));
          if (ds.length < 3) return null;
        } else {
          id = pick(pool, rng);
          const sameKind = pool.filter((x) => x !== id && !silTwins(id, x) && (!!ART.SPECIES[x] === !!ART.SPECIES[id]));
          const near = level === 2 ? sampleK(sameKind.filter((x) => lookalike(id, x)), 1, rng) : [];
          ds = [...near, ...sampleK(sameKind.filter((x) => !near.includes(x)), cardsFor(level) - 1 - near.length, rng)];
        }
        const item = specOf(id), isAnimal = !!ART.SPECIES[id];
        return { prompt: isAnimal ? 'Whose shadow is this?' : 'What made this shadow?', speak: 'Look at the shadow. Which picture made it?', scene: { t: 'scene', k: 'shadow', item }, options: [item, ...ds.slice(0, cardsFor(level) - 1).map(specOf)] };
      });
    },

    /** New: which one does not belong? (rule recorded for the tests and the exported list) */
    oddone(level, rng) {
      const Q = (options, rule) => ({ prompt: 'Which one does not belong?', speak: level === 1 ? 'Two of these go together. Which one does not belong?' : 'Three of these go together. Which one does not belong?', scene: null, options, rule });
      return draw(900, () => {
        if (level === 1) {
          if (rng() < 0.5) {
            const [a, b] = sampleK(ALL_SPECIES, 2, rng);
            return Q([O(pick(THINGS, rng)), A(a), A(b)], 'not-an-animal');
          }
          const cat = pick(['fruit', 'sweet', 'toy', 'veg'], rng), [x, y] = sampleK(CATS[cat], 2, rng);
          return Q([A(pick(ALL_SPECIES, rng)), O(x), O(y)], 'animal');
        }
        if (level === 2) {
          const [ca, cb] = sampleK(['fruit', 'sweet', 'toy'], 2, rng);
          const three = sampleK(CATS[ca], 3, rng), odd = pick([...CATS[cb], ...CATS.veg].filter((x) => !CATS[ca].includes(x)), rng);
          return Q([O(odd), ...three.map((x) => O(x))], `category:${ca}`);
        }
        const kind = pick(['bird', 'baby', 'shape', 'color'], rng);
        if (kind === 'bird') return Q([A(pick(MAMMALS, rng)), ...sampleK(BIRDS, 3, rng).map((x) => A(x))], 'birds');
        if (kind === 'baby') {
          const [adult, ...babies] = sampleK(WITH_BABY, 4, rng);
          return Q([A(adult), ...babies.map((x) => A(x, { baby: true }))], 'babies');
        }
        if (kind === 'shape') {
          const shape = pick(Object.keys(SHAPED), rng);
          const odd = pick(Object.keys(SHAPED).filter((x) => x !== shape).flatMap((x) => SHAPED[x]), rng);
          return Q([O(odd), ...sampleK(SHAPED[shape], 3, rng).map((x) => O(x))], `shape:${shape}`);
        }
        const [c1, c2] = sampleK(COLORS, 2, rng), objs = sampleK(COLORABLE, 4, rng);
        return Q([O(objs[0], { color: c2 }), ...objs.slice(1).map((o) => O(o, { color: c1 }))], `colour:${ART.COLOR_NAME[c1]}`);
      });
    },

    // ------------------------------------------------------------------ Brain teasers

    /** A square is cut out of a picture: which piece fits? Hard adds a piece of the SAME picture from the wrong place. */
    piece(level, rng) {
      return draw(900, () => {
        const isAnimal = rng() < 0.55;
        const id = isAnimal ? pick(ALL_SPECIES, rng) : pick(PIECE_OBJECTS, rng);
        const holeName = isAnimal ? pick(['face', 'tummy'], rng) : 'middle', hole = HOLES[holeName];
        const item = specOf(id), pool = (isAnimal ? ALL_SPECIES : PIECE_OBJECTS).filter((x) => x !== id && (level === 3 || !lookalike(id, x)));
        const wrong = [];
        if (level === 3 && isAnimal) wrong.push({ ...item, piece: HOLES[holeName === 'face' ? 'tummy' : 'face'] });
        for (const x of sampleK(pool, cardsFor(level) - 1 - wrong.length, rng)) wrong.push({ ...specOf(x), piece: hole });
        return { prompt: 'Which piece is missing?', speak: 'Oh no, a piece is missing! Which piece fits in the hole?', scene: { t: 'scene', k: 'item', item: { ...item, hole } }, options: [{ ...item, piece: hole }, ...wrong] };
      });
    },

    /** Number rows with a gap: Easy counts up to 10, Medium has the gap anywhere, Hard counts in 2s or backwards up to 20. */
    missingnum(level, rng) {
      return draw(900, () => {
        let seq, gap;
        if (level === 1) {
          const len = rng() < 0.5 ? 3 : 4, start = 1 + Math.floor(rng() * 7);
          seq = Array.from({ length: len }, (_, i) => start + i); gap = len - 1;
        } else if (level === 2) {
          const len = rng() < 0.5 ? 4 : 5, start = 1 + Math.floor(rng() * (11 - len));
          seq = Array.from({ length: len }, (_, i) => start + i); gap = Math.floor(rng() * len);
        } else {
          const step = pick([2, -1, -2, 1], rng), len = 5;
          const lo = step < 0 ? -step * (len - 1) : 0, hi = 20 - (step > 0 ? step * (len - 1) : 0);
          const start = step === 1 ? 10 + Math.floor(rng() * 7) : lo + Math.floor(rng() * (hi - lo + 1));
          seq = Array.from({ length: len }, (_, i) => start + step * i); gap = Math.floor(rng() * len);
        }
        const ans = seq[gap];
        // Wrong numbers are close to the answer; on Easy/Medium they are never numbers already shown in the row.
        const wrong = sampleK(near(ans, level === 3 ? 3 : 5, 0, 20).filter((x) => level === 3 || !seq.includes(x)), cardsFor(level) - 1, rng);
        if (wrong.length < cardsFor(level) - 1) return null;
        const down = seq[1] < seq[0];
        return {
          prompt: 'Which number is missing?',
          speak: down ? 'These numbers count down. Which number is missing?' : seq[1] - seq[0] === 2 ? 'These numbers jump by two. Which number is missing?' : "Let's count along. Which number is missing?",
          scene: { t: 'scene', k: 'seq', items: seq.map((v, i) => (i === gap ? null : N(v, i))) },
          options: [N(ans, 0), ...wrong.map((v) => N(v, 0))],
          rule: seq.join(',')
        };
      });
    },

    /** Picture pairs: cat → kitten, dog → ? (relations: baby, food). Hard offers the tempting "copy" of the example. */
    analogy(level, rng) {
      const rel = {
        baby: { ok: (x) => !!ART.SPECIES[x].baby, of: (x) => A(x, { baby: true }), say: (x) => ART.SPECIES[x].baby },
        food: { ok: (x) => !!DIET[x], of: (x) => O(DIET[x][0]), say: (x) => ART.OBJECTS[DIET[x][0]].name }
      };
      return draw(1200, () => {
        const R = level === 1 ? 'baby' : pick(['baby', 'food'], rng), other = R === 'baby' ? 'food' : 'baby';
        const can = ALL_SPECIES.filter(rel[R].ok);
        const [a, c, d] = sampleK(can, 3, rng);
        if (!d || lookalike(a, c) || lookalike(c, d)) return null;
        if (R === 'food' && (DIET[a][0] === DIET[c][0] || DIET[d][0] === DIET[c][0])) return null;
        const wrong = level === 1 ? [rel[R].of(d)]
          : level === 2 ? [rel[R].of(d), rel[other].ok(c) ? rel[other].of(c) : null]
          : [rel[R].of(a), rel[R].of(d), rel[other].ok(c) ? rel[other].of(c) : null];
        if (wrong.includes(null)) return null;
        const na = ART.SPECIES[a].name, nc = ART.SPECIES[c].name;
        return {
          prompt: `${cap(na)} goes with ${rel[R].say(a)}. What goes with the ${nc}?`,
          speak: `The ${na} goes with the ${rel[R].say(a)}. So what goes with the ${nc}?`,
          scene: { t: 'scene', k: 'analogy', a: A(a), b: rel[R].of(a), c: A(c) },
          options: [rel[R].of(c), ...wrong], rule: R
        };
      });
    },

    /** Count the cubes: Easy 1–4 (low towers), Medium 3–7, Hard 6–10 in taller stacks. */
    blocks(level, rng) {
      const cfg = { 1: [1, 4, 4, 2], 2: [3, 7, 4, 3], 3: [6, 10, 4, 4] }[level];
      return draw(900, () => {
        const n = cfg[0] + Math.floor(rng() * (cfg[1] - cfg[0] + 1)), cells = tower(n, cfg[2], cfg[3], rng);
        const wrong = sampleK(near(n, level === 3 ? 2 : 3, 1, 12), cardsFor(level) - 1, rng);
        return { prompt: 'How many blocks?', speak: 'Count the blocks carefully. How many are there?', scene: { t: 'scene', k: 'item', item: { t: 'blocks', cells } }, options: [N(n, 0), ...wrong.map((v) => N(v, 0))] };
      });
    },

    /** Finish the picture: which right half matches the left half? Hard offers the left half itself and a look-alike. */
    half(level, rng) {
      const pool = [...SYM_OBJECTS, ...SYM_ANIMALS];
      return draw(900, () => {
        const id = pick(pool, rng), item = specOf(id);
        const others = pool.filter((x) => x !== id && (level === 3 || !symLook(id, x)));
        const wrong = [];
        if (level === 3) {
          wrong.push({ ...item, half: 'left' });
          const look = others.filter((x) => symLook(id, x));
          if (look.length) wrong.push({ ...specOf(pick(look, rng)), half: 'right' });
        }
        for (const x of sampleK(others.filter((x) => !wrong.some((w) => (w.s || w.o) === x)), cardsFor(level) - 1 - wrong.length, rng)) wrong.push({ ...specOf(x), half: 'right' });
        return { prompt: 'Which half finishes the picture?', speak: 'Half of the picture is missing. Which half finishes it?', scene: { t: 'scene', k: 'half', item }, options: [{ ...item, half: 'right' }, ...wrong] };
      });
    },

    /** Picture sudoku: 2×2 (Easy), 3×3 (Medium) with pictures; 4×4 with numbers 1–4 (Hard). One empty box. */
    sudoku(level, rng) {
      const n = level + 1;
      return draw(900, () => {
        const grid = latin(n, rng), blank = Math.floor(rng() * n * n);
        const sym = level === 3 ? [1, 2, 3, 4].map((v, i) => N(v, i)) : sampleK(SUDOKU_PICS, n, rng);
        const ans = grid[blank];
        return {
          prompt: 'What goes in the empty box?',
          speak: level === 3 ? 'Every row and every column has the numbers one, two, three and four. Which number goes in the empty box?' : 'Every row and every column has one of each picture. What goes in the empty box?',
          scene: { t: 'scene', k: 'grid', n, cells: grid.map((g, i) => (i === blank ? null : sym[g])) },
          options: [sym[ans], ...sym.filter((_, i) => i !== ans)], rule: grid.join('')
        };
      });
    },

    /** Facing the other way: identical pictures, one is mirrored. Hard: every card a different colour, so only direction counts. */
    otherway(level, rng) {
      const things = [...ASYM_ANIMALS.map((x) => ['a', x]), ...ASYM_OBJECTS.map((x) => ['o', x])];
      const k = { 1: 3, 2: 4, 3: 4 }[level];
      return draw(900, () => {
        const [kind, id] = pick(things, rng);
        const base = kind === 'a' ? A(id) : O(id, { color: pick(COLORS, rng) });
        let cards;
        if (level < 3) cards = Array.from({ length: k }, () => ({ ...base }));
        else if (kind === 'a') cards = sampleK([ART.SPECIES[id].fur, ...FUR_ALT.filter((f) => f !== ART.SPECIES[id].fur)], k, rng).map((f) => (f === ART.SPECIES[id].fur ? A(id) : A(id, { color: f })));
        else cards = sampleK(COLORS, k, rng).map((c) => O(id, { color: c }));
        const flipMajority = level === 3 && rng() < 0.5; // sometimes three face left and one faces right
        const options = cards.map((cd, i) => (i === 0 ? (flipMajority ? cd : { ...cd, flip: true }) : (flipMajority ? { ...cd, flip: true } : cd)));
        return { prompt: 'Which one is facing the other way?', speak: 'Look where they are facing. Which one faces the other way?', scene: null, options, rule: flipMajority ? 'odd-is-unflipped' : 'odd-is-flipped' };
      });
    },

    /** Growing sizes: the pictures get bigger (or smaller): which size comes next? */
    sizesteps(level, rng) {
      const steps = { 1: [[0.4, 0.7], 1], 2: [[0.3, 0.5, 0.7], 0.9], 3: null }[level];
      return draw(700, () => {
        const it = pick(SIZE_ITEMS, rng);
        let shown, ans;
        if (level < 3) [shown, ans] = steps;
        else if (rng() < 0.5) { shown = [0.4, 0.55, 0.7, 0.85]; ans = 1; }
        else { shown = [1, 0.85, 0.7, 0.55]; ans = 0.4; }
        const grow = shown[1] > shown[0];
        const wrong = sampleK(shown.filter((x) => x !== ans), cardsFor(level) - 1, rng);
        return {
          prompt: 'What comes next?', speak: grow ? 'It gets bigger and bigger. What comes next?' : 'It gets smaller and smaller. What comes next?',
          scene: { t: 'scene', k: 'seq', items: shown.map((sc) => ({ ...it, scale: sc })) },
          options: [{ ...it, scale: ans }, ...wrong.map((sc) => ({ ...it, scale: sc }))], rule: grow ? 'grow' : 'shrink'
        };
      });
    },

    /** Same number: match an amount across different things (3 fish → 3 apples). */
    samecount(level, rng) {
      const [lo, hi] = { 1: [1, 3], 2: [1, 5], 3: [2, 6] }[level];
      return draw(900, () => {
        const [ca, cb] = sampleK(GROUP_IDS, 2, rng);
        const n = lo + Math.floor(rng() * (hi - lo + 1));
        const wrong = sampleK(near(n, level === 3 ? 2 : 4, lo, hi), cardsFor(level) - 1, rng);
        if (wrong.length < cardsFor(level) - 1) return null;
        return { prompt: 'Find the same number!', speak: `Count the ${ART.GROUPS[ca].plural}. Which picture has the same number?`, scene: { t: 'scene', k: 'item', item: { t: 'group', c: ca, n } }, options: [{ t: 'group', c: cb, n }, ...wrong.map((m) => ({ t: 'group', c: cb, n: m }))] };
      });
    },

    /** Which one belongs with these three? (the opposite of Odd one out) */
    belongs(level, rng) {
      const Q = (shown, options, rule) => ({ prompt: 'Which one belongs with them?', speak: 'These go together. Which one belongs with them?', scene: { t: 'scene', k: 'seq', items: shown }, options, rule });
      return draw(1200, () => {
        const k = cardsFor(level);
        if (level === 1) {
          if (rng() < 0.5) {
            const an4 = sampleK(ALL_SPECIES, 4, rng);
            return Q(an4.slice(1).map((x) => A(x)), [A(an4[0]), O(pick(THINGS, rng))], 'animal');
          }
          const cat = pick(['fruit', 'toy'], rng), four = sampleK(CATS[cat], 4, rng);
          return Q(four.slice(1).map((x) => O(x)), [O(four[0]), A(pick(ALL_SPECIES, rng))], `category:${cat}`);
        }
        if (level === 2) {
          const groups = { fruit: CATS.fruit, toy: CATS.toy, farm: FARM, wild: WILD };
          const cat = pick(Object.keys(groups), rng), four = sampleK(groups[cat], 4, rng);
          const outside = [...Object.entries(groups).filter(([g]) => g !== cat).flatMap(([, v]) => v), ...CATS.sweet].filter((x) => !groups[cat].includes(x) && !(cat === 'farm' && WILD.includes(x) && false));
          const wrong = sampleK(outside.filter((x) => !(cat === 'farm' && BIRDS.includes(x)) ), k - 1, rng);
          return Q(four.slice(1).map(specOf), [specOf(four[0]), ...wrong.map(specOf)], `category:${cat}`);
        }
        const kind = pick(['birds', 'babies', 'shape', 'colour'], rng);
        if (kind === 'birds') { const b = sampleK(BIRDS, 4, rng); return Q(b.slice(1).map((x) => A(x)), [A(b[0]), ...sampleK(MAMMALS, k - 1, rng).map((x) => A(x))], 'birds'); }
        if (kind === 'babies') { const all = sampleK(WITH_BABY, 4 + k - 1, rng); return Q(all.slice(1, 4).map((x) => A(x, { baby: true })), [A(all[0], { baby: true }), ...all.slice(4).map((x) => A(x))], 'babies'); }
        if (kind === 'shape') {
          const shape = pick(Object.keys(SHAPED), rng), four = sampleK(SHAPED[shape], 4, rng);
          return Q(four.slice(1).map((x) => O(x)), [O(four[0]), ...sampleK(Object.keys(SHAPED).filter((x) => x !== shape).flatMap((x) => SHAPED[x]), k - 1, rng).map((x) => O(x))], `shape:${shape}`);
        }
        const [c1, ...cs] = sampleK(COLORS, k, rng), objs = sampleK(COLORABLE, 3 + k, rng);
        return Q(objs.slice(0, 3).map((o) => O(o, { color: c1 })), [O(objs[3], { color: c1 }), ...objs.slice(4).map((o, i) => O(o, { color: cs[i] }))], `colour:${ART.COLOR_NAME[c1]}`);
      });
    },

    /** New: what comes next in the picture pattern? (pattern recorded as the rule) */
    next(level, rng) {
      return draw(900, () => {
        const pat = pick(PATTERNS[level], rng), letters = [...new Set(pat)];
        const items = sampleK(SEQ_ITEMS, cardsFor(level) + 1, rng);
        const map = Object.fromEntries(letters.map((L, i) => [L, items[i]]));
        const shown = Array.from({ length: SHOWN[level] }, (_, i) => map[pat[i % pat.length]]);
        const answer = map[pat[SHOWN[level] % pat.length]];
        // Wrong cards: the pattern's other pictures first (the tempting ones), then new pictures.
        const wrong = [...letters.map((L) => map[L]).filter((x) => x !== answer), ...items.slice(letters.length)].slice(0, cardsFor(level) - 1);
        return { prompt: 'What comes next?', speak: 'Look at the pattern. What comes next?', scene: { t: 'scene', k: 'seq', items: shown }, options: [answer, ...wrong], rule: pat };
      });
    }
  };

  /**
   * Runs every generator through the pipeline: dedupe → seeded shuffle → cap → ids.
   *  Phase 1 (unchanged since the first release): level 1 of the original topics, from one shared seeded
   *  random stream — this keeps those 560 questions and their ids identical, so saved progress stays valid.
   *  Phase 2: every other topic/level, each with its own seed so adding one never reshuffles another.
   * @returns {object[]} the full bank
   */
  function build() {
    const rng = makeRng(SEED);
    const bank = [];
    for (const T of TOPICS.filter((t) => t.legacy)) {
      const seen = new Set();
      const unique = GENERATORS[T.id](rng).filter((q) => {
        const sig = JSON.stringify([q.prompt, q.scene, q.options]);
        if (seen.has(sig)) return false;
        seen.add(sig);
        return true;
      });
      shuffle(unique, rng).slice(0, T.cap).forEach((q, i) => {
        bank.push({ id: `${T.id}-${String(i + 1).padStart(3, '0')}`, topic: T.id, prompt: q.prompt, speak: q.speak || q.prompt, scene: q.scene, options: q.options, answer: 0, level: 1 });
      });
    }
    for (const T of TOPICS) {
      for (const level of LEVELS) {
        if (T.legacy && level === 1) continue;
        const r = makeRng((SEED ^ hashStr(`${T.id}:${level}`)) >>> 0);
        const seen = new Set();
        const unique = LEVEL_GENERATORS[T.id](level, r).filter((q) => {
          // Same question with the wrong cards in another order counts as a duplicate.
          const sig = JSON.stringify([q.prompt, q.scene, q.options[0], q.options.slice(1).map((o) => JSON.stringify(o)).sort()]);
          if (seen.has(sig)) return false;
          seen.add(sig);
          return true;
        });
        shuffle(unique, r).slice(0, LEVEL_CAPS[level]).forEach((q, i) => {
          bank.push({ id: `${T.id}-L${level}-${String(i + 1).padStart(3, '0')}`, topic: T.id, prompt: q.prompt, speak: q.speak || q.prompt, scene: q.scene, options: q.options, answer: 0, level, ...(q.rule ? { rule: q.rule } : {}) });
        });
      }
    }
    return bank;
  }

  const QUESTIONS = build();

  /** Questions for one topic, optionally only one level. */
  const byTopic = (topic, level) => QUESTIONS.filter((q) => q.topic === topic && (!level || q.level === level));

  return { HOLES, SYM_OBJECTS, SYM_ANIMALS, FARM, WILD, an, TOPICS, LEVELS, LEVEL_NAMES, QUESTIONS, DIET, LOOKALIKE, SHAPED, MOODS, STORIES, CATS, BIRDS, PATTERNS, SHOWN, BOTH, SIL_TWINS, SHADOW_OBJECTS, byTopic, lookalike, build };
});
