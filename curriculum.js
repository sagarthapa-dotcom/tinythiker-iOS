/**
 * Teeny-tiny Thinkers — Reading path curriculum: 21 levels from pre-K to grade 5, 5 activities each.
 *
 * Every level, theme and activity name here is our own. The skill order follows a structured-literacy
 * (Orton-Gillingham style) progression: sounds and letters first, then decoding, then words, sentences
 * and passages.
 *
 * Levels 1 and 2 have content and can be played. Levels 3 to 21 show on the map with their activities,
 * marked as coming soon (playable: false), so the whole path is visible from the start.
 *
 * A unit is generated, not stored: the same unit id always makes the same 10 questions (seeded random),
 * so nothing has to be downloaded and every device agrees. Each unit matches the curriculum_units shape:
 *   { _id: 'L01_A02_U03', levelNumber, levelTheme, gradeEquivalence, activityNumber, activityTitle,
 *     unitNumber, unitSet: 'A'|'B', mechanicType, targetSkillTag, masteryConfig, directInstruction, items[10] }
 * An item: { id, promptText, show?, options: [4 × { id, label, art?|glyph?, scale?, isGuidedDistractor? }],
 *   correctOptionId }. Exactly one wrong option per item has isGuidedDistractor: true (kept in BLUE mode).
 * Phonemes in prompts are written /b/, /sh/ … so the page can play a recorded sound instead of the voice.
 *
 * Pattern: Strategy — each playable activity names a generator; a generator turns (rng, set) into items.
 *
 * UMD: Node (tests) and browser (inlined after rhymes.js).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./rhymes.js'));
  else root.TTCurriculum = factory(root.TTRhymes);
})(typeof self !== 'undefined' ? self : this, function (RHYMES) {
  'use strict';

  // ---------------------------------------------------------------------------------------------
  // Small helpers
  // ---------------------------------------------------------------------------------------------

  const A = (s, extra) => ({ t: 'animal', s, ...extra });
  const O = (o) => ({ t: 'obj', o });
  const X = (o) => ({ t: 'xobj', o });

  /** mulberry32 seeded random generator, so a unit id always makes the same questions. */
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
  /** FNV-1a hash of a string, for seeding. */
  function hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return h >>> 0;
  }
  /** Fisher–Yates shuffle returning a new array. */
  function shuffle(arr, rng) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
    return out;
  }
  const pick = (arr, rng) => arr[Math.floor(rng() * arr.length)];
  /** Picks n distinct items from a list. */
  const sample = (arr, n, rng) => shuffle(arr, rng).slice(0, n);
  /** Two-digit number ("3" → "03"). */
  const two = (n) => String(n).padStart(2, '0');
  /** 'a' or 'an' before a word. */
  const an = (w) => (/^[aeiou]/i.test(w) ? 'an ' : 'a ') + w;

  // ---------------------------------------------------------------------------------------------
  // Word bank: every picture the reading path uses, with its sounds and group.
  // ph = the word's sounds, used for beginning sounds and blending (said aloud, so spelling doesn't matter).
  // ---------------------------------------------------------------------------------------------

  const WORDS = [
    ['cat', A('cat'), ['k', 'a', 't'], 'animal'], ['dog', A('dog'), ['d', 'o', 'g'], 'animal'],
    ['pig', A('pig'), ['p', 'i', 'g'], 'animal'], ['hen', A('hen'), ['h', 'e', 'n'], 'animal'],
    ['duck', A('duck'), ['d', 'u', 'k'], 'animal'], ['fish', O('fish'), ['f', 'i', 'sh'], 'animal'],
    ['fox', A('fox'), ['f', 'o', 'ks'], 'animal'], ['cow', A('cow'), ['k', 'ow'], 'animal'],
    ['bear', A('bear'), ['b', 'air'], 'animal'], ['mouse', A('mouse'), ['m', 'ow', 's'], 'animal'],
    ['lion', A('lion'), ['l', 'ie', 'n'], 'animal'], ['monkey', A('monkey'), ['m'], 'animal'],
    ['frog', A('frog'), ['f', 'r', 'o', 'g'], 'animal'], ['owl', A('owl'), ['ow', 'l'], 'animal'],
    ['elephant', A('elephant'), ['e'], 'animal'], ['penguin', A('penguin'), ['p'], 'animal'],
    ['panda', A('panda'), ['p'], 'animal'], ['rabbit', A('rabbit'), ['r'], 'animal'],
    ['sheep', A('sheep'), ['sh', 'ee', 'p'], 'animal'], ['lamb', A('sheep', { baby: true }), ['l', 'a', 'm'], 'animal'],
    ['bunny', A('rabbit', { baby: true }), ['b'], 'animal'], ['zebra', X('zebra'), ['z'], 'animal'],
    ['spider', X('spider'), ['s'], 'animal'], ['octopus', X('octopus'), ['o'], 'animal'],
    ['sun', X('sun'), ['s', 'u', 'n'], 'sky'], ['moon', X('moon'), ['m', 'oo', 'n'], 'sky'],
    ['star', O('star'), ['s', 't', 'ar'], 'sky'], ['kite', O('kite'), ['k', 'ie', 't'], 'sky'],
    ['balloon', O('balloon'), ['b'], 'sky'], ['cloud', X('raincloud'), ['k'], 'sky'],
    ['bun', X('bun'), ['b', 'u', 'n'], 'food'], ['jam', X('jam'), ['j', 'a', 'm'], 'food'],
    ['apple', O('apple'), ['a'], 'food'], ['banana', O('banana'), ['b'], 'food'],
    ['carrot', O('carrot'), ['k'], 'food'], ['cookie', O('cookie'), ['k'], 'food'],
    ['corn', O('corn'), ['k'], 'food'], ['pizza', O('pizza'), ['p'], 'food'],
    ['egg', O('egg'), ['e', 'g'], 'food'], ['cheese', O('cheese'), ['ch'], 'food'],
    ['honey', O('honey'), ['h'], 'food'], ['cupcake', O('cupcake'), ['k'], 'food'],
    ['watermelon', O('watermelon'), ['w'], 'food'],
    ['ball', O('ball'), ['b', 'aw', 'l'], 'toy'], ['block', O('block'), ['b', 'l', 'o', 'k'], 'toy'],
    ['yo-yo', X('yoyo'), ['y'], 'toy'], ['gift', O('gift'), ['g', 'i', 'f', 't'], 'toy'],
    ['car', O('car'), ['k', 'ar'], 'go'], ['van', X('van'), ['v', 'a', 'n'], 'go'], ['boat', X('boat'), ['b', 'oa', 't'], 'go'],
    ['clock', O('clock'), ['k', 'l', 'o', 'k'], 'thing'], ['tent', O('tent'), ['t', 'e', 'n', 't'], 'thing'],
    ['umbrella', O('umbrella'), ['u'], 'thing'], ['igloo', X('igloo'), ['i'], 'thing'],
    ['shoe', X('shoe'), ['sh', 'oo'], 'thing'], ['nest', X('nest'), ['n', 'e', 's', 't'], 'thing'],
    ['window', O('window'), ['w'], 'thing'], ['pail', X('pail'), ['p', 'ai', 'l'], 'thing'],
    ['quilt', X('quilt'), ['k'], 'thing'], ['bone', O('bone'), ['b', 'oa', 'n'], 'thing']
  ].map(([word, art, ph, group]) => ({ word, art, ph, group }));

  const byWord = (w) => WORDS.find((x) => x.word === w);
  /** The first sound of a word. */
  const first = (w) => w.ph[0];

  /** What each picture group is called in a question. */
  const GROUP_NAME = { animal: 'an animal', food: 'something to eat', toy: 'a toy', sky: 'something up in the sky', go: 'something that goes', thing: 'a thing' };
  /** Groups used for sorting questions (thing is too broad to ask about). */
  const SORT_GROUPS = ['animal', 'food', 'toy', 'sky', 'go'];

  /** Pairs of pictured words that rhyme. */
  const RHYME_PAIRS = [['dog', 'frog'], ['star', 'car'], ['bun', 'sun'], ['jam', 'lamb'], ['block', 'clock'], ['honey', 'bunny']];
  /** The rhyming part of each word in a pair (for the lesson). */
  const RIME = { dog: 'og', frog: 'og', star: 'ar', car: 'ar', bun: 'un', sun: 'un', jam: 'am', lamb: 'am', block: 'ock', clock: 'ock', honey: 'unny', bunny: 'unny' };
  /** Words that are in a rhyme pair (never used as "doesn't rhyme" options against their partner). */
  const rhymesWith = (a, b) => RHYME_PAIRS.some((p) => p.includes(a) && p.includes(b));

  /** Words with 3 clear sounds, for blending. */
  const CVC = WORDS.filter((w) => w.ph.length === 3);

  /** Letters for letter games, with the ones that look alike kept apart in BLUE mode. */
  const LETTERS = 'ABCDEFGHIJKLMNOPRSTUW'.split('');
  /** Bright tile colours for letters. */
  const TILE = ['#e8453c', '#2f7de1', '#3bb273', '#8e5bd6', '#f38a24', '#e0479e'];

  /** Riddles for listening to a little story and picking its picture. */
  const RIDDLES = [
    ['I am round and red. You can kick me or throw me.', 'ball'],
    ['I say quack. I swim on the pond.', 'duck'],
    ['I shine at night. I am up in the dark sky.', 'moon'],
    ['I am hot and bright. I wake you up in the morning.', 'sun'],
    ['I have a long trunk and big ears.', 'elephant'],
    ['I am a fruit. I am long and yellow.', 'banana'],
    ['I hop. I say ribbit.', 'frog'],
    ['I have wheels. I take you to the shops.', 'car'],
    ['You wear me on your foot.', 'shoe'],
    ['I float on the water. You can row me.', 'boat'],
    ['I fly in the wind on a long string.', 'kite'],
    ['I am a house made of snow.', 'igloo'],
    ['I keep the rain off your head.', 'umbrella'],
    ['I have eight legs. I spin a web.', 'spider'],
    ['I have black and white stripes.', 'zebra'],
    ['I tell you the time. I go tick tock.', 'clock'],
    ['A hen lays me. I can be boiled for breakfast.', 'egg'],
    ['Bees make me. I am sweet and sticky.', 'honey'],
    ['A bird lives in me up in the tree.', 'nest'],
    ['I have a curly tail. I say oink.', 'pig']
  ];

  // ---------------------------------------------------------------------------------------------
  // Option builders
  // ---------------------------------------------------------------------------------------------

  /** A picture option. */
  const pic = (w, id) => ({ id, label: w.word, art: w.art });
  /** A letter or word tile option. */
  const glyph = (text, id, color) => ({ id, label: text, glyph: text, color });

  /**
   * Builds one item: shuffles the answer in among the distractors, gives ids, and marks one
   * distractor as the guided one kept in BLUE mode.
   * @param {string} promptText what Pip asks (phonemes as /x/)
   * @param {object} answer option without id
   * @param {Array} wrong 3 options without ids; wrong[0] becomes the guided distractor
   * @param {object} rng
   * @param {object} [show] picture or letter shown above the choices
   */
  function makeItem(promptText, answer, wrong, rng, show) {
    const opts = [{ ...answer, _right: true }, { ...wrong[0], isGuidedDistractor: true }, wrong[1], wrong[2]];
    const placed = shuffle(opts, rng).map((o, i) => ({ ...o, id: `o${i + 1}` }));
    const correct = placed.find((o) => o._right);
    return {
      promptText,
      ...(show ? { show } : {}),
      options: placed.map(({ _right, ...o }) => o),
      correctOptionId: correct.id
    };
  }

  // ---------------------------------------------------------------------------------------------
  // Generators (one per playable activity). Each returns { make(rng, set) → item, lesson }.
  // lesson: { rule, examples: [ { promptText, show?, answerLabel, explain } ×2 ] }
  // ---------------------------------------------------------------------------------------------

  const GEN = {
    /** L1 A1 — Rhyming: which picture rhymes with the one shown? */
    rhyming: {
      make(rng) {
        const pair = shuffle(pick(RHYME_PAIRS, rng), rng);
        const target = byWord(pair[0]), answer = byWord(pair[1]);
        const others = sample(WORDS.filter((w) => !rhymesWith(w.word, target.word) && w !== target && w !== answer), 3, rng);
        return makeItem(`Which one rhymes with ${target.word}?`, pic(answer), others.map((w) => pic(w)), rng, { art: target.art, label: target.word });
      },
      lesson: {
        rule: 'Words rhyme when they sound the same at the end. Listen to the end of each word.',
        examples: [
          { promptText: 'Dog. Frog.', answerLabel: 'frog', art: A('frog'), explain: 'Dog and frog both end with og. They rhyme!' },
          { promptText: 'Star. Car.', answerLabel: 'car', art: O('car'), explain: 'Star and car both end with ar. They rhyme!' }
        ]
      }
    },

    /** L1 A2 — Letter matching: Set A finds the same capital; Set B matches a capital to its small letter. */
    letterMatch: {
      make(rng, set) {
        const L = pick(LETTERS, rng);
        const others = sample(LETTERS.filter((x) => x !== L), 3, rng);
        const lower = set === 'B';
        const color = pick(TILE, rng);
        const show = { glyph: L, color, label: L };
        const prompt = lower ? `Find the small letter that goes with big ${L}.` : `Find the letter that matches ${L}.`;
        const t = (x) => (lower ? x.toLowerCase() : x);
        return makeItem(prompt, glyph(t(L), '', pick(TILE, rng)), others.map((x) => glyph(t(x), '', pick(TILE, rng))), rng, show);
      },
      lesson: {
        rule: 'Letters match when they have the same shape. Look at the lines and curves.',
        examples: [
          { promptText: 'Find the letter that matches B.', answerLabel: 'B', glyph: 'B', explain: 'This B has a straight line and two bumps, just like the other B.' },
          { promptText: 'Find the small letter that goes with big A.', answerLabel: 'a', glyph: 'a', explain: 'Big A and small a are the same letter. They both say ah.' }
        ]
      }
    },

    /** L1 A3 — Sorting pictures: Set A asks for one kind of thing; Set B finds the one that doesn't belong. */
    categories: {
      make(rng, set) {
        const g = pick(SORT_GROUPS, rng);
        const inGroup = WORDS.filter((w) => w.group === g), outGroup = WORDS.filter((w) => w.group !== g && w.group !== 'thing');
        if (set === 'B') {
          const same = sample(inGroup, 3, rng), odd = pick(outGroup, rng);
          return makeItem('Which one does not belong?', pic(odd), same.map((w) => pic(w)), rng);
        }
        const answer = pick(inGroup, rng);
        const wrong = sample(outGroup, 3, rng);
        return makeItem(`Which one is ${GROUP_NAME[g]}?`, pic(answer), wrong.map((w) => pic(w)), rng);
      },
      lesson: {
        rule: 'Things go together when they are the same kind: animals, food, toys, or things that go.',
        examples: [
          { promptText: 'Which one is an animal?', answerLabel: 'cat', art: A('cat'), explain: 'A cat is an animal. A ball, an apple and a car are not.' },
          { promptText: 'Which one does not belong?', answerLabel: 'car', art: O('car'), explain: 'A pig, a hen and a cow are animals. A car is not an animal.' }
        ]
      }
    },

    /** L1 A4 — Nursery rhymes: hear the first lines, pick the picture that is in the rhyme. */
    nurseryRhymes: {
      make(rng) {
        const r = pick(RHYMES.RHYMES, rng);
        const opening = r.lines.slice(0, 2).join(' ').replace(/[,;:]$/, '.');
        // Leave out any picture of the same thing (a sheep is too close to Mary's lamb).
        const key = (a) => a && (a.s || a.o);
        const inRhyme = [key(r.pic), key(r.pic2)];
        const wrong = sample(WORDS.filter((w) => !inRhyme.includes(key(w.art))), 3, rng);
        const named = WORDS.find((w) => JSON.stringify(w.art) === JSON.stringify(r.pic));
        return makeItem(`${opening} Which picture is in this rhyme?`, { label: named ? named.word : r.title, art: r.pic }, wrong.map((w) => pic(w)), rng);
      },
      lesson: {
        rule: 'Listen to the words of the rhyme. The picture shows something the rhyme talks about.',
        examples: [
          { promptText: 'Twinkle, twinkle, little star.', answerLabel: 'star', art: O('star'), explain: 'The rhyme says star, so the star picture goes with it.' },
          { promptText: 'Humpty Dumpty sat on a wall.', answerLabel: 'egg', art: O('egg'), explain: 'Humpty Dumpty is an egg, so the egg picture goes with it.' }
        ]
      }
    },

    /** L1 A5 — Print concepts: tell letters, numbers, words and pictures apart. */
    printConcepts: {
      make(rng) {
        const L = pick(LETTERS, rng), n = String(2 + Math.floor(rng() * 8));
        const w = pick(['cat', 'dog', 'sun', 'pig', 'hen', 'bun'], rng);
        const p = pick(WORDS.filter((x) => x.word !== w), rng); // the picture is never the written word
        const kinds = {
          letter: glyph(L, '', pick(TILE, rng)),
          number: glyph(n, '', pick(TILE, rng)),
          word: glyph(w, '', pick(TILE, rng)),
          picture: pic(p)
        };
        const ask = pick(Object.keys(kinds), rng);
        // The guided distractor is the most different kind, so BLUE mode is a clear choice.
        const far = { letter: 'picture', number: 'picture', word: 'picture', picture: 'letter' }[ask];
        const wrong = [kinds[far], ...Object.keys(kinds).filter((k) => k !== ask && k !== far).map((k) => kinds[k])];
        return makeItem(`Which one is ${an(ask)}?`, kinds[ask], wrong, rng);
      },
      lesson: {
        rule: 'A letter is one mark, like B. A word is letters together, like cat. A number tells how many.',
        examples: [
          { promptText: 'Which one is a word?', answerLabel: 'cat', glyph: 'cat', explain: 'C, a and t are letters. Together they make the word cat.' },
          { promptText: 'Which one is a number?', answerLabel: '5', glyph: '5', explain: 'Five is a number. It tells us how many.' }
        ]
      }
    },

    /** L2 A1 — Blending: hear 3 sounds, pick the word. Set B's distractors start with the same sound. */
    blending: {
      make(rng, set) {
        const target = pick(CVC, rng);
        const pool = WORDS.filter((w) => w !== target && w.ph.join() !== target.ph.join());
        const sameStart = pool.filter((w) => first(w) === first(target));
        const differentStart = pool.filter((w) => first(w) !== first(target));
        const wrong = set === 'B' && sameStart.length >= 2
          ? [pick(differentStart, rng), ...sample(sameStart, 2, rng)]
          : sample(differentStart, 3, rng);
        const sounds = target.ph.map((p) => `/${p}/`).join(' ');
        return makeItem(`${sounds}. Put the sounds together. What word is it?`, pic(target), wrong.map((w) => pic(w)), rng);
      },
      lesson: {
        rule: 'Say each sound, then say them faster and faster until they make a word.',
        examples: [
          { promptText: '/k/ /a/ /t/', answerLabel: 'cat', art: A('cat'), explain: '/k/ /a/ /t/, k-a-t, cat!' },
          { promptText: '/s/ /u/ /n/', answerLabel: 'sun', art: X('sun'), explain: '/s/ /u/ /n/, s-u-n, sun!' }
        ]
      }
    },

    /** L2 A2 — Beginning sounds: Set A hears the sound; Set B matches the first sound of a shown picture. */
    beginningSounds: {
      make(rng, set) {
        const target = pick(WORDS.filter((w) => !['ow', 'air', 'aw'].includes(first(w))), rng);
        const pool = WORDS.filter((w) => w !== target);
        const answer = pick(pool.filter((w) => first(w) === first(target)).concat(set === 'A' ? [target] : []), rng);
        if (!answer) return null; // no other picture starts with that sound; the caller tries again
        const wrong = sample(pool.filter((w) => first(w) !== first(target) && w !== answer), 3, rng);
        if (set === 'B') return makeItem(`Which one starts with the same sound as ${target.word}?`, pic(answer), wrong.map((w) => pic(w)), rng, { art: target.art, label: target.word });
        return makeItem(`Which one starts with /${first(target)}/?`, pic(answer), wrong.map((w) => pic(w)), rng);
      },
      lesson: {
        rule: 'Say the word slowly and listen to the very first sound you make.',
        examples: [
          { promptText: 'Which one starts with /b/?', answerLabel: 'ball', art: O('ball'), explain: 'Ball starts with /b/. B, b, ball!' },
          { promptText: 'Which one starts with the same sound as moon?', answerLabel: 'mouse', art: A('mouse'), explain: 'Moon and mouse both start with /m/.' }
        ]
      }
    },

    /** L2 A3 — Letter names: hear a letter's name and find it. Set B uses small letters. */
    letterNames: {
      make(rng, set) {
        const L = pick(LETTERS, rng);
        const others = sample(LETTERS.filter((x) => x !== L), 3, rng);
        const t = (x) => (set === 'B' ? x.toLowerCase() : x);
        const ask = set === 'B' ? `Find the small letter ${L}.` : `Find the letter ${L}.`;
        return makeItem(ask, glyph(t(L), '', pick(TILE, rng)), others.map((x) => glyph(t(x), '', pick(TILE, rng))), rng);
      },
      lesson: {
        rule: 'Every letter has a name. Look at its shape and say its name.',
        examples: [
          { promptText: 'Find the letter M.', answerLabel: 'M', glyph: 'M', explain: 'M has two mountains in the middle. This is M.' },
          { promptText: 'Find the small letter d.', answerLabel: 'd', glyph: 'd', explain: 'Small d has a circle with a tall line on its right side.' }
        ]
      }
    },

    /** L2 A4 — Big and small: the same picture at 4 sizes. Set A finds the biggest, Set B the smallest. */
    sizes: {
      make(rng, set) {
        const w = pick(WORDS, rng);
        const scales = [1, 0.78, 0.6, 0.42];
        const biggest = set !== 'B';
        const NAME = { 1: 'biggest', 0.78: 'big', 0.6: 'small', 0.42: 'smallest' };
        const size = (s) => ({ label: `${NAME[s]} ${w.word}`, art: w.art, scale: s });
        const answer = size(biggest ? 1 : 0.42);
        // The guided distractor is the opposite end, so BLUE mode shows the biggest next to the smallest.
        const wrong = [size(biggest ? 0.42 : 1), size(0.78), size(0.6)];
        return makeItem(`Which ${w.word} is the ${biggest ? 'biggest' : 'smallest'}?`, answer, wrong, rng);
      },
      lesson: {
        rule: 'Big things take up lots of room. Small things take up only a little room.',
        examples: [
          { promptText: 'Which ball is the biggest?', answerLabel: 'biggest ball', art: O('ball'), explain: 'This ball takes up the most room, so it is the biggest.' },
          { promptText: 'Which star is the smallest?', answerLabel: 'smallest star', art: O('star'), explain: 'This star takes up the least room, so it is the smallest.' }
        ]
      }
    },

    /** L2 A5 — Picturing stories: listen to a short riddle and pick its picture. Sets use different riddles. */
    stories: {
      make(rng, set) {
        const half = Math.ceil(RIDDLES.length / 2);
        const list = set === 'B' ? RIDDLES.slice(half) : RIDDLES.slice(0, half);
        const [text, word] = pick(list, rng);
        const answer = byWord(word);
        const wrong = sample(WORDS.filter((w) => w !== answer && w.group !== answer.group), 1, rng)
          .concat(sample(WORDS.filter((w) => w !== answer && w.group === answer.group), 2, rng));
        return makeItem(`${text} What am I?`, pic(answer), wrong.map((w) => pic(w)), rng);
      },
      lesson: {
        rule: 'Listen to every clue. Picture it in your head, then find the picture that fits all the clues.',
        examples: [
          { promptText: 'I say moo. I give milk.', answerLabel: 'cow', art: A('cow'), explain: 'A cow says moo and gives milk, so the answer is cow.' },
          { promptText: 'I am cold and sweet. I melt in the sun.', answerLabel: 'ice cream', art: O('icecream'), explain: 'Ice cream is cold and sweet, and it melts in the sun.' }
        ]
      }
    }
  };

  // ---------------------------------------------------------------------------------------------
  // The 21 levels. Activities: [title, mechanicType, skill tag, generator id (playable ones only)].
  // ---------------------------------------------------------------------------------------------

  const M = {
    MATCH: 'AUDIO_VISUAL_MATCH', SORT: 'DRAG_DROP_SORT', TILES: 'ELKONIN_TILE_BUILD',
    CLOZE: 'TIMED_CLOZE', SEQ: 'STORY_SEQUENCE', PASSAGE: 'PASSAGE_COMPREHENSION'
  };
  const MECHANICS = Object.values(M);

  /** [number, grade (-1 = pre-K, 0 = K), theme, scene colours [sky, ground], activities] */
  const LEVEL_DATA = [
    [1, -1, 'Teddy Bear Meadow', ['#bfe9ff', '#8fd46b'], [
      ['Rhyming', M.MATCH, 'phonological.rhyme', 'rhyming'], ['Letter Matching', M.MATCH, 'alphabet.match', 'letterMatch'],
      ['Sorting Pictures', M.SORT, 'vocabulary.categories', 'categories'], ['Nursery Rhymes', M.MATCH, 'listening.rhymes', 'nurseryRhymes'],
      ['Print Concepts', M.MATCH, 'print.concepts', 'printConcepts']]],
    [2, 0, 'Seashell Bay', ['#9fdcff', '#f6dd9a'], [
      ['Blending Sounds 1', M.MATCH, 'phonological.blend', 'blending'], ['Beginning Sounds', M.MATCH, 'phonological.initial', 'beginningSounds'],
      ['Letter Names', M.MATCH, 'alphabet.names', 'letterNames'], ['Big and Small', M.MATCH, 'vocabulary.concepts', 'sizes'],
      ['Story Pictures 1', M.MATCH, 'comprehension.listening', 'stories']]],
    [3, 0, 'Snowflake Village', ['#dceeff', '#ffffff'], [['Blending Sounds 2', M.TILES], ['Consonant Sounds', M.MATCH], ['Sight Words 1', M.MATCH], ['Describing Words', M.SORT], ['Story Pictures 2', M.SEQ]]],
    [4, 0, 'Parrot River Jungle', ['#a8e6cf', '#3e9b5f'], [['Ending Sounds', M.MATCH], ['Sounds and Letters', M.MATCH], ['Short Vowels', M.TILES], ['Joining Describing Words', M.SORT], ['Putting in Order 1', M.SEQ]]],
    [5, 0, 'Lighthouse Rocks', ['#b3d9ff', '#a89f91'], [['Word Chains 1', M.TILES], ['Middle Vowels', M.TILES], ['Picture and Word 1', M.MATCH], ['Sight Words 2', M.MATCH], ['Putting in Order 2', M.SEQ]]],
    [6, 1, 'Bakery Lane', ['#ffe0c2', '#d9a066'], [['Building Words', M.TILES], ['Sh, Ch and Th', M.MATCH], ['Sight Words 3', M.MATCH], ['Word Groups 1', M.SORT], ['Picture and Phrase', M.MATCH]]],
    [7, 1, 'Giraffe Grasslands', ['#ffe9a8', '#c9b458'], [['Magic E 1', M.MATCH], ['b, d and p', M.SORT], ['Short Forms and Word Families', M.SORT], ['Picture and Word 2', M.MATCH], ['Sentence Meaning 1', M.CLOZE]]],
    [8, 1, 'Penguin Iceberg', ['#cfe8ff', '#eaf6ff'], [['Magic E 2', M.TILES], ['Vowel Teams', M.MATCH], ['Two-Part Words', M.TILES], ['Words with Two Meanings 1', M.MATCH], ['Sentence Meaning 2', M.CLOZE]]],
    [9, 1, 'Camel Dunes', ['#ffd9a0', '#e9b96e'], [['Vowel Pairs', M.MATCH], ['Bossy R', M.MATCH], ['Sight Words 4', M.MATCH], ['Word Groups 2', M.SORT], ['Sentences in Order', M.SEQ]]],
    [10, 2, 'Butterfly Garden', ['#e5d4ff', '#9fd67a'], [['Word Endings', M.TILES], ['Word Chains 2', M.TILES], ['Longer Words', M.TILES], ['Sight Words 5', M.MATCH], ['Building Sentences', M.SEQ]]],
    [11, 2, 'Cable Car Mountains', ['#c7e3ff', '#8aa1b1'], [['Hard and Soft C and G', M.SORT], ['Splitting Syllables', M.TILES], ['Spelling Rules 1', M.CLOZE], ['Same and Opposite', M.MATCH], ['Linking Ideas 1', M.PASSAGE]]],
    [12, 2, 'Carnival Night', ['#2b2d6b', '#5a3d8a'], [['Word Beginnings 1', M.MATCH], ['Odd Plurals and Verbs', M.CLOZE], ['Reading Smoothly 1', M.CLOZE], ['Like and As', M.MATCH], ['Story Questions 1', M.PASSAGE]]],
    [13, 3, 'Tiger Trail', ['#ffe3b3', '#6fa36b'], [['Word Endings 2', M.MATCH], ['Spelling Rules 2', M.CLOZE], ['Reading Smoothly 2', M.CLOZE], ['Sayings 1', M.MATCH], ['Story Questions 2', M.PASSAGE]]],
    [14, 3, 'Lantern Pond', ['#ffd6e0', '#7fb8a4'], [['What Word Beginnings Mean', M.MATCH], ['Sight Words 6', M.MATCH], ['Reading Smoothly 3', M.CLOZE], ['Word Puzzles 1', M.MATCH], ['Story Questions 3', M.PASSAGE]]],
    [15, 3, 'Kite Festival', ['#bfe3ff', '#f2c94c'], [['Word Detective 1', M.CLOZE], ['Fluent Reading 1', M.PASSAGE], ['School Words 1', M.MATCH], ['Grammar 1', M.SORT], ['Linking Ideas 2', M.PASSAGE]]],
    [16, 4, 'Turtle Reef', ['#9ee7f0', '#2b9fb8'], [['Word Roots', M.MATCH], ['Sight Words 7', M.MATCH], ['Reading Smoothly 4', M.CLOZE], ['Words with Two Meanings 2', M.MATCH], ['Story Questions 4', M.PASSAGE]]],
    [17, 4, 'Volcano Island', ['#ffc4a8', '#6b4a3a'], [['Spelling Rules 3', M.CLOZE], ['Changing Word Beginnings', M.TILES], ['Reading Smoothly 5', M.CLOZE], ['Sayings 2', M.MATCH], ['Story Questions 5', M.PASSAGE]]],
    [18, 4, 'Cactus Canyon', ['#ffd8b0', '#c97b4a'], [['Word Detective 2', M.CLOZE], ['Fluent Reading 2', M.PASSAGE], ['School Words 2', M.MATCH], ['Grammar 2', M.SORT], ['Linking Ideas 3', M.PASSAGE]]],
    [19, 5, 'Starry Observatory', ['#1d2a5c', '#3c4a7a'], [['Greek Word Parts 1', M.MATCH], ['Reading Smoothly 6', M.CLOZE], ['Shades of Meaning', M.SORT], ['Signal Words', M.CLOZE], ['Story Questions 6', M.PASSAGE]]],
    [20, 5, 'Olive Hill Ruins', ['#e8f0d0', '#a3b36b'], [['Greek Word Parts 2', M.MATCH], ['Stress in Long Words', M.TILES], ['Reading Smoothly 7', M.CLOZE], ['Word Puzzles 2', M.MATCH], ['Story Questions 7', M.PASSAGE]]],
    [21, 5, 'River Kingdom Library', ['#d9ecff', '#8c6b4f'], [['Word Detective 3', M.CLOZE], ['Fluent Reading 3', M.PASSAGE], ['School Words 3', M.MATCH], ['Grammar 3', M.SORT], ['Linking Ideas 4', M.PASSAGE]]]
  ];

  /** Units per playable activity: 2 in Set A and 2 in Set B. */
  const UNITS_PER_ACTIVITY = 4;
  /** Questions per unit. */
  const ITEMS_PER_UNIT = 10;

  /** Grade label for the grown-ups page. */
  const gradeLabel = (g) => (g < 0 ? 'Pre-K' : g === 0 ? 'Kindergarten' : `Grade ${g}`);
  /** "Working in … material" line. */
  const gradeLine = (g) => (g < 0 ? 'Working in Pre-K material' : g === 0 ? 'Working in Kindergarten material' : `Working in Grade ${g} material`);

  /** Unit id, e.g. L06_A02_U01. */
  const unitId = (lv, act, u) => `L${two(lv)}_A${two(act)}_U${two(u)}`;

  /**
   * Generates one unit's 10 questions (and its lesson) from its id. Same id → same questions.
   * @returns {object} a curriculum unit
   */
  function buildUnit(level, activityNumber, unitNumber) {
    const act = level.activities[activityNumber - 1];
    const set = unitNumber <= UNITS_PER_ACTIVITY / 2 ? 'A' : 'B';
    const id = unitId(level.levelNumber, activityNumber, unitNumber);
    const gen = GEN[act.generator];
    const rng = makeRng(hashStr(id));
    const items = [];
    const seen = new Set();
    for (let tries = 0; items.length < ITEMS_PER_UNIT && tries < 400; tries++) {
      const it = gen.make(rng, set);
      if (!it) continue;
      // Avoid the same question twice in a unit when the generator has enough variety.
      const key = it.promptText + it.options.map((o) => o.label).sort().join();
      if (seen.has(key) && tries < 200) continue;
      seen.add(key);
      items.push({ id: `${id}_I${two(items.length + 1)}`, ...it });
    }
    return {
      _id: id,
      levelNumber: level.levelNumber,
      levelTheme: level.theme,
      gradeEquivalence: Math.max(0, level.grade),
      activityNumber,
      activityTitle: act.title,
      unitNumber,
      unitSet: set,
      mechanicType: act.mechanicType,
      targetSkillTag: act.skill,
      audioSpriteUrl: null, // offline: the app speaks with the recorded voice pack or the device voice
      audioSpriteMap: {},
      masteryConfig: { passAccuracy: 0.9, itemsPerUnit: ITEMS_PER_UNIT },
      directInstruction: { animationAssetId: `pip-chalkboard-${act.generator}`, transcript: gen.lesson.rule, workedExamples: gen.lesson.examples },
      items
    };
  }

  /** All 21 levels, with units generated for the playable ones (lazily, on first use). */
  const LEVELS = LEVEL_DATA.map(([levelNumber, grade, theme, colors, acts]) => {
    const level = {
      levelNumber, grade, theme, colors,
      title: `Level ${levelNumber}: ${theme}`,
      gradeLabel: gradeLabel(grade),
      playable: acts.every((a) => !!a[3]),
      activities: []
    };
    level.activities = acts.map(([title, mechanicType, skill, generator], i) => {
      const activity = { activityNumber: i + 1, title, mechanicType, skill: skill || `level${levelNumber}.activity${i + 1}`, generator: generator || null, units: [] };
      if (generator) activity.units = Array.from({ length: UNITS_PER_ACTIVITY }, (_, k) => ({ _id: unitId(levelNumber, i + 1, k + 1), unitNumber: k + 1, unitSet: k < UNITS_PER_ACTIVITY / 2 ? 'A' : 'B' }));
      return activity;
    });
    return level;
  });

  /** Cache of built units by id. */
  const cache = new Map();
  /**
   * A full unit (with its questions) by id, e.g. 'L01_A02_U03'. Returns null for unknown or not-yet-playable ids.
   */
  function getUnit(id) {
    if (cache.has(id)) return cache.get(id);
    const m = /^L(\d\d)_A(\d\d)_U(\d\d)$/.exec(id);
    if (!m) return null;
    const level = LEVELS[Number(m[1]) - 1];
    const act = level && level.activities[Number(m[2]) - 1];
    if (!act || !act.generator || Number(m[3]) < 1 || Number(m[3]) > UNITS_PER_ACTIVITY) return null;
    const unit = buildUnit(level, Number(m[2]), Number(m[3]));
    cache.set(id, unit);
    return unit;
  }

  /** The level a child of an age group starts on. */
  const START_LEVEL = { '2-3': 1, '4-5': 2, '6-8': 2 };

  /**
   * Questions for the 60-second warm-up, drawn from units the child has completed (review only).
   * Falls back to Level 1 letter and rhyme questions when nothing is completed yet.
   * @param {string[]} completedIds completed unit ids
   * @param {number} seed
   * @param {number} [n] how many
   */
  function warmupItems(completedIds, seed, n = 30) {
    const ids = completedIds.length ? completedIds : ['L01_A01_U01', 'L01_A02_U01'];
    const rng = makeRng(seed >>> 0);
    const pool = ids.map(getUnit).filter(Boolean).flatMap((u) => u.items);
    return Array.from({ length: n }, () => pick(pool, rng));
  }

  /** Every line the reading path speaks, for the recorded voice pack (tools/phrases.js). */
  function lines() {
    const out = new Set();
    for (const lv of LEVELS) {
      out.add(lv.title);
      for (const a of lv.activities) {
        out.add(a.title);
        if (!a.generator) continue;
        const g = GEN[a.generator];
        out.add(g.lesson.rule);
        for (const ex of g.lesson.examples) { out.add(ex.promptText); out.add(ex.explain); }
        for (const u of a.units) for (const it of getUnit(u._id).items) out.add(it.promptText);
      }
    }
    return [...out];
  }

  return {
    LEVELS, WORDS, MECHANICS, RHYME_PAIRS, RIME, RIDDLES, UNITS_PER_ACTIVITY, ITEMS_PER_UNIT, START_LEVEL,
    getUnit, unitId, gradeLabel, gradeLine, warmupItems, lines, makeRng, hashStr
  };
});
