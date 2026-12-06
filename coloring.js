/**
 * Tiny Thinkers — Coloring book (pure logic, no DOM).
 *
 * How tap-to-fill works without pixel flood-fill:
 *   The art library's outline mode draws every part of a picture (head, belly, ear, wheel…) as its own
 *   SVG shape with a white fill and a dark edge. `tag()` numbers those shapes (data-k="0", "1", …), and a tap
 *   simply sets that shape's fill. It is instant, never "leaks" through a gap in a line, and a whole part
 *   fills with one tap — ideal for small fingers. Thick lines (tails, stems) are drawn as a dark line with a
 *   white core; those are tagged too and colour their core (data-m="s" = stroke).
 *
 * A saved picture ("record") is plain data:
 *   { f: { "<k>": "#rrggbb", … }, ink: [ { c: "#rrggbb", w: 3, p: [[x,y], …] }, … ], done: true? }
 *
 * Patterns: pure functions returning new records (easy undo = keep old records); every record loaded from
 * storage goes through `clean()` so a tampered or old save can never inject markup into the page.
 *
 * UMD: Node (tests) and browser (inlined).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./art.js'));
  else root.TTColor = factory(root.ART);
})(typeof self !== 'undefined' ? self : this, function (ART) {
  'use strict';

  /** 56 crayons, in rows of 8: reds/pinks, oranges/yellows, greens, blues, purples, browns/skin tones, greys/white. */
  const PALETTE = [
    '#d7263d', '#f0443a', '#ff6f61', '#ff8fa3', '#f72585', '#c9184a', '#ffb3c6', '#ffd6e0',
    '#e85d04', '#f48c06', '#faa307', '#ffba08', '#ffd60a', '#fff275', '#fde68a', '#fef3c7',
    '#1b7f3b', '#2dc653', '#70e000', '#b5e48c', '#2a9d8f', '#40c9a2', '#80ed99', '#d8f3dc',
    '#03045e', '#0353a4', '#2f7de1', '#4cc9f0', '#00b4d8', '#90e0ef', '#a2d2ff', '#caf0f8',
    '#3c096c', '#7b2cbf', '#9d4edd', '#c77dff', '#b5179e', '#e0aaff', '#cdb4db', '#f1e4ff',
    '#5c3317', '#8b5a2b', '#b07d4f', '#d4a373', '#f1c27d', '#ffdbac', '#8d5524', '#c68642',
    '#000000', '#3a3a48', '#6c757d', '#adb5bd', '#dee2e6', '#ffffff', '#f5ebe0', '#e3d5ca'
  ];

  /** Crayon widths in drawing units (pictures are 100 units wide). */
  const WIDTHS = { thin: 2.5, thick: 6 };
  /** Limits that keep saves small and the page fast. */
  const MAX_STROKES = 300, MAX_POINTS = 400;

  const HEX = /^#[0-9a-f]{6}$/i;
  const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);

  // -------------------------------------------------------------------------------- pages

  /**
   * Every coloring page: things, animals, babies, moms with babies, animals with their food, and (most detailed)
   * mom + baby + snack. Each page has an id, a title (spoken: "Let's color the penguin!"), an art spec in outline
   * mode, and `parts` = how many areas there are to colour.
   *
   * Pages are ordered from simple to detailed (fewest parts first), so the first book page is the easiest
   * and each next page has more to colour. Ids never change, so saved pictures stay attached to their page.
   */
  const PAGES = (() => {
    const out = [];
    const S = ART.SPECIES;
    const DIET = { monkey: 'banana', rabbit: 'carrot', dog: 'bone', mouse: 'cheese', bear: 'honey', cat: 'fish', penguin: 'fish', cow: 'grass', hen: 'corn', panda: 'bamboo', elephant: 'peanut', lion: 'meat', frog: 'fly', sheep: 'grass' };
    for (const s of Object.keys(S)) out.push({ id: `a-${s}`, group: 'Animals', title: cap(S[s].name), spec: { t: 'animal', s, outline: true } });
    for (const s of Object.keys(S)) if (S[s].baby) out.push({ id: `b-${s}`, group: 'Babies', title: cap(S[s].baby), spec: { t: 'animal', s, baby: true, outline: true } });
    for (const s of Object.keys(S)) if (S[s].baby) out.push({ id: `m-${s}`, group: 'Moms & babies', title: `${cap(S[s].name)} and ${S[s].baby}`, spec: { t: 'scene', k: 'duo', a: { t: 'animal', s, outline: true }, b: { t: 'animal', s, baby: true, outline: true } } });
    for (const [s, f] of Object.entries(DIET)) out.push({ id: `f-${s}`, group: 'Snack time', title: `${cap(S[s].name)} and ${ART.OBJECTS[f].name}`, spec: { t: 'scene', k: 'duo', a: { t: 'animal', s, outline: true }, b: { t: 'obj', o: f, outline: true }, bs: 0.7 } });
    for (const [s, f] of Object.entries(DIET)) if (S[s].baby) out.push({ id: `t-${s}`, group: 'Families', title: `${cap(S[s].name)} family`, spec: { t: 'scene', k: 'trio', a: { t: 'animal', s, outline: true }, b: { t: 'animal', s, baby: true, outline: true }, c: { t: 'obj', o: f, outline: true } } });
    for (const o of Object.keys(ART.OBJECTS)) out.push({ id: `o-${o}`, group: 'Things', title: cap(ART.OBJECTS[o].name), spec: { t: 'obj', o, outline: true } });
    // Count the parts, keep only pages with something to tap (a tuft of grass is just lines), easiest first.
    return out
      .map((p, i) => ({ ...p, parts: (tag(ART.svg(p.spec)).match(/data-k="/g) || []).length, i }))
      .filter((p) => p.parts > 0)
      .sort((a, b) => a.parts - b.parts || a.i - b.i)
      .map(({ i, ...p }) => p);
  })();

  const byId = (id) => PAGES.find((p) => p.id === id) || null;

  // -------------------------------------------------------------------------------- records

  /** An empty picture. */
  const empty = () => ({ f: {}, ink: [] });

  /**
   * Makes any stored value a safe record: only numeric part ids, only #rrggbb colours,
   * finite coordinates, known widths, and size limits. Anything else is dropped.
   */
  function clean(rec) {
    const out = empty();
    if (!rec || typeof rec !== 'object') return out;
    if (rec.f && typeof rec.f === 'object') {
      for (const [k, c] of Object.entries(rec.f)) if (/^\d{1,4}$/.test(k) && HEX.test(c)) out.f[k] = c.toLowerCase();
    }
    if (Array.isArray(rec.ink)) {
      for (const st of rec.ink.slice(0, MAX_STROKES)) {
        if (!st || !HEX.test(st.c) || !Array.isArray(st.p)) continue;
        const w = Object.values(WIDTHS).includes(st.w) ? st.w : WIDTHS.thin;
        const p = st.p.slice(0, MAX_POINTS).filter((pt) => Array.isArray(pt) && pt.length === 2 && pt.every(Number.isFinite)).map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
        if (p.length) out.ink.push({ c: st.c.toLowerCase(), w, p });
      }
    }
    if (rec.done === true) out.done = true;
    return out;
  }

  /** New record with part `k` filled with `color` (white = clear). */
  function applyFill(rec, k, color) {
    if (!/^\d{1,4}$/.test(String(k)) || !HEX.test(color)) return rec;
    return { ...rec, f: { ...rec.f, [k]: color.toLowerCase() } };
  }

  /** New record with one more crayon stroke (ignored past the stroke limit). */
  function addInk(rec, stroke) {
    const st = clean({ ink: [stroke] }).ink[0];
    if (!st || rec.ink.length >= MAX_STROKES) return rec;
    return { ...rec, ink: [...rec.ink, st] };
  }

  /** True when the child has coloured or drawn anything. */
  const hasWork = (rec) => Object.keys(rec.f).length > 0 || rec.ink.length > 0;

  /**
   * A picture's state in the book: 'new' (not started), 'progress' (some colour, not finished) or 'done'.
   * Anything unreadable counts as not started.
   */
  function status(rec) {
    const r = clean(rec);
    if (r.done) return 'done';
    return hasWork(r) ? 'progress' : 'new';
  }

  /** How detailed a book page is, 1 (simple) to 5 (very detailed), from its position in the book. */
  const detailOfPage = (pageIndex, totalPages) => Math.min(5, 1 + Math.floor((pageIndex * 5) / Math.max(1, totalPages)));

  // -------------------------------------------------------------------------------- rendering

  /**
   * Numbers every colourable part of an outline SVG and applies saved fills.
   * Colourable = white shape with a dark edge (data-m="f"), or the white core of a thick line (data-m="s").
   * @param {string} svg markup from ART.svg() in outline mode
   * @param {object} [fills] { k: colour }
   */
  function tag(svg, fills = {}) {
    let k = 0;
    return svg.replace(/<(circle|ellipse|rect|path|polygon)\b([^>]*?)(\/?)>/g, (m, el, attrs, close) => {
      const isFill = /fill="#fff" stroke="#2d2d3a"/.test(attrs);
      const isLine = /fill="none" stroke="#fff"/.test(attrs);
      if (!isFill && !isLine) return m;
      const id = k++, c = fills[id];
      if (c && HEX.test(c)) attrs = isFill ? attrs.replace('fill="#fff"', `fill="${c}"`) : attrs.replace('stroke="#fff"', `stroke="${c}"`);
      return `<${el} data-k="${id}" data-m="${isFill ? 'f' : 's'}"${attrs}${close}>`;
    });
  }

  /** SVG path data for a list of points. */
  const pathOf = (p) => p.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' ') + (p.length === 1 ? ' l0.01 0' : '');

  /**
   * Full page markup: tagged picture + crayon layer on top (the crayon layer ignores taps, so a tap on
   * a crayon line still fills the part underneath).
   * @param {object} page from PAGES
   * @param {object} [rec] saved record
   * @param {string} [attrs] extra <svg> attributes
   */
  function pageSvg(page, rec = empty(), attrs = '') {
    const r = clean(rec);
    const base = tag(ART.svg(page.spec, attrs), r.f);
    const ink = r.ink.map((st) => `<path d="${pathOf(st.p)}" fill="none" stroke="${st.c}" stroke-width="${st.w}" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
    return base.replace(/<\/svg>$/, `<g class="ink" pointer-events="none">${ink}</g></svg>`);
  }

  /** How many tappable parts a page has (used by tests and to pick good pages). */
  const partCount = (page) => (tag(ART.svg(page.spec)).match(/data-k="/g) || []).length;

  // -------------------------------------------------------------------------------- rewards

  /**
   * Marks a page finished. The first time a page is finished with some colour on it, the child earns a star.
   * @param {object} art state.art ({ pageId: record })
   * @param {string} pageId page being finished
   * @param {object} rec its current record
   * @returns {{ art: object, earned: number }}
   */
  function finishPage(art, pageId, rec) {
    const r = clean(rec);
    if (!byId(pageId) || !hasWork(r)) return { art, earned: 0 };
    const first = !(art[pageId] && art[pageId].done);
    return { art: { ...art, [pageId]: { ...r, done: true } }, earned: first ? 1 : 0 };
  }

  return { PALETTE, WIDTHS, MAX_STROKES, PAGES, byId, empty, clean, applyFill, addInk, hasWork, status, detailOfPage, tag, pageSvg, partCount, finishPage };
});
