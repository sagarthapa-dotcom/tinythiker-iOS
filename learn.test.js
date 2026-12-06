/**
 * Tests for the Learn section content (learn.js). Run: node --test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('./learn.js');
const ART = require('./art.js');

test('each age group has its own Learn topics, with unique ids', () => {
  for (const age of ['2-3', '4-5']) assert.ok(L.topicsFor(age).length >= 5, age);
  // 6–8: four card topics; the Math game takes the place of Numbers 1–20.
  assert.ok(L.topicsFor('6-8').length >= 4 && !L.topicsFor('6-8').some((t) => t.id === 'num20b'));
  const ids = Object.values(L.TOPICS).flat().map((t) => t.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.deepEqual(L.topicsFor('2-3').map((t) => t.id).slice(0, 2), ['abc', 'num10']);
  assert.equal(L.topicsFor('nonsense'), L.TOPICS['2-3']);
});

test('alphabet: all 26 letters in order, each with a sound, a movement and two words starting with its sound', () => {
  assert.equal(L.ALPHABET.length, 26);
  assert.equal(L.ALPHABET.map((a) => a[0]).join(''), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ');
  const SOUND_START = { C: 'c', K: 'k', Q: 'q' }; // c/k share a sound; checked by spelling below
  for (const [letter, sound, action, words] of L.ALPHABET) {
    assert.ok(sound && action.length > 10, letter);
    assert.equal(words.length, 2, letter);
    assert.ok(words[0][1], `${letter}: first word needs a picture`);
    for (const [w] of words) {
      if (letter === 'X') assert.ok(w.endsWith('x'), `${w} should end with x`);
      else assert.ok(w.toLowerCase().startsWith((SOUND_START[letter] || letter).toLowerCase()), `${letter}: ${w}`);
    }
  }
});

test('every card has big text and words to say; every picture draws', () => {
  for (const t of Object.values(L.TOPICS).flat()) {
    assert.ok(t.cards.length > 0, t.id);
    if (typeof t.icon !== 'string') assert.ok(ART.svg(t.icon).startsWith('<svg'), t.id);
    for (const c of t.cards) {
      assert.ok(c.big && c.say && c.say.length > 3, `${t.id}: ${JSON.stringify(c).slice(0, 60)}`);
      for (const p of [c.pic, c.pic2].filter(Boolean)) assert.doesNotThrow(() => ART.svg(p), `${t.id} ${c.big}`);
    }
  }
});

test('ABC for 2–3: 26 picture cards; phonics for 4–5 and 6–8 say the sound and the movement', () => {
  const abc = L.topicById('abc');
  assert.equal(abc.cards.length, 26);
  assert.ok(abc.cards.every((c) => c.pic));
  const ph = L.topicById('phonics');
  assert.equal(ph.cards.length, 26);
  assert.equal(ph.cards[0].big, 'Aa');
  assert.match(ph.cards[0].say, /A says ah, ah, ah/);
  assert.ok(ph.cards.every((c) => c.say.includes(c.action)));
  // No outside links: the cards no longer point at a YouTube video.
  assert.ok(!abc.video && !ph.video && !('PHONICS_VIDEO' in L));
  // Article fits the word, so the narrator says "an oval", not "a oval".
  assert.match(L.topicById('shapes')?.cards.find((c) => c.shape === 'oval')?.say || 'This is an oval.', /This is an oval\./);
});

test('numbers count up correctly; letter teams show the team in every word', () => {
  const n = L.topicById('num20').cards;
  assert.equal(n.length, 20);
  n.forEach((c, i) => assert.equal(c.count, i + 1));
  assert.match(L.topicById('num10').cards[2].say, /one, two, three/);
  for (const c of L.topicById('teams').cards) for (const w of c.words) assert.ok(w.includes(c.big.toUpperCase()), `${c.big}: ${w}`);
});

test('markSeen tracks the furthest card and gives one star for finishing a topic', () => {
  let r = L.markSeen({}, 'colours', 0);
  assert.equal(r.learn.colours, 0);
  assert.equal(r.earned, 0);
  const last = L.topicById('colours').cards.length - 1;
  r = L.markSeen(r.learn, 'colours', last);
  assert.equal(r.earned, 1);
  assert.equal(L.progress(r.learn, 'colours'), 1);
  r = L.markSeen(r.learn, 'colours', 2);
  assert.equal(r.learn.colours, last, 'going back keeps the furthest card');
  assert.equal(L.markSeen(r.learn, 'colours', last).earned, 0, 'no second star');
  assert.equal(L.markSeen({}, 'nope', 0).earned, 0);
  assert.equal(L.markSeen({}, 'colours', 99).earned, 0);
});

test('every A–Z card (ABC and letter sounds) points at its recorded clip, and all 26 clips exist', () => {
  const fs = require('fs'), path = require('path');
  for (const id of ['abc', 'phonics', 'phonics68']) {
    const cards = L.topicById(id).cards;
    assert.equal(cards.map((c) => c.audio).join(''), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', id);
  }
  for (const ch of 'abcdefghijklmnopqrstuvwxyz') {
    const f = path.join(__dirname, 'audio', 'letters', `${ch}.mp3`);
    assert.ok(fs.existsSync(f), `${ch}.mp3 missing`);
    const buf = fs.readFileSync(f);
    // Clips are ~1.5–3 s of 48 kbps mono (≈9–19 KB); the bounds catch empty or runaway cuts.
    assert.ok(buf.length > 6000 && buf.length < 60000, `${ch}.mp3 size ${buf.length}`);
    assert.ok(buf.slice(0, 3).toString('latin1') === 'ID3' || buf[0] === 0xff, `${ch}.mp3 is not an MP3`);
  }
  assert.equal(L.topicById('num10').cards.some((c) => c.audio), false, 'other cards use the device voice');
});
