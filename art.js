/**
 * Tiny Thinkers — original SVG art library (no images, no network).
 *
 * Everything is drawn from simple shapes so one small library can illustrate hundreds of questions.
 * A drawing is described by a plain "spec" object (data), and rendered on demand:
 *
 *   { t: 'animal', s: 'cat', baby?: true, outline?: true, hide?: 'bush'|'rock'|'box', peek?: 'ears', color?: '#hex' }
 *   { t: 'blocks', cells: [[col,row], …] }   a tower of cubes (row 0 = on the ground)
 *   { t: 'num', v: '7', color?: '#hex' }   a number tile
 *   Any non-scene spec may also have: scale (smaller, around the feet), flip (mirror image), shadow (dark silhouette),
 *   half ('left'|'right': only that half, centred unless noshift), hole ({x,y,s}: a square cut out of the picture),
 *   piece ({x,y,s}: only that square of the picture, enlarged to fill the card).
 *   { t: 'obj',    o: 'car', color?: '#hex', scale?: number, outline?: true }
 *   { t: 'kid',    mood: 'happy'|'sad'|'surprised'|'angry'|'sleepy', hair: 0..3, hc: 0..3, skin: 0..3, shirt: '#hex' }
 *   { t: 'group',  c: 'bowl'|'nest'|'plate'|'basket'|'vase'|'tree'|'balloons', n: 1..6 }
 *   { t: 'buddy',  shape: 'round'|'triangle'|'square', color: '#hex' }
 *   { t: 'scene',  k: 'mama'|'outline'|'hide'|'shape'|'same'|'item'|'chair'|'table'|'box'|'pair'|'shadow'|'seq'|'half'|'analogy'|'grid', ... }
 *   (most scenes are 200×120; 'seq', 'analogy' and 'grid' size their own canvas)
 *
 * Patterns used:
 *  - Interpreter: `svg(spec)` dispatches on spec.t to the right drawer, so the question bank stays pure data.
 *  - Template-method style drawers: every animal goes through the same steps (tail → body → ears → head →
 *    face → cover) and species only supply the parts that differ, from the SPECIES table.
 *  - A drawing context (`mk`) decides colour vs. colouring-book outline, so every drawer gets an outline
 *    version for free (used by the "Match the drawing" questions).
 *
 * UMD: runs in Node (tests, question export) and in the browser (inlined into the page).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ART = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DARK = '#2d2d3a';
  /** Named colours used for objects; names are spoken in descriptions ("the red car"). */
  const PALETTE = {
    red: '#e8453c', blue: '#2f7de1', yellow: '#f6c52b', green: '#3bb273',
    purple: '#8e5bd6', orange: '#f38a24', pink: '#f27eb0', teal: '#22aeb0'
  };
  const COLOR_NAME = Object.fromEntries(Object.entries(PALETTE).map(([k, v]) => [v, k]));

  /** Turns any drawing into a flat dark silhouette while keeping its transparency (for "Whose shadow?"). */
  const SIL_FILTER = '<defs><filter id="tt-sil" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="0 0 0 0 .18 0 0 0 0 .17 0 0 0 0 .29 0 0 0 1 0"/></filter></defs>';

  /** Near-white fills get a soft edge so white animals (duck, sheep, hen) still show on white cards. */
  const LIGHT = new Set(['#fff', '#ffffff', '#f4f4f4', '#f7f2ea', '#fbf3e4', '#fff2f6', '#f2ead8']);

  /** Rounds a number to one decimal so the SVG text stays short. */
  const r1 = (n) => Math.round(n * 10) / 10;

  /**
   * Drawing context. In outline mode every filled shape becomes white with a dark stroke (colouring-book look);
   * small solid details (eyes, noses) stay dark so the drawing still reads as a face.
   * @param {boolean} outline colouring-book mode
   */
  function mk(outline) {
    return {
      outline,
      /** Attributes for a filled shape. */
      p: (c) => outline ? `fill="#fff" stroke="${DARK}" stroke-width="2.2" stroke-linejoin="round"`
        : LIGHT.has(c) ? `fill="${c}" stroke="#cfc7b8" stroke-width="1.6"` : `fill="${c}"`,
      /** Attributes for a stroked line. */
      ln: (c, w) => `fill="none" stroke="${outline ? DARK : c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`,
      /** Thick line (tails, stems): in outline mode a dark line with a white core, so it looks drawn, not inked. */
      thick: (d, c, w) => outline
        ? `<path d="${d}" fill="none" stroke="${DARK}" stroke-width="${w + 4}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="#fff" stroke-width="${w}" stroke-linecap="round"/>`
        : `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`,
      /** Soft ground shadow (omitted in outline mode). */
      shadow: (cx, cy, rx) => outline ? '' : `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="4" fill="rgba(0,0,0,.13)"/>`,
      /** White highlight that gives shapes a little volume (omitted in outline mode). */
      shine: (cx, cy, rx, ry, rot = -25) => outline ? '' : `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#fff" opacity=".38" transform="rotate(${rot} ${cx} ${cy})"/>`
    };
  }

  /** Eye with a small glint. */
  const eye = (x, y, r) => `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r}" fill="${DARK}"/><circle cx="${r1(x + r * 0.35)}" cy="${r1(y - r * 0.35)}" r="${r1(r * 0.35)}" fill="#fff"/>`;

  // ===========================================================================================
  // ANIMALS
  // ===========================================================================================

  /**
   * Species table. Each entry lists only what makes the species look like itself.
   *  ears:  pointy | round | big | long | floppy | tri | side | monkey | elephant | comb | tufts | sheep | none
   *  face:  cat | dog | rabbit | bear | pig | cow | mouse | fox | monkey | frog | beak | bill | penguin | owl | trunk | sheep | panda
   *  tail:  long | bushy | short | pom | curl | thin | tuft | curlLong | bird | none
   */
  const SPECIES = {
    cat: { name: 'cat', baby: 'kitten', fur: '#f29b38', belly: '#fde2b8', ears: 'pointy', face: 'cat', tail: 'long', stripes: '#c8691a' },
    dog: { name: 'dog', baby: 'puppy', fur: '#c48c5c', belly: '#f3e2cc', ears: 'floppy', earC: '#7a5030', face: 'dog', tail: 'short' },
    rabbit: { name: 'rabbit', baby: 'bunny', fur: '#d9d3cc', belly: '#fff', ears: 'long', face: 'rabbit', tail: 'pom' },
    bear: { name: 'bear', baby: 'bear cub', fur: '#8b5a3c', belly: '#d9b38c', ears: 'round', face: 'bear', tail: 'none' },
    pig: { name: 'pig', baby: 'piglet', fur: '#f7a8bd', belly: '#ffd0dc', ears: 'tri', face: 'pig', tail: 'curl' },
    cow: { name: 'cow', baby: 'calf', fur: '#f4f4f4', belly: '#fff', ears: 'side', face: 'cow', tail: 'long', spots: '#3a3a3a', horns: true },
    mouse: { name: 'mouse', baby: 'baby mouse', fur: '#a7a7b4', belly: '#e4e4ec', ears: 'big', face: 'mouse', tail: 'thin' },
    fox: { name: 'fox', baby: 'fox cub', fur: '#e8672f', belly: '#fff', ears: 'pointy', earTip: '#3a2a2a', face: 'fox', tail: 'bushy' },
    lion: { name: 'lion', baby: 'lion cub', fur: '#efb84a', belly: '#fbe3a8', ears: 'round', face: 'bear', tail: 'tuft', mane: '#b8662a' },
    monkey: { name: 'monkey', baby: 'baby monkey', fur: '#8b5a2b', belly: '#e9c49a', ears: 'monkey', face: 'monkey', tail: 'curlLong' },
    frog: { name: 'frog', baby: null, fur: '#5cb85c', belly: '#c6ec9b', ears: 'none', face: 'frog', tail: 'none', feet: '#4aa34a' },
    hen: { name: 'hen', baby: 'chick', fur: '#f7f2ea', babyFur: '#ffd84a', belly: '#fff', ears: 'comb', face: 'beak', tail: 'bird', bird: true },
    duck: { name: 'duck', baby: 'duckling', fur: '#ffffff', babyFur: '#ffe066', belly: '#fff', ears: 'none', face: 'bill', tail: 'bird', bird: true },
    penguin: { name: 'penguin', baby: 'penguin chick', fur: '#2f3446', babyFur: '#9aa1ad', belly: '#fff', ears: 'none', face: 'penguin', tail: 'none', bird: true },
    owl: { name: 'owl', baby: 'owlet', fur: '#9a6b44', babyFur: '#c9a57c', belly: '#ecd3b0', ears: 'tufts', face: 'owl', tail: 'none', bird: true },
    elephant: { name: 'elephant', baby: 'baby elephant', fur: '#a3abbd', belly: '#c3c9d6', ears: 'elephant', face: 'trunk', tail: 'thin' },
    sheep: { name: 'sheep', baby: 'lamb', fur: '#ffffff', belly: '#fff', ears: 'sheep', face: 'sheep', tail: 'none', wool: true },
    panda: { name: 'panda', baby: 'panda cub', fur: '#ffffff', belly: '#fff', ears: 'round', earC: '#2b2b2b', face: 'panda', tail: 'none', feet: '#2b2b2b', panda: true }
  };

  /** Tail, drawn behind the body. `bx` is the body's right edge, `by` its centre line. */
  function tail(S, d, bx, by, fur) {
    switch (S.tail) {
      case 'long': return d.thick(`M${bx - 4} ${by + 6} C${bx + 14} ${by + 4} ${bx + 8} ${by - 22} ${bx + 16} ${by - 28}`, S.spots ? DARK : fur, 6);
      case 'bushy': return `<ellipse cx="${bx + 8}" cy="${by - 6}" rx="8" ry="17" transform="rotate(32 ${bx + 8} ${by - 6})" ${d.p(fur)}/><ellipse cx="${bx + 15}" cy="${by - 18}" rx="4.5" ry="6" transform="rotate(32 ${bx + 15} ${by - 18})" ${d.p('#fff')}/>`;
      case 'short': return `<ellipse cx="${bx + 2}" cy="${by - 8}" rx="4" ry="8" transform="rotate(35 ${bx + 2} ${by - 8})" ${d.p(fur)}/>`;
      case 'pom': return `<circle cx="${bx + 1}" cy="${by + 6}" r="6.5" ${d.p('#fff')}/>`;
      case 'curl': return `<path d="M${bx - 2} ${by} c8 -2 10 -10 4 -10 c-4 0 -3 6 2 5" ${d.ln('#e87d9b', 2.6)}/>`;
      case 'thin': return `<path d="M${bx - 3} ${by + 8} C${bx + 12} ${by + 12} ${bx + 4} ${by - 14} ${bx + 16} ${by - 18}" ${d.ln(S.name === 'elephant' ? '#7d869a' : '#e39aab', 2.6)}/>`;
      case 'tuft': return `<path d="M${bx - 3} ${by + 6} C${bx + 12} ${by + 8} ${bx + 10} ${by - 14} ${bx + 14} ${by - 20}" ${d.ln(fur, 2.8)}/><circle cx="${bx + 14}" cy="${by - 22}" r="4.5" ${d.p(S.mane)}/>`;
      case 'curlLong': return d.thick(`M${bx - 3} ${by + 4} C${bx + 16} ${by + 6} ${bx + 14} ${by - 26} ${bx + 4} ${by - 22} C${bx - 2} ${by - 20} ${bx + 2} ${by - 13} ${bx + 6} ${by - 15}`, fur, 4);
      case 'bird': return `<path d="M${bx - 6} ${by - 4} L${bx + 10} ${by - 14} L${bx + 8} ${by + 2} Z" ${d.p(fur)}/>`;
      default: return '';
    }
  }

  /**
   * Ears and head-top features. `phase` is 'back' (drawn before the head) or 'front' (after it).
   */
  function ears(S, d, hx, hy, hr, phase) {
    const pink = '#f4a7b9';
    const inner = (s) => d.outline ? '' : s;
    if (phase === 'front') {
      if (S.ears === 'floppy') {
        return [-1, 1].map((k) => `<ellipse cx="${hx + k * (hr - 1)}" cy="${hy + 3}" rx="6.5" ry="12.5" transform="rotate(${k * 16} ${hx + k * (hr - 1)} ${hy + 3})" ${d.p(S.earC)}/>`).join('');
      }
      return '';
    }
    switch (S.ears) {
      case 'pointy': {
        let s = '';
        for (const k of [-1, 1]) {
          s += `<path d="M${hx + k * (hr - 2)} ${hy - 6} L${hx + k * (hr - 5)} ${hy - hr - 10} L${hx + k * 4} ${hy - hr + 2} Z" ${d.p(d.outline ? '#fff' : (S.fur))}/>`;
          s += inner(`<path d="M${hx + k * (hr - 6)} ${hy - 9} L${hx + k * (hr - 6.5)} ${hy - hr - 3} L${hx + k * 8} ${hy - hr + 4} Z" fill="${S.earTip ? '#fff' : pink}"/>`);
          if (S.earTip) s += inner(`<path d="M${hx + k * (hr - 4.6)} ${hy - hr - 5} L${hx + k * (hr - 5)} ${hy - hr - 10} L${hx + k * (hr - 8.5)} ${hy - hr - 4} Z" fill="${S.earTip}"/>`);
        }
        return s;
      }
      case 'round': return [-1, 1].map((k) => `<circle cx="${hx + k * (hr - 4)}" cy="${hy - hr + 4}" r="7.5" ${d.p(S.earC || S.fur)}/>` + inner(S.earC ? '' : `<circle cx="${hx + k * (hr - 4)}" cy="${hy - hr + 4}" r="4" fill="${S.belly}"/>`)).join('');
      case 'big': return [-1, 1].map((k) => `<circle cx="${hx + k * (hr - 3)}" cy="${hy - hr + 3}" r="11.5" ${d.p(S.fur)}/>` + inner(`<circle cx="${hx + k * (hr - 3)}" cy="${hy - hr + 3}" r="7.5" fill="${pink}"/>`)).join('');
      case 'long': return [-1, 1].map((k) => `<ellipse cx="${hx + k * 7}" cy="${hy - hr - 12}" rx="6.5" ry="17" transform="rotate(${k * 8} ${hx + k * 7} ${hy - hr - 12})" ${d.p(S.fur)}/>` + inner(`<ellipse cx="${hx + k * 7}" cy="${hy - hr - 11}" rx="3" ry="12" transform="rotate(${k * 8} ${hx + k * 7} ${hy - hr - 11})" fill="${pink}"/>`)).join('');
      case 'tri': return [-1, 1].map((k) => `<path d="M${hx + k * (hr - 6)} ${hy - hr + 8} L${hx + k * (hr - 4)} ${hy - hr - 7} L${hx + k * 5} ${hy - hr + 3} Z" ${d.p('#f08aa6')}/>`).join('');
      case 'side': {
        const horns = S.horns ? [-1, 1].map((k) => `<path d="M${hx + k * 9} ${hy - hr + 3} q${k * 3} -9 ${k * 9} -10 q${k * -3} 6 ${k * -3} 12 Z" ${d.p('#e9dcc2')}/>`).join('') : '';
        return horns + [-1, 1].map((k) => `<ellipse cx="${hx + k * (hr + 5)}" cy="${hy - 8}" rx="8.5" ry="4.2" transform="rotate(${k * -15} ${hx + k * (hr + 5)} ${hy - 8})" ${d.p(S.fur)}/>`).join('');
      }
      case 'monkey': return [-1, 1].map((k) => `<circle cx="${hx + k * (hr + 1)}" cy="${hy + 1}" r="7.5" ${d.p(S.fur)}/>` + inner(`<circle cx="${hx + k * (hr + 1)}" cy="${hy + 1}" r="4.2" fill="${S.belly}"/>`)).join('');
      case 'elephant': return [-1, 1].map((k) => `<ellipse cx="${hx + k * (hr + 3)}" cy="${hy + 3}" rx="12.5" ry="16.5" ${d.p(S.fur)}/>` + inner(`<ellipse cx="${hx + k * (hr + 4)}" cy="${hy + 3}" rx="8" ry="11.5" fill="#e9b8c6"/>`)).join('');
      case 'comb': return [-5, 0, 5].map((dx, i) => `<circle cx="${hx + dx}" cy="${hy - hr - (i === 1 ? 3 : 0)}" r="5.5" ${d.p('#e8453c')}/>`).join('');
      case 'tufts': return [-1, 1].map((k) => `<path d="M${hx + k * (hr - 2)} ${hy - hr + 9} L${hx + k * (hr - 1)} ${hy - hr - 7} L${hx + k * 7} ${hy - hr + 3} Z" ${d.p(S.fur)}/>`).join('');
      case 'sheep': return [-1, 1].map((k) => `<ellipse cx="${hx + k * (hr - 1)}" cy="${hy - 1}" rx="7.5" ry="3.6" transform="rotate(${k * 18} ${hx + k * (hr - 1)} ${hy - 1})" ${d.p('#5c4a4a')}/>`).join('');
      default: return '';
    }
  }

  /** Face details for each face type. Default eyes are drawn unless the face draws its own. */
  function face(S, d, hx, hy, hr, baby, fur) {
    const er = baby ? 4 : 3.3;
    const eyes = () => eye(hx - 7.5, hy, er) + eye(hx + 7.5, hy, er);
    const whiskers = (c) => [-1, 1].map((k) => `<path d="M${hx + k * 9} ${hy + 8} L${hx + k * 21} ${hy + 5} M${hx + k * 9} ${hy + 10} L${hx + k * 21} ${hy + 11}" ${d.ln(c, 1.3)}/>`).join('');
    const mouth = (y) => `<path d="M${hx - 4} ${y} q2 2.6 4 0 q2 2.6 4 0" ${d.ln(DARK, 1.6)}/>`;
    const nose = (y, rx = 4, ry = 3) => `<ellipse cx="${hx}" cy="${y}" rx="${rx}" ry="${ry}" fill="${DARK}"/>`;
    switch (S.face) {
      case 'cat': return eyes() + `<path d="M${hx - 3} ${hy + 6} h6 l-3 3 z" fill="${d.outline ? DARK : '#e96f8a'}"/>` + mouth(hy + 10) + whiskers('#6b4a2a') +
        [-6, 0, 6].map((dx) => `<path d="M${hx + dx} ${hy - hr + 3} l0 6" ${d.ln(S.stripes, 2.2)}/>`).join('');
      case 'dog': return `<ellipse cx="${hx}" cy="${hy + 9}" rx="10" ry="7.5" ${d.p(S.belly)}/>` + eyes() + nose(hy + 5.5) +
        `<path d="M${hx} ${hy + 8} v3 M${hx - 4} ${hy + 11.5} q4 3 8 0" ${d.ln(DARK, 1.5)}/>` + (d.outline ? '' : `<ellipse cx="${hx + 2}" cy="${hy + 14.5}" rx="2.6" ry="3" fill="#ef6f8c"/>`);
      case 'rabbit': return eyes() + `<circle cx="${hx}" cy="${hy + 6}" r="2.6" fill="${d.outline ? DARK : '#e96f8a'}"/>` + mouth(hy + 9) +
        `<rect x="${hx - 3}" y="${hy + 10.5}" width="6" height="5" rx="1" fill="#fff" stroke="${DARK}" stroke-width=".8"/>` + whiskers('#8a8079');
      case 'bear': return `<ellipse cx="${hx}" cy="${hy + 8}" rx="9" ry="7" ${d.p(S.belly)}/>` + eyes() + nose(hy + 5) + mouth(hy + 9.5);
      case 'pig': return eyes() + `<ellipse cx="${hx}" cy="${hy + 8}" rx="9" ry="6.5" ${d.p('#f07fa0')}/><ellipse cx="${hx - 3}" cy="${hy + 8}" rx="1.6" ry="2.4" fill="${DARK}"/><ellipse cx="${hx + 3}" cy="${hy + 8}" rx="1.6" ry="2.4" fill="${DARK}"/>`;
      case 'cow': return `<ellipse cx="${hx + 7}" cy="${hy - 9}" rx="6" ry="5" ${d.p(S.spots)}/>` + eyes() + `<ellipse cx="${hx}" cy="${hy + 10}" rx="13" ry="8" ${d.p('#f6b5c5')}/><ellipse cx="${hx - 4.5}" cy="${hy + 10}" rx="1.8" ry="2.6" fill="${DARK}"/><ellipse cx="${hx + 4.5}" cy="${hy + 10}" rx="1.8" ry="2.6" fill="${DARK}"/>`;
      case 'mouse': return eyes() + `<circle cx="${hx}" cy="${hy + 7}" r="3" fill="${d.outline ? DARK : '#e96f8a'}"/>` + mouth(hy + 10) + whiskers('#6e6e7a');
      case 'fox': return [-1, 1].map((k) => `<ellipse cx="${hx + k * 7.5}" cy="${hy + 9}" rx="9" ry="7" ${d.p('#fff')}/>`).join('') + eyes() + nose(hy + 6, 3.2, 2.6) + mouth(hy + 10);
      case 'monkey': return `<ellipse cx="${hx}" cy="${hy + 6}" rx="14" ry="11.5" ${d.p(S.belly)}/><circle cx="${hx - 6}" cy="${hy - 1}" r="7" ${d.p(S.belly)}/><circle cx="${hx + 6}" cy="${hy - 1}" r="7" ${d.p(S.belly)}/>` +
        eyes() + `<circle cx="${hx - 2}" cy="${hy + 6}" r="1.2" fill="${DARK}"/><circle cx="${hx + 2}" cy="${hy + 6}" r="1.2" fill="${DARK}"/><path d="M${hx - 6} ${hy + 10} q6 5 12 0" ${d.ln(DARK, 1.6)}/>`;
      case 'frog': return [-1, 1].map((k) => `<circle cx="${hx + k * 9}" cy="${hy - 14}" r="9" ${d.p(fur)}/><circle cx="${hx + k * 9}" cy="${hy - 14}" r="6" fill="#fff" stroke="${d.outline ? DARK : 'none'}" stroke-width="1"/>` + eye(hx + k * 9, hy - 13.5, baby ? 3.6 : 3.2)).join('') +
        `<path d="M${hx - 13} ${hy + 3} q13 12 26 0" ${d.ln(DARK, 2)}/>` + (d.outline ? '' : `<ellipse cx="${hx - 13}" cy="${hy + 1}" rx="3.5" ry="2" fill="#f4a7b9" opacity=".7"/><ellipse cx="${hx + 13}" cy="${hy + 1}" rx="3.5" ry="2" fill="#f4a7b9" opacity=".7"/>`);
      case 'beak': return eyes() + `<path d="M${hx - 4.5} ${hy + 4} L${hx + 4.5} ${hy + 4} L${hx} ${hy + 11} Z" ${d.p('#f59a23')}/>` + (S.ears === 'comb' && !baby ? `<ellipse cx="${hx}" cy="${hy + 14}" rx="3" ry="4" ${d.p('#e8453c')}/>` : '');
      case 'bill': return eyes() + `<ellipse cx="${hx}" cy="${hy + 8}" rx="9" ry="4.2" ${d.p('#f59a23')}/><path d="M${hx - 7} ${hy + 8} h14" ${d.ln('#d07a10', 1)}/>`;
      case 'penguin': return `<ellipse cx="${hx}" cy="${hy + 4}" rx="${hr * 0.72}" ry="${hr * 0.62}" ${d.p('#fff')}/>` + eyes() + `<path d="M${hx - 4} ${hy + 5} L${hx + 4} ${hy + 5} L${hx} ${hy + 10} Z" ${d.p('#f59a23')}/>`;
      case 'owl': return `<ellipse cx="${hx}" cy="${hy + 2}" rx="${hr * 0.86}" ry="${hr * 0.7}" ${d.p(S.belly)}/>` +
        [-1, 1].map((k) => `<circle cx="${hx + k * 8}" cy="${hy}" r="7.5" fill="#fff" stroke="${d.outline ? DARK : '#e0a33a'}" stroke-width="2"/>` + eye(hx + k * 8, hy, baby ? 4.4 : 3.8)).join('') +
        `<path d="M${hx - 3} ${hy + 6} L${hx + 3} ${hy + 6} L${hx} ${hy + 11} Z" ${d.p('#f59a23')}/>`;
      case 'trunk': return eyes() + `<path d="M${hx - 5} ${hy + 5} Q${hx - 7} ${hy + 22} ${hx + 1} ${hy + 27} Q${hx + 8} ${hy + 29} ${hx + 7} ${hy + 22} Q${hx + 2} ${hy + 20} ${hx + 4} ${hy + 5} Z" ${d.p(fur)}/>`;
      case 'sheep': return `<ellipse cx="${hx}" cy="${hy + 3}" rx="${hr * 0.66}" ry="${hr * 0.86}" ${d.p('#5c4a4a')}/>` +
        [-6, 0, 6].map((dx) => `<circle cx="${hx + dx}" cy="${hy - hr + 4}" r="7" ${d.p(fur)}/>`).join('') +
        [-1, 1].map((k) => `<circle cx="${hx + k * 5.5}" cy="${hy + 1}" r="3.4" fill="#fff"/><circle cx="${hx + k * 5.5}" cy="${hy + 1.4}" r="2" fill="${DARK}"/>`).join('') +
        `<path d="M${hx - 3} ${hy + 11} q3 2.4 6 0" fill="none" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/>`;
      case 'panda': return [-1, 1].map((k) => `<ellipse cx="${hx + k * 8}" cy="${hy + 1}" rx="6" ry="7.5" transform="rotate(${k * -25} ${hx + k * 8} ${hy + 1})" fill="#2b2b2b"/><circle cx="${hx + k * 8}" cy="${hy}" r="2.6" fill="#fff"/><circle cx="${hx + k * 8.4}" cy="${hy + 0.3}" r="1.5" fill="${DARK}"/>`).join('') + nose(hy + 8, 3.5, 2.6) + mouth(hy + 11.5);
      default: return eyes();
    }
  }

  /** Covers used by "Who's hiding?" — everything below the eyes disappears behind them. */
  function cover(kind, hy, peek) {
    const top = peek === 'ears' ? hy - 9 : hy + 5; // 'ears': eyes hidden too, only the head-top peeks out
    if (kind === 'rock') {
      return `<path d="M2 100 L2 ${top + 22} Q6 ${top + 2} 30 ${top} Q52 ${top - 4} 70 ${top + 2} Q96 ${top + 6} 98 ${top + 26} L98 100 Z" fill="#a39a8e"/><path d="M14 ${top + 14} Q30 ${top + 6} 46 ${top + 9}" fill="none" stroke="#fff" stroke-width="3" opacity=".35" stroke-linecap="round"/><path d="M60 ${top + 30} l10 -6 M30 ${top + 40} l8 4" stroke="#7e766c" stroke-width="2" stroke-linecap="round"/>`;
    }
    if (kind === 'box') {
      return `<rect x="4" y="${top}" width="92" height="${100 - top}" rx="4" fill="#d1a067"/><rect x="4" y="${top}" width="92" height="8" fill="#b9864f"/><rect x="44" y="${top}" width="12" height="${100 - top}" fill="#e9c78e" opacity=".8"/>`;
    }
    // bush (default)
    const c = [[10, 18, 15], [30, 10, 17], [52, 12, 18], [74, 10, 17], [92, 18, 14]]
      .map(([x, dy, r]) => `<circle cx="${x}" cy="${top + dy + 3}" r="${r}" fill="#3e9b4f"/>`).join('');
    return c + `<rect x="0" y="${top + 18}" width="100" height="${100 - top - 18}" fill="#3e9b4f"/>` +
      `<circle cx="28" cy="${top + 10}" r="4" fill="#6cc27b"/><circle cx="62" cy="${top + 12}" r="4" fill="#6cc27b"/><circle cx="46" cy="${top + 28}" r="3.5" fill="#6cc27b"/>`;
  }

  /**
   * Draws a sitting animal inside a 100×100 box, feet resting at about y=93.
   * Babies are drawn "chibi" (bigger head, smaller body) and a little smaller overall.
   * @param {object} spec { s, baby?, outline?, hide?, color? }
   */
  function animal(spec) {
    const S = SPECIES[spec.s];
    if (!S) throw new Error('Unknown species: ' + spec.s);
    const d = mk(!!spec.outline);
    const baby = !!spec.baby;
    const fur = spec.color || (baby && S.babyFur) || S.fur;
    const hr = baby ? 23 : 20, hx = 50, hy = baby ? 44 : 38;
    const by = baby ? 74 : 71, brx = baby ? 18 : 22, bry = baby ? 15 : 19;
    const footC = S.feet || (S.bird ? '#f59a23' : fur);
    let g = d.shadow(50, 93, brx + 8);
    g += tail(S, d, 50 + brx, by, fur);
    // Body (sheep get a woolly outline of little circles).
    if (S.wool) {
      for (let i = 0; i < 12; i++) {
        const a = (Math.PI * 2 * i) / 12;
        g += `<circle cx="${r1(50 + Math.cos(a) * brx)}" cy="${r1(by + Math.sin(a) * bry)}" r="8" ${d.p(fur)}/>`;
      }
    }
    g += `<ellipse cx="50" cy="${by}" rx="${brx}" ry="${bry}" ${d.p(fur)}/>`;
    if (S.spots && !d.outline) g += `<ellipse cx="41" cy="${by - 4}" rx="6" ry="5" fill="${S.spots}"/><ellipse cx="61" cy="${by + 5}" rx="5" ry="4" fill="${S.spots}"/>`;
    g += `<ellipse cx="50" cy="${by + 3}" rx="${r1(brx * (S.name === 'penguin' ? 0.78 : 0.6))}" ry="${r1(bry * 0.66)}" ${d.p(S.belly)}/>`;
    if (S.stripes && !d.outline) g += [-1, 1].map((k) => `<path d="M${50 + k * (brx - 3)} ${by - 6} q${k * -4} 4 0 8" ${d.ln(S.stripes, 2.2)}/>`).join('');
    // Wings / arms.
    if (S.bird) g += [-1, 1].map((k) => `<ellipse cx="${50 + k * (brx - 2)}" cy="${by - 1}" rx="6" ry="11" transform="rotate(${k * 18} ${50 + k * (brx - 2)} ${by - 1})" ${d.p(S.name === 'penguin' ? '#2f3446' : fur)}/>`).join('');
    if (S.panda) g += [-1, 1].map((k) => `<ellipse cx="${50 + k * (brx - 3)}" cy="${by - 2}" rx="6" ry="10" ${d.p('#2b2b2b')}/>`).join('');
    // Feet.
    g += [-1, 1].map((k) => `<ellipse cx="${r1(50 + k * brx * 0.5)}" cy="${by + bry - 2}" rx="7" ry="4" ${d.p(footC)}/>`).join('');
    // Mane sits behind the head (adult lions only).
    if (S.mane && !baby) {
      for (let i = 0; i < 12; i++) {
        const a = (Math.PI * 2 * i) / 12;
        g += `<circle cx="${r1(hx + Math.cos(a) * (hr + 3))}" cy="${r1(hy + Math.sin(a) * (hr + 3))}" r="8" ${d.p(S.mane)}/>`;
      }
    }
    g += ears(S, d, hx, hy, hr, 'back');
    g += `<circle cx="${hx}" cy="${hy}" r="${hr}" ${d.p(S.face === 'penguin' ? '#2f3446' : fur)}/>`;
    if (S.face === 'penguin' && baby) g = g.replace(`r="${hr}" fill="#2f3446"`, `r="${hr}" fill="${fur}"`);
    g += ears(S, d, hx, hy, hr, 'front');
    g += face(S, d, hx, hy, hr, baby, fur);
    if (!d.outline) g += `<ellipse cx="${hx - 9}" cy="${hy + 7}" rx="3.5" ry="2" fill="#f27e9a" opacity=".35"/><ellipse cx="${hx + 9}" cy="${hy + 7}" rx="3.5" ry="2" fill="#f27e9a" opacity=".35"/>`;
    if (spec.hide) g += cover(spec.hide, hy, spec.peek);
    return baby ? `<g transform="translate(50 93) scale(.88) translate(-50 -93)">${g}</g>` : g;
  }

  // ===========================================================================================
  // OBJECTS (100×100, centred, sitting on about y=92)
  // ===========================================================================================

  /** 5-pointed star polygon points. */
  function starPts(cx, cy, R, r) {
    return Array.from({ length: 10 }, (_, i) => {
      const rad = i % 2 ? r : R, a = (Math.PI / 5) * i - Math.PI / 2;
      return `${r1(cx + rad * Math.cos(a))},${r1(cy + rad * Math.sin(a))}`;
    }).join(' ');
  }

  /**
   * Object drawers. Each takes (d, colour) and returns SVG for a 100×100 box.
   * `shape` tags (round/triangle/square) power the "Same shape" questions.
   */
  const OBJECTS = {
    ball: { name: 'ball', shape: 'round', color: PALETTE.red, draw: (d, c) => d.shadow(50, 92, 26) + `<circle cx="50" cy="54" r="34" ${d.p(c)}/><path d="M18 46 Q50 66 82 46" ${d.ln('#fff', 6)}/>` + d.shine(36, 36, 9, 5) },
    orange: { name: 'orange', shape: 'round', draw: (d) => d.shadow(50, 92, 24) + `<circle cx="50" cy="56" r="32" ${d.p('#f7941d')}/><path d="M50 24 q8 -10 18 -6 q-8 10 -18 6z" ${d.p('#3bb273')}/>` + (d.outline ? '' : '<circle cx="40" cy="60" r="1.4" fill="#d67a10"/><circle cx="58" cy="50" r="1.4" fill="#d67a10"/><circle cx="56" cy="70" r="1.4" fill="#d67a10"/>') + d.shine(38, 42, 8, 5) },
    cookie: { name: 'cookie', shape: 'round', draw: (d) => d.shadow(50, 90, 26) + `<circle cx="50" cy="54" r="33" ${d.p('#d6a05e')}/>` + [[38, 42], [60, 44], [46, 62], [66, 64], [34, 64], [52, 32]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.6" ${d.p('#5a3418')}/>`).join('') },
    clock: { name: 'clock', shape: 'round', color: PALETTE.blue, draw: (d, c) => d.shadow(50, 92, 26) + `<circle cx="50" cy="54" r="35" ${d.p(c)}/><circle cx="50" cy="54" r="28" ${d.p('#fff')}/><path d="M50 54 V36 M50 54 H64" ${d.ln(DARK, 3.5)}/><circle cx="50" cy="54" r="3" fill="${DARK}"/>` + [0, 90, 180, 270].map((a) => `<circle cx="${r1(50 + 23 * Math.cos(a * Math.PI / 180))}" cy="${r1(54 + 23 * Math.sin(a * Math.PI / 180))}" r="2" fill="${DARK}"/>`).join('') },
    button: { name: 'button', shape: 'round', color: PALETTE.purple, draw: (d, c) => d.shadow(50, 90, 24) + `<circle cx="50" cy="54" r="33" ${d.p(c)}/><circle cx="50" cy="54" r="25" fill="none" stroke="${d.outline ? DARK : 'rgba(0,0,0,.18)'}" stroke-width="2.5"/>` + [[43, 47], [57, 47], [43, 61], [57, 61]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="4" fill="${DARK}"/>`).join('') + d.shine(36, 36, 8, 4) },
    balloon: { name: 'balloon', shape: 'round', color: PALETTE.green, draw: (d, c) => `<path d="M50 70 Q46 82 52 88 Q56 94 50 99" ${d.ln('#888', 1.6)}/><path d="M46 70 L54 70 L50 64 Z" ${d.p(c)}/><circle cx="50" cy="40" r="30" ${d.p(c)}/>` + d.shine(39, 28, 7, 10, 30) },
    watermelon: { name: 'watermelon slice', shape: 'triangle', draw: (d) => d.shadow(50, 94, 18) + `<path d="M10 22 L90 22 L50 92 Z" ${d.p('#3bb273')}/><path d="M17 28 L83 28 L50 86 Z" ${d.p('#ef4b55')}/>` + [[38, 40], [56, 38], [48, 54], [62, 50], [44, 68]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="2" ry="3" fill="${DARK}"/>`).join('') },
    pizza: { name: 'pizza slice', shape: 'triangle', draw: (d) => d.shadow(50, 94, 18) + `<path d="M12 26 L88 26 L50 92 Z" ${d.p('#f6c95b')}/><path d="M10 18 Q50 10 90 18 L90 28 Q50 20 10 28 Z" ${d.p('#c98a3a')}/>` + [[40, 40], [60, 42], [50, 60]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6" ${d.p('#d9443b')}/>`).join('') },
    partyhat: { name: 'party hat', shape: 'triangle', color: PALETTE.purple, draw: (d, c) => d.shadow(50, 92, 28) + `<path d="M50 14 L82 88 L18 88 Z" ${d.p(c)}/><path d="M36 50 L64 50 M28 70 L72 70" ${d.ln('#ffd23f', 5)}/><circle cx="50" cy="13" r="7" ${d.p('#ffd23f')}/>` },
    tent: { name: 'tent', shape: 'triangle', color: PALETTE.orange, draw: (d, c) => d.shadow(50, 92, 40) + `<path d="M50 12 L92 88 L8 88 Z" ${d.p(c)}/><path d="M50 40 L64 88 L36 88 Z" ${d.p('#7a3f12')}/>` },
    sandwich: { name: 'sandwich', shape: 'triangle', draw: (d) => d.shadow(50, 92, 36) + `<path d="M12 86 L88 86 L50 18 Z" ${d.p('#f3d39b')}/><path d="M22 74 L78 74" ${d.ln('#5cb85c', 6)}/><path d="M28 62 L72 62" ${d.ln('#e8453c', 5)}/><path d="M20 86 L80 86 L50 30 Z" fill="none" stroke="${d.outline ? DARK : '#c99a52'}" stroke-width="3"/>` },
    gift: { name: 'present', shape: 'square', color: PALETTE.red, draw: (d, c) => d.shadow(50, 92, 32) + `<rect x="18" y="30" width="64" height="60" rx="4" ${d.p(c)}/><rect x="44" y="30" width="12" height="60" ${d.p('#ffd23f')}/><rect x="18" y="52" width="64" height="10" ${d.p('#ffd23f')}/><ellipse cx="41" cy="24" rx="10" ry="6" ${d.p('#ffd23f')}/><ellipse cx="59" cy="24" rx="10" ry="6" ${d.p('#ffd23f')}/>` },
    window: { name: 'window', shape: 'square', draw: (d) => `<rect x="16" y="16" width="68" height="68" rx="4" ${d.p('#b5763d')}/><rect x="23" y="23" width="54" height="54" ${d.p('#aee0f7')}/><path d="M50 23 V77 M23 50 H77" ${d.ln('#b5763d', 5)}/>` + d.shine(34, 32, 6, 3) },
    block: { name: 'toy block', shape: 'square', color: PALETTE.blue, draw: (d, c) => d.shadow(50, 92, 32) + `<rect x="18" y="22" width="64" height="66" rx="6" ${d.p(c)}/><rect x="26" y="30" width="48" height="50" rx="4" fill="${d.outline ? '#fff' : 'rgba(255,255,255,.25)'}" stroke="${d.outline ? DARK : 'none'}"/><text x="50" y="66" text-anchor="middle" font-size="34" font-weight="800" font-family="system-ui,sans-serif" fill="${d.outline ? DARK : '#fff'}">A</text>` },
    cracker: { name: 'cracker', shape: 'square', draw: (d) => d.shadow(50, 90, 32) + `<rect x="18" y="20" width="64" height="66" rx="5" ${d.p('#e3b867')}/>` + [30, 50, 70].flatMap((x) => [34, 53, 72].map((y) => `<circle cx="${x}" cy="${y}" r="2.6" fill="${d.outline ? DARK : '#b98a3a'}"/>`)).join('') },
    frame: { name: 'picture', shape: 'square', draw: (d) => `<rect x="16" y="16" width="68" height="68" rx="3" ${d.p('#8e5bd6')}/><rect x="24" y="24" width="52" height="52" ${d.p('#cfeefc')}/><circle cx="60" cy="40" r="8" ${d.p('#ffd23f')}/><path d="M24 76 L42 52 L58 76 Z" ${d.p('#3bb273')}/>` },
    apple: { name: 'apple', color: '#e8453c', draw: (d, c) => d.shadow(50, 92, 26) + `<path d="M50 34 C34 22 14 34 18 60 C22 86 40 94 50 86 C60 94 78 86 82 60 C86 34 66 22 50 34Z" ${d.p(c)}/><path d="M50 34 L54 16" ${d.ln('#7a4a20', 4)}/><path d="M55 24 C66 12 80 18 78 22 C70 30 60 28 55 24Z" ${d.p('#3bb273')}/>` + d.shine(34, 50, 6, 11, 20) },
    banana: { name: 'banana', draw: (d) => d.shadow(50, 88, 30) + `<path d="M16 38 Q28 86 84 72 Q88 66 82 62 Q40 70 30 34 Q24 28 16 38Z" ${d.p('#f6d33c')}/><path d="M16 38 l-2 -6" ${d.ln('#7a5a20', 4)}/>` },
    carrot: { name: 'carrot', draw: (d) => `<path d="M34 34 Q50 24 66 34 L52 94 Q50 96 48 94 Z" ${d.p('#f38a24')}/><path d="M44 46 h8 M46 60 h7 M47 74 h5" ${d.ln('#c86a10', 2)}/><path d="M50 30 L42 8 M50 30 L50 6 M50 30 L58 8" ${d.ln('#3bb273', 5)}/>` },
    // Bone: a single outline — straight shaft with two round knobs at each end (arcs of four r=9 circles).
    bone: { name: 'bone', draw: (d) => d.shadow(50, 78, 32) + `<path d="M32.8 45 H67.2 A9 9 0 1 1 80.1 51 A9 9 0 1 1 67.2 57 H32.8 A9 9 0 1 1 19.9 51 A9 9 0 1 1 32.8 45 Z" ${d.p('#f2ead8')}/>` + d.shine(30, 44, 5, 2.5, 0) },
    cheese: { name: 'cheese', draw: (d) => d.shadow(50, 84, 36) + `<path d="M12 80 L88 80 L88 44 L12 62 Z" ${d.p('#f6c52b')}/><path d="M12 62 L88 44 L74 36 L12 54 Z" ${d.p('#ffdf6b')}/>` + [[30, 70, 5], [56, 62, 6], [76, 70, 4]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${d.outline ? '#fff' : '#d9a514'}" stroke="${d.outline ? DARK : 'none'}"/>`).join('') },
    honey: { name: 'honey', draw: (d) => d.shadow(50, 92, 28) + `<path d="M28 38 Q20 70 34 88 L66 88 Q80 70 72 38 Z" ${d.p('#d9822b')}/><rect x="24" y="28" width="52" height="12" rx="5" ${d.p('#f6c52b')}/><path d="M34 40 q0 12 4 12 q4 0 4 -12" ${d.p('#f6c52b')}/>` },
    fish: { name: 'fish', color: '#4da3e8', draw: (d, c) => `<path d="M70 52 L90 36 L90 68 Z" ${d.p(c)}/><ellipse cx="44" cy="52" rx="28" ry="18" ${d.p(c)}/><path d="M44 36 q8 8 0 32" ${d.ln('#fff', 2)}/>` + eye(28, 48, 3.4) },
    grass: { name: 'grass', draw: (d) => [[30, -10], [40, -4], [50, 0], [60, 4], [70, 10]].map(([x, a]) => `<path d="M${x} 92 Q${x + a / 2} 60 ${x + a} 24" ${d.ln('#3bb273', 7)}/>`).join('') + `<path d="M22 92 H78" ${d.ln('#2f8f4e', 6)}/>` },
    corn: { name: 'corn', draw: (d) => `<path d="M34 92 Q20 60 46 30 Q36 62 50 92 Z" ${d.p('#3bb273')}/><ellipse cx="50" cy="52" rx="14" ry="34" ${d.p('#f6c52b')}/>` + (d.outline ? '' : [30, 40, 50, 60, 70].flatMap((y) => [44, 50, 56].map((x) => `<circle cx="${x}" cy="${y}" r="2.6" fill="#e0a514"/>`)).join('')) + `<path d="M66 92 Q80 60 54 30 Q64 62 50 92 Z" ${d.p('#2f8f4e')}/>` },
    bamboo: { name: 'bamboo', draw: (d) => [[38, 10], [58, 20]].map(([x, y]) => `<rect x="${x - 6}" y="${y}" width="12" height="${90 - y}" rx="4" ${d.p('#6cbf4a')}/>` + [y + 22, y + 46].map((yy) => `<path d="M${x - 6} ${yy} h12" ${d.ln('#3f8f2a', 3)}/>`).join('')).join('') + `<path d="M44 32 Q62 22 74 28 Q60 36 44 32Z" ${d.p('#3bb273')}/>` },
    peanut: { name: 'peanuts', draw: (d) => d.shadow(50, 84, 30) + `<g transform="rotate(-25 50 54)"><path d="M22 54 C22 40 36 37 44 43 C48 46 52 46 56 43 C64 37 80 40 80 54 C80 68 64 71 56 65 C52 62 48 62 44 65 C36 71 22 68 22 54 Z" ${d.p('#d8ae74')}/><path d="M32 50 l3 3 M40 58 l3 3 M60 48 l3 3 M68 57 l3 3" ${d.ln('#b58a52', 1.6)}/></g>` },
    meat: { name: 'meat', draw: (d) => d.shadow(50, 88, 30) + `<path d="M60 60 L80 80" ${d.ln('#f2ead8', 9)}/><circle cx="82" cy="78" r="6" ${d.p('#f2ead8')}/><circle cx="78" cy="84" r="6" ${d.p('#f2ead8')}/><ellipse cx="42" cy="46" rx="26" ry="22" transform="rotate(35 42 46)" ${d.p('#b8552c')}/>` + d.shine(34, 36, 8, 5) },
    fly: { name: 'fly', draw: (d) => `<ellipse cx="38" cy="38" rx="14" ry="9" transform="rotate(-30 38 38)" fill="${d.outline ? '#fff' : '#cfeefc'}" stroke="${d.outline ? DARK : '#8cc8e8'}" stroke-width="2"/><ellipse cx="62" cy="38" rx="14" ry="9" transform="rotate(30 62 38)" fill="${d.outline ? '#fff' : '#cfeefc'}" stroke="${d.outline ? DARK : '#8cc8e8'}" stroke-width="2"/><ellipse cx="50" cy="58" rx="13" ry="17" ${d.p('#3a3a48')}/><circle cx="44" cy="44" r="5" ${d.p('#e8453c')}/><circle cx="56" cy="44" r="5" ${d.p('#e8453c')}/>` },
    car: { name: 'car', color: PALETTE.green, draw: (d, c) => d.shadow(50, 90, 40) + `<path d="M12 70 Q12 52 26 50 L34 34 Q37 29 43 29 L63 29 Q69 29 72 35 L80 50 Q90 52 90 66 L90 76 L12 76 Z" ${d.p(c)}/><path d="M38 35 L60 35 Q64 35 66 39 L71 49 L33 49 Z" ${d.p('#cfeefc')}/><path d="M50 35 V49" ${d.ln(c, 3)}/>` + [30, 72].map((x) => `<circle cx="${x}" cy="77" r="10" fill="${DARK}"/><circle cx="${x}" cy="77" r="4" ${d.p('#ccc')}/>`).join('') + d.shine(24, 58, 6, 3, 0) },
    star: { name: 'star', color: PALETTE.yellow, draw: (d, c) => d.shadow(50, 92, 26) + `<polygon points="${starPts(50, 54, 40, 18)}" stroke-linejoin="round" ${d.p(c)}/>` + d.shine(42, 40, 6, 4) },
    flower: { name: 'flower', color: PALETTE.pink, draw: (d, c) => `<path d="M50 54 V96" ${d.ln('#3bb273', 5)}/><path d="M50 80 q14 -12 22 -4 q-10 10 -22 4z" ${d.p('#3bb273')}/>` + Array.from({ length: 6 }, (_, i) => `<circle cx="${r1(50 + 15 * Math.cos(i * Math.PI / 3))}" cy="${r1(38 + 15 * Math.sin(i * Math.PI / 3))}" r="11" ${d.p(c)}/>`).join('') + `<circle cx="50" cy="38" r="9" ${d.p('#ffd23f')}/>` },
    icecream: { name: 'ice cream', color: PALETTE.pink, draw: (d, c) => `<path d="M33 50 L67 50 L50 96 Z" ${d.p('#e3b867')}/><path d="M38 60 L58 80 M62 60 L44 82" ${d.ln('#c99a52', 1.6)}/><circle cx="50" cy="40" r="20" ${d.p(c)}/><circle cx="50" cy="16" r="6" ${d.p('#e8453c')}/>` + d.shine(42, 32, 6, 4) },
    cupcake: { name: 'cupcake', color: PALETTE.blue, draw: (d, c) => d.shadow(50, 92, 22) + `<path d="M28 56 L72 56 L65 90 L35 90 Z" ${d.p(c)}/><path d="M38 58 L40 88 M50 58 V88 M62 58 L60 88" ${d.ln('rgba(255,255,255,.5)', 2)}/><path d="M24 58 Q22 40 38 38 Q40 22 56 26 Q72 26 70 40 Q80 44 76 58 Z" ${d.p('#fff2f6')}/><circle cx="52" cy="22" r="6" ${d.p('#e8453c')}/>` },
    umbrella: { name: 'umbrella', color: PALETTE.purple, draw: (d, c) => `<path d="M50 48 V84 q0 8 -8 8 q-6 0 -7 -6" ${d.ln('#6b4a2a', 4)}/><path d="M10 50 Q50 0 90 50 Q80 43 70 50 Q60 43 50 50 Q40 43 30 50 Q20 43 10 50Z" ${d.p(c)}/>` },
    kite: { name: 'kite', color: PALETTE.red, draw: (d, c) => `<path d="M50 74 Q40 84 50 90 Q60 96 50 100" ${d.ln('#888', 1.6)}/><path d="M50 8 L80 40 L50 74 L20 40 Z" ${d.p(c)}/><path d="M50 8 V74 M20 40 H80" ${d.ln('#fff', 2)}/>` },
    egg: { name: 'egg', draw: (d) => d.shadow(50, 92, 20) + `<ellipse cx="50" cy="56" rx="24" ry="32" ${d.outline ? d.p('#fff') : 'fill="#fbf3e4" stroke="#d9c9a8" stroke-width="2"'}/>` + d.shine(40, 40, 5, 9, 20) }
  };

  /**
   * Extra pictures used only by the Learn section (letters that need a word we didn't have).
   * Kept apart from OBJECTS so the question banks — which list every OBJECT — stay exactly the same.
   */
  const XOBJECTS = {
    igloo: { name: 'igloo', draw: (d) => d.shadow(50, 90, 40) + `<path d="M10 88 Q10 34 50 32 Q90 34 90 88 Z" ${d.p('#eaf6ff')}/><path d="M38 88 Q38 66 50 66 Q62 66 62 88 Z" ${d.p('#9cc6e6')}/><path d="M14 72 H86 M18 56 H82 M30 42 H70 M32 56 V72 M62 42 V56 M74 56 V72 M46 42 V56" ${d.ln('#9cc6e6', 2)}/>` },
    jam: { name: 'jam', draw: (d) => d.shadow(50, 92, 26) + `<rect x="24" y="34" width="52" height="56" rx="10" ${d.p('#d7263d')}/><rect x="22" y="22" width="56" height="14" rx="5" ${d.p('#f4f1e6')}/><rect x="32" y="50" width="36" height="24" rx="4" ${d.p('#fff')}/><circle cx="50" cy="62" r="6" ${d.p('#d7263d')}/>` + d.shine(32, 46, 3, 8, 0) },
    nest: { name: 'nest', draw: (d) => `<ellipse cx="38" cy="54" rx="9" ry="11" ${d.p('#cfe8ff')}/><ellipse cx="56" cy="52" rx="9" ry="11" ${d.p('#cfe8ff')}/><path d="M8 54 Q10 92 50 92 Q90 92 92 54 Q50 68 8 54 Z" ${d.p('#a8743f')}/><path d="M14 66 Q50 80 86 66 M18 78 Q50 90 82 78" ${d.ln('#7a4f27', 2.4)}/>` },
    octopus: { name: 'octopus', draw: (d) => [-24, -12, 0, 12, 24].map((x) => d.thick(`M${50 + x} 60 q${x / 3} 18 ${x / 2 + (x > 0 ? 6 : -6)} 28`, '#b5179e', 7)).join('') + `<ellipse cx="50" cy="42" rx="28" ry="26" ${d.p('#c77dff')}/>` + eye(41, 44, 4) + eye(59, 44, 4) + `<path d="M43 55 q7 6 14 0" ${d.ln(DARK, 2.2)}/>` + d.shine(38, 26, 8, 4) },
    quilt: { name: 'quilt', draw: (d) => d.shadow(50, 92, 38) + [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => `<rect x="${16 + c * 23}" y="${20 + r * 23}" width="23" height="23" ${d.p(['#ff8fa3', '#a2d2ff', '#fde68a', '#b5e48c'][(r + c) % 4])}/>`)).join('') + `<rect x="16" y="20" width="69" height="69" rx="4" fill="none" stroke="${DARK}" stroke-width="2.4" stroke-dasharray="${d.outline ? '0' : '4 3'}"/>` },
    sun: { name: 'sun', draw: (d) => Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5; return `<path d="M${r1(50 + 30 * Math.cos(a))} ${r1(50 + 30 * Math.sin(a))} L${r1(50 + 42 * Math.cos(a))} ${r1(50 + 42 * Math.sin(a))}" ${d.ln('#f48c06', 6)}/>`; }).join('') + `<circle cx="50" cy="50" r="24" ${d.p('#ffd60a')}/>` + eye(42, 47, 3.2) + eye(58, 47, 3.2) + `<path d="M42 57 q8 7 16 0" ${d.ln(DARK, 2.4)}/>` },
    van: { name: 'van', draw: (d) => d.shadow(50, 90, 42) + `<path d="M8 74 V40 Q8 30 18 30 H64 Q72 30 78 40 L90 54 V74 Z" ${d.p('#2a9d8f')}/><path d="M66 36 L80 54 H66 Z" ${d.p('#cfeefc')}/><rect x="16" y="38" width="20" height="14" rx="3" ${d.p('#cfeefc')}/><rect x="40" y="38" width="20" height="14" rx="3" ${d.p('#cfeefc')}/>` + [26, 72].map((x) => `<circle cx="${x}" cy="76" r="10" fill="${DARK}"/><circle cx="${x}" cy="76" r="4" ${d.p('#ccc')}/>`).join('') },
    yoyo: { name: 'yo-yo', draw: (d) => `<path d="M50 4 V30" ${d.ln('#6c757d', 2)}/><circle cx="50" cy="58" r="30" ${d.p('#f72585')}/><circle cx="50" cy="58" r="18" ${d.p('#ffd6e0')}/><circle cx="50" cy="58" r="5" ${d.p('#f72585')}/>` + d.shine(36, 42, 7, 4) },
    // Nursery-rhyme pictures (v1.2). Kept here, not in OBJECTS, so the generated puzzles don't start using them.
    spider: { name: 'spider', draw: (d) => [[-1, 30], [-1, 48], [-1, 64], [1, 30], [1, 48], [1, 64]].map(([s, y]) => `<path d="M${50 + s * 14} ${y + 8} Q${50 + s * 34} ${y - 10} ${50 + s * 42} ${y + 14}" ${d.ln(DARK, 4)}/>`).join('') + `<ellipse cx="50" cy="60" rx="20" ry="18" ${d.p('#7c5ce0')}/><circle cx="50" cy="38" r="13" ${d.p('#7c5ce0')}/>` + eye(45, 36, 3.2) + eye(55, 36, 3.2) },
    boat: { name: 'boat', draw: (d) => `<path d="M6 80 Q50 92 94 80" ${d.ln('#2f7de1', 5)}/><path d="M12 60 H88 L76 80 H24 Z" ${d.p('#e8453c')}/><path d="M48 12 V60" ${d.ln('#7a4a20', 4)}/><path d="M52 14 L80 54 H52 Z" ${d.p('#fff')}/>` },
    shoe: { name: 'shoe', draw: (d) => d.shadow(50, 88, 40) + `<path d="M12 76 C12 56 28 52 38 52 L50 34 L66 38 C70 54 80 60 90 66 V80 H12 Z" ${d.p('#f27eb0')}/><rect x="10" y="78" width="82" height="8" rx="4" ${d.p(DARK)}/><circle cx="56" cy="50" r="5" ${d.p('#f6c52b')}/>` },
    candle: { name: 'candlestick', draw: (d) => `<ellipse cx="50" cy="88" rx="28" ry="7" ${d.p('#f6c52b')}/><rect x="40" y="38" width="20" height="50" rx="4" ${d.p('#fbf3e4')}/><path d="M50 10 q12 14 0 26 q-12 -12 0 -26z" ${d.p('#f38a24')}/><path d="M50 20 q5 7 0 12 q-5 -5 0 -12z" ${d.p('#f6c52b')}/>` },
    pail: { name: 'pail', draw: (d) => d.shadow(50, 92, 30) + `<path d="M22 34 C22 4 78 4 78 34" ${d.ln(DARK, 3)}/><path d="M22 36 H78 L70 90 H30 Z" ${d.p('#2f7de1')}/><ellipse cx="50" cy="36" rx="28" ry="8" ${d.p('#9ed3f5')}/>` },
    bun: { name: 'hot cross bun', draw: (d) => d.shadow(50, 88, 36) + `<ellipse cx="50" cy="60" rx="38" ry="28" ${d.p('#d9934a')}/><path d="M30 58 H70 M50 40 V76" ${d.ln('#fff4d6', 7)}/>` + d.shine(36, 48, 6, 4) },
    moon: { name: 'moon', draw: (d) => `<path d="M62 10 A42 42 0 1 0 92 72 A34 34 0 1 1 62 10 Z" ${d.p('#ffe7a3')}/>` },
    raincloud: { name: 'rain cloud', draw: (d) => [[30, 70], [46, 78], [62, 70], [38, 86], [56, 88]].map(([x, y]) => `<path d="M${x} ${y} q-4 7 0 10 q4 -3 0 -10z" ${d.p('#2f7de1')}/>`).join('') + `<path d="M18 60 Q8 60 10 48 Q12 36 26 38 Q30 22 48 24 Q64 20 70 36 Q86 34 88 48 Q90 60 78 60 Z" ${d.p('#b8c1cc')}/>` },
    zebra: { name: 'zebra', draw: (d) => `<path d="M30 30 L24 12 L38 24 Z M70 30 L76 12 L62 24 Z" ${d.p('#fff')}/><path d="M36 22 Q50 8 64 22" ${d.ln(DARK, 7)}/><path d="M30 30 Q30 18 50 18 Q70 18 70 30 L66 76 Q64 92 50 92 Q36 92 34 76 Z" ${d.p('#fff')}/>` + [30, 40, 50].map((y) => `<path d="M${33 + (y - 30) / 10} ${y} q8 4 0 8 M${67 - (y - 30) / 10} ${y} q-8 4 0 8" ${d.ln(DARK, 3)}/>`).join('') + `<ellipse cx="50" cy="80" rx="15" ry="11" ${d.p('#adb5bd')}/>` + eye(42, 44, 3.2) + eye(58, 44, 3.2) + `<circle cx="45" cy="80" r="2" fill="${DARK}"/><circle cx="55" cy="80" r="2" fill="${DARK}"/>` }
  };

  /**
   * Draws an object. `scale` shrinks it around the bottom centre (for big/small questions).
   * @param {object} spec { o, color?, scale?, outline? }
   */
  function object(spec) {
    const O = OBJECTS[spec.o];
    if (!O) throw new Error('Unknown object: ' + spec.o);
    return O.draw(mk(!!spec.outline), spec.color || O.color);
  }

  // ===========================================================================================
  // KIDS (faces with feelings)
  // ===========================================================================================

  const SKIN = ['#f6d3b8', '#e8b48f', '#c58b62', '#8d5a3b'];
  const HAIR = ['#3b2a1f', '#121212', '#e9c46a', '#c4622d'];

  /**
   * A child's head and shoulders with one feeling.
   * @param {object} spec { mood, hair: style 0..3, hc: colour 0..3, skin: 0..3, shirt }
   */
  function kid(spec) {
    const skin = SKIN[spec.skin || 0], hair = HAIR[spec.hc || 0], st = spec.hair || 0;
    let g = `<path d="M16 100 Q18 80 50 80 Q82 80 84 100 Z" fill="${spec.shirt || PALETTE.blue}"/><rect x="44" y="70" width="12" height="12" fill="${skin}"/>`;
    if (st === 1) g += `<circle cx="20" cy="40" r="10" fill="${hair}"/><circle cx="80" cy="40" r="10" fill="${hair}"/>`;
    if (st === 3) g += `<rect x="20" y="22" width="60" height="58" rx="26" fill="${hair}"/>`;
    g += `<circle cx="24" cy="52" r="5.5" fill="${skin}"/><circle cx="76" cy="52" r="5.5" fill="${skin}"/><circle cx="50" cy="48" r="27" fill="${skin}"/>`;
    if (st === 2) g += Array.from({ length: 9 }, (_, i) => { const a = Math.PI + (i * Math.PI) / 8; return `<circle cx="${r1(50 + 26 * Math.cos(a))}" cy="${r1(44 + 24 * Math.sin(a))}" r="8.5" fill="${hair}"/>`; }).join('');
    else g += `<path d="M23 46 Q22 19 50 19 Q78 19 77 46 Q70 32 50 31 Q32 31 23 46 Z" fill="${hair}"/>`;
    // Feeling: brows, eyes and mouth change; cheeks stay.
    const m = spec.mood;
    const brow = {
      happy: 'M36 38 q5 -3 10 0 M54 38 q5 -3 10 0',
      sad: 'M36 40 L45 36 M55 36 L64 40',
      surprised: 'M36 34 q5 -5 10 0 M54 34 q5 -5 10 0',
      angry: 'M35 36 L45 41 M55 41 L65 36',
      sleepy: 'M36 40 h10 M54 40 h10'
    }[m];
    g += `<path d="${brow}" fill="none" stroke="${DARK}" stroke-width="2.4" stroke-linecap="round"/>`;
    if (m === 'sleepy') g += `<path d="M37 50 q4.5 4 9 0 M54 50 q4.5 4 9 0" fill="none" stroke="${DARK}" stroke-width="2.2" stroke-linecap="round"/><text x="74" y="26" font-size="14" font-weight="800" fill="#2f7de1" font-family="system-ui,sans-serif">z</text><text x="82" y="16" font-size="10" font-weight="800" fill="#2f7de1" font-family="system-ui,sans-serif">z</text>`;
    else g += eye(41, 49, m === 'surprised' ? 4.4 : 3.4) + eye(59, 49, m === 'surprised' ? 4.4 : 3.4);
    g += `<ellipse cx="34" cy="59" rx="4.5" ry="2.6" fill="#f27e9a" opacity="${m === 'angry' ? '.8' : '.45'}"/><ellipse cx="66" cy="59" rx="4.5" ry="2.6" fill="#f27e9a" opacity="${m === 'angry' ? '.8' : '.45'}"/>`;
    g += {
      happy: '<path d="M38 60 Q50 76 62 60 Z" fill="#8a2a34"/><path d="M42 61 h16" stroke="#fff" stroke-width="3"/>',
      sad: `<path d="M40 68 Q50 60 60 68" fill="none" stroke="${DARK}" stroke-width="2.6" stroke-linecap="round"/><path d="M40 54 q-3 6 0 8 q3 -2 0 -8z" fill="#5fb8f0"/>`,
      surprised: '<ellipse cx="50" cy="66" rx="5" ry="6.5" fill="#8a2a34"/>',
      angry: `<path d="M41 68 Q50 63 59 68" fill="none" stroke="${DARK}" stroke-width="2.8" stroke-linecap="round"/>`,
      sleepy: '<ellipse cx="50" cy="65" rx="3.5" ry="4" fill="#8a2a34"/>'
    }[m];
    return g;
  }

  // ===========================================================================================
  // GROUPS (containers holding 1..6 small items, for counting and more/fewer)
  // ===========================================================================================

  /** Item positions for n = 1..6, inside a 56×36 area whose top-left is (22, 32). */
  const POS = {
    1: [[50, 50]], 2: [[38, 50], [62, 50]], 3: [[32, 52], [50, 46], [68, 52]],
    4: [[36, 42], [64, 42], [36, 60], [64, 60]], 5: [[30, 42], [50, 38], [70, 42], [38, 60], [62, 60]],
    6: [[30, 40], [50, 38], [70, 40], [30, 60], [50, 62], [70, 60]]
  };
  const mini = {
    fish: (x, y) => `<path d="M${x + 6} ${y} l7 -5 v10 z" fill="#f38a24"/><ellipse cx="${x}" cy="${y}" rx="8" ry="5.5" fill="#f38a24"/><circle cx="${x - 4}" cy="${y - 1}" r="1.3" fill="${DARK}"/>`,
    egg: (x, y) => `<ellipse cx="${x}" cy="${y}" rx="7" ry="9" fill="#fff" stroke="#d9c9a8" stroke-width="1.2"/>`,
    cookie: (x, y) => `<circle cx="${x}" cy="${y}" r="8" fill="#d6a05e"/><circle cx="${x - 3}" cy="${y - 2}" r="1.5" fill="#5a3418"/><circle cx="${x + 3}" cy="${y + 2}" r="1.5" fill="#5a3418"/>`,
    apple: (x, y) => `<circle cx="${x}" cy="${y}" r="7.5" fill="#e8453c"/><path d="M${x} ${y - 7} l2 -4" stroke="#7a4a20" stroke-width="2" stroke-linecap="round"/><ellipse cx="${x - 3}" cy="${y - 2}" rx="1.6" ry="3" fill="#fff" opacity=".4"/>`,
    flower: (x, y, c) => Array.from({ length: 5 }, (_, i) => `<circle cx="${r1(x + 5 * Math.cos(i * 1.2566))}" cy="${r1(y + 5 * Math.sin(i * 1.2566))}" r="4.2" fill="${c}"/>`).join('') + `<circle cx="${x}" cy="${y}" r="3.2" fill="#ffd23f"/>`,
    balloon: (x, y, c) => `<ellipse cx="${x}" cy="${y}" rx="8" ry="10" fill="${c}"/><ellipse cx="${x - 3}" cy="${y - 4}" rx="2" ry="3" fill="#fff" opacity=".45"/>`
  };
  const MINI_COLORS = [PALETTE.red, PALETTE.blue, PALETTE.yellow, PALETTE.green, PALETTE.purple, PALETTE.orange];

  /** Container definitions: what item they hold, how they are drawn behind/in front of the items. */
  const GROUPS = {
    bowl: { item: 'fish', plural: 'fish', where: 'in the bowl', back: '<circle cx="50" cy="56" r="38" fill="#d4f0fb" stroke="#8fd0ec" stroke-width="3"/><path d="M18 40 Q50 34 82 40" fill="none" stroke="#8fd0ec" stroke-width="2"/><path d="M20 76 Q50 86 80 76 Q74 90 50 94 Q26 90 20 76Z" fill="#e9d29c"/>', front: '<ellipse cx="34" cy="40" rx="5" ry="10" fill="#fff" opacity=".5" transform="rotate(30 34 40)"/>', dy: 6 },
    nest: { item: 'egg', plural: 'eggs', where: 'in the nest', back: '', front: '<path d="M10 62 Q50 104 90 62 Q84 78 50 82 Q16 78 10 62Z" fill="#9a6b3c"/><path d="M14 66 Q50 90 86 66 M18 72 Q50 92 82 72" fill="none" stroke="#7a4f27" stroke-width="2"/>', dy: 6 },
    plate: { item: 'cookie', plural: 'cookies', where: 'on the plate', back: '<ellipse cx="50" cy="62" rx="44" ry="26" fill="#fff" stroke="#c9ced8" stroke-width="2.5"/><ellipse cx="50" cy="62" rx="32" ry="17" fill="none" stroke="#e1e5ec" stroke-width="2"/>', front: '', dy: 8 },
    basket: { item: 'apple', plural: 'apples', where: 'in the basket', back: '<path d="M20 58 Q50 10 80 58" fill="none" stroke="#a8743f" stroke-width="5"/>', front: '<path d="M12 56 L88 56 L78 92 L22 92 Z" fill="#c98a4b"/><path d="M16 66 H84 M19 78 H81" stroke="#a8743f" stroke-width="3"/>', dy: 4 },
    vase: { item: 'flower', plural: 'flowers', where: 'in the vase', back: '', front: '<path d="M36 62 L64 62 Q70 80 62 96 L38 96 Q30 80 36 62Z" fill="#2bb3b1"/><rect x="34" y="58" width="32" height="7" rx="3" fill="#1f8f8d"/>', stems: true, dy: -12 },
    tree: { item: 'apple', plural: 'apples', where: 'on the tree', back: '<rect x="44" y="64" width="12" height="32" rx="3" fill="#8b5a2b"/><circle cx="50" cy="48" r="34" fill="#3bb273"/><circle cx="34" cy="38" r="12" fill="#56c785"/>', front: '', dy: 0 },
    balloons: { item: 'balloon', plural: 'balloons', where: '', back: '', front: '', strings: true, dy: -8 }
  };

  /**
   * Draws a container with n items.
   * @param {object} spec { c: container id, n: 1..6 }
   */
  function group(spec) {
    const G = GROUPS[spec.c];
    if (!G) throw new Error('Unknown group: ' + spec.c);
    if (!(spec.n >= 1 && spec.n <= 6)) throw new Error('Group count out of range: ' + spec.n);
    const pts = POS[spec.n].map(([x, y]) => [x, y + G.dy]);
    let g = G.back;
    if (G.stems) g += pts.map(([x, y]) => `<path d="M${x} ${y} Q${r1((x + 50) / 2)} ${y + 20} 50 64" fill="none" stroke="#3bb273" stroke-width="2.5"/>`).join('');
    if (G.strings) g += pts.map(([x, y]) => `<path d="M${x} ${y + 10} L50 94" stroke="#888" stroke-width="1.3"/>`).join('');
    g += pts.map(([x, y], i) => mini[G.item](x, y, MINI_COLORS[i % MINI_COLORS.length])).join('');
    return g + G.front;
  }

  // ===========================================================================================
  // SHAPE BUDDY (a friendly shape character)
  // ===========================================================================================

  /** A shape with a face, waving arms and little legs. */
  function buddy(spec) {
    const c = spec.color || PALETTE.blue;
    const body = {
      round: `<circle cx="50" cy="44" r="27" fill="${c}"/>`,
      triangle: `<path d="M50 12 Q53 12 55 16 L80 66 Q82 71 76 71 L24 71 Q18 71 20 66 L45 16 Q47 12 50 12Z" fill="${c}"/>`,
      square: `<rect x="23" y="18" width="54" height="52" rx="8" fill="${c}"/>`
    }[spec.shape];
    const ey = spec.shape === 'triangle' ? 50 : 42;
    return `<ellipse cx="50" cy="93" rx="22" ry="4" fill="rgba(0,0,0,.13)"/>` +
      `<path d="M26 50 L10 36 M74 50 L90 36 M42 70 L39 88 M58 70 L61 88" fill="none" stroke="${DARK}" stroke-width="3" stroke-linecap="round"/>` +
      `<ellipse cx="37" cy="90" rx="6" ry="3" fill="${DARK}"/><ellipse cx="63" cy="90" rx="6" ry="3" fill="${DARK}"/>` +
      body + eye(43, ey, 3.4) + eye(57, ey, 3.4) + `<path d="M42 ${ey + 9} Q50 ${ey + 17} 58 ${ey + 9}" fill="none" stroke="${DARK}" stroke-width="2.6" stroke-linecap="round"/>` +
      `<ellipse cx="37" cy="${ey - 14}" rx="6" ry="3.5" fill="#fff" opacity=".35" transform="rotate(-25 37 ${ey - 14})"/>`;
  }

  // ===========================================================================================
  // SCENES (wide 200×120 pictures shown above/beside the answer cards)
  // ===========================================================================================

  /** The dashed "?" box used by sequences, analogies and grids (100×100 slot at x, y). */
  const qBox = (x, y) => `<rect x="${x + 8}" y="${y + 8}" width="84" height="84" rx="14" fill="none" stroke="#7a7f96" stroke-width="4" stroke-dasharray="10 8"/>` +
    `<text x="${x + 50}" y="${y + 70}" text-anchor="middle" font-size="54" font-weight="800" fill="#7a7f96" font-family="system-ui,sans-serif">?</text>`;

  /** Places a 100-box drawing so its feet (y≈93) sit at (cx, footY), scaled by s. */
  const place = (inner, cx, footY, s) => `<g transform="translate(${r1(cx - 50 * s)} ${r1(footY - 93 * s)}) scale(${s})">${inner}</g>`;
  const ground = '<ellipse cx="100" cy="114" rx="92" ry="8" fill="rgba(255,255,255,.35)"/>';

  /** Furniture drawers for position scenes. Return { back, front, topY } in the 200×120 scene. */
  const FURNITURE = {
    chair: { name: 'chair', draw: () => `<rect x="122" y="18" width="8" height="58" rx="3" fill="#2f7de1"/><rect x="66" y="66" width="66" height="9" rx="3" fill="#2f7de1"/><rect x="70" y="74" width="7" height="42" rx="2" fill="#2563b8"/><rect x="121" y="74" width="7" height="42" rx="2" fill="#2563b8"/>`, top: 67, underS: 0.42, topS: 0.5 },
    table: { name: 'table', draw: () => `<rect x="44" y="58" width="112" height="9" rx="3" fill="#b5763d"/><rect x="50" y="66" width="8" height="50" rx="2" fill="#8f5a2a"/><rect x="142" y="66" width="8" height="50" rx="2" fill="#8f5a2a"/>`, top: 59, underS: 0.47, topS: 0.52 }
  };

  /**
   * Draws a wide scene for a question.
   * @param {object} spec { k, ... } — see the file header
   */
  function scene(spec) {
    switch (spec.k) {
      case 'mama': return ground + place(animal({ s: spec.s, baby: !!spec.baby }), 100, 114, spec.baby ? 1.1 : 1.18);
      case 'outline': {
        const inner = render({ ...spec.item, outline: true });
        return `<g transform="rotate(-4 100 60)"><rect x="58" y="6" width="84" height="108" rx="3" fill="rgba(0,0,0,.12)" transform="translate(3 4)"/><rect x="58" y="6" width="84" height="108" rx="3" fill="#fff"/>${place(inner, 100, 108, 0.86)}</g>`;
      }
      case 'hide': return ground + place(animal({ s: spec.s, hide: spec.cover, peek: spec.peek }), 100, 116, 1.18);
      // Three drawings side by side (coloring-book pages such as "cat, kitten and fish").
      case 'trio': return place(render(spec.a), 36, 112, 0.7) + place(render(spec.b), 104, 112, 0.58) + place(render(spec.c), 166, 112, 0.5);
      // Two drawings side by side, no ground (coloring-book pages such as "cat and kitten").
      case 'duo': return place(render(spec.a), 58, 112, 0.98) + place(render(spec.b), 148, 112, spec.bs || 0.8);
      case 'pair': return ground + place(animal({ s: spec.a }), 58, 114, 0.95) + place(animal({ s: spec.b }), 142, 114, 0.95);
      case 'shadow': return `<rect x="54" y="4" width="92" height="112" rx="16" fill="#fff" opacity=".7"/>` + place(render({ ...spec.item, shadow: true }), 100, 108, 0.95);
      case 'seq': {
        // A row of full-size pictures (100 units each). A null item is the "?" gap; with no gap, "?" goes last.
        const slots = spec.items.includes(null) ? spec.items : [...spec.items, null];
        const k = slots.length;
        return `<rect x="0" y="0" width="${k * 100 + 20}" height="120" rx="22" fill="#fff" opacity=".75"/>` +
          slots.map((it, i) => it ? `<g transform="translate(${10 + i * 100} 10)">${render(it)}</g>` : qBox(10 + i * 100, 10)).join('');
      }
      case 'half': {
        // Left half of a picture and a dashed space where the other half goes.
        const inner = render({ ...spec.item, half: 'left', noshift: true }) + '<rect x="51" y="4" width="47" height="92" rx="6" fill="none" stroke="#7a7f96" stroke-width="2" stroke-dasharray="6 5"/><text x="74.5" y="62" text-anchor="middle" font-size="30" font-weight="800" fill="#7a7f96" font-family="system-ui,sans-serif">?</text>';
        return `<rect x="46" y="2" width="108" height="116" rx="16" fill="#fff" opacity=".8"/>` + place(inner, 100, 109, 1.0);
      }
      case 'analogy': {
        // a → b   |   c → ?
        const arrow = (x) => `<path d="M${x} 60 h34 m-10 -10 l10 10 l-10 10" fill="none" stroke="#7a7f96" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;
        return `<rect x="0" y="0" width="560" height="120" rx="22" fill="#fff" opacity=".75"/>` +
          `<g transform="translate(10 10)">${render(spec.a)}</g>${arrow(116)}<g transform="translate(160 10)">${render(spec.b)}</g>` +
          `<path d="M280 18 v84" stroke="#c9c3b8" stroke-width="3" stroke-dasharray="2 8" stroke-linecap="round"/>` +
          `<g transform="translate(300 10)">${render(spec.c)}</g>${arrow(406)}` + qBox(450, 10);
      }
      case 'grid': {
        // n×n picture sudoku; null cells are the gap to fill.
        const n = spec.n, size = n * 100 + 20;
        let g = `<rect x="0" y="0" width="${size}" height="${size}" rx="22" fill="#fff" opacity=".85"/>`;
        spec.cells.forEach((it, i) => {
          const x = 10 + (i % n) * 100, y = 10 + Math.floor(i / n) * 100;
          g += `<rect x="${x + 3}" y="${y + 3}" width="94" height="94" rx="12" fill="${it ? '#f6f1e7' : '#fff3b0'}" stroke="#d9cfbd" stroke-width="2"/>`;
          g += it ? `<g transform="translate(${x + 12} ${y + 12}) scale(.76)">${render(it)}</g>` : qBox(x, y);
        });
        return g;
      }
      case 'shape': return ground + place(buddy({ shape: spec.shape, color: spec.color }), 100, 116, 1.12);
      case 'item':
      case 'same': return `<rect x="54" y="4" width="92" height="112" rx="16" fill="#fff" opacity=".85"/>` + place(render(spec.item), 100, 108, 0.95);
      case 'chair':
      case 'table': {
        const F = FURNITURE[spec.k];
        const core = F.draw() + place(animal({ s: spec.under }), 100, 116, F.underS) + place(animal({ s: spec.on }), 100, F.top, F.topS);
        if (!spec.beside) return ground + core;
        // Harder level: a third animal stands next to the furniture, so the furniture shifts left.
        return ground + `<g transform="translate(-24 0)">${core}</g>` + place(animal({ s: spec.beside }), 172, 116, 0.44);
      }
      case 'box': {
        // Animal inside the box (only the head shows) and another standing next to it.
        return ground + place(animal({ s: spec.inside }), 86, 88, 0.56) +
          `<rect x="56" y="74" width="62" height="42" rx="3" fill="#d1a067"/><path d="M56 74 L44 64 L106 64 L118 74 Z" fill="#e2b77f"/><rect x="82" y="74" width="10" height="42" fill="#e9c78e" opacity=".8"/>` +
          place(animal({ s: spec.beside }), 158, 116, 0.5);
      }
      default: throw new Error('Unknown scene: ' + spec.k);
    }
  }

  // ===========================================================================================
  // PUBLIC API
  // ===========================================================================================

  /**
   * Clip paths used by halves and pieces. Ids encode the rectangle, so two pictures that use the same id
   * always mean the same rectangle (safe even when many SVGs share one page).
   */
  const CLIPS = new Map();
  function clipRect(x, y, w, h) {
    const id = `tt-c-${x}-${y}-${w}-${h}`.replace(/\./g, '_');
    if (!CLIPS.has(id)) CLIPS.set(id, `<clipPath id="${id}"><rect x="${x}" y="${y}" width="${w}" height="${h}"/></clipPath>`);
    return id;
  }

  /** Cube colours for block towers (each cube a different colour makes counting easier). */
  const CUBE = [['#e8453c', '#f47a72', '#b8342d'], ['#2f7de1', '#6aa3ec', '#245fae'], ['#f6c52b', '#f9d866', '#c99c16'], ['#3bb273', '#6fca9a', '#2c8758'], ['#8e5bd6', '#ae87e2', '#6d44a8'], ['#f38a24', '#f6a95f', '#c36c18']];

  /** A tower of cubes, centred in the 100 box. Cells are [column, row] with row 0 on the ground. */
  function blocks(spec) {
    const cells = spec.cells;
    if (!Array.isArray(cells) || !cells.length) throw new Error('blocks need cells');
    const cols = Math.max(...cells.map((c) => c[0])) + 1, rows = Math.max(...cells.map((c) => c[1])) + 1;
    const u = Math.min(78 / (cols + 0.3), 78 / (rows + 0.3)), d = u * 0.28;
    const ox = (100 - cols * u - d) / 2, ground = 92;
    const sorted = cells.slice().sort((a, b) => a[1] - b[1] || a[0] - b[0]);
    return `<ellipse cx="50" cy="${ground + 1}" rx="${r1(cols * u / 2 + 6)}" ry="3.5" fill="rgba(0,0,0,.13)"/>` + sorted.map(([c, r], i) => {
      const [front, top, side] = CUBE[(c + r * 2) % CUBE.length];
      const x = r1(ox + c * u), y = r1(ground - (r + 1) * u), w = r1(u - 1);
      return `<path d="M${x} ${y} l${r1(d)} ${r1(-d)} h${w} l${r1(-d)} ${r1(d)} z" fill="${top}"/>` +
        `<path d="M${r1(x + w)} ${y} l${r1(d)} ${r1(-d)} v${w} l${r1(-d)} ${r1(d)} z" fill="${side}"/>` +
        `<rect x="${x}" y="${y}" width="${w}" height="${w}" rx="2" fill="${front}"/>` +
        `<rect x="${r1(x + w * 0.15)}" y="${r1(y + w * 0.15)}" width="${r1(w * 0.25)}" height="${r1(w * 0.12)}" rx="1" fill="#fff" opacity=".35"/>`;
    }).join('');
  }

  /** A number on a coloured tile. */
  function numTile(spec) {
    const v = String(spec.v), c = spec.color || '#2f7de1', size = v.length > 1 ? 50 : 60;
    return `<rect x="10" y="14" width="80" height="80" rx="20" fill="rgba(0,0,0,.14)"/><rect x="10" y="10" width="80" height="80" rx="20" fill="${c}"/>` +
      `<text x="50" y="52" dy=".35em" text-anchor="middle" font-size="${size}" font-weight="800" fill="#fff" stroke="rgba(0,0,0,.18)" stroke-width="2" paint-order="stroke" font-family="'Baloo 2',system-ui,sans-serif">${v.replace(/[^0-9]/g, '')}</text>`;
  }

  /** Renders the inner SVG markup for any non-scene spec (100×100 coordinates); `scale` shrinks it around the feet. */
  function render(spec) {
    let g;
    switch (spec.t) {
      case 'animal': g = animal(spec); break;
      case 'obj': g = object(spec); break;
      case 'kid': g = kid(spec); break;
      case 'group': g = group(spec); break;
      case 'buddy': g = buddy(spec); break;
      case 'blocks': g = blocks(spec); break;
      case 'num': g = numTile(spec); break;
      case 'xobj': {
        const X = XOBJECTS[spec.o];
        if (!X) throw new Error('Unknown learning picture: ' + spec.o);
        g = X.draw(mk(!!spec.outline));
        break;
      }
      default: throw new Error('Unknown art type: ' + spec.t);
    }
    if (spec.hole) { // a square cut out of the picture, waiting for its piece
      const { x, y, s: sz } = spec.hole;
      g += `<rect x="${x}" y="${y}" width="${sz}" height="${sz}" rx="3" fill="#fff" stroke="#7a7f96" stroke-width="1.6" stroke-dasharray="4 3"/>`;
    }
    if (spec.flip) g = `<g transform="translate(100 0) scale(-1 1)">${g}</g>`;
    if (spec.piece) { // one square of the picture, enlarged to fill the card, with a thin frame
      const { x, y, s: sz } = spec.piece;
      g = `<g transform="translate(6 6) scale(${r1((88 / sz) * 1000) / 1000}) translate(${-x} ${-y})"><g clip-path="url(#${clipRect(x, y, sz, sz)})">${g}</g></g>` +
        `<rect x="6" y="6" width="88" height="88" rx="6" fill="none" stroke="#cfc7b8" stroke-width="1.5"/>`;
    }
    if (spec.half) { // only the left or right half; centred in the card unless the scene places it
      const left = spec.half === 'left';
      g = `<g clip-path="url(#${clipRect(left ? 0 : 50, 0, 50, 100)})">${g}</g>`;
      if (!spec.noshift) g = `<g transform="translate(${left ? 25 : -25} 0)">${g}</g>`;
    }
    if (spec.shadow) g = `<g filter="url(#tt-sil)">${g}</g>`;
    const s = spec.scale || 1;
    return s === 1 ? g : `<g transform="translate(50 94) scale(${s}) translate(-50 -94)">${g}</g>`;
  }

  /** Renders a complete <svg> element for a spec; scenes are 200×120, everything else 100×100. */
  function svg(spec, attrs = '') {
    const body = spec.t === 'scene' ? scene(spec) : render(spec);
    const clips = [...new Set(body.match(/tt-c-[\w-]+(?=\))/g) || [])].map((id) => CLIPS.get(id)).join('');
    const defs = (body.includes('url(#tt-sil)') ? SIL_FILTER : '') + (clips ? `<defs>${clips}</defs>` : '');
    // Scenes are 200×120, except rows of pictures (one 100-unit slot each), picture pairs and grids.
    let vb = '0 0 200 120';
    if (spec.t === 'scene' && spec.k === 'seq') vb = `0 0 ${(spec.items.includes(null) ? spec.items.length : spec.items.length + 1) * 100 + 20} 120`;
    if (spec.t === 'scene' && spec.k === 'analogy') vb = '0 0 560 120';
    if (spec.t === 'scene' && spec.k === 'grid') vb = `0 0 ${spec.n * 100 + 20} ${spec.n * 100 + 20}`;
    return spec.t === 'scene'
      ? `<svg viewBox="${vb}" ${attrs} aria-hidden="true">${defs}${body}</svg>`
      : `<svg viewBox="0 0 100 100" ${attrs} aria-hidden="true">${defs}${body}</svg>`;
  }

  /** 'a' or 'an' before a phrase. */
  const an = (w) => (/^[aeiou]/i.test(w) ? 'an ' : 'a ') + w;

  /** "big " / "small " for the two-size questions, "72% size " for the finer ones. */
  const sizeWord = (spec) => !spec.scale ? '' : spec.scale >= 1 ? 'big ' : spec.scale === 0.5 ? 'small ' : `${Math.round(spec.scale * 100)}% size `;
  /** Adds mirror / silhouette / recolour notes. */
  const extras = (spec, text) => {
    if (spec.half) text = `${spec.half} half of ${an(text)}`;
    if (spec.piece) text = `piece of ${an(text)} (${spec.piece.x},${spec.piece.y})`;
    if (spec.hole) text = `${text} with a missing piece`;
    if (spec.t === 'animal' && spec.color) text = `${spec.color === '#9a9aa8' ? 'grey' : spec.color === '#2f3446' ? 'black' : spec.color === '#c48c5c' ? 'brown' : spec.color === '#f29b38' ? 'orange' : 'recoloured'} ${text}`;
    if (spec.flip) text = 'mirrored ' + text;
    if (spec.shadow) text = 'shadow of ' + an(text);
    return text;
  };

  /** Plain-English description of a spec, used for the exported question list and accessibility labels. */
  function describe(spec) {
    switch (spec.t) {
      case 'animal': {
        const S = SPECIES[spec.s];
        const base = spec.baby ? S.baby : S.name;
        const what = sizeWord(spec) + base + (spec.hide ? ` hiding behind a ${spec.hide}` : '');
        return extras(spec, spec.outline ? 'drawing of ' + an(what) : what);
      }
      case 'obj': {
        const O = OBJECTS[spec.o];
        const cn = spec.color && COLOR_NAME[spec.color] ? COLOR_NAME[spec.color] + ' ' : '';
        const what = sizeWord(spec) + cn + O.name;
        return extras(spec, spec.outline ? 'drawing of ' + an(what) : what);
      }
      case 'kid': return extras(spec, `${spec.mood} child`);
      case 'group': { const G = GROUPS[spec.c]; return `${spec.n} ${spec.n === 1 ? G.item : G.plural}${G.where ? ' ' + G.where : ''}`; }
      case 'buddy': return `${spec.shape} shape friend`;
      case 'blocks': return `${spec.cells.length} block${spec.cells.length === 1 ? '' : 's'}`;
      case 'num': return `number ${spec.v}`;
      case 'xobj': return XOBJECTS[spec.o].name;
      case 'scene': return 'scene: ' + spec.k;
      default: return '?';
    }
  }

  return { XOBJECTS, PALETTE, COLOR_NAME, SPECIES, OBJECTS, GROUPS, FURNITURE, svg, render, describe, starPts };
});
