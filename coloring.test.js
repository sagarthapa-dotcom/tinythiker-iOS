/**
 * Tests for the coloring book (coloring.js). Run: node --test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('./coloring.js');

/** Same well-formedness check as bank.test.js (balanced tags and quotes, no NaN/undefined). */
function wellFormed(svg) {
  const tags = svg.replace(/"[^"]*"/g, '""').match(/<\/?[a-zA-Z][^>]*>/g) || [];
  const stack = [];
  for (const t of tags) {
    if (t.endsWith('/>')) continue;
    const name = t.match(/^<\/?([a-zA-Z]+)/)[1];
    if (t.startsWith('</')) { if (stack.pop() !== name) return false; } else stack.push(name);
  }
  return stack.length === 0 && (svg.match(/"/g) || []).length % 2 === 0 && !/NaN|undefined/.test(svg);
}

test('100+ pages with unique ids, titles and groups; every page has something to tap', () => {
  assert.ok(C.PAGES.length >= 100, String(C.PAGES.length));
  assert.equal(new Set(C.PAGES.map((p) => p.id)).size, C.PAGES.length);
  for (const p of C.PAGES) {
    assert.ok(p.title && p.group, p.id);
    assert.ok(C.partCount(p) >= 1, `${p.id} has nothing to colour`);
  }
  assert.deepEqual([...new Set(C.PAGES.map((p) => p.group))].sort(), ['Animals', 'Babies', 'Families', 'Moms & babies', 'Snack time', 'Things']);
});

test('animal pages have many parts to colour (head, body, ears, feet…)', () => {
  for (const p of C.PAGES.filter((x) => x.group === 'Animals')) assert.ok(C.partCount(p) >= 5, `${p.id}: ${C.partCount(p)}`);
});

test('palette: 56 different valid colours, including black and white', () => {
  assert.equal(C.PALETTE.length, 56);
  assert.equal(new Set(C.PALETTE).size, 56);
  for (const c of C.PALETTE) assert.match(c, /^#[0-9a-f]{6}$/);
  assert.ok(C.PALETTE.includes('#000000') && C.PALETTE.includes('#ffffff'));
});

test('every page renders to well-formed SVG, with stable part numbers', () => {
  for (const p of C.PAGES) {
    const a = C.pageSvg(p), b = C.pageSvg(p);
    assert.equal(a, b, `${p.id} numbering must be stable between renders`);
    assert.ok(wellFormed(a), p.id);
    const ks = [...a.matchAll(/data-k="(\d+)"/g)].map((m) => +m[1]);
    assert.deepEqual(ks, ks.map((_, i) => i), `${p.id} parts numbered 0..n-1`);
  }
});

test('a fill colours exactly that part, and is kept after a re-render', () => {
  const p = C.byId('a-penguin');
  let rec = C.empty();
  rec = C.applyFill(rec, 2, '#2F7DE1');
  const svg = C.pageSvg(p, rec);
  assert.match(svg, /data-k="2" data-m="f"[^>]*fill="#2f7de1"/);
  assert.equal((svg.match(/#2f7de1/g) || []).length, 1);
});

test('thick lines (tails) colour their core stroke', () => {
  const p = C.byId('a-cat');
  const line = C.tag(require('./art.js').svg(p.spec)).match(/data-k="(\d+)" data-m="s"/);
  assert.ok(line, 'cat tail should be colourable');
  const svg = C.pageSvg(p, C.applyFill(C.empty(), line[1], '#ff6f61'));
  assert.match(svg, new RegExp(`data-k="${line[1]}" data-m="s"[^>]*stroke="#ff6f61"`));
});

test('applyFill and addInk return new records (old ones untouched, so undo is just "go back")', () => {
  const a = C.empty();
  const b = C.applyFill(a, 1, '#ff0000');
  const c = C.addInk(b, { c: '#00ff00', w: C.WIDTHS.thick, p: [[1, 2], [3, 4]] });
  assert.deepEqual(a, C.empty());
  assert.deepEqual(b.ink, []);
  assert.equal(c.ink.length, 1);
  assert.equal(C.hasWork(a), false);
  assert.equal(C.hasWork(b), true);
});

test('crayon strokes render on top, ignore taps, and a single dot still shows', () => {
  const rec = C.addInk(C.empty(), { c: '#123456', w: C.WIDTHS.thin, p: [[10, 10]] });
  const svg = C.pageSvg(C.byId('o-ball'), rec);
  assert.match(svg, /<g class="ink" pointer-events="none"><path d="M10 10 l0.01 0"[^>]*stroke="#123456"/);
  assert.ok(svg.endsWith('</g></svg>'));
});

test('clean() blocks bad saved data: no markup injection, bad colours, bad ids or huge drawings', () => {
  const evil = {
    f: { 1: '#ff0000', 2: 'red" onload="alert(1)', x: '#00ff00', '-1': '#00ff00' },
    ink: [
      { c: '#00ff00"/><script>', w: 3, p: [[1, 1]] },
      { c: '#0000ff', w: 999, p: [[1, 1], ['a', 2], [NaN, 3], [5, 5]] },
      'nope'
    ],
    done: 'yes'
  };
  const r = C.clean(evil);
  assert.deepEqual(r.f, { 1: '#ff0000' });
  assert.equal(r.ink.length, 1);
  assert.equal(r.ink[0].w, C.WIDTHS.thin, 'unknown width falls back to thin');
  assert.deepEqual(r.ink[0].p, [[1, 1], [5, 5]]);
  assert.equal(r.done, undefined);
  assert.doesNotMatch(C.pageSvg(C.byId('a-cat'), evil), /script|onload|alert/);
  const big = { ink: Array.from({ length: 1000 }, () => ({ c: '#000000', w: 2.5, p: Array.from({ length: 1000 }, (_, i) => [i, i]) })) };
  const rb = C.clean(big);
  assert.equal(rb.ink.length, C.MAX_STROKES);
  assert.ok(rb.ink.every((s) => s.p.length <= 400));
  assert.deepEqual(C.clean(null), C.empty());
});

test('finishing a page earns a star the first time only, and only with some colour on it', () => {
  const page = 'a-penguin';
  const blank = C.finishPage({}, page, C.empty());
  assert.equal(blank.earned, 0);
  const done1 = C.finishPage({}, page, C.applyFill(C.empty(), 0, '#000000'));
  assert.equal(done1.earned, 1);
  assert.equal(done1.art[page].done, true);
  const done2 = C.finishPage(done1.art, page, C.applyFill(done1.art[page], 1, '#ffffff'));
  assert.equal(done2.earned, 0, 'recolouring a finished page earns nothing more');
  assert.equal(C.finishPage({}, 'no-such-page', C.applyFill(C.empty(), 0, '#000000')).earned, 0);
});

test('pages go from simple to detailed: parts never decrease, first page simple, last page detailed', () => {
  const parts = C.PAGES.map((p) => p.parts);
  for (let i = 1; i < parts.length; i++) assert.ok(parts[i] >= parts[i - 1], `page ${i} has fewer parts than the one before`);
  const first20 = parts.slice(0, 20), last20 = parts.slice(-20);
  assert.ok(Math.max(...first20) <= 4, 'first book page: simple pictures');
  assert.ok(Math.min(...last20) >= 15, 'last book page: detailed pictures');
  for (const p of C.PAGES) assert.equal(p.parts, C.partCount(p), p.id);
});

test('detail stars per book page run from 1 to 5', () => {
  assert.equal(C.detailOfPage(0, 6), 1);
  assert.equal(C.detailOfPage(5, 6), 5);
  const all = Array.from({ length: 6 }, (_, i) => C.detailOfPage(i, 6));
  assert.deepEqual(all, [...all].sort((a, b) => a - b));
});

test('picture status: not started → in progress → done', () => {
  assert.equal(C.status(undefined), 'new');
  assert.equal(C.status(C.empty()), 'new');
  const r = C.applyFill(C.empty(), 0, '#ff0000');
  assert.equal(C.status(r), 'progress');
  assert.equal(C.status(C.finishPage({}, 'o-ball', r).art['o-ball']), 'done');
  assert.equal(C.status({ done: 'yes', f: { 0: 'javascript:' } }), 'new', 'junk counts as not started');
});

test('coloring pages have no pre-coloured patches (every filled area can be coloured)', () => {
  const ART = require('./art.js');
  const allowed = new Set(['#fff', '#2d2d3a', '#2b2b2b', 'none']);
  for (const p of C.PAGES) {
    const fills = [...ART.svg(p.spec).matchAll(/fill="([^"]+)"/g)].map((m) => m[1]).filter((f) => !allowed.has(f) && !f.startsWith('rgba'));
    assert.deepEqual(fills, [], `${p.id} has fixed colours ${fills.join(' ')}`);
  }
});

test('the bone is one colourable shape', () => {
  assert.equal(C.byId('o-bone').parts, 1);
});
