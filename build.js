/**
 * Build step: inlines art.js, bank.js, logic.js, coloring.js, sudoku.js, memory.js, rhymes.js, curriculum.js, reading.js, learn.js, spelling.js, wordsearch.js, maze.js, mysterybox.js
 * and the other game modules into index.template.html → dist/index.html,
 * so the published page is one self-contained file, and exports the question bank for review:
 *   dist/questions.json — full data;  dist/questions.csv — one row per question, plain English.
 * Run: node build.js
 */
const fs = require('fs');
const path = require('path');

const tpl = fs.readFileSync(path.join(__dirname, 'index.template.html'), 'utf8');
// Dependency order: art (drawings) → bank (questions use art) → logic (games use bank) → coloring (pages use art).
const logic = ['art.js', 'bank.js', 'logic.js', 'coloring.js', 'sudoku.js', 'memory.js', 'rhymes.js', 'curriculum.js', 'reading.js', 'learn.js', 'spelling.js', 'wordsearch.js', 'maze.js', 'mysterybox.js', 'sounds.js', 'voice.js', 'narrator.js', 'math.js', 'words.js'].map((f) => fs.readFileSync(path.join(__dirname, f), 'utf8')).join('\n');
if (!tpl.includes('/*__LOGIC__*/')) throw new Error('placeholder missing in template');

fs.mkdirSync(path.join(__dirname, 'dist'), { recursive: true });
// Function replacer so "$" sequences inside logic.js are not treated as replacement patterns.
// Recorded letter clips (audio/letters/a.mp3 … z.mp3), embedded so the page works offline and as one file.
const audioDir = path.join(__dirname, 'audio', 'letters');
const letterAudio = {};
if (fs.existsSync(audioDir)) {
  for (const f of fs.readdirSync(audioDir).filter((x) => /^[a-z]\.mp3$/.test(x)).sort()) {
    letterAudio[f[0].toUpperCase()] = 'data:audio/mpeg;base64,' + fs.readFileSync(path.join(audioDir, f)).toString('base64');
  }
}
// Baloo 2 font (OFL-1.1, fonts/), embedded so the page makes no outside requests (offline, and no
// third-party calls from a children's app).
const fontCss = [500, 700, 800].map((w) => {
  const f = path.join(__dirname, 'fonts', `baloo-2-latin-${w}-normal.woff2`);
  return `@font-face{font-family:'Baloo 2';font-style:normal;font-weight:${w};font-display:swap;src:url(data:font/woff2;base64,${fs.readFileSync(f).toString('base64')}) format('woff2')}`;
}).join('');
if (!tpl.includes('/*__FONTS__*/')) throw new Error('font placeholder missing in template');
const audioJs = `self.TTLetterAudio = ${JSON.stringify(letterAudio)};\n`;
fs.writeFileSync(path.join(__dirname, 'dist', 'index.html'), tpl.replace('/*__FONTS__*/', () => fontCss).replace('/*__LOGIC__*/', () => audioJs + logic));
console.log(`embedded ${Object.keys(letterAudio).length} recorded letter clips`);

// ---- Export the Picture Logic question bank in readable form.
const ART = require('./art.js');
const Bank = require('./bank.js');
const titles = Object.fromEntries(Bank.TOPICS.map((t) => [t.id, t.title]));
const sceneText = (sc) => {
  if (!sc) return '';
  switch (sc.k) {
    case 'mama': return Bank.an(sc.baby ? ART.SPECIES[sc.s].baby : ART.SPECIES[sc.s].name);
    case 'item': case 'same': return ART.describe(sc.item);
    case 'outline': return 'drawing of ' + Bank.an(ART.describe(sc.item));
    case 'hide': return `${ART.SPECIES[sc.s].name} hiding behind a ${sc.cover}${sc.peek ? ' (only ears showing)' : ''}`;
    case 'pair': return `${ART.SPECIES[sc.a].name} and ${ART.SPECIES[sc.b].name}`;
    case 'shadow': return 'shadow of ' + Bank.an(ART.describe(sc.item));
    case 'seq': return sc.items.map((it) => (it ? ART.describe(it) : '?')).join(', ') + (sc.items.includes(null) ? '' : ', ?');
    case 'half': return 'left half of ' + Bank.an(ART.describe(sc.item));
    case 'analogy': return `${ART.describe(sc.a)} → ${ART.describe(sc.b)}; ${ART.describe(sc.c)} → ?`;
    case 'grid': return `${sc.n}×${sc.n} grid: ` + sc.cells.map((it) => (it ? ART.describe(it).replace('number ', '') : '?')).join(' ');
    case 'shape': return `${sc.shape} shape friend`;
    case 'chair': case 'table': return `${sc.on} on the ${sc.k}, ${sc.under} under it${sc.beside ? `, ${sc.beside} next to it` : ''}`;
    case 'box': return `${sc.inside} in the box, ${sc.beside} next to it`;
    default: return sc.k;
  }
};
const csvCell = (v) => `"${String(v).replace(/"/g, '""')}"`;
const rows = [['id', 'topic', 'level', 'question', 'spoken', 'picture', 'correct answer', 'wrong answers', 'rule']]
  .concat(Bank.QUESTIONS.map((q) => [q.id, titles[q.topic], `${q.level} ${Bank.LEVEL_NAMES[q.level]}`, q.prompt, q.speak, sceneText(q.scene),
    ART.describe(q.options[q.answer]), q.options.filter((_, i) => i !== q.answer).map((o) => ART.describe(o)).join(' | '), q.rule || '']));
fs.writeFileSync(path.join(__dirname, 'dist', 'questions.csv'), rows.map((r) => r.map(csvCell).join(',')).join('\n') + '\n');
fs.writeFileSync(path.join(__dirname, 'dist', 'questions.json'), JSON.stringify(Bank.QUESTIONS, null, 1));
console.log(`built dist/index.html, dist/questions.csv and dist/questions.json (${Bank.QUESTIONS.length} questions)`);
