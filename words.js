/**
 * Tiny Thinkers — Word game: guess the letters to find the hidden word. Pure logic, no DOM.
 *
 * The word shows as blanks. Each letter the child taps is either in the word (every matching blank fills
 * in) or not (one balloon floats away). Find all the letters before the balloons are gone.
 * Hints: "What does it mean?" shows and reads the word's meaning (free); "Show a letter" fills in a blank
 * but costs a balloon. Easy words start with their first letter shown.
 *
 * Child-friendly on purpose: no hangman drawing, a generous number of balloons, and when the balloons
 * run out the word is shown and read aloud, so every game ends by learning the word.
 *
 * Pattern: Reducer — every action returns a NEW state; the page only renders the state it holds.
 *
 * UMD: Node (tests) and browser (inlined).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TTWords = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /** Levels: word length, balloons (wrong guesses allowed) and whether the first letter starts shown. */
  const LEVELS = [
    { id: 'easy', title: 'Easy', balloons: 8, firstLetter: true },
    { id: 'medium', title: 'Medium', balloons: 7, firstLetter: false },
    { id: 'hard', title: 'Hard', balloons: 6, firstLetter: false }
  ];

  /** Starting level per age group. */
  const DEFAULT_FOR_AGE = { '2-3': 'easy', '4-5': 'easy', '6-8': 'medium' };

  /** The words and their meanings, written for young children. [word, meaning] */
  const WORDS = {
    easy: [
      ['cat', 'A small furry pet that says meow.'], ['dog', 'A pet that wags its tail and barks.'],
      ['sun', 'The big bright star that gives us daytime.'], ['hat', 'Something you wear on your head.'],
      ['bus', 'A big vehicle that carries lots of people.'], ['cup', 'Something you drink from.'],
      ['pig', 'A pink farm animal that says oink.'], ['bed', 'Where you sleep at night.'],
      ['egg', 'A hen lays it, and a chick can hatch from it.'], ['map', 'A drawing that shows you where places are.'],
      ['fox', 'A wild animal with red fur and a bushy tail.'], ['jam', 'A sweet fruit spread for your toast.'],
      ['owl', 'A bird with big eyes that hoots at night.'], ['box', 'You can put things inside it and close the lid.'],
      ['bee', 'A buzzing insect that makes honey.'], ['cow', 'A farm animal that gives us milk.'],
      ['ant', 'A tiny insect that lives with lots of friends.'], ['pen', 'You use it to write with ink.'],
      ['net', 'You can catch fish or butterflies with it.'], ['van', 'A vehicle a bit bigger than a car.'],
      ['toy', 'Something fun to play with.'], ['zoo', 'A place where you can see many animals.'],
      ['leg', 'You stand and walk on it.'], ['bat', 'An animal that flies at night, or what you hit a ball with.'],
      ['ice', 'Water that is frozen hard and cold.'], ['web', 'A spider spins it to catch flies.'],
      ['kid', 'A child, or a baby goat.'], ['mud', 'Wet, squishy dirt.'], ['nut', 'A seed with a hard shell that squirrels love.'],
      ['rug', 'A soft cover for the floor.']
    ],
    medium: [
      ['frog', 'A green animal that hops and says ribbit.'], ['fish', 'An animal that swims and lives in water.'],
      ['cake', 'A sweet treat for birthdays.'], ['tree', 'A tall plant with a trunk, branches and leaves.'],
      ['milk', 'A white drink that comes from cows.'], ['moon', 'It shines in the sky at night.'],
      ['star', 'A tiny twinkling light in the night sky.'], ['rain', 'Water that falls from the clouds.'],
      ['ship', 'A very big boat.'], ['duck', 'A bird that swims and says quack.'],
      ['bear', 'A big furry animal that loves honey.'], ['kite', 'It flies in the wind on a long string.'],
      ['lion', 'A big wild cat with a mane that roars.'], ['nest', 'A home that birds build for their eggs.'],
      ['snow', 'Soft white flakes that fall when it is very cold.'], ['shoe', 'You wear it on your foot.'],
      ['apple', 'A round red or green fruit.'], ['bread', 'You make sandwiches with it.'],
      ['chair', 'Something you sit on.'], ['clock', 'It tells you what time it is.'],
      ['horse', 'A big animal you can ride. It says neigh.'], ['house', 'A building where people live.'],
      ['mouse', 'A small animal with a long tail that squeaks.'], ['plant', 'A living thing that grows in soil.'],
      ['sheep', 'A farm animal with soft wool that says baa.'], ['smile', 'What your mouth does when you are happy.'],
      ['train', 'It runs on tracks and pulls carriages.'], ['whale', 'The biggest animal in the sea.'],
      ['zebra', 'A horse-like animal with black and white stripes.'], ['cloud', 'A white puffy shape floating in the sky.']
    ],
    hard: [
      ['rainbow', 'An arch of colours in the sky after rain.'], ['dinosaur', 'A giant animal that lived long, long ago.'],
      ['pumpkin', 'A big orange vegetable, often carved at Halloween.'], ['library', 'A place full of books you can borrow.'],
      ['volcano', 'A mountain that can blow out hot melted rock.'], ['penguin', 'A black and white bird that swims but cannot fly.'],
      ['giraffe', 'The tallest animal, with a very long neck.'], ['blanket', 'A warm cover for your bed.'],
      ['kitchen', 'The room where food is cooked.'], ['teacher', 'A person who helps you learn at school.'],
      ['bicycle', 'You ride it by pushing the pedals. It has two wheels.'], ['diamond', 'A very hard, sparkly stone.'],
      ['octopus', 'A sea animal with eight arms.'], ['thunder', 'The loud rumble you hear in a storm.'],
      ['pancake', 'A flat round cake cooked in a pan.'], ['feather', 'Birds are covered in these. They are soft and light.'],
      ['rocket', 'It blasts off to fly into space.'], ['island', 'Land with water all around it.'],
      ['garden', 'A place outside where flowers and vegetables grow.'], ['planet', 'A huge round world that goes around the sun, like Earth.'],
      ['monkey', 'A playful animal that climbs trees and loves bananas.'], ['castle', 'A big strong building where kings and queens lived.'],
      ['dragon', 'A make-believe creature with wings that breathes fire.'], ['jungle', 'A thick, hot forest full of plants and animals.'],
      ['butterfly', 'An insect with big colourful wings.'], ['elephant', 'A huge grey animal with a long trunk.'],
      ['umbrella', 'It keeps you dry when it rains.'], ['sandwich', 'Food made with two slices of bread.'],
      ['treasure', 'Gold, jewels and other precious things.'], ['mountain', 'A very, very big hill.']
    ]
  };

  const ALPHABET = 'abcdefghijklmnopqrstuvwxyz'.split('');
  const levelById = (id) => LEVELS.find((l) => l.id === id) || LEVELS[0];

  /**
   * A new game. Avoids the words in `recent` when it can.
   * @param {() => number} rng random numbers in [0, 1)
   * @param {string} levelId
   * @param {string[]} [recent] words played lately
   */
  function newGame(rng, levelId, recent = []) {
    const lv = levelById(levelId), list = WORDS[lv.id];
    const fresh = list.filter(([w]) => !recent.includes(w));
    const pool = fresh.length ? fresh : list;
    const [word, meaning] = pool[Math.floor(rng() * pool.length)];
    return {
      level: lv.id, word, meaning,
      guessed: lv.firstLetter ? [word[0]] : [],
      wrong: [], // letters guessed that aren't in the word
      balloons: lv.balloons,
      shownMeaning: false,
      lettersGiven: 0,
      status: 'playing' // 'playing' | 'won' | 'lost'
    };
  }

  /** Letters of the word still hidden (each distinct letter once). */
  const hiddenLetters = (s) => [...new Set(s.word.split(''))].filter((c) => !s.guessed.includes(c));

  /** The word as shown: letters found so far, '' for blanks. */
  const masked = (s) => s.word.split('').map((c) => (s.guessed.includes(c) || s.status === 'lost' ? c : ''));

  /** Balloons still flying. */
  const balloonsLeft = (s) => s.balloons - s.wrong.length - s.lettersGiven;

  /** Works out won/lost after a change. */
  function settle(s) {
    if (!hiddenLetters(s).length) return { ...s, status: 'won' };
    if (balloonsLeft(s) <= 0) return { ...s, status: 'lost' };
    return s;
  }

  /**
   * Guesses one letter. Ignored when the game is over, or the letter was already tried.
   * @param {object} s state
   * @param {string} letter a–z (case ignored)
   */
  function guess(s, letter) {
    const c = String(letter).toLowerCase();
    if (s.status !== 'playing' || !ALPHABET.includes(c) || s.guessed.includes(c) || s.wrong.includes(c)) return s;
    return settle(s.word.includes(c) ? { ...s, guessed: [...s.guessed, c] } : { ...s, wrong: [...s.wrong, c] });
  }

  /** Shows the meaning (free hint). */
  const showMeaning = (s) => (s.status === 'playing' ? { ...s, shownMeaning: true } : s);

  /** True when "Show a letter" may be used: playing, a letter is still hidden, and it won't use the last balloon. */
  const canGiveLetter = (s) => s.status === 'playing' && hiddenLetters(s).length > 1 && balloonsLeft(s) > 1;

  /** Fills in the first hidden letter, for one balloon. */
  function giveLetter(s) {
    if (!canGiveLetter(s)) return s;
    const c = s.word.split('').find((x) => !s.guessed.includes(x));
    return settle({ ...s, guessed: [...s.guessed, c], lettersGiven: s.lettersGiven + 1 });
  }

  /** Stars for a finished game: 3 with no wrong guesses or letter hints, 2 with a few, 1 otherwise (0 if lost). */
  function starsFor(s) {
    if (s.status !== 'won') return 0;
    const cost = s.wrong.length + s.lettersGiven;
    return cost <= 1 ? 3 : cost <= 3 ? 2 : 1;
  }

  /** What the narrator says at the start, when won and when lost. */
  const lines = {
    start: (s) => `Guess the word! It has ${s.word.length} letters.`,
    won: (s) => `You found it! The word is ${s.word}.`,
    lost: (s) => `The word was ${s.word}.`
  };

  /** Every line the game can say (for pre-recording the narrator). */
  function allSpoken() {
    const out = new Set();
    for (const list of Object.values(WORDS)) {
      for (const [word, meaning] of list) {
        const s = { word };
        out.add(lines.start(s)); out.add(lines.won(s)); out.add(lines.lost(s)); out.add(meaning);
      }
    }
    return [...out];
  }

  return { LEVELS, DEFAULT_FOR_AGE, WORDS, ALPHABET, levelById, newGame, guess, showMeaning, canGiveLetter, giveLetter, hiddenLetters, masked, balloonsLeft, starsFor, lines, allSpoken };
});
