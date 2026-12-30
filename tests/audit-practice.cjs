const fs = require('node:fs'),
  vm = require('node:vm'),
  assert = require('node:assert/strict');
const { Chess } = require('../vendor/chess.js');
const { bank, groups } = vm.runInNewContext(fs.readFileSync('data/practice.js', 'utf8') + ';PRACTICE');
const square = (i) => 'abcdefgh'[i % 8] + (1 + (i >> 3));
const squares = Array.from({ length: 64 }, (_, i) => square(i));
const game = (f, c = 'w') => new Chess(f + ' ' + c + ' - - 0 1');
const play = (g, u) =>
  assert(g.move({ from: u.slice(0, 2), to: u.slice(2, 4) }), g.fen() + ' ' + u);
const moves = (g) => g.moves({ verbose: true }).map((m) => m.from + m.to);
// Independent retrograde check. Work backwards from promotions via predecessor
// lists. White needs one winning child. Black must have no remaining escape.
const neighbors = squares.map((a) =>
  squares.flatMap((b, i) =>
    a !== b && Math.abs(a.charCodeAt(0) - b.charCodeAt(0)) <= 1 && Math.abs(a[1] - b[1]) <= 1
      ? [i]
      : [],
  ),
);
const table = new Map();
function solve(file, rank) {
  const cache = file + rank;
  if (table.has(cache)) return table.get(cache);
  const pawn = file + rank,
    p = squares.indexOf(pawn);
  const threatened = neighbors[p].filter((z) => z === p + 7 || z === p + 9);
  const state = (w, b, black) => 64 * w + b + (black ? 4096 : 0);
  const parents = Array.from({ length: 8192 }, () => []),
    pending = new Uint8Array(8192);
  const wins = new Set(),
    queue = [];
  function mark(id) {
    if (!wins.has(id)) {
      wins.add(id);
      queue.push(id);
    }
  }
  for (let w = 0; w < 64; w++)
    for (let b = 0; b < 64; b++) {
      if (w === p || b === p || w === b || neighbors[w].includes(b)) continue;
      const B = state(w, b, true),
        W = state(w, b, false);
      for (const z of neighbors[b]) {
        if (neighbors[w].includes(z) || threatened.includes(z)) continue;
        pending[B]++;
        if (z !== p) parents[state(w, z, false)].push(B);
      }
      if (threatened.includes(b)) {
        if (!pending[B]) mark(B);
        continue;
      }
      for (const z of neighbors[w])
        if (z !== p && !neighbors[b].includes(z)) parents[state(z, b, true)].push(W);
      if ([w, b].includes(p + 8)) continue;
      if (rank === 7) {
        if (neighbors[b].includes(p + 8) && !neighbors[w].includes(p + 8)) continue;
        const board = new Chess();
        board.clear();
        board.put({ type: 'k', color: 'w' }, square(w));
        board.put({ type: 'k', color: 'b' }, square(b));
        board.put({ type: 'p', color: 'w' }, pawn);
        if (
          ['q', 'r'].some((promotion) => {
            assert(board.move({ from: pawn, to: file + '8', promotion }));
            const ok = !board.in_stalemate();
            board.undo();
            return ok;
          })
        )
          mark(W);
      } else if (
        solve(file, rank + 1).has(B) ||
        (rank === 2 && ![w, b].includes(p + 16) && solve(file, 4).has(B))
      )
        mark(W);
    }
  for (const child of queue)
    for (const id of parents[child]) if (id < 4096 || !--pending[id]) mark(id);
  table.set(cache, wins);
  return wins;
}
function won(g) {
  const at = (color, type) =>
    squares.findIndex((s) => g.get(s)?.color === color && g.get(s).type === type);
  const pawn = square(at('w', 'p'));
  return solve(pawn[0], Number(pawn[1])).has(
    64 * at('w', 'k') + at('b', 'k') + (g.turn() === 'b' ? 4096 : 0),
  );
}
// Search from the board, without using the generator or its stored branches.
// A safe capture on the named square after every reply makes a first move right. The data also
// accepts captures that only win material; tests/verify-exercises.cjs checks the exact list.
function checkCompleteness(p) {
  const g = game(p.f),
    pins = p.th === 'legare',
    target = p.l[2].slice(2);
  const saved = { [p.m]: p.d, ...p.alt };
  for (const move of g.moves({ verbose: true })) {
    const first = move.from + move.to;
    if (p.k === 't' && (pins ? move.piece !== 'p' : !move.san.includes('+'))) continue;
    play(g, first);
    const replies = g.moves({ verbose: true });
    const forced =
      replies.length > 0 &&
      replies.every((reply) => {
        g.move(reply);
        let ok;
        if (p.k === 'm2') ok = g.moves().some((s) => s.endsWith('#'));
        else {
          const wins = g.moves({ verbose: true }).filter((last) => {
            if (!last.captured || last.to !== target) return false;
            g.move(last);
            const safe =
              !g.in_draw() &&
              !g.moves({ verbose: true }).some((m) => m.captured && m.captured !== 'p');
            g.undo();
            return safe;
          });
          ok = !reply.captured && wins.length > 0;
          if (saved[first] && ok) {
            const answers = saved[first].find(([u]) => u === reply.from + reply.to)[1];
            for (const m of wins) assert(answers.includes(m.from + m.to), p.id + ' ' + first);
          }
        }
        g.undo();
        return ok;
      });
    g.undo();
    if (p.k === 'm2' || forced) assert.equal(Boolean(saved[first]), forced, p.id + ' ' + first);
  }
}
let branches = 0,
  draws = 0;
for (const p of bank) {
  const g = game(p.f);
  assert(!g.in_check() && !game(p.f, 'b').in_check(), p.id);
  if (p.k === 'e') {
    const winners = moves(g).filter((u) => {
      play(g, u);
      const ok = won(g);
      g.undo();
      return ok;
    });
    assert.deepEqual(winners, [p.m], p.id);
    for (const [u, [r]] of Object.entries(p.x)) {
      play(g, u);
      play(g, r);
      if (g.board().flat().filter(Boolean).length === 3) assert(!won(g), p.id);
      g.undo();
      g.undo();
    }
    for (const u of p.l) {
      play(g, u);
      assert(won(g), p.id);
    }
    continue;
  }
  if (p.k === 'm1') {
    play(g, p.m);
    assert(g.in_checkmate());
    continue;
  }
  checkCompleteness(p);
  for (const [m, d] of Object.entries({ [p.m]: p.d, ...p.alt })) {
    play(g, m);
    assert.deepEqual(new Set(d.map((x) => x[0])), new Set(moves(g)), p.id);
    for (const [r, answers] of d) {
      branches++;
      play(g, r);
      if (p.k === 't') {
        for (const a of answers) {
          play(g, a);
          assert(g.history({ verbose: true }).at(-1).captured, p.id);
          const value = { k: 0, q: 9, r: 5, b: 3, n: 3, p: 1 };
          const balance = g
            .board()
            .flat()
            .filter(Boolean)
            .reduce((sum, c) => sum + (c.color === 'w' ? 1 : -1) * value[c.type], 0);
          assert(balance > 0, p.id);
          assert(!g.moves().some((a) => a.endsWith('#')), p.id);
          if (g.in_draw()) draws++;
          g.undo();
        }
      } else
        assert(
          g.moves().some((a) => a.endsWith('#')),
          p.id,
        );
      g.undo();
    }
    g.undo();
  }
}
assert.equal(draws, 0);
console.log('50 unique winning king moves,', branches, 'defenses checked,', draws, 'draws');
for (const group of groups) {
  const list = bank.filter((p) => group.includes(p.id));
  assert(new Set(list.map((p) => p.s.join(' '))).size >= 30);
  assert(new Set(list.map((p) => p.h)).size >= 15);
  console.log(
    list[0].id,
    new Set(list.map((p) => p.s.join(' '))).size,
    'lines,',
    new Set(list.map((p) => p.h)).size,
    'hints',
  );
}
