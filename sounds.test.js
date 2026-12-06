/**
 * Tests for the synthesized animal sounds (sounds.js). Run: node --test
 * (Playing needs a browser; here we check every recipe is complete and sensible.)
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const SND = require('./sounds.js');
const TT = require('./logic.js');

const WAVES = ['sawtooth', 'square', 'sine', 'triangle', 'noise'];

test('every animal in the Animal Sounds game and Learn cards has a sound', () => {
  for (const a of Object.keys(TT.SOUNDS)) assert.ok(SND.has(a), a);
  const learn = require('./learn.js').topicById('sounds').cards;
  for (const c of learn) assert.ok(SND.has(c.sound), c.big);
});

test('every note is complete: wave, times, pitch glide, loudness, filter', () => {
  for (const [animal, recipe] of Object.entries(SND.RECIPES)) {
    assert.ok(recipe.length >= 1, animal);
    for (const n of recipe) {
      assert.ok(WAVES.includes(n.wave), `${animal}: ${n.wave}`);
      assert.ok(n.at >= 0 && n.dur > 0.03 && n.dur <= 2, `${animal} timing`);
      assert.ok(Array.isArray(n.f) && (n.f.length === 2 || n.f.length === 3), `${animal} pitch`);
      if (n.wave !== 'noise') assert.ok(n.f.every((f) => f >= 40 && f <= 5000), `${animal} pitch range`);
      assert.ok(n.gain > 0 && n.gain <= 1, `${animal} gain`);
      assert.ok((n.attack || 0.02) + (n.release || 0.1) <= n.dur + 0.001, `${animal}: envelope longer than the note`);
      if (n.filter) assert.ok(['lowpass', 'bandpass', 'highpass'].includes(n.filter.type) && n.filter.f.every((f) => f > 50 && f < 8000), `${animal} filter`);
    }
  }
});

test('sounds are short enough for a toddler game (under 2 seconds) and differ by animal', () => {
  for (const [animal, recipe] of Object.entries(SND.RECIPES)) assert.ok(SND.lengthOf(recipe) <= 2, animal);
  const fingerprints = Object.values(SND.RECIPES).map((r) => JSON.stringify(r));
  assert.equal(new Set(fingerprints).size, fingerprints.length);
  assert.ok(SND.lengthOf(SND.RECIPES.cow) > SND.lengthOf(SND.RECIPES.mouse), 'a moo lasts longer than a squeak');
});

test('playing without a browser does nothing and reports 0 seconds', () => {
  assert.equal(SND.play('cow'), 0);
  assert.equal(SND.play('dragon'), 0);
});
