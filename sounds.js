/**
 * Tiny Thinkers — animal sounds, synthesized live with the Web Audio API (no audio files, works offline).
 *
 * Each animal has a "recipe": a list of short notes. A note is plain data:
 *   { at: seconds from start, dur: seconds, wave: 'sawtooth'|'square'|'sine'|'triangle'|'noise',
 *     f: [startHz, endHz] or [startHz, midHz, endHz] (pitch glide), vib?: [rateHz, depthHz],
 *     am?: [rateHz, depth 0..1] (tremolo, e.g. a frog's rattle),
 *     filter?: { type: 'lowpass'|'bandpass'|'highpass', f: [startHz, endHz], q },
 *     gain: 0..1, attack?: s, release?: s }
 * The player turns notes into oscillators/noise → filter → envelope. Recipes are data, so tests can check them
 * without a browser, and new animals are easy to add.
 *
 * These are imitations made from tones, not recordings.
 * UMD: Node (tests) and browser (inlined).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TTSounds = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /** Repeats a note `n` times, `gap` seconds apart. */
  const rep = (n, gap, note) => Array.from({ length: n }, (_, i) => ({ ...note, at: (note.at || 0) + i * gap }));

  const RECIPES = {
    // Deep, long "mooo": low sawtooth, slowly opening filter.
    cow: [{ at: 0, dur: 1.3, wave: 'sawtooth', f: [118, 128, 96], filter: { type: 'lowpass', f: [380, 900], q: 4 }, gain: 0.55, attack: 0.18, release: 0.35, vib: [4, 2] }],
    // Two short barks: noisy burst over a falling growl.
    dog: [
      ...rep(2, 0.32, { dur: 0.17, wave: 'sawtooth', f: [330, 180], filter: { type: 'bandpass', f: [900, 500], q: 2 }, gain: 0.7, attack: 0.005, release: 0.08 }),
      ...rep(2, 0.32, { dur: 0.12, wave: 'noise', f: [0, 0], filter: { type: 'bandpass', f: [1400, 700], q: 1.5 }, gain: 0.35, attack: 0.003, release: 0.06 })
    ],
    // "Mee-ow": pitch and formant rise then fall.
    cat: [{ at: 0, dur: 0.8, wave: 'sawtooth', f: [520, 780, 430], filter: { type: 'bandpass', f: [900, 1500], q: 3 }, gain: 0.5, attack: 0.05, release: 0.25 }],
    // "Baa-aa": bleating vibrato.
    sheep: [{ at: 0, dur: 0.95, wave: 'sawtooth', f: [300, 280], vib: [9, 28], filter: { type: 'bandpass', f: [1000, 850], q: 2.5 }, gain: 0.5, attack: 0.04, release: 0.25 }],
    // Two nasal grunts.
    pig: [
      ...rep(2, 0.3, { dur: 0.2, wave: 'sawtooth', f: [170, 120], filter: { type: 'bandpass', f: [480, 380], q: 4 }, gain: 0.7, attack: 0.01, release: 0.06, am: [55, 0.5] })
    ],
    // Two "quacks": buzzy square wave through a narrow filter.
    duck: rep(2, 0.34, { dur: 0.2, wave: 'square', f: [300, 220], filter: { type: 'bandpass', f: [1300, 1000], q: 6 }, gain: 0.5, attack: 0.01, release: 0.07 }),
    // Clucks, then a longer "bawk".
    hen: [
      ...rep(3, 0.16, { dur: 0.07, wave: 'square', f: [520, 380], filter: { type: 'bandpass', f: [1100, 900], q: 5 }, gain: 0.45, attack: 0.004, release: 0.03 }),
      { at: 0.55, dur: 0.35, wave: 'square', f: [600, 760, 480], filter: { type: 'bandpass', f: [1200, 1400], q: 5 }, gain: 0.45, attack: 0.01, release: 0.1 }
    ],
    // Big growling roar: rumbling noise plus a low sawtooth.
    lion: [
      { at: 0, dur: 1.5, wave: 'noise', f: [0, 0], filter: { type: 'lowpass', f: [700, 180], q: 6 }, gain: 0.9, attack: 0.15, release: 0.5 },
      { at: 0, dur: 1.5, wave: 'sawtooth', f: [95, 120, 70], am: [28, 0.6], filter: { type: 'lowpass', f: [500, 200], q: 3 }, gain: 0.6, attack: 0.15, release: 0.5 }
    ],
    // "Rib-bit": rattling pulses, twice.
    frog: rep(2, 0.42, { dur: 0.26, wave: 'square', f: [240, 200], am: [32, 0.9], filter: { type: 'bandpass', f: [700, 600], q: 3 }, gain: 0.55, attack: 0.01, release: 0.05 }),
    // Soft "hoo hoo".
    owl: rep(2, 0.55, { dur: 0.36, wave: 'sine', f: [410, 360], gain: 0.6, attack: 0.06, release: 0.15 }),
    // High little squeaks.
    mouse: rep(3, 0.16, { dur: 0.09, wave: 'sine', f: [2600, 3400], gain: 0.35, attack: 0.005, release: 0.03 }),
    // Brassy trumpet call.
    elephant: [{ at: 0, dur: 0.9, wave: 'sawtooth', f: [320, 520, 470], vib: [7, 14], filter: { type: 'bandpass', f: [1300, 1700], q: 2 }, gain: 0.55, attack: 0.04, release: 0.25 }],
    // "Ooh ooh ah ah": rising hoots then wide-open calls.
    monkey: [
      ...rep(2, 0.24, { dur: 0.17, wave: 'sawtooth', f: [380, 560], filter: { type: 'bandpass', f: [600, 800], q: 4 }, gain: 0.5, attack: 0.01, release: 0.05 }),
      ...rep(2, 0.26, { at: 0.55, dur: 0.2, wave: 'sawtooth', f: [620, 820], filter: { type: 'bandpass', f: [1300, 1600], q: 3 }, gain: 0.5, attack: 0.01, release: 0.06 })
    ]
  };

  /** Total length of a recipe in seconds. */
  const lengthOf = (recipe) => Math.max(...recipe.map((n) => n.at + n.dur));

  let ctx = null, noiseBuf = null;
  /** One shared audio context, created on the first tap (browsers require a user gesture). */
  function audio() {
    const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!AC) return null;
    if (!ctx) ctx = new AC();
    if (ctx.state === 'suspended') ctx.resume();
    if (!noiseBuf) {
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return ctx;
  }

  /** Sets a value that glides through 2 or 3 points over `dur` seconds. */
  function glide(param, pts, t0, dur) {
    param.setValueAtTime(Math.max(0.0001, pts[0]), t0);
    if (pts.length === 3) {
      param.linearRampToValueAtTime(Math.max(0.0001, pts[1]), t0 + dur * 0.45);
      param.linearRampToValueAtTime(Math.max(0.0001, pts[2]), t0 + dur);
    } else param.linearRampToValueAtTime(Math.max(0.0001, pts[1]), t0 + dur);
  }

  /**
   * Plays an animal's sound. Returns its length in seconds (0 if unknown or audio is unavailable).
   * @param {string} animal species id
   * @param {number} [volume] 0..1
   */
  function play(animal, volume = 0.8) {
    const recipe = RECIPES[animal], ac = recipe && audio();
    if (!ac) return 0;
    const master = ac.createGain();
    master.gain.value = volume;
    master.connect(ac.destination);
    const now = ac.currentTime + 0.03;
    for (const n of recipe) {
      const t0 = now + n.at, t1 = t0 + n.dur;
      let src;
      if (n.wave === 'noise') { src = ac.createBufferSource(); src.buffer = noiseBuf; src.loop = true; }
      else {
        src = ac.createOscillator();
        src.type = n.wave;
        glide(src.frequency, n.f, t0, n.dur);
        if (n.vib) { // vibrato: a slow oscillator wobbling the pitch
          const lfo = ac.createOscillator(), depth = ac.createGain();
          lfo.frequency.value = n.vib[0]; depth.gain.value = n.vib[1];
          lfo.connect(depth).connect(src.frequency); lfo.start(t0); lfo.stop(t1);
        }
      }
      let node = src;
      if (n.filter) {
        const fl = ac.createBiquadFilter();
        fl.type = n.filter.type; fl.Q.value = n.filter.q || 1;
        glide(fl.frequency, n.filter.f, t0, n.dur);
        node.connect(fl); node = fl;
      }
      if (n.am) { // tremolo: a fast wobble in loudness (frog rattle, pig grunt)
        const trem = ac.createGain(), lfo = ac.createOscillator(), depth = ac.createGain();
        trem.gain.value = 1 - n.am[1] / 2; lfo.frequency.value = n.am[0]; depth.gain.value = n.am[1] / 2;
        lfo.connect(depth).connect(trem.gain); lfo.start(t0); lfo.stop(t1);
        node.connect(trem); node = trem;
      }
      const env = ac.createGain(), a = n.attack || 0.02, r = n.release || 0.1;
      env.gain.setValueAtTime(0, t0);
      env.gain.linearRampToValueAtTime(n.gain, t0 + a);
      env.gain.setValueAtTime(n.gain, Math.max(t0 + a, t1 - r));
      env.gain.linearRampToValueAtTime(0, t1);
      node.connect(env).connect(master);
      src.start(t0); src.stop(t1 + 0.05);
    }
    return lengthOf(recipe);
  }

  /**
   * Wakes the audio context from inside a tap: iPhone/iPad web views keep Web Audio silent until a
   * sound has been started during a user gesture. Plays one silent sample. Safe to call repeatedly.
   */
  function unlock() {
    const ac = audio();
    if (!ac) return;
    try {
      const src = ac.createBufferSource();
      src.buffer = ac.createBuffer(1, 1, ac.sampleRate);
      src.connect(ac.destination);
      src.start(0);
    } catch (e) { /* nothing to wake */ }
  }

  return { RECIPES, lengthOf, play, unlock, has: (animal) => !!RECIPES[animal] };
});
