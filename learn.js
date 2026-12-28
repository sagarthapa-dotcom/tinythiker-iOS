/**
 * Tiny Thinkers — Learn section: flashcard topics for each age group.
 *
 * Alphabet & phonics follow the format of the "A–Z main letter sounds with movements" lesson the parent
 * shared: every letter is taught with (1) its main sound, (2) a body movement to remember it by, and
 * (3) words that start with that sound. The movements and words here are our own.
 *
 * A topic is { id, title, icon (art spec or text), cards: [...] }. A card is:
 *   { big: 'Aa', title?, sub?, pic?: artSpec, pic2?: artSpec, count?: n, shape?: name, color?: '#hex',
 *     words?: [..], action?: 'movement', say: 'what the voice reads', audio?: 'A' (play the recorded letter clip) }
 *
 * UMD: Node (tests) and browser (inlined).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TTLearn = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';


  const A = (s, extra) => ({ t: 'animal', s, ...extra });
  const O = (o, extra) => ({ t: 'obj', o, ...extra });
  const X = (o) => ({ t: 'xobj', o });

  /**
   * A–Z: main sound (as the voice should say it), a movement, and two words (the first one has a picture).
   * Sounds are written so text-to-speech says the sound, not the letter name.
   */
  const ALPHABET = [
    ['A', 'ah', 'Pretend to take a big bite of an apple.', [['apple', O('apple')], ['ant']]],
    ['B', 'buh', 'Bounce a ball with both hands.', [['ball', O('ball')], ['bear', A('bear')]]],
    ['C', 'kuh', "Stroke a pretend cat's soft back.", [['cat', A('cat')], ['car', O('car')]]],
    ['D', 'duh', 'Tap your knees like a drum: d, d, d.', [['dog', A('dog')], ['duck', A('duck')]]],
    ['E', 'eh', 'Cup a hand behind your ear and say "eh?"', [['egg', O('egg')], ['elephant', A('elephant')]]],
    ['F', 'fff', 'Wiggle your hand like a swimming fish.', [['fish', O('fish')], ['frog', A('frog')]]],
    ['G', 'guh', 'Pretend to gulp a big drink of water.', [['gift', O('gift')], ['goat']]],
    ['H', 'hhh', 'Pant like a tired puppy: h, h, h.', [['hen', A('hen')], ['hat']]],
    ['I', 'ih', 'Pretend you have an itch and scratch your arm.', [['igloo', X('igloo')], ['insect', O('fly')]]],
    ['J', 'juh', 'Jump up and down on the spot.', [['jam', X('jam')], ['jelly']]],
    ['K', 'kuh', 'Hold the string and fly a kite up high.', [['kite', O('kite')], ['kitten', A('cat', { baby: true })]]],
    ['L', 'lll', 'Lick a pretend lollipop.', [['lion', A('lion')], ['lemon']]],
    ['M', 'mmm', 'Rub your tummy and say "mmm, yummy!"', [['monkey', A('monkey')], ['mouse', A('mouse')]]],
    ['N', 'nnn', 'Shake your head: no, no, no.', [['nest', X('nest')], ['nose']]],
    ['O', 'o', 'Make a big O with your mouth and your arms.', [['octopus', X('octopus')], ['otter']]],
    ['P', 'puh', 'Pop pretend bubbles with one finger.', [['pig', A('pig')], ['penguin', A('penguin')]]],
    ['Q', 'kwuh', 'Quack and flap your arms like a duck.', [['quilt', X('quilt')], ['queen']]],
    ['R', 'rrr', 'Run on the spot.', [['rabbit', A('rabbit')], ['rain']]],
    ['S', 'sss', 'Wiggle your arm like a slithery snake.', [['sun', X('sun')], ['sheep', A('sheep')]]],
    ['T', 'tuh', 'Tap your toes: t, t, t.', [['tent', O('tent')], ['tiger']]],
    ['U', 'uh', 'Hold an umbrella up over your head.', [['umbrella', O('umbrella')], ['up']]],
    ['V', 'vvv', 'Steer a pretend van: vvv!', [['van', X('van')], ['violin']]],
    ['W', 'wuh', 'Wave hello with your whole arm.', [['watermelon', O('watermelon')], ['worm']]],
    ['X', 'ks', 'Cross your arms to make an X.', [['fox', A('fox')], ['box']], 'X is usually at the END of a word.'],
    ['Y', 'yuh', 'Stretch up high and yawn.', [['yo-yo', X('yoyo')], ['yellow']]],
    ['Z', 'zzz', 'Zip up a pretend coat: zzz!', [['zebra', X('zebra')], ['zip']]]
  ];

  /** Age 2–3: the letter, a picture and the word. */
  const abcCards = ALPHABET.map(([L, , , words]) => ({
    big: L, title: `${L} is for ${words[0][0]}`, pic: words[0][1], say: `${L}! ${L} is for ${words[0][0]}.`, audio: L
  }));

  /** Age 4–5 and 6–8: sound, movement and two words (the A–Z letter-sounds lesson format). */
  const phonicsCards = ALPHABET.map(([L, sound, action, words, note]) => ({
    big: L + L.toLowerCase(), title: `${L} says /${sound === 'o' ? 'o' : sound}/`, pic: words[0][1], pic2: words[1][1],
    words: words.map((w) => w[0]), action, sub: note, audio: L,
    say: `${L}. ${L} says ${sound}, ${sound}, ${sound}. ${words.map((w) => `${sound}, ${w[0]}`).join('. ')}. ${note ? note + ' ' : ''}Now let's move! ${action}`
  }));

  const NUM_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
  const numberCards = (max) => Array.from({ length: max }, (_, i) => {
    const n = i + 1;
    return { big: String(n), title: NUM_WORDS[n], count: n, say: `${NUM_WORDS[n]}. Let's count: ${Array.from({ length: n }, (_, k) => NUM_WORDS[k + 1]).join(', ')}!` };
  });

  const COLOR_CARDS = [
    ['red', '#e8453c', O('apple')], ['orange', '#f38a24', O('orange')], ['yellow', '#f6c52b', O('star')], ['green', '#3bb273', A('frog')],
    ['blue', '#2f7de1', O('ball', { color: '#2f7de1' })], ['purple', '#8e5bd6', O('umbrella')], ['pink', '#f27eb0', A('pig')], ['brown', '#8b5a2b', A('bear')]
  ].map(([name, hex, pic]) => ({ big: name, title: `This is ${name}`, color: hex, pic, say: `${name}! The ${pic.t === 'animal' ? pic.s : pic.o} is ${name}.` }));

  const SHAPE_CARDS = [['circle', 'round like a ball'], ['square', 'four sides, all the same'], ['triangle', 'three sides and three corners'], ['star', 'five points'], ['heart', 'like a love heart'], ['oval', 'like an egg'], ['diamond', 'like a kite']]
    // "an" before a vowel sound (an oval), "a" otherwise, so the narrator reads it correctly.
    .map(([shape, hint]) => { const a = /^[aeiou]/.test(shape) ? 'an' : 'a'; return { big: shape, title: `${a[0].toUpperCase() + a.slice(1)} ${shape} is ${hint}`, shape, say: `This is ${a} ${shape}. ${a[0].toUpperCase() + a.slice(1)} ${shape} is ${hint}.` }; });

  const SOUND_CARDS = [['cow', 'moo'], ['dog', 'woof woof'], ['cat', 'meow'], ['pig', 'oink oink'], ['sheep', 'baa'], ['duck', 'quack quack'], ['hen', 'cluck cluck'], ['lion', 'roar'], ['frog', 'ribbit'], ['owl', 'hoo hoo']]
    .map(([s, snd]) => ({ big: s, title: `The ${s} says "${snd}"`, pic: A(s), sound: s, say: `The ${s} says ${snd}!` }));

  const OPPOSITE_CARDS = [
    { big: 'big · small', pic: O('ball', { scale: 1 }), pic2: O('ball', { scale: 0.45 }), say: 'Big and small. This ball is big. This ball is small.' },
    { big: 'happy · sad', pic: { t: 'kid', mood: 'happy', hair: 1, hc: 2, skin: 1, shirt: '#2f7de1' }, pic2: { t: 'kid', mood: 'sad', hair: 1, hc: 2, skin: 1, shirt: '#2f7de1' }, say: 'Happy and sad. A big smile is happy. Tears are sad.' },
    { big: 'many · one', pic: { t: 'group', c: 'basket', n: 6 }, pic2: { t: 'group', c: 'basket', n: 1 }, say: 'Many and one. Many apples, and just one apple.' },
    { big: 'awake · asleep', pic: { t: 'kid', mood: 'surprised', hair: 0, hc: 0, skin: 2, shirt: '#3bb273' }, pic2: { t: 'kid', mood: 'sleepy', hair: 0, hc: 0, skin: 2, shirt: '#3bb273' }, say: 'Awake and asleep. Eyes open, and eyes closed.' },
    { big: 'mom · baby', pic: A('elephant'), pic2: A('elephant', { baby: true }), say: 'Mom and baby. The big elephant is the mom. The little one is the baby.' },
    { big: 'left · right', pic: A('fox'), pic2: A('fox', { flip: true }), say: 'Left and right. One fox looks one way, the other fox looks the other way.' }
  ];

  /** Letter teams (digraphs and vowel teams) for 6–8. The team is shown in capitals inside each word. */
  const TEAMS = [
    ['sh', 'shhh, like a quiet finger on your lips', ['SHeep', 'fiSH', 'SHip'], A('sheep')],
    ['ch', 'ch-ch-ch, like a little train', ['CHick', 'CHeese', 'CHair'], O('cheese')],
    ['th', 'th, with your tongue between your teeth', ['THree', 'THumb', 'baTH'], { t: 'num', v: '3', color: '#8e5bd6' }],
    ['wh', 'wh, like blowing out a candle', ['WHale', 'WHeel', 'WHite'], null],
    ['ck', 'k, at the end of a word', ['duCK', 'cloCK', 'soCK'], A('duck')],
    ['ng', 'ng, a sound in your nose', ['kiNG', 'riNG', 'swiNG'], null],
    ['ee', 'eee, a big smile', ['trEE', 'bEE', 'shEEp'], A('sheep')],
    ['oo', 'oo, round lips', ['mOOn', 'zOO', 'bOOt'], null],
    ['ai', 'ay, like the letter A', ['rAIn', 'snAIl', 'trAIn'], null],
    ['oa', 'oh, like the letter O', ['bOAt', 'gOAt', 'sOAp'], null]
  ].map(([team, how, words, pic]) => ({ big: team, title: `"${team}" says ${how}`, words, pic, say: `${team.split('').join(' ')} together say ${how}. ${words.map((w) => w.toLowerCase()).join(', ')}.` }));

  const SIGHT = [['the', 'The cat is big.'], ['and', 'A dog and a cat.'], ['is', 'The sun is hot.'], ['a', 'I see a bee.'], ['to', 'We go to the park.'], ['you', 'I like you.'], ['it', 'It is red.'], ['in', 'The fish is in the bowl.'], ['said', 'Mom said yes.'], ['for', 'This is for you.'], ['we', 'We can run.'], ['he', 'He is my friend.'], ['she', 'She can jump.'], ['was', 'It was fun.'], ['are', 'They are happy.'], ['they', 'They like to play.'], ['my', 'This is my hat.'], ['look', 'Look at the moon.'], ['come', 'Come and see.'], ['here', 'Here is the ball.']]
    .map(([w, sentence]) => ({ big: w, title: sentence, say: `${w}. ${sentence}` }));

  const SKIP = [2, 5, 10].map((step) => {
    const seq = Array.from({ length: 10 }, (_, i) => (i + 1) * step);
    return { big: `by ${step}s`, title: seq.join(', '), say: `Counting by ${step}s: ${seq.join(', ')}!` };
  });

  /** Topics per age group (the same groups as the games). */
  // Nursery rhymes (rhymes.js): in the browser it is inlined just before this file; in Node it is required.
  const RHYMES = typeof module === 'object' && module.exports ? require('./rhymes.js') : self.TTRhymes;
  const rhymeCards = RHYMES.cards();

  const TOPICS = {
    '2-3': [
      { id: 'abc', title: 'ABC', icon: 'ABC', cards: abcCards },
      { id: 'num10', title: 'Numbers 1–10', icon: '123', cards: numberCards(10) },
      { id: 'colours', title: 'Colours', icon: O('balloon', { color: '#f27eb0' }), cards: COLOR_CARDS },
      { id: 'shapes', title: 'Shapes', icon: { t: 'buddy', shape: 'triangle', color: '#5568e8' }, cards: SHAPE_CARDS },
      { id: 'sounds', title: 'Animal sounds', icon: A('cow'), cards: SOUND_CARDS },
      { id: 'rhymes', title: 'Nursery rhymes', icon: O('star'), cards: rhymeCards }
    ],
    '4-5': [
      { id: 'phonics', title: 'Letter sounds A–Z', icon: 'Aa', cards: phonicsCards },
      { id: 'num20', title: 'Numbers 1–20', icon: '20', cards: numberCards(20) },
      { id: 'opposites', title: 'Opposites', icon: A('elephant', { baby: true }), cards: OPPOSITE_CARDS },
      { id: 'shapes45', title: 'Shapes', icon: { t: 'buddy', shape: 'square', color: '#3bb273' }, cards: SHAPE_CARDS },
      { id: 'colours45', title: 'Colours', icon: O('flower'), cards: COLOR_CARDS }
    ],
    '6-8': [
      { id: 'phonics68', title: 'Letter sounds A–Z', icon: 'Aa', cards: phonicsCards },
      { id: 'teams', title: 'Letter teams', icon: 'sh', cards: TEAMS },
      { id: 'sight', title: 'Sight words', icon: 'the', cards: SIGHT },
      { id: 'skip', title: 'Skip counting', icon: '2·4·6', cards: SKIP }
      // Numbers 1–20 is replaced at this age by the Math game (add, subtract, multiply), shown as a Learn tile.
    ]
  };

  const topicsFor = (ageId) => TOPICS[ageId] || TOPICS['2-3'];
  const topicById = (id) => Object.values(TOPICS).flat().find((t) => t.id === id) || null;

  /**
   * Records how far a child got in a topic (highest card seen). Finishing a topic (seeing the last card)
   * the first time earns a star.
   * @param {object} learn state.learn ({ topicId: highestIndexSeen })
   * @returns {{ learn: object, earned: number }}
   */
  function markSeen(learn, topicId, index) {
    const t = topicById(topicId);
    if (!t || !Number.isInteger(index) || index < 0 || index >= t.cards.length) return { learn, earned: 0 };
    const before = Number.isInteger(learn[topicId]) ? learn[topicId] : -1;
    const after = Math.max(before, index);
    const finishedNow = after === t.cards.length - 1 && before < t.cards.length - 1;
    return { learn: { ...learn, [topicId]: after }, earned: finishedNow ? 1 : 0 };
  }

  /** 0..1 progress through a topic. */
  const progress = (learn, topicId) => { const t = topicById(topicId); return t && Number.isInteger(learn[topicId]) ? (learn[topicId] + 1) / t.cards.length : 0; };

  return { ALPHABET, TOPICS, topicsFor, topicById, markSeen, progress };
});
