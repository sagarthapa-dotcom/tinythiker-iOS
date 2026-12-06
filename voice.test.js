/**
 * Tests for natural-voice selection and speech pacing (voice.js). Run: node --test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const V = require('./voice.js');

const v = (name, lang = 'en-US') => ({ name, lang });

test('natural, enhanced and Google voices rank above basic and novelty voices', () => {
  const list = [v('Fred'), v('Microsoft David'), v('Zarvox'), v('Samantha'), v('Google US English'), v('Ava (Premium)'), v('Microsoft Aria Online (Natural) - English (United States)'), v('Amélie', 'fr-CA')];
  const order = V.rank(list).map((x) => x.name);
  assert.equal(order[0], 'Microsoft Aria Online (Natural) - English (United States)');
  assert.equal(order[1], 'Ava (Premium)');
  assert.ok(order.indexOf('Google US English') < order.indexOf('Microsoft David'));
  assert.ok(order.indexOf('Samantha') < order.indexOf('Microsoft David'));
  assert.ok(order.indexOf('Zarvox') > order.indexOf('Microsoft David'), 'novelty voices go last');
  assert.ok(order.indexOf('Fred') > order.indexOf('Microsoft David'), 'old robotic voices go last');
  assert.ok(V.scoreVoice(v('Amélie', 'fr-CA')) < 0, 'non-English voices are not picked');
});

test('pick: the saved choice wins if it still exists; otherwise the most natural voice', () => {
  const list = [v('Microsoft David'), v('Google UK English Female', 'en-GB')];
  assert.equal(V.pick(list, 'Microsoft David').name, 'Microsoft David');
  assert.equal(V.pick(list, 'Gone Voice').name, 'Google UK English Female');
  assert.equal(V.pick(list).name, 'Google UK English Female');
  assert.equal(V.pick([]), null);
  assert.equal(V.pick([v('Thomas', 'fr-FR')]), null, 'no English voice → device default');
});

test('phrases: short pieces for natural pauses, nothing empty, nothing lost', () => {
  const t = 'A. A says ah, ah, ah. ah, apple. ah, ant. Now let\'s move! Pretend to take a big bite of an apple.';
  const p = V.phrases(t);
  assert.deepEqual(p.slice(0, 3), ['A.', 'A says ah, ah, ah.', 'ah, apple.']);
  assert.equal(p.join(' '), t);
  assert.ok(p.every((x) => x.length > 0));
  const long = 'This is a very long sentence that keeps going, and going with lots of words, so it should be split at commas.';
  assert.ok(V.phrases(long).length >= 2);
  assert.deepEqual(V.phrases(''), []);
});

test('speaking style is gentle: slightly slow, not high-pitched', () => {
  assert.ok(V.STYLE.rate >= 0.8 && V.STYLE.rate <= 1);
  assert.ok(V.STYLE.pitch >= 1 && V.STYLE.pitch <= 1.1);
});
