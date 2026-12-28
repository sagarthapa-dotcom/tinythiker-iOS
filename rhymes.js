/**
 * Teeny-tiny Thinkers — Nursery rhymes: sixteen traditional rhymes (public domain), shown as Learn cards.
 *
 * Each rhyme is one card: its title in big letters, a picture, and the verse line by line. The narrator
 * reads the title and then every line; TTVoice.phrases() splits the text at the line ends, so each line
 * is spoken as its own phrase and the rhythm survives.
 *
 * Only the first verse of each rhyme is used, in its most common wording. The real recordings should
 * ideally be sung; until then the recorded narrator or the device voice reads them.
 *
 * A rhyme is { id, title, lines: [...], pic: artSpec, pic2?: artSpec }.
 *
 * UMD: Node (tests) and browser (inlined before learn.js, which turns them into a topic).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.TTRhymes = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const O = (o, extra) => ({ t: 'obj', o, ...extra });
  const A = (s, extra) => ({ t: 'animal', s, ...extra });
  const X = (o) => ({ t: 'xobj', o });

  /** The rhymes, in the order a small child usually meets them. */
  const RHYMES = [
    { id: 'twinkle', title: 'Twinkle, Twinkle, Little Star', pic: O('star'),
      lines: ['Twinkle, twinkle, little star,', 'How I wonder what you are!', 'Up above the world so high,', 'Like a diamond in the sky.'] },
    { id: 'humpty', title: 'Humpty Dumpty', pic: O('egg'),
      lines: ['Humpty Dumpty sat on a wall,', 'Humpty Dumpty had a great fall.', "All the king's horses and all the king's men", "Couldn't put Humpty together again."] },
    { id: 'baa', title: 'Baa, Baa, Black Sheep', pic: A('sheep'),
      lines: ['Baa, baa, black sheep,', 'Have you any wool?', 'Yes sir, yes sir,', 'Three bags full!', 'One for the master,', 'And one for the dame,', 'And one for the little boy', 'Who lives down the lane.'] },
    { id: 'hickory', title: 'Hickory Dickory Dock', pic: O('clock'), pic2: A('mouse'),
      lines: ['Hickory, dickory, dock,', 'The mouse ran up the clock.', 'The clock struck one,', 'The mouse ran down,', 'Hickory, dickory, dock.'] },
    { id: 'jackjill', title: 'Jack and Jill', pic: X('pail'),
      lines: ['Jack and Jill went up the hill', 'To fetch a pail of water.', 'Jack fell down and broke his crown,', 'And Jill came tumbling after.'] },
    { id: 'mary', title: 'Mary Had a Little Lamb', pic: A('sheep', { baby: true }),
      lines: ['Mary had a little lamb,', 'Its fleece was white as snow;', 'And everywhere that Mary went,', 'The lamb was sure to go.'] },
    { id: 'rowboat', title: 'Row, Row, Row Your Boat', pic: X('boat'),
      lines: ['Row, row, row your boat,', 'Gently down the stream.', 'Merrily, merrily, merrily, merrily,', 'Life is but a dream.'] },
    { id: 'diddle', title: 'Hey Diddle Diddle', pic: X('moon'), pic2: A('cow'),
      lines: ['Hey diddle diddle,', 'The cat and the fiddle,', 'The cow jumped over the moon;', 'The little dog laughed', 'To see such sport,', 'And the dish ran away with the spoon.'] },
    { id: 'muffet', title: 'Little Miss Muffet', pic: X('spider'),
      lines: ['Little Miss Muffet', 'Sat on a tuffet,', 'Eating her curds and whey;', 'Along came a spider,', 'Who sat down beside her', 'And frightened Miss Muffet away.'] },
    { id: 'itsy', title: 'Itsy Bitsy Spider', pic: X('spider'), pic2: X('raincloud'),
      lines: ['The itsy bitsy spider', 'Climbed up the water spout.', 'Down came the rain', 'And washed the spider out.', 'Out came the sun', 'And dried up all the rain,', 'And the itsy bitsy spider', 'Climbed up the spout again.'] },
    { id: 'rain', title: 'Rain, Rain, Go Away', pic: X('raincloud'), pic2: O('umbrella'),
      lines: ['Rain, rain, go away,', 'Come again another day.', 'Little children want to play,', 'Rain, rain, go away.'] },
    { id: 'buckle', title: 'One, Two, Buckle My Shoe', pic: X('shoe'),
      lines: ['One, two, buckle my shoe;', 'Three, four, knock at the door;', 'Five, six, pick up sticks;', 'Seven, eight, lay them straight;', 'Nine, ten, a big fat hen.'] },
    { id: 'buns', title: 'Hot Cross Buns', pic: X('bun'),
      lines: ['Hot cross buns!', 'Hot cross buns!', 'One a penny, two a penny,', 'Hot cross buns!'] },
    { id: 'patacake', title: 'Pat-a-Cake', pic: O('cupcake'),
      lines: ["Pat-a-cake, pat-a-cake, baker's man,", 'Bake me a cake as fast as you can;', 'Roll it, and pat it, and mark it with a B,', 'And put it in the oven for baby and me.'] },
    { id: 'nimble', title: 'Jack Be Nimble', pic: X('candle'),
      lines: ['Jack be nimble,', 'Jack be quick,', 'Jack jump over', 'The candlestick.'] },
    { id: 'bopeep', title: 'Little Bo-Peep', pic: A('sheep', { baby: true }), pic2: A('sheep'),
      lines: ['Little Bo-Peep has lost her sheep,', "And doesn't know where to find them;", "Leave them alone, and they'll come home,", 'Wagging their tails behind them.'] }
  ];

  /**
   * What the narrator reads for a rhyme: the title, then each line. A line that ends with a comma or a
   * semicolon gets a full stop instead, so the voice pauses at every line end like a sung verse.
   * @param {{title: string, lines: string[]}} rhyme
   * @returns {string}
   */
  function readAloud(rhyme) {
    const lines = rhyme.lines.map((l) => l.replace(/[,;:]$/, '.').replace(/([^.!?])$/, '$1.'));
    return `${rhyme.title}. ${lines.join(' ')}`;
  }

  /**
   * One Learn card for a rhyme. `lines` is shown under the picture; `say` is what the narrator reads.
   * @param {object} rhyme
   * @returns {{big: string, lines: string[], pic: object, pic2?: object, say: string, rhyme: string}}
   */
  function toCard(rhyme) {
    const card = { big: rhyme.title, lines: rhyme.lines.slice(), pic: rhyme.pic, say: readAloud(rhyme), rhyme: rhyme.id };
    if (rhyme.pic2) card.pic2 = rhyme.pic2;
    return card;
  }

  /** All the rhymes as Learn cards, in order. */
  const cards = () => RHYMES.map(toCard);

  /** Finds a rhyme by id, or undefined. */
  const byId = (id) => RHYMES.find((r) => r.id === id);

  return { RHYMES, readAloud, toCard, cards, byId };
});
