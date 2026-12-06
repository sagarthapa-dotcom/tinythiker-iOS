/**
 * Tiny Thinkers — the human-sounding narrator.
 *
 * Every line the app speaks was pre-recorded with a neural voice (tools/render_voice.py) and packed into
 * voice/pack.mp3, with voice/index.json mapping each phrase to its byte range. The narrator:
 *   1. splits a line into phrases exactly as the device voice does (TTVoice.phrases),
 *   2. plays the matching recordings back to back with short natural pauses,
 *   3. reports "can't" when any phrase is missing, so the caller can use the device voice for the whole
 *      line instead (mixing two voices inside one sentence sounds odd).
 *
 * Pattern: the pure part (`plan`) is separated from the browser part (`createPlayer`), which receives its
 * dependencies (fetch, audio elements, URLs) so it can be tested with fakes. Clip URLs are kept in a small
 * least-recently-used cache.
 *
 * UMD: Node (tests) and browser (inlined).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./voice.js'));
  else root.TTNarrator = factory(root.TTVoice);
})(typeof self !== 'undefined' ? self : this, function (TTVoice) {
  'use strict';

  /** Pause between phrases, in ms: long enough to sound like breathing, short enough to stay lively. */
  const PAUSE_MS = 220;
  /** How many clip URLs to keep ready (each is a second or two of audio). */
  const CACHE_SIZE = 120;

  /**
   * Turns a line into the list of recorded clips to play, or null when any phrase has no recording.
   * @param {string} text the line to speak
   * @param {{clips: Object<string, [number, number]>}} index the pack index
   * @returns {{phrase: string, offset: number, length: number}[] | null}
   */
  function plan(text, index) {
    if (!index || !index.clips) return null;
    const parts = TTVoice.phrases(text);
    if (!parts.length) return null;
    const out = [];
    for (const phrase of parts) {
      const range = index.clips[phrase];
      if (!range) return null;
      out.push({ phrase, offset: range[0], length: range[1] });
    }
    return out;
  }

  /**
   * Small least-recently-used map: get() refreshes an entry, set() evicts the oldest past the limit
   * (calling onEvict with the evicted value, e.g. to free an object URL).
   * @param {number} limit maximum entries
   * @param {(value: any) => void} [onEvict]
   */
  function lru(limit, onEvict) {
    const map = new Map();
    return {
      get(k) { if (!map.has(k)) return undefined; const v = map.get(k); map.delete(k); map.set(k, v); return v; },
      set(k, v) {
        map.delete(k); map.set(k, v);
        while (map.size > limit) { const old = map.keys().next().value; const ov = map.get(old); map.delete(old); if (onEvict) onEvict(ov); }
      },
      get size() { return map.size; }
    };
  }

  /**
   * Creates the browser player. Clips play through ordinary audio elements (from blob URLs), which work
   * everywhere the letter clips work, including the iPhone/iPad app's web view (where Web Audio can stay
   * silent).
   * @param {object} deps
   * @param {(url: string) => Promise<Response>} deps.fetch
   * @param {(url: string) => HTMLAudioElement} deps.makeAudio creates an audio element for a URL
   * @param {(bytes: ArrayBuffer) => string} deps.makeUrl turns MP3 bytes into a playable URL (blob URL)
   * @param {(url: string) => void} [deps.revokeUrl] frees such a URL
   * @param {string} [deps.base] folder holding index.json and pack.mp3
   * @param {(fn: Function, ms: number) => any} [deps.setTimeout]
   */
  function createPlayer(deps) {
    const base = deps.base || 'voice/';
    const wait = deps.setTimeout || ((fn, ms) => setTimeout(fn, ms));
    let index = null, pack = null, loading = null, token = 0, current = null, playing = null;
    const urls = lru(CACHE_SIZE, (url) => deps.revokeUrl && deps.revokeUrl(url));

    /** Loads the index and the pack once; resolves true when recordings are available. */
    function load() {
      if (!loading) {
        loading = Promise.all([
          deps.fetch(base + 'index.json').then((r) => { if (!r.ok) throw new Error('no index'); return r.json(); }),
          deps.fetch(base + 'pack.mp3').then((r) => { if (!r.ok) throw new Error('no pack'); return r.arrayBuffer(); })
        ]).then(([i, p]) => { index = i; pack = p; return true; }).catch(() => false);
      }
      return loading;
    }

    /** True when the pack is loaded and every phrase of the line has a recording. */
    const canSay = (text) => !!(pack && plan(text, index));

    /** A playable URL for one phrase's clip (cached). */
    function urlFor(item) {
      let url = urls.get(item.phrase);
      if (!url) { url = deps.makeUrl(pack.slice(item.offset, item.offset + item.length)); urls.set(item.phrase, url); }
      return url;
    }

    /**
     * Speaks a line with the recordings. Returns false (and plays nothing) when it can't, so the caller
     * uses the device voice instead. Starting a new line stops the current one.
     * @param {string} text
     * @param {() => void} [onDone] called after the last phrase
     * @param {() => void} [onFail] called if the device refuses to play the first phrase (then the caller
     *   should use the device voice for the whole line)
     */
    function say(text, onDone, onFail) {
      const items = pack && plan(text, index);
      if (!items) return false;
      stop();
      const my = ++token;
      const next = (k) => {
        if (my !== token) return;
        if (k >= items.length) { playing = null; current = null; if (onDone) onDone(); return; }
        const audio = deps.makeAudio(urlFor(items[k]));
        current = audio;
        playing = items[k].phrase;
        let moved = false;
        const advance = () => { if (moved) return; moved = true; wait(() => next(k + 1), PAUSE_MS); };
        audio.onended = advance;
        audio.onerror = advance; // a broken clip: skip it
        const started = audio.play();
        if (started && started.catch) {
          started.catch(() => {
            if (my !== token) return;
            if (k === 0 && onFail) { stop(); onFail(); } else advance();
          });
        }
        if (items[k + 1]) urlFor(items[k + 1]); // prepare the next clip while this one plays
      };
      next(0);
      return true;
    }

    /** Stops whatever is playing. */
    function stop() {
      token++;
      playing = null;
      if (current) { try { current.onended = null; current.onerror = null; current.pause(); } catch (e) { /* already stopped */ } current = null; }
    }

    return { load, canSay, say, stop, get ready() { return !!pack; }, get nowPlaying() { return playing; }, get cacheSize() { return urls.size; } };
  }

  return { PAUSE_MS, CACHE_SIZE, plan, lru, createPlayer };
});
