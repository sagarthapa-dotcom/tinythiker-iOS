/**
 * Tiny Thinkers — collects every line the app can speak, split into the same short phrases the narrator
 * speaks one by one (TTVoice.phrases). The result (tools/phrases.json) is the list rendered with the
 * neural voice by tools/render_voice.py, so the app can play human-sounding recordings instead of the
 * device's text-to-speech.
 *
 * Sources: the question bank, every Early-skills game at every level (many seeds, since prompts are
 * generated), every Learn card, the colouring pages, and the app's
 * fixed and templated messages
 * (counts and star totals expanded over the values they can take).
 *
 * Run: node tools/phrases.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const TT = require('../logic.js');
const B = require('../bank.js');
const L = require('../learn.js');
const C = require('../coloring.js');
const V = require('../voice.js');

/** Every full line (before splitting) the app may pass to say(). */
function collectLines() {
  const lines = new Set();
  const add = (t) => { if (t) lines.add(String(t)); };

  // Question bank: speak overrides prompt, exactly as the play screen does.
  for (const q of B.QUESTIONS) add(q.speak || q.prompt);

  // Generated games: sample many seeds per game and level, so every prompt variant shows up.
  for (const g of TT.GAMES) {
    for (const level of [1, 2, 3]) {
      for (let seed = 1; seed <= 400; seed++) {
        let rounds = [];
        try { rounds = TT.makeLesson(g.id, TT.makeRng(seed), [], level); } catch (e) { rounds = []; }
        for (const r of rounds) add(r.speak || r.prompt);
      }
    }
  }

  // Learn cards for every age group.
  const topics = Object.values(L.TOPICS).flat(); // TOPICS is keyed by age group
  for (const t of topics) for (const c of t.cards) add(c.say);
  for (const t of topics) add(`You finished ${t.title}! Here is a star!`);

  // Colouring.
  for (const p of C.PAGES) add(`Let's color the ${p.title.toLowerCase()}!`);
  ['Pick a colour, then tap the picture to colour it!', 'What a beautiful picture! You got a star!', 'What a beautiful picture!',
    'Finish the island before this one first!'].forEach(add);

  // Fixed messages and praise.
  ['Hello! I am your new voice.', 'Hmm, try again!', 'Tap again to start over.',
    'Well done!', 'You found it!', 'Yes!', 'Great job!', 'You did it!', 'Super!',
    'A. A says ah, ah, ah. A is for apple! Can you take a big bite?'].forEach(add);
  for (const a of TT.AGE_GROUPS) add(`Great! Games for ${a.title.replace('–', ' to ')}.`);

  // (The Games tab — Memory, Sudoku, Math and Words — is played without the voice, so it has no lines here.)

  // Spelling bee (v1.2): Pip says each word with a sentence, spells it out, and shows it after two misses.
  require('../spelling.js').lines().forEach(add);
  require('../wordsearch.js').lines().forEach(add);
  require('../maze.js').lines().forEach(add);
  require('../mysterybox.js').lines().forEach(add);
  // Reading path: every prompt, rule and worked example, with /b/-style phonemes written as the voice says them.
  const RD = require('../reading.js');
  require('../curriculum.js').lines().forEach((t) => add(RD.speakable(t)));
  ["Let's make it a little easier.", 'Super! Back to four pictures.', 'Warm-up time! Pick a game. You have one minute.', 'Yes!', 'Great!', 'You got it!']
    .forEach(add);
  // Single letters, said as each tile is placed in the Spelling bee.
  'abcdefghijklmnopqrstuvwxyz'.split('').forEach(add);

  // Templated messages, expanded over the values they can take.
  for (let earned = 1; earned <= 3; earned++) {
    const s = earned > 1 ? 's' : '';
    for (const sticker of ['', ' And a new sticker!']) {
      for (const lvl of ['', ...Object.values(TT.LEVEL_NAMES).map((n) => ` Level up! Next time it's ${n}.`)]) {
        add(`Hooray! You got ${earned} star${s}!${sticker}${lvl}`);
      }
    }
  }
  return [...lines];
}

/** Lines → unique phrases, sorted for a stable output. */
function collectPhrases() {
  const set = new Set();
  for (const line of collectLines()) for (const p of V.phrases(line)) set.add(p);
  return [...set].sort();
}

if (require.main === module) {
  const phrases = collectPhrases();
  fs.writeFileSync(path.join(__dirname, 'phrases.json'), JSON.stringify(phrases, null, 1));
  const chars = phrases.reduce((n, p) => n + p.length, 0);
  console.log(`${phrases.length} phrases, ${chars} characters`);
}

module.exports = { collectLines, collectPhrases };
