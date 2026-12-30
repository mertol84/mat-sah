const fs = require('node:fs'),
  assert = require('node:assert/strict');
const { Chess } = require('../vendor/chess.js');
let calm = false;
const Board = new Function(
  'matchMedia',
  'document',
  fs.readFileSync('src/board.js', 'utf8') + ';return Board',
)(() => ({ matches: calm }), { querySelector: () => ({ textContent: '' }) });
const FILES = 'abcdefgh';
const SQUARES = new Chess().SQUARES;
// The place of a square in the 360 x 360 drawing, worked out from its name.
const corner = (q, flip) => {
  const x = 45 * FILES.indexOf(q[0]),
    y = 45 * (8 - q[1]);
  return flip ? [315 - x, 315 - y] : [x, y];
};
const middle = (q, flip) => corner(q, flip).map((v) => v + 22.5);

// A board 720 pixels wide that starts at 100, 50 on the page: one drawing unit is two pixels.
function table(fen, { flip = false, bad = true } = {}) {
  const on = {},
    attributes = {},
    classes = [],
    moves = [],
    slides = [],
    G = fen ? new Chess(fen) : new Chess();
  const t = { G, moves, slides, attributes, classes, refused: 0, open: true, capture: true, canAnimate: true };
  let pieces = [];
  const el = {
    set innerHTML(html) {
      t.html = html;
      pieces = [...html.matchAll(/<use data-p="(..)" href="#(..)" x="([^"]+)" y="([^"]+)"/g)].map(
        ([, q, type, x, y]) => {
          const piece = { q, type, x: +x, y: +y, setAttribute: (k, v) => (piece[k] = v) };
          Object.defineProperty(piece, 'nextSibling', {
            get: () => pieces[pieces.indexOf(piece) + 1] ?? null,
          });
          if (t.canAnimate) piece.animate = ([from, to]) => slides.push([q, from.transform, to.transform]);
          return piece;
        },
      );
    },
    classList: { add: (c) => classes.push(c) },
    focus() {},
    insertAdjacentHTML() {
      this.nextElementSibling = { nextElementSibling: {} };
    },
    setAttribute: (k, v) => (attributes[k] = v),
    addEventListener: (name, f) => (on[name] = f),
    getBoundingClientRect: () => ({ left: 100, top: 50, width: 720, height: 720 }),
    querySelector: (s) => pieces.find((p) => s === `[data-p=${p.q}]`) ?? null,
    appendChild: (p) => pieces.push(...pieces.splice(pieces.indexOf(p), 1)),
    setPointerCapture(id) {
      if (!t.capture) throw Error('no such pointer');
      t.captured = id;
    },
  };
  const board = Board(el, {
    can: () => t.open,
    move(from, to, dragged) {
      const m = G.move({ from, to, promotion: 'q' });
      if (!m) return false;
      moves.push(from + to + (dragged ? ' dragged' : ''));
      board.set(G, [from, to], dragged ? null : [from, to]);
      return true;
    },
    ...(bad && { bad: () => t.refused++ }),
  });
  board.flip = flip;
  board.set(G);
  const pixel = (q) => middle(q, board.flip).map((v, i) => v * 2 + [100, 50][i]);
  const send = (type, [clientX, clientY], extra) =>
    on[type]({ button: 0, clientX, clientY, pointerId: 1, pointerType: 'mouse', ...extra });
  const place = (p) => (typeof p === 'string' ? pixel(p) : p);
  // What the picture shows, read back as square names. Every sign must sit in the middle of its square.
  const signs = (pattern, half = 0) => {
    const found = [...t.html.matchAll(pattern)].map((m) => String([+m[1] + half, +m[2] + half]));
    const names = SQUARES.filter((q) => found.includes(String(middle(q, board.flip))));
    assert.equal(names.length, found.length, 'a sign is not in the middle of a square');
    return names;
  };
  return Object.assign(t, {
    board,
    pixel,
    down: (p, extra) => send('pointerdown', place(p), extra),
    drag: (p, extra) => send('pointermove', place(p), extra),
    up: (p) => send('pointerup', place(p)),
    cancel: () => on.pointercancel(),
    tap(q) {
      t.down(q);
      t.up(q);
    },
    key(name) {
      let used = false;
      on.keydown({ key: name, preventDefault: () => (used = true) });
      return used;
    },
    pieces: () => pieces,
    piece: (q) => pieces.find((p) => p.q === q),
    dots: () => signs(/<circle cx="([^"]+)" cy="([^"]+)" r="7"/g),
    rings: () => signs(/<circle cx="([^"]+)" cy="([^"]+)" r="20"/g),
    alarm: () => signs(/<circle cx="([^"]+)" cy="([^"]+)" r="21"/g),
    cursor: () => signs(/<rect x="([^"]+)" y="([^"]+)" width="41"/g, 20.5),
    chosen: () => signs(/<rect x="([^"]+)" y="([^"]+)" width="45" height="45" fill="#\w+" opacity="0.95"/g, 22.5),
    last: () => signs(/<rect x="([^"]+)" y="([^"]+)" width="45" height="45" fill="#\w+" opacity="0.6"/g, 22.5),
  });
}
const same = (got, expected, note) =>
  assert.deepEqual([...got].sort(), expected.split(' ').filter(Boolean).sort(), note);

// The picture: 64 squares, a1 is dark, every piece on its square, names along two edges.
for (const flip of [false, true]) {
  const t = table('r3k2r/8/8/3Q4/8/5n2/8/R3K2R b KQkq - 0 1', { flip });
  assert.equal(t.attributes.viewBox, '0 0 360 360');
  const colors = [
    ...t.html.matchAll(/<rect x="(\d+)" y="(\d+)" width="45" height="45" fill="var\(--(..)\)"/g),
  ];
  assert.equal(colors.length, 64);
  for (const q of SQUARES) {
    const [x, y] = corner(q, flip),
      dark = (FILES.indexOf(q[0]) + +q[1]) % 2 === 1;
    assert.equal(colors.find((c) => +c[1] === x && +c[2] === y)[3], dark ? 'dk' : 'lt', q);
  }
  assert.equal(t.pieces().length, 8);
  for (const p of t.pieces()) {
    assert.deepEqual([p.x, p.y], corner(p.q, flip), p.q);
    const { color, type } = t.G.get(p.q);
    assert.equal(p.type, color + type);
  }
  assert(t.html.lastIndexOf('<rect') < t.html.indexOf('<use'), 'pieces are above the squares');
  const names = [...t.html.matchAll(/<text x="([^"]+)" y="([^"]+)"[^>]*>(.)</g)];
  assert.equal(names.length, 16);
  for (const [, x, y, name] of names) {
    if (/\d/.test(name)) {
      const top = corner('a' + name, flip)[1];
      assert(x > 0 && x < 10 && y > top && y < top + 20, name);
    } else {
      const left = corner(name + 1, flip)[0];
      assert(x > left + 35 && x < left + 45 && y > 350 && y < 360, name);
    }
  }
}

// Tap a piece, then a target. The dots show the legal squares, the rings show what can be taken.
for (const flip of [false, true]) {
  const t = table('4k3/8/8/3p4/4P3/8/8/R3K2R w KQ - 0 1', { flip });
  same(t.dots(), '');
  t.tap('e4');
  same(t.chosen(), 'e4');
  same(t.dots(), 'e5');
  same(t.rings(), 'd5');
  t.tap('e1');
  same(t.chosen(), 'e1', 'another own piece takes over the selection');
  same(t.dots(), 'd1 d2 e2 f2 f1 g1 c1');
  t.tap('e1');
  same(t.chosen(), '', 'the second tap puts the piece down');
  same(t.alarm(), '');
  t.tap('a1');
  t.tap('a8');
  assert.deepEqual(t.moves, ['a1a8']);
  same(t.last(), 'a1 a8', 'the last move stays visible');
  same(t.chosen(), '');
  same(t.alarm(), 'e8', 'the king in check has a red circle');
  assert.equal(t.refused, 0);
  // Slides from the old square: the shift is counted from the new one.
  const [from, to] = [corner('a1', flip), corner('a8', flip)];
  assert.deepEqual(t.slides, [
    ['a8', `translate(${from[0] - to[0]}px,${from[1] - to[1]}px)`, 'none'],
  ]);
  t.tap('e8');
  t.tap('d7');
  assert.equal(t.slides[1][1], flip ? 'translate(-45px,45px)' : 'translate(45px,-45px)');
}
{
  const t = table('4k3/8/8/8/8/8/8/4K2R w - - 0 1');
  t.tap('h1');
  t.tap('f3');
  assert.equal(t.refused, 1, 'an illegal target is reported');
  same(t.chosen(), '');
  same(t.dots(), '');
  assert.deepEqual(t.moves, []);
  t.tap('f3');
  t.tap('e8');
  assert.equal(t.refused, 1, 'an empty square or an enemy piece selects nothing');
  same(t.chosen(), '');
  // Off the board on each side: nothing is chosen and nothing is lost.
  t.tap('h1');
  for (const p of [
    [95, 400],
    [825, 400],
    [400, 45],
    [400, 775],
  ]) {
    t.down(p);
    t.up(p);
  }
  same(t.chosen(), 'h1');
  assert.equal(t.refused, 1);
  t.down('h2', { button: 2 });
  assert.deepEqual(t.moves, [], 'the right button does not move');
  t.tap('h8');
  assert.deepEqual(t.moves, ['h1h8']);
}
{
  const t = table('4k3/8/8/8/8/8/8/4K2R w - - 0 1', { bad: false });
  t.tap('h1');
  t.tap('f3');
  t.down('h1');
  t.drag('f3');
  t.up('f3');
  assert.deepEqual(t.moves, [], 'a board without a message still refuses');
}

// A locked board takes no piece, and a piece chosen before the lock does not move.
{
  const t = table();
  t.open = false;
  t.tap('e2');
  same(t.chosen(), '');
  t.open = true;
  t.tap('e2');
  t.open = false;
  t.tap('e4');
  assert.deepEqual(t.moves, []);
  assert.equal(t.refused, 0);
}

// A chosen piece keeps the pointer, so a drop outside the board is seen too.
{
  const t = table();
  t.down('e5', { pointerId: 7 });
  assert.equal(t.captured, undefined);
  t.down('e2', { pointerId: 7 });
  assert.equal(t.captured, 7);
}

// Drag: the piece follows the pointer above the others, then lands on the square under it.
for (const flip of [false, true]) {
  const t = table(undefined, { flip });
  t.capture = false;
  t.down('g1');
  same(t.chosen(), 'g1');
  same(t.dots(), 'f3 h3');
  t.drag([500, 300]);
  const piece = t.pieces().at(-1);
  assert.equal(piece.q, 'g1', 'the dragged piece is on top');
  assert.deepEqual([piece.x, piece.y], [200 - 22.5, 125 - 22.5], 'its middle is under the pointer');
  t.drag([500, 300], { pointerType: 'touch' });
  assert.equal(piece.x, 200 - 22.5);
  assert(piece.y < 125 - 30 && piece.y > 125 - 45, 'a finger does not cover the piece');
  t.drag('f3');
  t.up('f3');
  assert.deepEqual(t.moves, ['g1f3 dragged']);
  assert.deepEqual(t.slides, [], 'no slide after a drag');
  t.drag('a5');
  t.up('a5');
  assert.deepEqual(t.moves, ['g1f3 dragged'], 'the pointer is free again');
  assert.equal(t.refused, 0);
}
{
  const t = table(),
    [x, y] = t.pixel('g1'),
    home = corner('g1');
  // A finger that trembles still taps.
  t.down([x, y]);
  t.drag([x + 3, y - 3]);
  assert.equal(t.piece('g1').x, home[0]);
  t.up([x + 3, y - 3]);
  same(t.chosen(), 'g1');
  // Back to its own square, or off the board: the piece returns and stays chosen.
  for (const end of [
    [x + 4, y + 4],
    [x, 900],
  ]) {
    t.down([x, y]);
    t.drag([x, y - 100]);
    t.drag([x + 4, y + 4]);
    const piece = t.piece('g1');
    assert.deepEqual([piece.x, piece.y], [home[0] + 2, home[1] + 2]);
    t.up(end);
    assert.deepEqual([t.piece('g1').x, t.piece('g1').y], home);
    same(t.chosen(), 'g1');
  }
  assert.equal(t.refused, 0);
  t.down([x, y]);
  t.drag('g5');
  t.up('g5');
  assert.equal(t.refused, 1);
  same(t.chosen(), '');
  assert.equal(t.piece('g1').y, home[1], 'the piece returns');
  // The system takes the pointer away in the middle of a drag.
  t.down([x, y]);
  t.drag('f3');
  t.cancel();
  assert.equal(t.piece('g1').x, home[0]);
  t.up('f3');
  assert.deepEqual(t.moves, []);
  // A piece that disappears during the drag, because the game moved on.
  t.down([x, y]);
  t.board.set(new Chess('4k3/8/8/8/8/8/8/4K3 w - - 0 1'));
  t.drag('f3');
}

// The style sheet gives the board its size through the class.
assert(table().classes.includes('bd'));
assert.match(fs.readFileSync('styles.css', 'utf8'), /^\.bd\{[^}]*width:100%/m);

// Keyboard: arrows move the cursor on the screen, Enter and Space choose.
for (const flip of [false, true]) {
  const t = table(undefined, { flip });
  assert.equal(t.attributes.tabindex, '0', 'the board takes the focus');
  assert(t.attributes.role && t.attributes['aria-label'], 'the board has a name for a screen reader');
  same(t.cursor(), '', 'no cursor before the keyboard is used');
  const [left, right, up, down] = flip ? ['f2', 'e2', 'e1', 'e2'] : ['d2', 'e2', 'e3', 'e2'];
  for (const [key, q] of [
    ['ArrowLeft', left],
    ['ArrowRight', right],
    ['ArrowUp', up],
    ['ArrowDown', down],
  ]) {
    assert(t.key(key), 'the page does not scroll');
    same(t.cursor(), q, key);
  }
  assert(!t.key('Tab'), 'Tab leaves the board');
  same(t.cursor(), 'e2');
  assert(t.key('Enter'));
  same(t.chosen(), 'e2');
  t.key(flip ? 'ArrowDown' : 'ArrowUp');
  t.key(flip ? 'ArrowDown' : 'ArrowUp');
  assert(t.key(' '));
  assert.deepEqual(t.moves, ['e2e4']);
  same(t.cursor(), 'e4');
  // The cursor stops at the edges.
  for (const [key, q] of [
    ['ArrowLeft', flip ? 'h4' : 'a4'],
    ['ArrowUp', flip ? 'h1' : 'a8'],
    ['ArrowRight', flip ? 'a1' : 'h8'],
    ['ArrowDown', flip ? 'a8' : 'h1'],
  ]) {
    for (let i = 0; i < 9; i++) t.key(key);
    same(t.cursor(), q, key);
  }
  t.tap('e7');
  same(t.cursor(), '', 'the pointer hides the cursor');
  t.board.cur = 'd7';
  t.key('Enter');
  same(t.chosen(), 'd7');
  same(t.cursor(), 'd7', 'Enter shows the cursor again');
}

// A hint marks a square until a piece is touched.
for (const touch of [
  (t) => t.tap('d2'),
  (t) => t.down('d2'),
  (t) => t.key('Enter'),
  (t) => t.board.set(t.G),
]) {
  const t = table();
  t.board.mark = 'b1';
  t.board.draw();
  same(t.chosen(), 'b1');
  touch(t);
  assert(!t.chosen().includes('b1'));
}
// No slide when the system asks for less motion, and no failure where the browser cannot slide.
{
  calm = true;
  const t = table();
  t.tap('e2');
  t.tap('e4');
  calm = false;
  t.canAnimate = false;
  t.tap('e7');
  t.tap('e5');
  t.board.set(new Chess('4k3/8/8/8/8/8/8/4K3 w - - 0 1'), null, ['a1', 'a2']);
  assert.deepEqual(t.slides, []);
  assert.equal(t.moves.length, 2);
}
console.log('Board picture, taps, drags, keyboard and slides passed');
