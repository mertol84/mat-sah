const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { Chess } = require('../vendor/chess.js');
const read = (f) => fs.readFileSync(f, 'utf8');
// The clock counts the work, so a busy computer does not change the moves. Half a millisecond for
// each reading gives the search less work than a real computer does in the same budget.
let now = 0,
  seed = 7;
const performance = { now: () => (now += 0.5) };
const { search } = new Function('Chess', 'Math', 'performance', read('src/ai.js') + ';return ChessEngine')(
  Chess,
  Object.assign(Object.create(Math), {
    random: () => (seed = (seed * 48271) % 2147483647) / 2147483647,
  }),
  performance,
);
const { bank } = vm.runInNewContext(read('data/practice.js') + ';PRACTICE');
function solve(fen, level = 9, options = {}) {
  const it = search({ id: 42, fen, level, ...options }, true);
  let result;
  do {
    result = it.next();
  } while (!result.done);
  return result.value;
}
function flip(f) {
  return f
    .split('/')
    .reverse()
    .join('/')
    .replace(/[a-z]/gi, (c) => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase()));
}
const flipMove = (m) => m.replace(/[1-8]/g, (x) => 9 - Number(x));
let count = 0;
for (const p of bank.filter((p) => p.k !== 't')) {
  for (const other of [false, true]) {
    const g = new Chess(other ? flip(p.f) + ' b - - 0 1' : p.f + ' w - - 0 1');
    const r = solve(g.fen());
    const m = g.move(r);
    assert(m, p.id);
    const u = other ? flipMove(m.from + m.to) : m.from + m.to;
    if (p.k === 'e') assert.equal(u, p.m, p.id);
    if (p.k === 'm1') assert(g.in_checkmate(), p.id);
    if (p.k === 'm2') {
      const replies = g.moves();
      assert(replies.length > 0, p.id);
      for (const reply of replies) {
        g.move(reply);
        assert(
          g.moves().some((s) => s.endsWith('#')),
          p.id + ' ' + m.san + ' ' + reply,
        );
        g.undo();
      }
    }
    count++;
  }
}
console.log(count, 'mate and pawn tests passed for both colors');
const g = new Chess();
for (const san of [
  'e4',
  'e5',
  'Nf3',
  'Nc6',
  'Bb5',
  'a6',
  'Ba4',
  'Nf6',
  'O-O',
  'Be7',
  'Re1',
  'b5',
  'Bb3',
  'O-O',
  'd4',
  'exd4',
  'Nxd4',
  'Nxd4',
  'Qxd4',
  'Re8',
  'Nc3',
])
  assert(g.move(san), san);
const original = g.pgn(),
  fen = g.fen();
const previous = g.searchPosition().previous();
assert.equal(previous.length, 2);
assert.equal(g.pgn(), original);
assert.equal(g.fen(), fen);
assert(g.move(solve(fen, 0, { previous })));
const initial = new Chess().fen();
assert.equal(
  solve(initial, 9, {
    previous: [initial.split(' ', 4).join(' '), initial.split(' ', 4).join(' ')],
  }),
  null,
);
assert.equal(solve('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'), null);
assert.equal(solve('7k/6Q1/6K1/8/8/8/8/8 b - - 0 1'), null);
assert.equal(solve('7k/8/8/8/8/8/8/K7 w - - 0 1'), null);
for (const [f, u] of [
  ['r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', 'e1g1'],
  ['4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 2', 'e5d6'],
  ['7k/P7/8/8/8/8/8/R3K3 w - - 0 1', 'a7a8n'],
]) {
  const game = new Chess(f),
    pos = game.searchPosition();
  const encode = (m) => pos.square(m.from) + pos.square(m.to) + (m.promotion || '');
  const move = pos.moves().find((m) => encode(m) === u);
  assert(move, u);
  pos.make(move);
  assert(!pos.attacked('w'));
  pos.undo();
  assert.equal(game.fen(), f);
  assert.equal(solve(f, 0, { book: [u] }).from, u.slice(0, 2));
}
for (let level = 0; level < 10; level++) {
  const mate = new Chess();
  for (const san of ['f3', 'e5', 'g4']) mate.move(san);
  assert.equal(mate.move(solve(mate.fen(), level)).san, 'Qh4#');
  const game = new Chess();
  for (const san of ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4']) game.move(san);
  assert(game.move(solve(game.fen(), level)));
  assert(!game.moves().some((m) => m.endsWith('#')), 'defend f7, level ' + level);
}
let message;
const worker = vm.createContext({
  self: { location: { search: '?v=example' } },
  postMessage: (m) => (message = m),
  importScripts(url) {
    assert.equal(url, '../vendor/chess.js?v=example');
    vm.runInContext(read('vendor/chess.js'), worker);
  },
});
vm.runInContext(read('src/ai.js'), worker);
worker.onmessage({ data: { id: 99, fen: initial, level: 9, book: ['e2e4'] } });
assert.equal(message.id, 99);
assert.equal(message.from + message.to, 'e2e4');
console.log('History, special moves, draws, defending mate, worker and opening book passed');

// Exercise the real search off book with a deterministic clock. Local mode must
// return control before its budget runs out, even with no worker available.
let tick = 0,
  limit = 700;
const timed = new Function('Chess', 'performance', read('src/ai.js') + ';return ChessEngine')(Chess, {
  now() {
    assert(++tick < limit, 'search ran past its time budget');
    return tick;
  },
});
const sliced = timed.search({ id: 3, level: 9, fen: initial }, true);
let part = sliced.next(),
  pauses = 0;
while (!part.done) {
  pauses++;
  part = sliced.next();
}
assert(pauses > 1);
assert(new Chess().move(part.value));
assert(part.value.nodes > 0);
tick = 0;
limit = 2000;
assert(new Chess().move(timed.search({ id: 4, level: 9, fen: initial }).next().value));

// The easy level varies its moves, even here where one move scores best.
const queensGambit = 'rnbqkbnr/ppp1pppp/8/3p4/2PP4/8/PP2PPPP/RNBQKBNR b KQkq c3 0 2';
const [first, last] = [0, 0.999].map((r) => {
  const math = Object.assign(Object.create(Math), { random: () => r });
  const easy = new Function('Chess', 'Math', 'performance', read('src/ai.js') + ';return ChessEngine')(
    Chess,
    math,
    performance,
  );
  const m = easy.search({ id: 5, level: 0, fen: queensGambit }).next().value;
  return m.from + m.to;
});
assert.notEqual(first, last);

// Play out the basic mating positions against the same defender used by lessons.
const math = Object.assign(Object.create(Math), { random: () => 0.5 });
const { ENDINGS, defend } = new Function('Math', read('data/endings.js') + ';return {ENDINGS,defend}')(
  math,
);
const wins = [
  ...ENDINGS.slice(0, 5),
  // The king waits in the corner that the bishop cannot attack.
  // With this slow clock the page budget is too small.
  { id: 'bishop and knight', f: '7k/8/4K3/4N3/8/3B4/8/8', worker: true },
  { id: 'pawn', f: '8/3k4/8/3K4/8/8/3P4/8' },
  { id: 'a7', f: '8/P7/8/3k4/8/8/8/4K3' },
];
for (const example of wins)
  for (const [level, local, black] of [
    [0, false, false],
    [0, true, true],
    [7, false, false],
  ]) {
    if (local && example.worker) continue;
    // With this seed, level 8 once shuffled the rook until the 50-move draw.
    seed = 7;
    const game = new Chess(black ? flip(example.f) + ' b - - 0 1' : example.f + ' w - - 0 1');
    for (let i = 0; i < 50 && !game.game_over(); i++) {
      const q = { id: i, fen: game.fen(), previous: game.searchPosition().previous(), level };
      const it = search(q, local);
      let r;
      do {
        r = it.next();
      } while (!r.done);
      assert(game.move(r.value));
      if (!game.game_over()) assert(game.move(defend(game)));
    }
    assert(game.in_checkmate(), example.id + ' level ' + level + (local ? ' local' : ''));
  }
console.log('Cooperative scheduling and complete lone-king mating games passed');

// The play screen without a page: timers, the Worker, the clipboard and the focus belong to the test.
function screen({ Worker, saved = null, clipboard } = {}) {
  const elements = {},
    timers = [],
    document = {},
    state = { game: saved };
  let leave = () => {},
    actions,
    board,
    shown = true,
    still;
  const element = (id) => {
    // A button of the page by its data-a, if the page has it now and it can take the focus.
    const name = id.match(/^\[data-a="(.*)"\]/)?.[1];
    if (name === 'tip' && elements['#hintBtn'].disabled) return null;
    if (name === 'retry' && elements['#retryBot'].hidden) return null;
    const row = { lv: '#lv', promote: '#promotion' }[name?.split(':')[0]];
    if (row && !elements[row].innerHTML.includes(`"${name}"`)) return null;
    return (elements[id] ??= {
      dataset: { a: name },
      focus(options) {
        document.activeElement = this;
        still = options?.preventScroll;
      },
    });
  };
  const play = new Function(
    'Chess',
    'OPENINGS',
    'ChessEngine',
    'Board',
    'Worker',
    'setTimeout',
    'clearTimeout',
    'navigator',
    'document',
    'Pieces',
    'load',
    'KEYS',
    ['game', 'robot', 'play'].map((name) => read(`src/${name}.js`)).join('\n') +
      ';return createPlay',
  )(
    Chess,
    [],
    { search },
    (_, options) => (board = { ...options, set() {}, draw() {} }),
    Worker,
    (f, ms) => (timers.push({ f, ms }), f),
    (f) => timers.splice(0, timers.length, ...timers.filter((t) => t.f !== f)),
    { clipboard },
    document,
    new Function(read('src/board.js') + ';return Pieces')(),
    () => null,
    {},
  )({
    $: (id) => (shown ? element(id) : null),
    state,
    save() {},
    log() {},
    view: () => leave(),
    wait: (f) => timers.push({ f, ms: 150 }),
    snd: { mv() {}, ok() {} },
    ro: (san) => san,
    nt: (html) => html,
    line: (moves) => moves.join(' '),
    engineUrl: 'ai.js',
    onLeave: (f) => (leave = f),
    setActions: (a) => (actions = a),
  });
  play();
  return {
    act: (name, value) => actions[name](value),
    leave() {
      leave();
      shown = false;
    },
    // Runs the short timers. The 3 second limit runs only when the test asks for it.
    settle(between = () => {}) {
      for (let i; (i = timers.findIndex((t) => t.ms < 3000)) >= 0; between()) timers.splice(i, 1)[0].f();
    },
    expire() {
      const i = timers.findIndex((t) => t.ms >= 3000);
      if (i < 0) return false;
      timers.splice(i, 1)[0].f();
      return true;
    },
    // Presses a button that has the keyboard focus. Returns the button with the focus afterwards.
    press(name) {
      element(`[data-a="${name}"]`).focus();
      const [action, value] = name.split(':');
      actions[action](value);
    },
    focus: () => document.activeElement.dataset.a ?? 'board',
    still: () => still,
    move: (u) => assert(board.move(u.slice(0, 2), u.slice(2, 4)), u),
    can: () => board.can(),
    text: () => elements['#msg'].textContent ?? elements['#msg'].innerHTML,
    moves: () => elements['#mv'].innerHTML,
    saved: () => state.game,
  };
}
const position = (fen, me = 'w') => ({ pgn: `[SetUp "1"]\n[FEN "${fen}"]\n\n*`, me, lv: 0 });

// A silent worker costs one wait, not one wait for each move.
{
  const sent = [];
  let silent;
  const s = screen({
    Worker: class {
      constructor() {
        silent = this;
      }
      postMessage(q) {
        sent.push(q);
      }
      terminate() {}
    },
  });
  let waits = 0;
  for (const m of ['a2a3', 'h2h3', 'b2b3']) {
    s.move(m);
    s.settle();
    if (s.expire()) waits++;
    if (m === 'a2a3') {
      // Undo while the page computes the answer.
      s.act('undo');
      s.move(m);
    }
    s.settle();
    assert(s.can(), m);
  }
  assert.equal(waits, 1);
  assert.equal(sent.length, 1);
  // Its late answer moves nothing, and the next move asks it again.
  const before = s.moves();
  silent.onmessage({ data: { id: sent[0].id, from: 'e7', to: 'e5', promotion: 'q' } });
  assert.equal(s.moves(), before);
  s.move('c2c3');
  s.settle();
  assert.equal(sent.length, 2);
}

// A worker that is always late costs two waits. One that is late now and then stays in use.
for (const [late, waits, asked] of [
  ['yyyyyy', 2, 2],
  ['ynynyn', 3, 6],
]) {
  const sent = [];
  let worker,
    expired = 0;
  const s = screen({
    Worker: class {
      constructor() {
        worker = this;
      }
      postMessage(q) {
        sent.push(q);
      }
      terminate() {}
    },
  });
  ['a2a3', 'b2b3', 'c2c3', 'd2d3', 'e2e3', 'f2f3'].forEach((m, i) => {
    const before = sent.length;
    s.move(m);
    s.settle();
    if (sent.length > before) {
      const { id, fen } = sent.at(-1);
      const [{ from, to }] = new Chess(fen).moves({ verbose: true });
      const answer = () => worker.onmessage({ data: { id, from, to, promotion: 'q' } });
      if (late[i] === 'n') answer();
      else {
        assert(s.expire());
        expired++;
        s.settle();
        answer();
      }
    }
    assert(s.can(), m);
  });
  assert.deepEqual([expired, sent.length], [waits, asked], late);
}

// The silent worker breaks while the page computes. The page goes on, it does not start again.
{
  let broken,
    errors = 0;
  const s = screen({
    saved: { pgn: '', level: 9 },
    Worker: class {
      constructor() {
        broken = this;
      }
      postMessage() {}
      terminate() {}
    },
  });
  s.move('a2a3');
  s.settle();
  assert(s.expire());
  s.settle(() => {
    broken.onerror();
    assert(++errors < 1000, 'the page never answers');
  });
  assert(errors > 1);
  assert(s.can());
}

// The copy of the game can finish after the pupil left the screen.
{
  let copied;
  const s = screen({ clipboard: { writeText: () => new Promise((done) => (copied = done)) } });
  const copy = s.act('pgn');
  s.leave();
  copied();
  copy.catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
}

// A copy while the robot thinks says so. The robot's move then clears the message.
{
  const s = screen({ clipboard: { writeText: async () => {} } });
  s.move('a2a3');
  s.act('pgn').then(() => {
    assert.equal(s.text(), 'Partida e copiată.');
    s.settle();
    assert.match(s.text(), /^E rândul tău/);
  });
}

// A damaged save starts a new game, which counts in the journal when it ends.
// A finished game with all its moves taken back is not damaged, so it does not count again.
for (const [saved, logged] of [
  [{ pgn: 'stricat', over: true }, false],
  [{ pgn: '[SetUp "1"]\n[FEN "x"]\n\n1. e4', over: true }, false],
  [{ pgn: '', over: false, logged: true }, true],
]) {
  const s = screen({ saved });
  s.move('a2a3');
  const { tab, ...game } = s.saved();
  assert.deepEqual(game, { pgn: '1. a3', me: 'w', level: 0, over: false, logged });
}

// Each draw has its own message. Mate comes first, then stalemate, then missing material.
for (const [fen, move, expected] of [
  ['7k/8/6K1/8/8/8/8/5Q2 w - - 0 80', 'f1f7', /^Pat\./],
  ['7k/8/6K1/8/8/8/8/5Q2 w - - 99 80', 'f1f7', /^Pat\./],
  ['k7/8/1p6/K7/8/8/7B/8 w - - 0 1', 'a5b6', /^Pat\./],
  ['7k/8/6K1/8/8/8/8/5Q2 w - - 99 80', 'f1f8', /^Șah mat! Ai câștigat!/],
  ['7k/8/8/8/8/8/1r6/K7 w - - 0 1', 'a1b2', /^Prea puține piese/],
  ['7k/8/8/8/8/8/8/KR6 w - - 99 80', 'b1b2', /^În 50 de mutări/],
]) {
  const s = screen({ saved: position(fen) });
  s.move(move);
  assert.match(s.text(), expected);
  assert(!s.can());
}

// Every promotion piece, for both colours. "Renunță" gives the pawn back.
for (const [fen, me, move] of [
  ['8/P6k/8/8/8/8/8/K7 w - - 0 1', 'w', 'a7a8'],
  ['8/7K/8/8/8/8/p7/7k b - - 0 1', 'b', 'a2a1'],
])
  for (const piece of 'qrbn') {
    const s = screen({ saved: position(fen, me) });
    s.move(move);
    assert.equal(s.text(), 'În ce piesă transformi pionul?');
    assert(!s.can());
    s.act('promote', 'cancel');
    assert(s.can());
    s.move(move);
    s.act('promote', piece);
    assert(s.moves().startsWith(`${move.slice(2)}=${piece.toUpperCase()}`), s.moves());
  }

// Rendering keeps the keyboard focus on the same button, or gives it to the board.
{
  const s = screen({ saved: position('8/P6k/8/8/8/8/8/K7 w - - 0 1') });
  s.press('lv:1');
  assert.equal(s.focus(), 'lv:1');
  assert(s.still(), 'the page does not scroll');
  s.press('tip');
  assert.equal(s.focus(), 'tip');
  s.settle();
  assert.equal(s.focus(), 'tip');
  s.move('a7a8');
  s.press('promote:q');
  assert.equal(s.focus(), 'board');
}
// The same position after a double pawn step counts, unless the pawn could be captured en passant.
for (const [fen, step, moves, draw] of [
  [initial, 'e2e4', 'g8f6 g1f3 f6g8 f3g1', true],
  ['4k2n/3p4/8/4P3/8/8/8/4K2N b - - 0 1', 'd7d5', 'h1g3 h8g6 g3h1 g6h8', false],
]) {
  const g = new Chess(fen);
  for (const u of [step, ...moves.split(' '), ...moves.split(' ')])
    assert(g.move({ from: u.slice(0, 2), to: u.slice(2) }), u);
  assert.equal(g.in_threefold_repetition(), draw);
}
console.log('Silent worker, late copy, draw messages, promotions and focus passed');
