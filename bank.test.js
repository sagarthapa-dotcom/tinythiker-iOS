/**
 * Tests for the Picture Logic question bank (bank.js) and the art library (art.js).
 * Every one of the 1,866 questions (14 topics × 3 levels) is checked against its topic's rule, rendered,
 * and checked for well-formed SVG.
 * Run: node --test
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const ART = require('./art.js');
const B = require('./bank.js');

const Q = B.QUESTIONS;
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Minimal well-formedness check for generated SVG: every opening tag has a matching closing tag,
 * in order, and attribute quotes are balanced. (Node has no DOMParser; this catches our real risks.)
 */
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

// ---------------------------------------------------------------- whole-bank checks

test('bank has 3,000+ questions: 24 topics (14 picture logic + 10 brain teasers), every topic stocked at every level', () => {
  assert.ok(Q.length >= 3000, `only ${Q.length}`);
  assert.equal(B.TOPICS.length, 24);
  assert.equal(B.TOPICS.filter((t) => t.course === 'brain').length, 10);
  for (const T of B.TOPICS) for (const L of B.LEVELS) assert.ok(B.byTopic(T.id, L).length >= 35, `${T.id} L${L} too small`);
});

test('the original 560 easy questions are unchanged (saved progress keeps working)', () => {
  const legacy = Q.filter((q) => q.level === 1 && B.TOPICS.find((t) => t.id === q.topic).legacy).map(({ level, ...q }) => q);
  const hash = require('crypto').createHash('sha256').update(JSON.stringify(legacy)).digest('hex');
  assert.equal(legacy.length, 560);
  assert.equal(hash, '72a4ec145fae0f6dc56a9b225bd757fd6042a3cdd2ebae8ef11d87ce98e8c1e7');
});

test('ids are unique: original easy ones <topic>-NNN, all others <topic>-L<level>-NNN', () => {
  assert.equal(new Set(Q.map((q) => q.id)).size, Q.length);
  for (const q of Q) {
    const legacy = B.TOPICS.find((t) => t.id === q.topic).legacy && q.level === 1;
    assert.match(q.id, legacy ? new RegExp(`^${q.topic}-\\d{3}$`) : new RegExp(`^${q.topic}-L${q.level}-\\d{3}$`));
  }
});

test('no duplicate questions (wrong cards in another order count as the same question)', () => {
  const sig = (q) => JSON.stringify([q.prompt, q.scene, q.options[0], q.options.slice(1).map((o) => JSON.stringify(o)).sort()]);
  assert.equal(new Set(Q.map(sig)).size, Q.length);
});

test('bank is deterministic (same questions on every build)', () => {
  assert.ok(eq(B.build(), Q));
});

/**
 * Cards per question: 2 / 3 / 4 for Easy / Medium / Hard, with two deliberate exceptions:
 *  - Odd one out needs at least three pictures to have an "odd" one (3 / 4 / 4).
 *  - More or fewer gets harder by closer amounts rather than more cards (2 / 2 / 3).
 */
const cardsExpected = (q) => q.topic === 'oddone' ? (q.level === 1 ? 3 : 4) : q.topic === 'more' ? (q.level === 3 ? 3 : 2)
  : q.topic === 'otherway' ? (q.level === 1 ? 3 : 4) : q.level + 1;
/** "Facing the other way" deliberately shows identical cards (only the direction differs) on Easy/Medium. */
const sameCardsAllowed = (q) => q.topic === 'otherway';

test('every question has the right number of cards for its level, all different, answer 0', () => {
  for (const q of Q) {
    assert.equal(q.options.length, cardsExpected(q), q.id);
    assert.equal(q.answer, 0, q.id);
    if (!sameCardsAllowed(q)) assert.equal(new Set(q.options.map((o) => JSON.stringify(o))).size, q.options.length, `${q.id} repeated card`);
    assert.ok(q.prompt.length > 3 && q.speak.length > 3, q.id);
  }
});

test('every scene and option renders to well-formed SVG', () => {
  for (const q of Q) {
    for (const spec of [q.scene, ...q.options].filter(Boolean)) {
      const s = ART.svg(spec);
      assert.ok(wellFormed(s), `${q.id}: bad SVG for ${JSON.stringify(spec)}`);
    }
  }
});

test('all cards of a question have different descriptions (the exported list stays readable)', () => {
  for (const q of Q.filter((x) => !sameCardsAllowed(x))) {
    const d = q.options.map((o) => ART.describe(o));
    assert.equal(new Set(d).size, d.length, `${q.id}: ${d.join(' | ')}`);
  }
});

// ---------------------------------------------------------------- topic rules — Easy (level 1)

test('mama: babies match their mom; look-alikes never paired', () => {
  for (const q of B.byTopic('mama', 1)) {
    const [good, bad] = q.options;
    assert.equal(good.s, q.scene.s, q.id);
    assert.ok(!B.lookalike(good.s, bad.s), q.id);
    if (q.scene.baby) assert.ok(!good.baby && !bad.baby, `${q.id} should offer moms`);
    else assert.ok(good.baby && bad.baby, `${q.id} should offer babies`);
  }
});

test('food: right answer really eats it, wrong answer never does', () => {
  for (const q of B.byTopic('food', 1)) {
    const [good, bad] = q.options;
    if (q.scene.k === 'mama') {
      assert.ok(B.DIET[q.scene.s].includes(good.o), q.id);
      assert.ok(!B.DIET[q.scene.s].includes(bad.o), q.id);
    } else {
      const food = q.scene.item.o;
      assert.ok(B.DIET[good.s].includes(food), q.id);
      assert.ok(!B.DIET[bad.s].includes(food), q.id);
    }
  }
});

test('outline: the right card is exactly the drawn thing', () => {
  for (const q of B.byTopic('outline', 1)) {
    assert.ok(eq(q.options[0], q.scene.item), q.id);
    assert.ok(!eq(q.options[1], q.scene.item), q.id);
  }
});

test('bigsmall: same thing, bigger one is right for BIG and smaller for small', () => {
  for (const q of B.byTopic('bigsmall', 1)) {
    const [good, bad] = q.options;
    assert.ok(eq({ ...good, scale: 0 }, { ...bad, scale: 0 }), `${q.id} different things`);
    if (/BIG/.test(q.prompt)) assert.ok(good.scale > bad.scale, q.id);
    else assert.ok(good.scale < bad.scale, q.id);
  }
});

test('sameshape: right card has the friend\'s shape, wrong card does not', () => {
  for (const q of B.byTopic('sameshape', 1)) {
    assert.equal(ART.OBJECTS[q.options[0].o].shape, q.scene.shape, q.id);
    assert.notEqual(ART.OBJECTS[q.options[1].o].shape, q.scene.shape, q.id);
  }
});

test('feelings: right child shows the asked feeling, the other does not', () => {
  for (const q of B.byTopic('feelings', 1)) {
    const mood = q.prompt.match(/Who is (\w+)\?/)[1];
    assert.equal(q.options[0].mood, mood, q.id);
    assert.notEqual(q.options[1].mood, mood, q.id);
  }
});

test('where: answer is the animal in the asked position; the other one is also in the scene', () => {
  const key = { ON: 'on', UNDER: 'under', IN: 'inside', 'NEXT TO': 'beside' };
  const other = { on: 'under', under: 'on', inside: 'beside', beside: 'inside' };
  for (const q of B.byTopic('where', 1)) {
    const word = q.prompt.match(/is (ON|UNDER|IN|NEXT TO) the/)[1];
    assert.equal(q.options[0].s, q.scene[key[word]], q.id);
    assert.equal(q.options[1].s, q.scene[other[key[word]]], q.id);
  }
});

test('hiding: the hidden animal is right; the wrong one has different ears', () => {
  for (const q of B.byTopic('hiding', 1)) {
    assert.equal(q.options[0].s, q.scene.s, q.id);
    assert.notEqual(ART.SPECIES[q.options[0].s].ears, ART.SPECIES[q.options[1].s].ears, q.id);
    assert.ok(q.prompt.includes(q.scene.cover), q.id);
  }
});

test('same: right card identical to the model, wrong card differs only in colour', () => {
  for (const q of B.byTopic('same', 1)) {
    assert.ok(eq(q.options[0], q.scene.item), q.id);
    assert.equal(q.options[1].o, q.scene.item.o, q.id);
    assert.notEqual(q.options[1].color, q.scene.item.color, q.id);
  }
});

test('more: MORE picks the bigger amount, FEWER the smaller; amounts differ by 2+', () => {
  for (const q of B.byTopic('more', 1)) {
    const [a, b] = q.options;
    assert.equal(a.c, b.c, q.id);
    assert.ok(Math.abs(a.n - b.n) >= 2, q.id);
    if (/MORE/.test(q.prompt)) assert.ok(a.n > b.n, q.id); else assert.ok(a.n < b.n, q.id);
  }
});

test('howmany: right card has the asked number, wrong card a different one (1..4)', () => {
  const W = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4 };
  for (const q of B.byTopic('howmany', 1)) {
    const n = W[q.prompt.match(/(ONE|TWO|THREE|FOUR)/)[1]];
    assert.equal(q.options[0].n, n, q.id);
    assert.notEqual(q.options[1].n, n, q.id);
    assert.ok(q.options[1].n >= 1 && q.options[1].n <= 4, q.id);
  }
});

// ---------------------------------------------------------------- topic rules — Medium & Hard (levels 2–3)

const hard = (topic) => [...B.byTopic(topic, 2), ...B.byTopic(topic, 3)];

test('mama L2–3: right card matches the mom/baby; hard level brings in look-alikes when they exist', () => {
  for (const q of hard('mama')) {
    assert.equal(q.options[0].s, q.scene.s, q.id);
    assert.ok(q.options.slice(1).every((o) => o.s !== q.scene.s), q.id);
    assert.ok(q.options.every((o) => !!o.baby === !q.scene.baby), q.id);
    const hasLooks = B.LOOKALIKE.some((g) => g.includes(q.scene.s));
    if (q.level === 3 && hasLooks) assert.ok(q.options.slice(1).some((o) => B.lookalike(o.s, q.scene.s)), q.id);
  }
});

test('food L2–3: right answer eats it, wrong ones never do; "both eat" is shared by both and only that', () => {
  for (const q of hard('food')) {
    const [good, ...bad] = q.options;
    if (q.scene.k === 'pair') {
      const { a, b } = q.scene;
      assert.ok(B.DIET[a].includes(good.o) && B.DIET[b].includes(good.o), q.id);
      for (const o of bad) assert.ok(!(B.DIET[a].includes(o.o) && B.DIET[b].includes(o.o)), q.id);
    } else if (q.scene.k === 'mama') {
      assert.ok(B.DIET[q.scene.s].includes(good.o), q.id);
      for (const o of bad) assert.ok(!B.DIET[q.scene.s].includes(o.o), q.id);
    } else {
      const f = q.scene.item.o;
      assert.ok(B.DIET[good.s].includes(f), q.id);
      for (const o of bad) assert.ok(!B.DIET[o.s].includes(f), q.id);
    }
  }
});

test('outline L2–3: right card is the drawn thing; wrong cards are the same kind (animal/object)', () => {
  for (const q of hard('outline')) {
    assert.ok(eq(q.options[0], q.scene.item), q.id);
    for (const o of q.options.slice(1)) { assert.ok(!eq(o, q.scene.item), q.id); assert.equal(o.t, q.scene.item.t, q.id); }
  }
});

test('bigsmall L2–3: same thing in 3–4 sizes; answer is the biggest or the smallest', () => {
  for (const q of hard('bigsmall')) {
    const sizes = q.options.map((o) => o.scale);
    assert.equal(new Set(sizes).size, sizes.length, q.id);
    for (const o of q.options) assert.ok(eq({ ...o, scale: 0 }, { ...q.options[0], scale: 0 }), q.id);
    assert.equal(q.options[0].scale, /BIGGEST/.test(q.prompt) ? Math.max(...sizes) : Math.min(...sizes), q.id);
  }
});

test('sameshape L2–3: exactly one card has the friend\'s shape', () => {
  for (const q of hard('sameshape')) {
    assert.deepEqual(q.options.map((o) => ART.OBJECTS[o.o].shape === q.scene.shape), [true, ...Array(q.options.length - 1).fill(false)], q.id);
  }
});

test('feelings L2–3: every face shows a different feeling; stories match the right face', () => {
  for (const q of hard('feelings')) {
    assert.equal(new Set(q.options.map((o) => o.mood)).size, q.options.length, q.id);
    const mood = q.level === 2 ? q.prompt.match(/Who is (\w+)\?/)[1] : q.rule;
    assert.equal(q.options[0].mood, mood, q.id);
    if (q.level === 3) assert.ok(B.STORIES[mood].some((st) => q.prompt.startsWith(st.split('{n}')[0])), q.id);
  }
});

test('where L2–3: answer is in the asked place; other scene animals are wrong cards; an extra animal joins', () => {
  for (const q of hard('where')) {
    const sc = q.scene, word = q.prompt.match(/is (ON|UNDER|IN|NEXT TO) the/)[1];
    const role = sc.k === 'box' ? { IN: 'inside', 'NEXT TO': 'beside' }[word] : { ON: 'on', UNDER: 'under', 'NEXT TO': 'beside' }[word];
    assert.equal(q.options[0].s, sc[role], q.id);
    const inScene = ['on', 'under', 'inside', 'beside'].map((r) => sc[r]).filter(Boolean);
    assert.equal(inScene.length, q.level === 3 ? 3 : 2, q.id);
    const extra = q.options.filter((o) => !inScene.includes(o.s));
    assert.equal(extra.length, 1, `${q.id} needs exactly one animal that is not in the picture`);
  }
});

test('hiding L2–3: hidden animal is right; no wrong animal looks the same from the top; hard shows only ears', () => {
  for (const q of hard('hiding')) {
    const S = ART.SPECIES[q.scene.s];
    assert.equal(q.options[0].s, q.scene.s, q.id);
    for (const o of q.options.slice(1)) {
      const D = ART.SPECIES[o.s];
      assert.ok(!(D.ears === S.ears && D.fur === S.fur), q.id);
    }
    assert.equal(q.scene.peek === 'ears', q.level === 3, q.id);
  }
});

test('same L2–3: right card identical to the model; hard wrong cards are recoloured, mirrored and smaller', () => {
  for (const q of hard('same')) {
    assert.ok(eq(q.options[0], q.scene.item), q.id);
    for (const o of q.options.slice(1)) assert.ok(!eq(o, q.scene.item), q.id);
    if (q.level === 3) {
      assert.ok(q.options.some((o) => o.flip), q.id);
      assert.ok(q.options.some((o) => o.scale === 0.82), q.id);
      assert.ok(q.options.some((o) => o.color && o.color !== q.scene.item.color), q.id);
    }
  }
});

test('more L2: amounts one apart; L3: MOST / FEWEST of three with at least two neighbours', () => {
  for (const q of hard('more')) {
    const ns = q.options.map((o) => o.n);
    assert.equal(new Set(q.options.map((o) => o.c)).size, 1, q.id);
    if (q.level === 2) {
      assert.equal(Math.abs(ns[0] - ns[1]), 1, q.id);
      assert.ok(/MORE/.test(q.prompt) ? ns[0] > ns[1] : ns[0] < ns[1], q.id);
    } else {
      assert.equal(new Set(ns).size, 3, q.id);
      assert.equal(ns[0], /MOST/.test(q.prompt) ? Math.max(...ns) : Math.min(...ns), q.id);
      const sorted = [...ns].sort((a, b) => a - b);
      assert.ok(sorted[1] - sorted[0] === 1 || sorted[2] - sorted[1] === 1, q.id);
    }
  }
});

test('howmany L2 counts to 5, L3 to 6; all cards have different amounts', () => {
  const W = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5, SIX: 6 };
  for (const q of hard('howmany')) {
    const n = W[q.prompt.match(/(ONE|TWO|THREE|FOUR|FIVE|SIX)/)[1]];
    assert.equal(q.options[0].n, n, q.id);
    assert.equal(new Set(q.options.map((o) => o.n)).size, q.options.length, q.id);
    assert.ok(q.options.every((o) => o.n <= (q.level === 2 ? 5 : 6)), q.id);
  }
});

test('shadow: right card made the shadow; identical outlines (bear/panda) never appear together', () => {
  for (const q of B.byTopic('shadow')) {
    assert.ok(eq(q.options[0], q.scene.item), q.id);
    const ids = q.options.map((o) => o.s || o.o);
    for (const g of B.SIL_TWINS) assert.ok(ids.filter((x) => g.includes(x)).length <= 1, q.id);
    for (const o of q.options) if (o.t === 'obj') assert.ok(B.SHADOW_OBJECTS.includes(o.o), `${q.id}: ${o.o} has a plain outline`);
  }
});

test('oddone: the odd card breaks the rule that all the others follow', () => {
  const isAnimal = (o) => o.t === 'animal';
  const catOf = (o) => Object.keys(B.CATS).find((c) => B.CATS[c].includes(o.o));
  for (const q of B.byTopic('oddone')) {
    const [odd, ...rest] = q.options;
    const r = q.rule;
    if (r === 'animal') { assert.ok(isAnimal(odd) && rest.every((o) => !isAnimal(o)) && new Set(rest.map(catOf)).size === 1, q.id); }
    else if (r === 'not-an-animal') { assert.ok(!isAnimal(odd) && rest.every(isAnimal), q.id); }
    else if (r.startsWith('category:')) { const c = r.split(':')[1]; assert.ok(rest.every((o) => catOf(o) === c) && catOf(odd) !== c, q.id); }
    else if (r === 'birds') { assert.ok(rest.every((o) => B.BIRDS.includes(o.s)) && !B.BIRDS.includes(odd.s), q.id); }
    else if (r === 'babies') { assert.ok(rest.every((o) => o.baby) && !odd.baby, q.id); }
    else if (r.startsWith('shape:')) { const sh = r.split(':')[1]; assert.ok(rest.every((o) => ART.OBJECTS[o.o].shape === sh) && ART.OBJECTS[odd.o].shape !== sh, q.id); }
    else if (r.startsWith('colour:')) { const c = rest[0].color; assert.ok(rest.every((o) => o.color === c) && odd.color !== c && new Set(q.options.map((o) => o.o)).size === 4, q.id); }
    else assert.fail(`${q.id}: unknown rule ${r}`);
  }
});

test('next: the answer continues the repeating pattern, and the pattern pictures are offered as wrong cards', () => {
  for (const q of B.byTopic('next')) {
    const pat = q.rule, items = q.scene.items;
    assert.ok(B.PATTERNS[q.level].includes(pat), q.id);
    assert.equal(items.length, B.SHOWN[q.level], q.id);
    // Rebuild the letter→picture map from what is shown and check every shown picture fits the pattern.
    const map = {};
    items.forEach((it, i) => { const L = pat[i % pat.length]; if (map[L]) assert.ok(eq(map[L], it), q.id); else map[L] = it; });
    const want = map[pat[items.length % pat.length]];
    assert.ok(eq(q.options[0], want), q.id);
    const others = Object.values(map).filter((x) => !eq(x, want));
    for (const o of others) assert.ok(q.options.slice(1).some((w) => eq(w, o)), `${q.id}: tempting pattern picture missing`);
  }
});

// ---------------------------------------------------------------- Brain teasers

const strip = (o, ...keys) => { const c = { ...o }; for (const k of keys) delete c[k]; return c; };

test('piece: the right piece is from the same picture and the same place as the hole', () => {
  for (const q of B.byTopic('piece')) {
    const item = strip(q.scene.item, 'hole');
    assert.ok(eq(q.options[0], { ...item, piece: q.scene.item.hole }), q.id);
    for (const o of q.options.slice(1)) {
      assert.ok(o.piece, q.id);
      assert.ok(!(eq(strip(o, 'piece'), item) && eq(o.piece, q.scene.item.hole)), `${q.id} wrong piece fits`);
    }
  }
});

test('missingnum: the row keeps one step size, and the answer fills the gap', () => {
  for (const q of B.byTopic('missingnum')) {
    const seq = q.rule.split(',').map(Number), step = seq[1] - seq[0];
    assert.ok(seq.every((v, i) => i === 0 || v - seq[i - 1] === step), q.id);
    const gap = q.scene.items.indexOf(null);
    assert.equal(+q.options[0].v, seq[gap], q.id);
    assert.equal(new Set(q.options.map((o) => o.v)).size, q.options.length, q.id);
    assert.ok(seq.every((v) => v >= 0 && v <= 20), q.id);
    if (q.level === 1) assert.equal(gap, seq.length - 1, `${q.id}: Easy asks for the next number`);
  }
});

test('analogy: the answer has the same relation to C as B has to A; no wrong card has it', () => {
  for (const q of B.byTopic('analogy')) {
    const { a, b, c } = q.scene;
    const of = (x) => (q.rule === 'baby' ? { t: 'animal', s: x, baby: true } : { t: 'obj', o: B.DIET[x][0] });
    assert.ok(eq(b, of(a.s)), q.id);
    assert.ok(eq(q.options[0], of(c.s)), q.id);
    for (const o of q.options.slice(1)) assert.ok(!eq(o, of(c.s)), q.id);
  }
});

test('blocks: the answer is the number of cubes, and every cube stands on the ground or another cube', () => {
  for (const q of B.byTopic('blocks')) {
    const cells = q.scene.item.cells, key = (c) => c.join(',');
    assert.equal(+q.options[0].v, cells.length, q.id);
    assert.equal(new Set(cells.map(key)).size, cells.length, q.id);
    for (const [c, r] of cells) if (r > 0) assert.ok(cells.some((x) => key(x) === `${c},${r - 1}`), `${q.id} floating cube`);
    assert.ok(q.options.slice(1).every((o) => +o.v !== cells.length), q.id);
  }
});

test('half: only symmetric pictures; the right half of the same picture is the answer', () => {
  for (const q of B.byTopic('half')) {
    const id = q.scene.item.s || q.scene.item.o;
    assert.ok([...B.SYM_OBJECTS, ...B.SYM_ANIMALS].includes(id), `${q.id}: ${id} is not symmetric`);
    assert.ok(eq(q.options[0], { ...q.scene.item, half: 'right' }), q.id);
    for (const o of q.options.slice(1)) assert.ok(!eq(o, q.options[0]), q.id);
  }
});

test('sudoku: the grid is a Latin square and the answer completes it', () => {
  for (const q of B.byTopic('sudoku')) {
    const n = q.scene.n, grid = q.rule.split('').map(Number), blank = q.scene.cells.indexOf(null);
    assert.equal(n, q.level + 1, q.id);
    for (let i = 0; i < n; i++) {
      assert.equal(new Set(grid.slice(i * n, i * n + n)).size, n, `${q.id} row`);
      assert.equal(new Set(grid.filter((_, j) => j % n === i)).size, n, `${q.id} col`);
    }
    // Every shown cell matches the grid's symbol, and the answer is the blank cell's symbol.
    const symOf = {};
    q.scene.cells.forEach((cell, i) => { if (cell) { const k = JSON.stringify(cell); if (symOf[grid[i]]) assert.equal(symOf[grid[i]], k, q.id); symOf[grid[i]] = k; } });
    assert.equal(JSON.stringify(q.options[0]), symOf[grid[blank]] || JSON.stringify(q.options[0]), q.id);
    assert.ok(!Object.entries(symOf).some(([g, k]) => +g !== grid[blank] && k === JSON.stringify(q.options[0])), `${q.id} answer clashes`);
    assert.equal(q.options.length, n, q.id);
  }
});

test('otherway: exactly one card faces the other way', () => {
  for (const q of B.byTopic('otherway')) {
    const flips = q.options.map((o) => !!o.flip);
    assert.equal(flips.filter((f) => f === flips[0]).length, 1, q.id);
    if (q.level === 3) assert.equal(new Set(q.options.map((o) => o.color || 'base')).size, q.options.length, `${q.id}: colours must all differ`);
  }
});

test('sizesteps: sizes change by an even step and the answer continues it', () => {
  for (const q of B.byTopic('sizesteps')) {
    const shown = q.scene.items.map((o) => o.scale), step = Math.round((shown[1] - shown[0]) * 100);
    assert.ok(shown.every((v, i) => i === 0 || Math.round((v - shown[i - 1]) * 100) === step), q.id);
    assert.equal(Math.round(q.options[0].scale * 100), Math.round((shown[shown.length - 1]) * 100) + step, q.id);
    assert.equal(new Set(q.options.map((o) => o.scale)).size, q.options.length, q.id);
  }
});

test('samecount: the answer has the same amount, in a different kind of thing', () => {
  for (const q of B.byTopic('samecount')) {
    const g = q.scene.item;
    assert.equal(q.options[0].n, g.n, q.id);
    assert.ok(q.options.every((o) => o.c !== g.c), q.id);
    assert.ok(q.options.slice(1).every((o) => o.n !== g.n), q.id);
  }
});

test('belongs: the answer shares the group of the three shown; no wrong card does', () => {
  const isAnimal = (o) => o.t === 'animal';
  const catOf = (o) => Object.keys(B.CATS).find((c) => B.CATS[c].includes(o.o));
  const inGroup = {
    animal: isAnimal,
    birds: (o) => isAnimal(o) && B.BIRDS.includes(o.s),
    babies: (o) => isAnimal(o) && !!o.baby
  };
  for (const q of B.byTopic('belongs')) {
    const shown = q.scene.items, r = q.rule;
    let test;
    if (inGroup[r]) test = inGroup[r];
    else if (r.startsWith('category:')) {
      const c = r.split(':')[1];
      test = c === 'farm' ? (o) => isAnimal(o) && B.FARM.includes(o.s) : c === 'wild' ? (o) => isAnimal(o) && B.WILD.includes(o.s) : (o) => catOf(o) === c;
    } else if (r.startsWith('shape:')) test = (o) => o.t === 'obj' && ART.OBJECTS[o.o].shape === r.split(':')[1];
    else if (r.startsWith('colour:')) test = (o) => o.color === ART.PALETTE[r.split(':')[1]];
    else assert.fail(`${q.id}: unknown rule ${r}`);
    assert.ok(shown.every(test), `${q.id}: shown pictures don't share the rule`);
    assert.ok(test(q.options[0]), `${q.id}: answer doesn't belong`);
    assert.ok(q.options.slice(1).every((o) => !test(o)), `${q.id}: a wrong card also belongs`);
    assert.ok(!shown.some((x) => eq(x, q.options[0])), `${q.id}: answer is one of the shown pictures`);
  }
});

// ---------------------------------------------------------------- art library

test('art: every species draws in all modes; every object, group size, mood and shape draws', () => {
  for (const s of Object.keys(ART.SPECIES)) {
    for (const extra of [{}, { baby: true }, { outline: true }, { hide: 'bush' }, { hide: 'rock' }, { hide: 'box' }, { scale: 0.5 }]) {
      assert.ok(wellFormed(ART.svg({ t: 'animal', s, ...extra })), `${s} ${JSON.stringify(extra)}`);
    }
  }
  for (const o of Object.keys(ART.OBJECTS)) {
    assert.ok(wellFormed(ART.svg({ t: 'obj', o })), o);
    assert.ok(wellFormed(ART.svg({ t: 'obj', o, outline: true })), o + ' outline');
  }
  for (const c of Object.keys(ART.GROUPS)) for (let n = 1; n <= 6; n++) assert.ok(wellFormed(ART.svg({ t: 'group', c, n })), c + n);
  for (const mood of B.MOODS) assert.ok(wellFormed(ART.svg({ t: 'kid', mood, hair: 3, hc: 2, skin: 1 })), mood);
  for (const shape of ['round', 'triangle', 'square']) assert.ok(wellFormed(ART.svg({ t: 'buddy', shape })), shape);
  const sh = ART.svg({ t: 'scene', k: 'shadow', item: { t: 'animal', s: 'cat' } });
  assert.ok(wellFormed(sh) && sh.includes('<filter id="tt-sil"'), 'shadow scene carries its own filter');
  assert.ok(wellFormed(ART.svg({ t: 'obj', o: 'car', flip: true })), 'flip');
  assert.ok(wellFormed(ART.svg({ t: 'scene', k: 'seq', items: [{ t: 'obj', o: 'ball' }, { t: 'animal', s: 'cat' }] })), 'seq');
  assert.ok(wellFormed(ART.svg({ t: 'scene', k: 'table', on: 'cat', under: 'dog', beside: 'pig' })), 'three animals');
  assert.ok(wellFormed(ART.svg({ t: 'scene', k: 'hide', s: 'cat', cover: 'bush', peek: 'ears' })), 'ears only');
});

test('art: unknown names fail loudly instead of drawing nothing', () => {
  assert.throws(() => ART.svg({ t: 'animal', s: 'dragon' }));
  assert.throws(() => ART.svg({ t: 'obj', o: 'spaceship' }));
  assert.throws(() => ART.svg({ t: 'group', c: 'bowl', n: 9 }));
  assert.throws(() => ART.svg({ t: 'scene', k: 'moon' }));
  assert.throws(() => ART.svg({ t: 'nope' }));
});

test('art: describe() gives readable names', () => {
  assert.equal(ART.describe({ t: 'animal', s: 'cat', baby: true }), 'kitten');
  assert.equal(ART.describe({ t: 'obj', o: 'car', color: ART.PALETTE.red }), 'red car');
  assert.equal(ART.describe({ t: 'obj', o: 'ball', scale: 0.5 }), 'small ball');
  assert.equal(ART.describe({ t: 'group', c: 'bowl', n: 1 }), '1 fish in the bowl');
  assert.equal(ART.describe({ t: 'group', c: 'nest', n: 3 }), '3 eggs in the nest');
  assert.equal(ART.describe({ t: 'kid', mood: 'sad' }), 'sad child');
  assert.equal(ART.describe({ t: 'animal', s: 'elephant', outline: true }), 'drawing of an elephant');
});

test('spoken sentences use "an" before vowel sounds', () => {
  for (const q of Q) assert.ok(!/\ba [aeiou]/i.test(q.speak), `${q.id}: ${q.speak}`);
});
