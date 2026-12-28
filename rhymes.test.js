/**
 * Tests for the nursery rhymes (rhymes.js) and their Learn topic.
 * Run: node --test
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('./rhymes.js');
const L = require('./learn.js');
const ART = require('./art.js');

test('sixteen rhymes with unique ids, a title, at least four lines and a picture that draws', () => {
  assert.equal(R.RHYMES.length, 16);
  assert.equal(new Set(R.RHYMES.map((r) => r.id)).size, 16);
  for (const r of R.RHYMES) {
    assert.ok(r.title.length > 3, r.id);
    assert.ok(r.lines.length >= 4 && r.lines.every((l) => l.trim().length > 3), `${r.id} has its verse`);
    for (const p of [r.pic, r.pic2].filter(Boolean)) {
      const svg = ART.svg(p);
      assert.ok(svg.startsWith('<svg') && !svg.includes('undefined'), `${r.id} picture draws`);
    }
  }
});

test('read aloud: the title, then every line, each ending in a stop so the voice pauses', () => {
  const t = R.readAloud(R.byId('twinkle'));
  assert.equal(t, 'Twinkle, Twinkle, Little Star. Twinkle, twinkle, little star. How I wonder what you are! Up above the world so high. Like a diamond in the sky.');
  for (const r of R.RHYMES) {
    const said = R.readAloud(r);
    for (const l of r.lines) assert.ok(said.includes(l.replace(/[,;:.!?]$/, '')), `${r.id}: ${l}`);
  }
});

test('the Nursery rhymes Learn topic is there for ages 2–3, one card per rhyme', () => {
  const topic = L.topicById('rhymes');
  assert.ok(topic, 'topic exists');
  assert.ok(L.topicsFor('2-3').includes(topic));
  assert.equal(topic.cards.length, 16);
  for (const c of topic.cards) {
    assert.ok(c.big && c.say && Array.isArray(c.lines) && c.lines.length >= 4);
    assert.equal(c.say, R.readAloud(R.byId(c.rhyme)));
  }
  const r = L.markSeen({}, 'rhymes', 15);
  assert.equal(r.learn.rhymes, 15, 'progress is kept like any Learn topic');
});
