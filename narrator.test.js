/**
 * Tests for the recorded narrator: phrase planning, the LRU cache, the player's fallback rules,
 * sequencing and cancelling (with fake fetch / audio elements), and that every line the app speaks has a
 * recording in the built pack (when the pack exists).
 */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const N = require('./narrator.js');

const INDEX = { clips: { 'Hooray!': [0, 3], 'You got 3 stars!': [3, 4], 'Yes!': [7, 2] } };

test('plan maps each phrase to its byte range', () => {
  assert.deepEqual(N.plan('Hooray! You got 3 stars!', INDEX), [
    { phrase: 'Hooray!', offset: 0, length: 3 },
    { phrase: 'You got 3 stars!', offset: 3, length: 4 }
  ]);
});

test('plan refuses the whole line when any phrase is missing (no mixed voices)', () => {
  assert.equal(N.plan('Hooray! You got 99 stars!', INDEX), null);
  assert.equal(N.plan('', INDEX), null);
  assert.equal(N.plan('Yes!', null), null);
});

test('lru keeps the most recently used entries', () => {
  const c = N.lru(2);
  c.set('a', 1); c.set('b', 2); c.get('a'); c.set('c', 3);
  assert.equal(c.get('b'), undefined, 'b was least recently used');
  assert.equal(c.get('a'), 1);
  assert.equal(c.get('c'), 3);
  assert.equal(c.size, 2);
});

/** Fake browser pieces: fetch returns the index and a byte pack; audio elements "play" instantly. */
function fakes({ fail = false, refuse = false } = {}) {
  const played = [], revoked = [];
  const pack = new Uint8Array([1, 1, 1, 2, 2, 2, 2, 3, 3]).buffer;
  const fetch = async (url) => {
    if (fail) return { ok: false };
    return url.endsWith('index.json') ? { ok: true, json: async () => INDEX } : { ok: true, arrayBuffer: async () => pack };
  };
  const makeAudio = (url) => {
    const a = {
      pause() {},
      play() {
        if (refuse) return Promise.reject(new Error('NotAllowedError'));
        played.push(url);
        setImmediate(() => a.onended && a.onended());
        return Promise.resolve();
      }
    };
    return a;
  };
  // The "URL" of a clip is its first byte, so tests can see which clip played.
  const makeUrl = (bytes) => `clip-${new Uint8Array(bytes)[0]}`;
  return { played, revoked, deps: { fetch, makeAudio, makeUrl, revokeUrl: (u) => revoked.push(u), setTimeout: (fn) => setImmediate(fn) } };
}

test('player plays the phrases in order, then calls onDone', async () => {
  const { played, deps } = fakes();
  const p = N.createPlayer(deps);
  assert.equal(await p.load(), true);
  assert.equal(p.canSay('Hooray! You got 3 stars!'), true);
  await new Promise((done) => assert.equal(p.say('Hooray! You got 3 stars!', done), true));
  assert.deepEqual(played, ['clip-1', 'clip-2']);
  assert.ok(p.cacheSize >= 2, 'clip URLs are cached');
  assert.equal(p.nowPlaying, null, 'nothing playing after the line');
});

test('player says no (so the device voice is used) before loading, for unknown lines, or with no pack', async () => {
  const { deps } = fakes();
  const p = N.createPlayer(deps);
  assert.equal(p.say('Yes!'), false, 'not loaded yet');
  await p.load();
  assert.equal(p.say('Something new!'), false);
  const broken = N.createPlayer(fakes({ fail: true }).deps);
  assert.equal(await broken.load(), false);
  assert.equal(broken.canSay('Yes!'), false);
});

test('when the device refuses to play, onFail hands the line to the device voice', async () => {
  const { deps } = fakes({ refuse: true });
  const p = N.createPlayer(deps);
  await p.load();
  const failed = await new Promise((done) => p.say('Hooray! You got 3 stars!', () => done('played'), () => done('fallback')));
  assert.equal(failed, 'fallback');
  assert.equal(p.nowPlaying, null);
});

test('a new line cancels the one playing', async () => {
  const { played, deps } = fakes();
  const p = N.createPlayer(deps);
  await p.load();
  p.say('Hooray! You got 3 stars!', () => assert.fail('the first line must not finish'));
  await new Promise((done) => p.say('Yes!', done));
  assert.equal(played[played.length - 1], 'clip-3', 'the second line played');
  assert.ok(!played.includes('clip-2'), 'the first line stopped after its first phrase');
});

test('old clip URLs are freed when the cache is full', () => {
  const freed = [];
  const c = N.lru(1, (v) => freed.push(v));
  c.set('a', 'url-a'); c.set('b', 'url-b');
  assert.deepEqual(freed, ['url-a']);
});

test('every line the app speaks has a recording in the built pack', { skip: !fs.existsSync(path.join(__dirname, 'dist/voice/index.json')) }, () => {
  const index = JSON.parse(fs.readFileSync(path.join(__dirname, 'dist/voice/index.json'), 'utf8'));
  const { collectLines } = require('./tools/phrases.js');
  const missing = collectLines().filter((line) => !N.plan(line, index));
  assert.deepEqual(missing.slice(0, 5), [], `${missing.length} lines have no recording`);
  const size = fs.statSync(path.join(__dirname, 'dist/voice/pack.mp3')).size;
  const last = Object.values(index.clips).reduce((m, [o, l]) => Math.max(m, o + l), 0);
  assert.equal(last, size, 'index ranges cover the pack exactly');
});
