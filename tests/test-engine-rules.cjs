// The robot's choices, compared with the rules of chess and with Stockfish 19.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const { Chess } = require('../vendor/chess.js');
const code = fs.readFileSync('src/ai.js', 'utf8') + ';return ChessEngine';

// Each reading of the clock adds `step` milliseconds, so a busy computer changes nothing.
let now = 0,
  step = 0.5,
  random = 0;
const engine = () =>
  new Function('Chess', 'Math', 'performance', code)(
    Chess,
    Object.assign(Object.create(Math), { random: () => random }),
    { now: () => (now += step) },
  );
const { search } = engine();
const text = (m) => m.from + m.to + (m.promotion || '');
// The robot's answer in the worker, with its move as the rules see it.
function ask(fen, level = 4, options = {}) {
  const { value, done } = search({ id: 1, fen, level, ...options }).next();
  assert(done, 'the worker answers without a pause');
  const move = new Chess(fen).move(value);
  assert(move, `${fen}: illegal ${text(value)}`);
  return { ...value, move: text(move) };
}
const other = (c) => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase());
// The same position with the colours exchanged.
function flip(fen) {
  const [board, side, castling, ep, ...clocks] = fen.split(' ');
  return [
    board.split('/').reverse().join('/').replace(/[a-z]/gi, other),
    side === 'w' ? 'b' : 'w',
    [...castling].map(other).sort().join(''),
    ep.replace(/\d/, (n) => 9 - n),
    ...clocks,
  ].join(' ');
}
const flipMove = (m) => m.replace(/\d/, (n) => 9 - n).replace(/\d(?=\D*$)/, (n) => 9 - n);
const both = (fen, moves) => [
  [fen, moves],
  [flip(fen), moves.map(flipMove)],
];
// The position after a move, as the robot remembers it from the game.
function keyAfter(fen, move) {
  const g = new Chess(fen);
  assert(g.move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move[4] }), move);
  return g.searchPosition().key();
}

// Draws, stalemates and promotions. The other moves lose the win, or let a won or drawn game go on.
for (const [name, start, ...accepted] of [
  ['50 moves: the winner takes or pushes', '7k/8/8/3p4/8/8/P2QK3/8 w - - 99 90', 'd2d5', 'a2a3', 'a2a4'],
  ['50 moves: the winner pushes one move before', '6k1/K7/8/8/5R2/8/P3R3/8 w - - 98 90', 'a2a3', 'a2a4'],
  ['50 moves: mate comes first', '6k1/K7/8/8/5R2/8/4R3/8 w - - 97 90', 'e2e7', 'e2g2'],
  ['50 moves: the loser waits', '7k/8/8/q7/8/8/P7/1K6 w - - 99 90', 'b1a1', 'b1b2', 'b1c1', 'b1c2'],
  ['50 moves: a mate on the last move counts', '6k1/8/6K1/8/2n5/8/P7/4R3 b - - 98 90', 'g8f8', 'c4d6'],
  ['too few pieces: a knight for the last pawn', '4k3/8/2n5/8/3P4/3K4/8/5B2 b - - 0 1', 'c6d4'],
  ['too few pieces: a bishop for the last pawn', '4k3/8/5b2/8/3P4/3K4/8/6N1 b - - 0 1', 'f6d4'],
  ['promotion: a knight takes the queen', '8/2q1P1k1/8/8/8/8/5PPP/6K1 w - - 0 1', 'e7e8n'],
  ['promotion: a queen gives stalemate, c file', '8/k1P5/2K5/8/8/8/8/8 w - - 0 1', 'c7c8r'],
  ['promotion: a queen gives stalemate, f file', '8/5P1k/8/6K1/8/8/8/8 w - - 0 1', 'f7f8r', 'g5f6'],
  ['promotion: a rook is slower', '8/4P3/3K4/8/8/8/k7/8 w - - 0 1', 'e7e8q', 'd6d5', 'd6c5'],
  ['pawn: the king waits in front', '4k3/8/3KP3/8/8/8/8/8 b - - 0 1', 'e8d8'],
  ['pawn: the only winning move', '8/8/8/8/8/3k4/PK6/8 w - - 0 1', 'b2b3'],
  ['pawn: the only winning move', '8/8/8/8/3k4/1K6/P7/8 w - - 0 1', 'b3b4'],
  ['pawn: the king helps, and the pawn moves on the last of the 50', '8/3kP3/5K2/8/8/8/8/8 w - - 97 90', 'f6f7'],
  ['pawn: the king steps aside or in front, the push is a draw', '4k2K/8/7P/8/8/8/8/8 w - - 0 1', 'h8g8', 'h8g7'],
  ['pawn: the king goes first, the push is a draw', '8/8/4k3/2K5/8/8/P7/8 w - - 0 1', 'c5c6', 'c5b6'],
  ['pawn: the king goes first, the push is a draw', '6k1/8/8/3P4/8/4K3/8/8 w - - 0 1', 'e3d4'],
  ['pawn: the only drawing move', '8/8/8/8/8/K1k5/P7/8 b - - 0 1', 'c3c4'],
  ['pawn: the only drawing move, no double step from a3', '8/8/8/8/8/P7/K1k5/8 b - - 0 1', 'c2c3'],
  ['pawn: the only drawing move, in front of the pawn', '8/2k5/8/8/2K5/3P4/8/8 b - - 0 1', 'c7c6'],
  ['pawn: the king stops a pawn on its last square', '8/3P4/1k6/8/8/8/8/K7 b - - 0 1', 'b6c7'],
  ['pawn: the king takes the free pawn', '8/8/8/3P4/2k5/8/8/K7 b - - 0 1', 'c4d5'],
  ['pawn: the only king move in time for a push', '8/8/5k2/K2P4/8/8/8/8 w - - 95 90', 'a5b6'],
  ['pawn: the free pawn runs, the h pawn is not free', '8/7p/5p2/8/2K4P/P7/6k1/8 w - - 0 1', 'a3a4'],
  ['pawn: the king holds until the 50 moves pass', '4k3/8/8/2KP4/8/8/8/8 b - - 92 90', 'e8d7'],
])
  for (const [fen, moves] of both(start, accepted)) {
    const { move } = ask(fen);
    assert(moves.includes(move), `${name}, ${fen}: ${move}`);
  }

// The game is over after 50 moves, a third repetition, or with too few pieces: the robot does not move.
for (const [fen, previous = []] of [
  ['7k/8/8/3p4/8/8/P2QK3/8 w - - 100 90'],
  ['4k3/8/8/8/8/8/4K3/5B2 w - - 0 1'],
  ['7k/8/8/3p4/8/8/P2QK3/8 w - - 0 1', Array(2).fill(new Chess('7k/8/8/3p4/8/8/P2QK3/8 w - - 0 1').searchPosition().key())],
])
  assert.equal(search({ id: 1, fen, level: 0, previous }).next().value, null, fen);

// A third repetition is a draw: the winner avoids it and the loser takes it. A second one is not.
for (const start of ['7k/8/8/3p4/8/8/P2QK3/8 w - - 0 1', '4k3/8/8/8/2b5/8/3RK3/3R4 w - - 0 1']) {
  for (const [fen] of both(start, [])) {
    const { move } = ask(fen);
    const seen = keyAfter(fen, move);
    assert.equal(ask(fen, 4, { previous: [seen] }).move, move, fen);
    assert.notEqual(ask(fen, 4, { previous: [seen, seen] }).move, move, fen);
  }
}
for (const start of ['7k/8/8/q7/8/8/P7/1K6 w - - 0 1', '4k3/8/8/8/2r5/8/3NK3/3r4 w - - 0 1']) {
  for (const [fen] of both(start, [])) {
    for (const legal of new Chess(fen).moves({ verbose: true }).filter((m) => !m.captured)) {
      const seen = keyAfter(fen, text(legal));
      assert.equal(ask(fen, 4, { previous: [seen, seen] }).move, text(legal), fen);
    }
  }
}
// The loser repeats the position with checks. Stockfish loses after any other move.
step = 0;
for (const [fen, [best]] of both('2k2K2/8/P2Q4/3p2q1/1p1P2q1/8/8/8 w - - 0 90', ['d6c6'])) {
  const seen = new Chess(fen).searchPosition().key();
  assert.equal(ask(fen, 7, { previous: [seen] }).move, best, fen);
}
step = 0.5;

// The book: every move of the book can come, and nothing else. A move against the rules is ignored.
const initial = new Chess().fen();
const tries = Array.from({ length: 20 }, (_, i) => i / 20);
const choices = (fen, level, options) =>
  new Set(tries.map((r) => ((random = r), ask(fen, level, options).move)));
const book = ['a2a4', 'c2c4', 'g1f3'];
for (let level = 0; level < 10; level++)
  assert.deepEqual([...choices(initial, level, { book: [...book, 'e2e5'] })].sort(), book);
// The only legal move needs no search.
random = 0;
assert.equal(ask('7k/8/8/8/8/7q/8/6K1 w - - 0 1', 9).nodes, 0);

step = 1;
// Each level sees further than the one before. All of them play the mate that they see.
for (const [start, move, first] of [
  ['4K2k/3p4/8/8/5B2/8/5B2/1R6 w - - 0 1', 'e8f7', 7],
  ['8/8/4k3/1K6/3q3p/2P3Q1/4r3/8 b - - 0 1', 'e2b2', 7],
  ['8/p1K5/7B/5R2/5Q2/7k/n7/8 w - - 0 1', 'f5g5', 7],
  ['3N4/8/7P/5q2/3k4/8/8/K7 b - - 0 1', 'd4c3', 9],
  ['8/4k3/1Q6/6K1/8/1P6/1pp5/2R5 w - - 0 1', 'c1c2', 9],
])
  for (const [fen, [best]] of both(start, [move]))
    for (const level of [4, 7, 9])
      for (random of level < 9 ? [0, 0.99] : [0.99])
        if (level >= first) {
          const { move, depth } = ask(fen, level);
          assert.equal(move, best, `${fen} level ${level}`);
          // A mate in 2 is three half-moves. The search stops there.
          if (first === 7) assert.equal(depth, 3, `${fen} level ${level}`);
        } else assert.notEqual(ask(fen, level).move, best, `${fen} level ${level}`);

// Chance changes the moves of the easy level most. The hard level plays only equally good moves.
step = 8;
{
  const [easy, medium, hard] = [4, 7, 9].map((level) => choices(initial, level).size);
  assert(easy > medium && medium > hard, `${easy} ${medium} ${hard}`);
  // A pawn attacks the rook. The first level can forget it, the levels from the third on cannot.
  for (const [fen] of both('4k3/ppp5/8/3r4/4P3/8/PPP5/4K3 b - - 0 1', []))
    for (const level of [0, 2, 3, 4, 5, 6, 7, 8, 9]) {
      const forgets = [...choices(fen, level)].some((m) => !/^d[45]/.test(m));
      assert.equal(forgets, level === 0, `level ${level}`);
    }
}

// The time limits. The page waits 3 seconds for the worker, and a slice in the page stays short.
random = 0;
step = 1;
const middle = 'r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 7';
{
  const used = [4, 7, 9].map((level) => {
    const start = now;
    ask(middle, level);
    return now - start;
  });
  [250, 750, 2000].forEach((most, level) => assert(used[level] <= most, `limit ${most}: ${used}`));
  assert(used[0] < used[1] && used[1] < used[2], `${used}`);
  for (const [fen, level, most] of [
    [middle, 4, 110],
    [middle, 7, 330],
    [middle, 9, 700],
    // The table of this ending costs little real time, but it reads the clock often.
    ['8/8/8/3k4/8/8/3P4/3K4 w - - 0 1', 9, Infinity],
  ]) {
    const start = now;
    const thinking = engine().search({ id: 1, fen, level }, true);
    let pauses = 0;
    // The browser waits 4 ms after each slice: with short slices the robot waits more than it thinks.
    for (let slice = now, part; !(part = thinking.next()).done; slice = now, pauses++)
      assert(now - slice >= 5 && now - slice <= 10, `a slice of ${now - slice} ms`);
    assert(pauses > 5);
    assert(now - start <= most, `level ${level} in the page: ${now - start} ms`);
  }
}
// A search that runs out of time keeps the move of its last complete depth.
for (const fen of [middle, flip(middle), 'r3k2r/pppq1ppp/2npbn2/4p3/4P3/2NPBN2/PPPQ1PPP/R3K2R w KQkq - 0 9']) {
  const moves = {};
  for (step of [1, 2, 3, 4, 6, 8, 16, 40]) {
    const { depth, move } = ask(fen, 9);
    assert.equal(move, (moves[depth] ??= move), `${fen} depth ${depth}`);
  }
  assert(Object.keys(moves).length > 2);
}
// A lone king: the easy level takes more time to find the mate, but not without end.
step = 1;
{
  const mating = '7k/8/8/8/8/8/8/KR6 w - - 0 1';
  const start = now;
  ask(mating);
  assert(now - start > 250 && now - start <= 750, `lone king: ${now - start} ms`);
}
// With no time at all, the robot still gives mate, takes the piece that hangs or makes the queen.
step = 5000;
for (const [start, move] of [
  ['r4rk1/pp3ppp/8/3n4/2q1P3/1P3N2/P4PPP/R2Q1RK1 w - - 0 1', 'b3c4'],
  ['r2nr1k1/1P3ppp/8/3n4/4P3/1P3N2/P4PPP/R2Q1RK1 w - - 0 1', 'b7a8q'],
  // Mate in one comes before the free knight.
  ['6k1/5ppp/8/8/8/2n5/1P3PPP/R5K1 w - - 0 1', 'a1a8'],
])
  for (const [fen, [best]] of both(start, [move])) assert.equal(ask(fen).move, best, fen);
// An error in the search reaches the caller. It does not look like the end of the time.
step = 0.5;
{
  const broken = new Function('Chess', 'Math', 'performance', code)(
    Chess,
    Object.assign(Object.create(Math), {
      random() {
        throw new Error('broken');
      },
    }),
    { now: () => (now += step) },
  );
  assert.throws(() => broken.search({ id: 1, fen: middle, level: 0 }).next(), /broken/);
}

// Good moves by Stockfish 19 (depth 13 or 14): the moves within 30 centipawns of its best one.
for (const [start, ...accepted] of [
  // Endings, near the end of the 50 moves unless a mate or a pawn comes first.
  ['8/2b4P/6P1/6k1/8/Q7/8/5K2 b - - 0 60', 'c7e5'],
  ['2b5/p7/5N2/2P3Q1/1k3K2/8/8/8 b - - 0 60', 'c8b7'],
  ['8/1B3K2/6p1/8/8/2k2N2/8/8 b - - 0 60', 'g6g5'],
  ['8/8/8/4K3/3p3P/1Pk5/3P4/1B6 b - - 0 60', 'c3b2', 'c3b3'],
  ['4N3/5r2/8/8/8/5k2/8/K7 b - - 0 60', 'f7a7', 'f7d7', 'f3e3'],
  ['7k/1p2K3/8/7p/8/2P5/5P2/8 b - - 0 60', 'h5h4'],
  ['8/8/K1b5/6N1/k1n5/8/3Qp3/8 b - - 99 60', 'c4d2'],
  ['2B5/8/6Pq/7B/6K1/8/8/k7 w - - 0 60', 'c8e6'],
  ['8/8/k7/6r1/8/4P3/8/2K5 b - - 0 60', 'g5g2'],
  ['8/8/7B/1K6/4k3/4pN2/2P1B3/8 w - - 0 60', 'b5c4', 'h6f8', 'f3e1'],
  ['8/8/8/8/6K1/1r6/5k1n/8 w - - 0 60', 'g4f4', 'g4g5', 'g4f5'],
  ['2B5/4p3/8/3KP3/1p6/2Q1k3/8/8 b - - 99 60', 'e3f4', 'e3e2', 'e3f2'],
  ['5k1n/8/5p2/4p3/8/2P5/8/6RK b - - 0 60', 'h8f7', 'f8e7', 'f8f7'],
  ['1b6/3KP3/8/8/2n2P2/1k6/8/b7 b - - 0 60', 'c4d6'],
  ['8/8/8/6P1/8/1K2N3/7q/2R1k3 b - - 0 60', 'e1e2'],
  ['B7/3q4/1P6/8/k1K2B2/8/8/8 w - - 0 60', 'f4c7'],
  ['2R5/4k3/8/7K/1R6/1p6/2P5/3B4 b - - 0 60', 'b3c2'],
  ['5k2/2K4n/8/5R2/8/4p3/4P1N1/8 b - - 0 60', 'f8g7', 'f8e7'],
  ['8/6Q1/1b1q4/5P2/8/k3K3/7n/8 w - - 0 60', 'e3e2'],
  ['8/K3P3/8/2k5/8/5p2/8/8 w - - 0 60', 'e7e8q'],
  ['8/4r3/8/8/K3k3/P7/8/8 b - - 0 60', 'e7b7'],
  ['8/8/8/3k4/4p3/1K6/4P3/8 w - - 0 60', 'e2e3', 'b3c3', 'b3c2', 'b3b2'],
  ['6N1/1KP5/8/8/1Bp5/5P2/8/3k4 b - - 0 60', 'c4c3'],
  ['K1Q5/5k2/8/P7/7N/5r2/8/8 w - - 0 60', 'c8c4', 'c8d7', 'c8c7'],
  ['8/4P3/5p2/6P1/8/K5q1/8/1k6 w - - 0 60', 'a3a4'],
  ['8/6K1/5b2/6k1/8/8/8/n7 w - - 0 60', 'g7f7'],
  ['2Nb4/2k4Q/8/8/6B1/4n2K/8/8 b - - 0 60', 'c7c6'],
  // Middlegames.
  ['r7/2qn1kp1/7r/p3Pp1p/2P2P1P/5N2/3NRRK1/2B5 b - - 2 56', 'd7c5', 'f7g8', 'd7f8'],
  ['rn2k1nr/p1pp1p2/1p5p/5pB1/2P3p1/3P2PP/PbN1N3/R3KB1b w Qkq - 0 18', 'g5h4', 'g5c1', 'g5d2', 'g5f4', 'g5e3'],
  ['1r4kr/5b1p/p7/4P3/P5Pp/4R2P/8/4Q1K1 w - - 10 42', 'e1h4', 'e5e6', 'e3f3', 'e3d3'],
  ['rn1q2nk/1b6/p1p1p2r/1p1pP3/3P1Pp1/PPP5/4BPK1/RNQ3NR b - - 1 21', 'h6h1'],
  ['r2k2nr/1p1bpp2/1qp2b1p/p2p3P/Pn1P1P2/1P6/1BP1B1P1/RN1Q1KNR w - - 3 16', 'c2c3'],
  ['5b1r/r5pk/pQ6/2pp3p/P2Pp2P/1P4K1/1BP2PP1/R7 b - - 0 27', 'a7f7', 'c5c4'],
  ['r4k2/5p2/npr3p1/p2R2Pp/N4P1P/1P6/P4R2/4K3 b - - 9 45', 'a6b4'],
  ['4k3/p7/4pQ2/r2p1b2/2P2P2/5K2/1P6/2R5 w - - 0 53', 'c4d5', 'c1g1'],
  ['r1b1kr2/1q1n3p/3b1pp1/p2p4/1p1P1P2/1P4P1/PBP1Q1BP/2KR2NR b - - 0 24', 'e8f7'],
  ['7k/8/3Q3p/2P4q/R6P/8/1PK5/6r1 b - - 6 65', 'h5f5'],
])
  for (const [fen, moves] of both(start, accepted)) {
    const { move } = ask(fen);
    assert(moves.includes(move), `${fen}: ${move}, not ${moves}`);
  }

// The work of the medium level with no time limit. The most nodes are today's work plus 12%:
// a worse order of the moves or a broken table makes the robot weaker, because it sees less in time.
step = 0;
for (const [fen, most] of [
  ['2Bb2k1/Rpp2b2/5n2/1P1pq1P1/8/2Pp4/1B1Q4/5K2 b - - 0 38', 14200],
  ['2b3r1/rppqn2k/2n1p1p1/1P4Pp/p1Pp1P2/P2P3B/3QN2P/RNB1R2K w - - 1 24', 22500],
  ['8/5n2/1p1p1k2/p1p1p3/2P1P1pr/PP1K4/B2P4/2R5 w - - 4 51', 2470],
  ['3rr2k/p7/7R/p1pbPp1p/3n1P1P/1PN5/8/R1K2B2 b - - 3 55', 7140],
  ['rn1qkb1r/1bppn1pp/pp2p3/5p2/2P5/P2P1P2/1P1NP1PP/R1BQKBNR w KQkq - 0 7', 9780],
  ['r1k2b1r/p2qp1pp/1p3p1n/1PpPB3/P2n2bP/2N1PN2/5PP1/R1Q1KB1R w KQ - 0 16', 15000],
]) {
  const { depth, nodes } = ask(fen, 7);
  assert.equal(depth, 4, fen);
  assert(nodes <= most, `${fen}: ${nodes} nodes`);
}

console.log('The robot follows the rules, its level and its time limits');
