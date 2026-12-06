/**
 * Tiny Thinkers — Memory (find the pairs). Pure logic, no DOM.
 *
 * The game is a small state machine (Reducer pattern): every action returns a NEW state, so the page just
 * renders whatever state it holds and the rules are easy to test.
 *   flip(state, i)  → turn card i face up (ignored if it is already up/matched, or two cards are showing)
 *   settle(state)   → after a short look, turn two non-matching cards back down
 *   endPeek(state)  → the opening preview is over: turn every unmatched card face down
 *   peek(state)     → one extra look at all unfound cards (costs PEEK_COST moves); endPeek() hides them again
 * Like Mahjong, a game starts with every card face up (a preview) so the child can memorise the board;
 * cards cannot be flipped while the preview is showing.
 * Matching pairs stay face up. The game is over when every card is matched.
 *
 * UMD: Node (tests) and browser (inlined).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TTMemory = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /** Board sizes. Age groups start on a sensible one; anyone can pick another. */
  const LEVELS = [
    { id: 'p2', title: '2 pairs', pairs: 2, cols: 2 },
    { id: 'p3', title: '3 pairs', pairs: 3, cols: 3 },
    { id: 'p6', title: '6 pairs', pairs: 6, cols: 4 },
    { id: 'p8', title: '8 pairs', pairs: 8, cols: 4 },
    { id: 'p10', title: '10 pairs', pairs: 10, cols: 5 }
  ];
  const DEFAULT_FOR_AGE = { '2-3': 'p3', '4-5': 'p6', '6-8': 'p8' };
  /** Extra peeks allowed per game, and what each costs. */
  const PEEKS = 1, PEEK_COST = 2;
  /** How long the preview stays up: longer for bigger boards (ms). */
  const peekMs = (pairs) => 1500 + pairs * 700;

  /** Card faces: bright, clearly different pictures (art specs). */
  const FACES = [
    { t: 'animal', s: 'cat' }, { t: 'animal', s: 'dog' }, { t: 'animal', s: 'rabbit' }, { t: 'animal', s: 'pig' },
    { t: 'animal', s: 'frog' }, { t: 'animal', s: 'penguin' }, { t: 'animal', s: 'lion' }, { t: 'animal', s: 'elephant' },
    { t: 'animal', s: 'owl' }, { t: 'animal', s: 'monkey' }, { t: 'obj', o: 'apple' }, { t: 'obj', o: 'car' },
    { t: 'obj', o: 'star' }, { t: 'obj', o: 'balloon', color: '#2f7de1' }, { t: 'obj', o: 'icecream' }, { t: 'obj', o: 'umbrella' }
  ];

  function shuffle(arr, rng) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  /**
   * New game: `pairs` different faces, two cards each, shuffled.
   * @param {string} levelId one of LEVELS ids
   * @param {() => number} rng random source
   */
  function deal(levelId, rng) {
    const level = LEVELS.find((l) => l.id === levelId) || LEVELS[1];
    const faces = shuffle(FACES.map((_, i) => i), rng).slice(0, level.pairs);
    const cards = shuffle([...faces, ...faces], rng).map((face) => ({ face, up: false, matched: false }));
    // Start with every card face up: the memorising preview.
    return { level: level.id, cols: level.cols, cards: cards.map((c) => ({ ...c, up: true })), open: [], moves: 0, done: false, peeking: true, peeksLeft: PEEKS };
  }

  /** Ends a preview (the opening one or an extra peek): unmatched cards go face down. */
  function endPeek(state) {
    if (!state.peeking) return state;
    return { ...state, peeking: false, cards: state.cards.map((c) => (c.matched ? c : { ...c, up: false })) };
  }

  /** One more look at the board (if a peek is left and no pair is being shown). Costs PEEK_COST moves. */
  function peek(state) {
    if (state.done || state.peeking || state.peeksLeft <= 0 || state.open.length) return state;
    return { ...state, peeking: true, peeksLeft: state.peeksLeft - 1, moves: state.moves + PEEK_COST, cards: state.cards.map((c) => ({ ...c, up: true })) };
  }

  /** Turn card i face up. Two cards up = one move; a match stays up. */
  function flip(state, i) {
    const c = state.cards[i];
    if (state.done || state.peeking || !c || c.up || c.matched || state.open.length >= 2) return state;
    const cards = state.cards.map((x, j) => (j === i ? { ...x, up: true } : x));
    const open = [...state.open, i];
    if (open.length < 2) return { ...state, cards, open };
    const [a, b] = open, moves = state.moves + 1;
    if (cards[a].face !== cards[b].face) return { ...state, cards, open, moves }; // wait for settle()
    const matched = cards.map((x, j) => (j === a || j === b ? { ...x, matched: true } : x));
    return { ...state, cards: matched, open: [], moves, done: matched.every((x) => x.matched) };
  }

  /** Turn two non-matching cards back down. */
  function settle(state) {
    if (state.open.length < 2) return state;
    return { ...state, cards: state.cards.map((x, j) => (state.open.includes(j) && !x.matched ? { ...x, up: false } : x)), open: [] };
  }

  /** True while two different cards are showing (the page waits, then calls settle). */
  const waiting = (state) => state.open.length === 2;

  /**
   * Stars for a finished board: 3 for a sharp memory (≤ 1.5 moves per pair), 2 for ≤ 2.5, otherwise 1.
   */
  function starsFor(state) {
    if (!state.done) return 0;
    const pairs = state.cards.length / 2;
    return state.moves <= pairs * 1.5 ? 3 : state.moves <= pairs * 2.5 ? 2 : 1;
  }

  return { LEVELS, DEFAULT_FOR_AGE, FACES, PEEKS, PEEK_COST, peekMs, deal, endPeek, peek, flip, settle, waiting, starsFor };
});
