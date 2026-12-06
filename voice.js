/**
 * Tiny Thinkers — choosing a natural-sounding voice and pacing speech so it sounds less robotic.
 *
 * Browsers expose the device's text-to-speech voices. Quality varies a lot: phones and computers usually
 * have a few "Natural"/"Enhanced"/"Premium" voices next to old, flat-sounding ones. `scoreVoice` ranks them so
 * the app picks the most natural one automatically (a grown-up can still choose another).
 *
 * `phrases` splits text into short phrases; speaking them one after another, with small pauses, sounds far
 * more like a person than one long robotic sentence.
 *
 * UMD: Node (tests) and browser (inlined).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TTVoice = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /** Well-known natural-sounding English voices on Apple, Microsoft and Google devices. */
  const KNOWN_GOOD = /\b(samantha|ava|allison|susan|zoe|evan|nathan|karen|moira|tessa|serena|kate|daniel|aria|jenny|guy|libby|sonia|natasha|emma|siri)\b/i;

  /**
   * Higher score = more natural. Prefers natural/neural/enhanced/premium voices, then Google voices,
   * then well-known good voices, in English; pushes down compact, novelty and robotic ones.
   * @param {{name: string, lang: string, localService?: boolean}} v a SpeechSynthesisVoice (or the same shape)
   */
  function scoreVoice(v) {
    const name = String(v.name || ''), lang = String(v.lang || '');
    let s = 0;
    if (/^en/i.test(lang)) s += 100; else return -100; // the app speaks English
    if (/^en[-_](us|gb|au|ca|ie|nz)/i.test(lang)) s += 5;
    if (/natural|neural/i.test(name)) s += 60;
    if (/premium|enhanced|siri/i.test(name)) s += 50;
    if (/google/i.test(name)) s += 35;
    if (KNOWN_GOOD.test(name)) s += 25;
    if (/compact|espeak|robot|whisper|bells|bubbles|bad news|boing|cellos|good news|jester|organ|superstar|trinoids|zarvox|albert|bahh|deranged|hysterical|pipe organ|fred|junior|ralph|kathy|grandma|grandpa|eddy|flo|reed|rocko|sandy|shelley/i.test(name)) s -= 80;
    return s;
  }

  /** Voices sorted best-first. */
  const rank = (voices) => voices.slice().sort((a, b) => scoreVoice(b) - scoreVoice(a) || String(a.name).localeCompare(String(b.name)));

  /**
   * The voice to use: the grown-up's choice if it still exists, otherwise the most natural one.
   * @param {object[]} voices available voices
   * @param {string} [chosenName] saved choice
   */
  function pick(voices, chosenName) {
    if (chosenName) { const v = voices.find((x) => x.name === chosenName); if (v) return v; }
    const best = rank(voices)[0];
    return best && scoreVoice(best) > 0 ? best : null;
  }

  /**
   * Splits text into short phrases at sentence ends, exclamations, questions and commas between
   * longer parts, so each can be spoken with a natural pause. Never returns empty phrases.
   */
  function phrases(text) {
    return String(text)
      .split(/(?<=[.!?])\s+/)
      .flatMap((sentence) => (sentence.length > 70 ? sentence.split(/(?<=,)\s+/) : [sentence]))
      .map((p) => p.trim())
      .filter(Boolean);
  }

  /** Gentle, child-friendly speaking settings (a high pitch is what makes voices sound like toys). */
  const STYLE = { rate: 0.92, pitch: 1.05, pauseMs: 180 };

  return { scoreVoice, rank, pick, phrases, STYLE };
});
