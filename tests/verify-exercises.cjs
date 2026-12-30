// Checks every exercise with its own move generator and solver.
// It must not load vendor/chess.js or src/ai.js: the app and the data generator use those.
const fs = require('node:fs'),
  vm = require('node:vm'),
  assert = require('node:assert/strict');
const data = (file, name) =>
  vm.runInNewContext(fs.readFileSync('data/' + file, 'utf8') + ';' + name);
const weeks = data('weeks.js', 'WEEKS');
const weekly = weeks.flatMap((w) => w.d.flatMap((d) => d.p));
const { bank: practice, groups } = data('practice.js', 'PRACTICE');
const lessons = data('tactics.js', 'TACTICS');
const started = Date.now();
const done = (text) => console.log(`${text} (${((Date.now() - started) / 1000).toFixed(1)} s)`);

// Board: 16 x 8 cells, a1 = 0, h8 = 119; a cell is on the board when (i & 0x88) is 0.
// White pieces are positive, black ones negative: pawn 1, knight 2, bishop 3, rook 4, queen 5, king 6.
const B = new Int8Array(128),
  TYPES = ' pnbrqk',
  VALUE = [0, 1, 3, 3, 5, 9, 0],
  DIAGONAL = [15, 17, -15, -17],
  STRAIGHT = [1, -1, 16, -16],
  ALL = [...STRAIGHT, ...DIAGONAL],
  KNIGHT = [31, 33, 14, 18, -31, -33, -14, -18],
  // Castling rights lost when a move leaves or reaches the square: 1 K, 2 Q, 4 k, 8 q.
  RIGHTS = { 0: 2, 4: 3, 7: 1, 112: 8, 116: 12, 119: 4 };
let side = 1,
  castle = 0,
  ep = -1,
  h1 = 0,
  h2 = 0,
  balance = 0,
  seed = 1;
const kings = { 1: -1, '-1': -1 },
  undo = [];
const random = () => (seed = Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x9e3779b9) | 0;
const Z1 = Int32Array.from({ length: 13 * 128 }, random),
  Z2 = Int32Array.from({ length: 13 * 128 }, random);
const square = (i) => 'abcdefgh'[i & 7] + ((i >> 4) + 1),
  index = (s) => s.charCodeAt(0) - 97 + 16 * (s[1] - 1);
function put(i, p) {
  const old = B[i];
  balance += Math.sign(p) * VALUE[Math.abs(p)] - Math.sign(old) * VALUE[Math.abs(old)];
  if (old) {
    h1 ^= Z1[(old + 6) * 128 + i];
    h2 ^= Z2[(old + 6) * 128 + i];
  }
  if (p) {
    h1 ^= Z1[(p + 6) * 128 + i];
    h2 ^= Z2[(p + 6) * 128 + i];
    if (p === 6 || p === -6) kings[p / 6] = i;
  }
  B[i] = p;
}
// 53 bits: position, side to move and en passant square (castling never occurs in the exercises).
const key = () =>
  ((h1 ^ Z1[769 + ep]) >>> 0) * 0x200000 +
  (((h2 ^ Z2[769 + ep]) >>> 11) ^ (side > 0 ? 0 : 0x155555));
function load(fen) {
  const [rows, turn = 'w', rights = '-', passant = '-'] = fen.split(' ');
  B.fill(0);
  h1 = h2 = balance = 0;
  rows.split('/').forEach((row, y) => {
    let x = 0;
    for (const c of row)
      if (c > '0' && c < '9') x += +c;
      else put(16 * (7 - y) + x++, TYPES.indexOf(c.toLowerCase()) * (c < 'a' ? 1 : -1));
    assert.equal(x, 8, fen);
  });
  side = turn === 'w' ? 1 : -1;
  castle = [...'KQkq'].reduce((n, c, i) => n | (rights.includes(c) << i), 0);
  ep = passant === '-' ? -1 : index(passant);
  undo.length = 0;
}
function attacked(to, by) {
  for (const d of KNIGHT) if (!((to + d) & 0x88) && B[to + d] === 2 * by) return true;
  for (const d of [15, 17]) {
    const i = to - by * d;
    if (!(i & 0x88) && B[i] === by) return true;
  }
  for (let k = 0; k < 8; k++) {
    const d = ALL[k];
    let i = to + d;
    if (!(i & 0x88) && B[i] === 6 * by) return true;
    while (!(i & 0x88) && !B[i]) i += d;
    if (i & 0x88) continue;
    const p = B[i] * by;
    if (p === 5 || p === (k < 4 ? 4 : 3)) return true;
  }
  return false;
}
const inCheck = (color = side) => attacked(kings[color], -color);
// A move is from | to << 7 | promotion << 14.
function make(m) {
  const from = m & 127,
    to = (m >> 7) & 127,
    piece = B[from],
    type = piece * side,
    passant = type === 1 && to === ep;
  undo.push(m, piece, passant ? -side : B[to], castle, ep);
  if (passant) put(to - 16 * side, 0);
  put(from, 0);
  put(to, m >> 14 ? (m >> 14) * side : piece);
  if (type === 6 && Math.abs(to - from) === 2) {
    const right = to > from;
    put((from + to) / 2, 4 * side);
    put(right ? to + 1 : to - 2, 0);
  }
  castle &= ~((RIGHTS[from] || 0) | (RIGHTS[to] || 0));
  ep = type === 1 && Math.abs(to - from) === 32 ? (from + to) / 2 : -1;
  side = -side;
}
function unmake() {
  ep = undo.pop();
  castle = undo.pop();
  const captured = undo.pop(),
    piece = undo.pop(),
    m = undo.pop(),
    from = m & 127,
    to = (m >> 7) & 127;
  side = -side;
  put(from, piece);
  if (piece * side === 1 && to === ep) {
    put(to, 0);
    put(to - 16 * side, captured);
  } else put(to, captured);
  if (piece * side === 6 && Math.abs(to - from) === 2) {
    const right = to > from;
    put((from + to) / 2, 0);
    put(right ? to + 1 : to - 2, 4 * side);
  }
}
function legal(capturesOnly = false) {
  const list = [],
    king = kings[side],
    checked = inCheck();
  // Only these moves can leave the king in check; the others need no test.
  const risky = (from, to) =>
    checked ||
    from === king ||
    to === ep ||
    !((from - king) & 7) ||
    from >> 4 === king >> 4 ||
    !((from - king) % 15) ||
    !((from - king) % 17);
  const push = (from, to, promotion = 0) => {
    const m = from | (to << 7) | (promotion << 14);
    if (!risky(from, to)) return list.push(m);
    make(m);
    if (!attacked(kings[-side], side)) list.push(m);
    unmake();
  };
  for (let from = 0; from < 120; from++) {
    if (from & 0x88) continue;
    const type = B[from] * side;
    if (type <= 0) continue;
    if (type === 1) {
      const last = side > 0 ? 7 : 0,
        one = from + 16 * side;
      const pawn = (to) => {
        if (to >> 4 === last) for (const p of [5, 4, 3, 2]) push(from, to, p);
        else push(from, to);
      };
      if (!B[one] && (!capturesOnly || one >> 4 === last)) {
        pawn(one);
        if (!capturesOnly && from >> 4 === (side > 0 ? 1 : 6) && !B[one + 16 * side])
          push(from, one + 16 * side);
      }
      for (const to of [one - 1, one + 1])
        if (!(to & 0x88) && (B[to] * side < 0 || to === ep)) pawn(to);
      continue;
    }
    const slides = type > 2 && type < 6;
    for (const d of type === 2 ? KNIGHT : type === 3 ? DIAGONAL : type === 4 ? STRAIGHT : ALL) {
      let to = from + d;
      while (!(to & 0x88) && B[to] * side <= 0) {
        if (B[to] || !capturesOnly) push(from, to);
        if (B[to] || !slides) break;
        to += d;
      }
    }
    if (type === 6 && !capturesOnly && castle && !checked) {
      const own = side > 0 ? castle & 3 : castle >> 2;
      if (own & 1 && !B[from + 1] && !B[from + 2] && !attacked(from + 1, -side))
        push(from, from + 2);
      if (own & 2 && !B[from - 1] && !B[from - 2] && !B[from - 3] && !attacked(from - 1, -side))
        push(from, from - 2);
    }
  }
  return list;
}

// The generator must give the published node counts.
function perft(n) {
  const list = legal();
  if (n === 1) return list.length;
  let total = 0;
  for (const m of list) {
    make(m);
    total += perft(n - 1);
    unmake();
  }
  return total;
}
for (const [fen, counts] of [
  ['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -', [20, 400, 8902, 197281]],
  ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -', [48, 2039, 97862]],
  ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -', [14, 191, 2812, 43238]],
  ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq -', [6, 264, 9467]],
]) {
  load(fen);
  const before = key();
  counts.forEach((count, i) => assert.equal(perft(i + 1), count, `${fen} depth ${i + 1}`));
  assert.equal(key(), before);
}
done('Move generator gives the published counts');

// The app always promotes to a queen and names moves like this: e2e4, h7h8q.
const uci = (m) => square(m & 127) + square((m >> 7) & 127) + (m >> 14 ? 'q' : '');
const queening = (m) => m >> 14 === 0 || m >> 14 === 5;
const moves = () => legal().filter(queening);
function after(u, run) {
  const m = moves().find((m) => uci(m) === u);
  assert(m, 'illegal move ' + u);
  make(m);
  try {
    return run();
  } finally {
    unmake();
  }
}
const names = () => moves().map(uci);
const same = (a, b, text) => assert.deepEqual([...a].sort(), [...b].sort(), text);

// Mate search. Tables hold the number of moves proven to be enough, or not enough.
// `width`, `nodes` and `only` (a set of moves) limit White; then `false` means only "not found".
const proven = new Map(),
  refuted = new Map(),
  killer = [];
let width = Infinity,
  nodes = Infinity,
  only;
const STOP = Symbol('stop');
function mateIn(n) {
  const k = key();
  if (proven.get(k) <= n) return true;
  if (refuted.get(k) >= n) return false;
  if (--nodes < 0) throw STOP;
  const list = [];
  for (const m of legal()) {
    if (only && !only.has(uci(m))) continue;
    make(m);
    const check = inCheck();
    const replies = n > 1 || check ? legal().length : 0;
    if (check && !replies) {
      unmake();
      proven.set(k, 1);
      return true;
    }
    if (n > 1 && replies) list.push([m, check ? replies - 3 : replies]);
    unmake();
  }
  list.sort((a, b) => a[1] - b[1]);
  for (const [m] of list.slice(0, width)) {
    make(m);
    const ok = mated(n);
    unmake();
    if (ok) {
      proven.set(k, n);
      return true;
    }
  }
  refuted.set(k, n);
  return false;
}
// Black to move: is it mate now, or in at most n - 1 more white moves whatever Black plays?
function mated(n) {
  const list = legal();
  if (!list.length) return inCheck();
  if (n === 1) return false;
  const i = list.indexOf(killer[n]);
  if (i > 0) [list[0], list[i]] = [list[i], list[0]];
  for (const m of list) {
    make(m);
    const ok = mateIn(n - 1);
    unmake();
    if (!ok) {
      killer[n] = m;
      return false;
    }
  }
  return true;
}
const mating = (n) => names().filter((u) => after(u, () => mated(n)));

// Material search for the side to move: alpha-beta, then captures until the board is quiet.
// A draw counts as a loss for White: it is never a won piece.
const MATE = 1000,
  DRAW = -500,
  table = new Map();
const gain = (m) => 10 * (VALUE[Math.abs(B[(m >> 7) & 127])] + (m >> 14)) - Math.abs(B[m & 127]);
// Two kings with at most one knight or bishop: a draw.
function bare() {
  let minor = 0;
  for (const p of B) {
    const type = Math.abs(p);
    if (type === 1 || type === 4 || type === 5 || ((type === 2 || type === 3) && minor++)) return false;
  }
  return true;
}
function quiet(alpha, beta) {
  if (Math.abs(balance) <= 3 && bare()) return DRAW * side;
  const check = inCheck();
  let best = -MATE;
  if (!check) {
    best = balance * side;
    if (best >= beta) return best;
  }
  const list = legal(!check);
  if (check && !list.length) return -MATE;
  list.sort((a, b) => gain(b) - gain(a));
  for (const m of list) {
    make(m);
    const v = -quiet(-beta, -Math.max(alpha, best));
    unmake();
    if (v > best) best = v;
    if (best >= beta) break;
  }
  return best;
}
function search(depth, alpha, beta) {
  if (!depth) return quiet(alpha, beta);
  const list = legal();
  if (!list.length) return inCheck() ? -MATE - depth : DRAW * side;
  const k = key(),
    known = table.get(k);
  if (known?.depth >= depth) {
    if (known.low >= beta || known.low === known.high) return known.low;
    if (known.high <= alpha) return known.high;
  }
  const first = known?.move;
  list.sort((a, b) => (b === first) - (a === first) || gain(b) - gain(a));
  let best = -Infinity,
    move = 0,
    a = alpha;
  for (const m of list) {
    make(m);
    const v = -search(depth - 1, -beta, -a);
    unmake();
    if (v > best) {
      best = v;
      move = m;
    }
    if (v > a) a = v;
    if (a >= beta) break;
  }
  table.set(k, {
    depth,
    low: best > alpha ? best : -Infinity,
    high: best < beta ? best : Infinity,
    move,
  });
  return best;
}
// Whether White's result is at least `value`.
const reaches = (value, depth) =>
  side > 0 ? search(depth, value - 1, value) >= value : -search(depth, -value, 1 - value) >= value;

// King and pawn against king: white wins, indexed by side to move, white king, black king, pawn (0-63).
const wins = new Uint8Array(1 << 19);
const cell = (black, w, b, p) => (black << 18) | (w << 12) | (b << 6) | p;
{
  const near = Array.from({ length: 64 }, (_, a) =>
    Array.from({ length: 64 }, (_, b) => b).filter(
      (b) => a !== b && Math.abs((a & 7) - (b & 7)) < 2 && Math.abs((a >> 3) - (b >> 3)) < 2,
    ),
  );
  const touch = (a, b) => a === b || near[a].includes(b);
  const hits = (p, z) => z >> 3 === (p >> 3) + 1 && Math.abs((z & 7) - (p & 7)) === 1;
  const wide = (z) => (z >> 3) * 16 + (z & 7);
  // A new queen or rook wins unless Black takes it or is stalemated at once.
  const promotes = (w, b, z) => {
    if (touch(b, z) && !touch(w, z)) return false;
    return [5, 4].some((piece) => {
      load('8/8/8/8/8/8/8/8 b');
      put(wide(w), 6);
      put(wide(b), -6);
      put(wide(z), piece);
      return inCheck() || legal().length > 0;
    });
  };
  const positions = [];
  for (let w = 0; w < 64; w++)
    for (let b = 0; b < 64; b++)
      if (!touch(w, b))
        for (let p = 8; p < 56; p++) if (p !== w && p !== b) positions.push([w, b, p]);
  for (const [w, b, p] of positions)
    if (p > 47 && p + 8 !== w && p + 8 !== b && promotes(w, b, p + 8)) wins[cell(0, w, b, p)] = 1;
  for (let changed = true; changed;) {
    changed = false;
    for (const [w, b, p] of positions) {
      const white = cell(0, w, b, p),
        black = cell(1, w, b, p);
      if (!wins[white]) {
        const free = p + 8 !== w && p + 8 !== b;
        if (
          near[w].some((z) => z !== p && !touch(z, b) && wins[cell(1, z, b, p)]) ||
          (p < 48 && free && wins[cell(1, w, b, p + 8)]) ||
          (p < 16 && free && p + 16 !== w && p + 16 !== b && wins[cell(1, w, b, p + 16)])
        )
          changed = wins[white] = 1;
      }
      if (!wins[black]) {
        const list = near[b].filter((z) => !touch(z, w) && !hits(p, z));
        if (list.length ? list.every((z) => z !== p && wins[cell(0, w, z, p)]) : hits(p, b))
          changed = wins[black] = 1;
      }
    }
  }
}
function pawnWins() {
  const p = B.indexOf(1),
    small = (i) => (i >> 4) * 8 + (i & 7);
  return p >= 0 && !!wins[cell(side > 0 ? 0 : 1, small(kings[1]), small(kings[-1]), small(p))];
}
done('King and pawn table is ready');

const stalemate = () => !inCheck() && !legal().length;
const refutation = (p, [r]) => {
  assert(names().includes(r), p.id + ' illegal reply ' + r);
  return r;
};
const start = (p) => {
  load(p.f + ' w');
  table.clear();
};
const accepted = (p) => Object.entries({ [p.m]: p.d || [], ...p.alt });

const later = [];
// Replies that only delay a mate in 5 or 6. The search below does not go that deep.
const DELAYS = ['b3p3 a6a7 d8e7', 'b3p3 b5b6 d8e7', 'b3p3 a3a4 d8e7', 'b5p3 f5d4 a8a3'];
const count = { mates: 0, tactics: 0, endings: 0, good: 0, refuted: 0, equal: 0 };
for (const p of [...weekly, ...practice]) {
  start(p);
  const pieces = [...p.f.split(' ')[0]];
  assert.equal(pieces.filter((c) => c === 'K').length, 1, p.id);
  assert.equal(pieces.filter((c) => c === 'k').length, 1, p.id);
  assert(!/p/i.test(p.f.split('/')[0] + p.f.split('/')[7]), p.id + ' pawn on the last rank');
  assert(!inCheck(-1), p.id + ' Black is in check with White to move');
  const first = names();
  for (const u of [...Object.keys(p.x || {}), ...accepted(p).map(([u]) => u)])
    assert(first.includes(u), `${p.id} illegal first move ${u}`);
  for (const [u] of accepted(p)) assert(!p.x?.[u], `${p.id} ${u} is accepted and refused`);
  if (p.k === 'e') checkEnding(p);
  else if (p.k === 't') checkTactic(p);
  else checkMate(p);
}
assert.deepEqual([weekly.length, practice.length], [65, 400]);

function checkMate(p) {
  const n = +p.k[1];
  count.mates++;
  assert(n === 1 || !mateIn(n - 1), p.id + ' has a faster mate');
  const answers = accepted(p).map(([u]) => u);
  const all = mating(n);
  // The app accepts every mate in 1, listed or not.
  if (n > 1) same(answers, all, p.id + ' accepted first moves');
  else assert(all.includes(p.m), p.id);
  for (const [u, replies] of accepted(p))
    after(u, () => {
      if (n === 1) return;
      // Black plays every reply, except those that let White mate faster than the exercise says.
      same(
        replies.map(([r]) => r),
        names().filter((r) => n === 2 || !after(r, () => mateIn(1))),
        `${p.id} ${u} replies`,
      );
      for (const [r, next] of replies)
        after(refutation(p, [r]), () => {
          if (n === 2) return;
          const quick = mating(1);
          same(
            next.map(([a]) => a),
            mating(2).filter((a) => !quick.includes(a)),
            `${p.id} ${u} ${r}: accepted second moves`,
          );
          for (const [a, b] of next) after(a, () => refutation(p, [b]));
        });
    });
  let line = 0;
  assert.equal(p.l.length, 2 * n - 1, p.id + ' answer length');
  const walk = () => {
    if (line === p.l.length)
      return assert(inCheck() && !legal().length, p.id + ' answer is no mate');
    after(p.l[line++], walk);
  };
  walk();
  for (const u of names().filter((u) => !all.includes(u)))
    after(u, () => {
      const x = p.x[u];
      // Without an entry the app says "nu e destul", or names the stalemate.
      if (!x) return assert(practice.includes(p) || stalemate(), `${p.id} ${u} has no reply`);
      const at = `${p.id} ${u} code ${x[1]}`;
      assert(!DELAYS.includes(`${p.id} ${u} ${x[0]}`), at + ': only delays the mate');
      if (x[1] === 0)
        after(refutation(p, x), () => {
          // Slower than the exercise is still a mate: look one move further, up to three.
          assert(!mateIn(Math.min(n + 1, 3)), at + ': Black does not escape');
          count.refuted++;
        });
      else if (x[1] === 1) {
        assert(reaches(3, 3), at + ': White is not a piece ahead');
        count.good++;
      } else {
        assert.equal(x[1], 2, at);
        later.push([p, u, n]);
      }
    });
}
function checkTactic(p) {
  count.tactics++;
  const base = balance,
    target = p.l[2].slice(2),
    pinned = p.th === 'legare';
  const answers = Object.fromEntries(accepted(p));
  const wins = (a) => after(a, () => reaches(base + 2, 3));
  for (const u of names())
    after(u, () => {
      const replies = names();
      if (practice.includes(p)) {
        // The task is done by a check, or by a pawn attack on the pinned piece, when every reply
        // loses the named piece, also after it moves. The app must accept all these captures.
        const attack = pinned
          ? B[index(u.slice(2))] === 1 && sees(u.slice(2, 4), target)
          : inCheck();
        const works = replies.map((r) => {
          const at = r.slice(0, 2) === target ? r.slice(2) : target;
          return [r, after(r, () => names().filter((a) => a.slice(2, 4) === at && wins(a)))];
        });
        const does = attack && replies.length > 0 && works.every(([, captures]) => captures.length);
        assert.equal(u in answers, does, `${p.id} ${u} does the task: ${does}`);
        const flat = (list = []) => list.map(([r, c]) => r + ' ' + [...c].sort());
        if (does) same(flat(answers[u]), flat(works), `${p.id} ${u} captures`);
        return;
      }
      if (!answers[u]) return;
      // The weekly exercises store only the best defences; the others must lose a piece too.
      const stored = answers[u].map(([r]) => r);
      for (const r of replies.filter((r) => !stored.includes(r)))
        after(r, () => assert(reaches(base + 2, 4), `${p.id} ${u} ${r} wins no piece`));
      for (const [r, captures] of answers[u])
        after(r, () => {
          // A capture of any piece that wins one does the task.
          const good = names().filter((a) => B[index(a.slice(2))] < -1 && wins(a));
          same(captures, good, `${p.id} ${u} ${r} captures`);
        });
    });
  if (weekly.includes(p)) {
    for (const u of names().filter((u) => !answers[u])) {
      const x = p.x[u];
      after(u, () => {
        if (!x) return assert(stalemate(), `${p.id} ${u} has no reply`);
        if (x[1] === 1) {
          // A good move, not the best one: it wins a piece, but the task names the queen.
          assert(p.task && reaches(base + 2, 4) && !reaches(base + 5, 4), `${p.id} ${u} code 1`);
          refutation(p, x);
          count.good++;
          return;
        }
        assert.equal(x[1], 0, `${p.id} ${u}`);
        // Black escapes when no search finds a won piece.
        after(refutation(p, x), () => {
          assert(
            [2, 3, 4].every((d) => !reaches(base + 2, d)),
            `${p.id} ${u} ${x[0]}: Black does not escape`,
          );
          count.refuted++;
        });
      });
    }
    return;
  }
  // Code 3: the move forces mate or wins a piece, but skips the task.
  const equal = names().filter((u) => !answers[u] && after(u, () => reaches(base + 2, 4)));
  same(Object.keys(p.x), equal, p.id + ' other strong first moves');
  for (const u of equal) assert.equal(p.x[u][1], 3, p.id + u);
  count.equal += equal.length;
}
function checkEnding(p) {
  count.endings++;
  same(
    names().filter((u) => after(u, pawnWins)),
    [p.m],
    p.id + ' winning moves',
  );
  assert(!p.alt, p.id);
  let line = 0;
  const walk = () => {
    if (line === p.l.length) return;
    after(p.l[line++], () => {
      assert(pawnWins(), `${p.id} answer loses the win`);
      walk();
    });
  };
  walk();
  for (const u of names().filter((u) => u !== p.m))
    after(u, () => {
      if (!p.x[u]) return assert(stalemate(), `${p.id} ${u} has no reply`);
      assert.equal(p.x[u][1], 0, p.id + u);
      after(refutation(p, p.x[u]), () => assert(!pawnWins(), `${p.id} ${u} is still won`));
      count.refuted++;
    });
}
done(
  `${count.mates} mates, ${count.tactics} tactics and ${count.endings} endings are right; ` +
    `${count.refuted} replies refute, ${count.good} moves are good, ${count.equal} win without doing the task`,
);

// Code 2, "mat, dar mai târziu": find a forced mate that is longer than the exercise.
// White tries only its most forcing moves. That can miss a mate, but never invent one.
const PLANS = [
  [2, 2],
  [3, 6],
  [4, 12],
  [5, 6],
  [6, 6],
  [4, 2],
  [5, 12],
  [6, 8],
  [4, 99],
  [7, 3],
];
// Long mates: the number of moves, and all the moves White needs. Black still tries every reply.
const LONG = {
  'z1p1 f4d4': [6, 'e2f2 d4g4 f2h2 e2h2 d4f4 e2g2 f4h4 f2g2 g4b4 b4h4 g2h2 d4h4 d4b4 f4b4'],
  'z1p1 e2e6': [5, 'e6g6 f4h4 g6g3 f4f3 e6e2 e2g2 f3h3 g6g4 f4g4 e2h2 e6h6'],
  'z1p1 e2e5': [5, 'e5g5 f4h4 g5g8 g8g3 f4b4 b4h4 f4g4 e5h5 e5b5 b5h5'],
  'z1p1 e2e4': [5, 'e4e3 e3g3 f4h4 f4b4 b4h4'],
  'z1p2 d8d4': [5, 'd4d7 c6c8 d4g4 g4g7 a3b3 c6c7 c7c8 g4g8 d4d8'],
  'z1p2 a3a4': [5, 'd8d7 c6c8 d7g7 g7b7 c6h6 h6h8'],
  'z1p2 a3b3': [5, 'd8d7 c6c8 d7g7 g7b7 c6h6 h6h8'],
  'z1p2 a3b2': [5, 'd8d7 c6c8 d7g7 g7b7 c6h6 h6h8'],
  'z1p2 a3a2': [5, 'd8d7 c6c8 d7g7 g7b7 c6h6 h6h8'],
  'z1p4 d8d6': [
    6,
    'g3b3 b3f7 d6h6 b3b7 d6d8 d6d5 b7f7 d5h5 d6g6 f7h7 g3g5 a2b2 g3g6 a2b3 g6f6 a2a3 d6d7 b3b8 g3b8',
  ],
  'z1p4 d8d4': [5, 'a2b2 g3g5 d4h4 g3e5 e5e7 d4d8 d4d7 e5b8 e5e8 g3b8 g3h4 h4d8 h4h8 e5h8 d8d7'],
  'z1p4 d8d3': [5, 'a2b2 g3g5 d3h3 g3e5 e5e7 d3d8 d3d7 e5b8 e5e8 g3b8 g3h4 h4d8 h4h8 e5h8 d8d7'],
  'z1p4 d8d2': [5, 'a2b2 g3g5 d2h2 g3e5 e5e7 d2d8 d2d7 e5b8 e5e8 g3b8 g3h4 h4d8 h4h8 e5h8 d8d7'],
  'z1p4 d8d1': [5, 'a2b2 g3g5 d1h1 g3e5 e5e7 d1d8 d1d7 e5b8 e5e8 g3b8 g3h4 h4d8 h4h8 e5h8 d8d7'],
  'z1p4 g3b8': [
    6,
    'a2b2 b8b6 b6f6 d8h8 d8d7 b6b8 b8e5 e5h8 e5b8 e5e8 e5f6 d8d4 d4d5 e5e6 e6e8 e6f7',
  ],
  'z1p4 g3d6': [5, 'a2b2 d6f6 d8h8 d6e7 d8g8 e7h4 e7g5 d8d4 d4h4 e7h7 d8d7 d6b8'],
  'z1p4 g3g4': [6, 'a2a3 g4h4 h4e7 d8h8 g4g5 d8d7 g5g7 g5d8 g5e7 g5d5 d7f7'],
  'z1p4 g3b3': [
    7,
    'b3f7 d8h8 b3f3 a2b2 f3f1 f1a6 d8d7 a6a8 a6c8 f1f6 d8g8 f1h1 f1f7 f7g6 f1h3 f3f7 d8d5 d5d6 d5h5 d5d8 b2b3 f3f4 d5g5 f4h4 d5d7 f4f8 f4b8 f3a8 d7d6 f3f8 d6h6 f3b7 d6d8 h8g8 f4h2 f4f7 f4g5 h8h6 b3d5 d5h1 d5e6 e6g6 g5d8 d5e5 e5h8 e5b8 e5e8 e6e8',
  ],
  'z3p2 a6h6': [
    5,
    'h6b6 b6g1 b6b3 b3b4 b4b2 b3b2 c3c2 b3a3 b3b1 a3b2 b6b4 b2d2 b6b2 b6b1 b4a4 b6a6 a6a5 h6e6 e6b3 h6d6 d6a6 h6f8 f8a8 c3b3 h6h1 h1e1 h1g1 h1c1 d6a3 f8a3 h6c6 c6c2 c2a2 c2b2 c6c3 c3e1 c3b2 c6c1 c6h1 e1c1',
  ],
  'z3p2 a6g6': [
    5,
    'g6e4 e4e1 e4c2 c3b3 c2b2 c2a2 e4b4 b4b2 c2b3 c3c2 e4c4 c4b3 b4b1 b4a4 e4a4 a4a3 e4a8 a8a7 b4e1 g6f6 f6f1 e1c1 f6b2 f1e1 g6a6 a6a3 a3b2 g6c2 a6e2 e2b2 e2c2 a6f1 a6a2 a2c2 g6d6 d6a3 d6a6 f1f2 f2a7 f2b2 g6c6 c6c1 c6c2 c6c3 c3e1 g6g7 g7b2 g7g1',
  ],
  'z3p4 d4f6': [5, 'h3f5 f5h5 h3e6 f6e5 e6f7 e5f4 f6g5 h3g4 g4g7'],
  'z5p4 b6a6': [
    6,
    'e3e2 e2f2 d3h3 a6h6 a6a3 a3g3 a6g6 g6h6 e3f4 a6c6 a6a2 d3d1 c6h6 d3g3 c6c2 d3d6 d6g6 g6g5 d6d5 d5g5 h6h1 e3f3 d1h1 c6c5 c5g5 h1g1 e3f2',
  ],
  'z5p4 b6b3': [
    6,
    'e3e2 e2f2 d3h3 b3g3 e3f4 b3b2 d3d1 b3b4 e3f2 b4h4 d1h1 d1g1 g1h1 b4g4 e3f3 g4h4',
  ],
  'z5p4 b6b1': [5, 'e3f4 d3d2 b1h1 b1g1 d2h2 g1h1 d3h3 e3f2'],
  'z5p4 d3c3': [
    6,
    'e3e4 b6b2 c3c1 e3f3 c3c5 c5h5 c1h1 b6h6 e3f4 b2h2 b2g2 g2h2 c3c6 g2g5 c6h6 e3f2 c3h3',
  ],
  'z5p4 d3b3': [
    6,
    'e3e2 e2f2 b3h3 b6h6 b6b3 b3g3 b6g6 g3h3 g6h6 e3f3 f3f4 b6c6 c6h6 b3b1 b1h1 b3b2 c6c1 b2c2 b6b1 b3b6 g6g5 b6b5 b5g5 b2b5 b3d3 d3d5 c6c5 c5g5 h1g1 e3f4 e3f2 b2b1',
  ],
  'z5p4 d3a3': [6, 'e3e4 b6b2 a3a1 e3f4 b6c6 a3h3 e4f4 a3g3 c6h6 g3h3 e4f5 b6h6 e3f2'],
  'b3p5 e4d5': [
    6,
    'g7h7 f2e2 g7f7 b7b8 f7h7 e2f2 g7g8 b7c7 f2g3 g3h4 h4g3 g3g2 g3h3 g7g4 g4g8 g4f5',
  ],
  'b4p5 f1g1': [4, 'a7a8 a8e8 g1g2 g2e2 e2e8 h3h2 g1e1 e1e8 a8c8 e1e2 h3g2'],
  'b5p1 f7d6': [
    6,
    'e1e4 e4g6 g5f7 e4e8 e4h7 c2e4 d6f7 e1e8 c2h7 c2f5 f5h7 e8f8 e1e5 e5f5 f5g6 e5f6 f6g7 b1d1 d1d8 e1e6 e6f6 f6f8 c2b3',
  ],
  'b5p3 f7b7': [
    6,
    'f5d6 g8f8 g8e6 e6d7 e6e7 f5g7 b7g7 g8f7 g7a7 a7a8 f7d7 g7e6 g5f6 f6f7 e6g7 b7c7 b7e7 f8e8 f8f7 f7c7 e6e8 b7b8',
  ],
  'b5p3 a3b4': [5, 'f5d6 g8f8 f7e7 g8d5 d5d6 d6c7 d5d7 d7b7 f7f8 f5g7 g1f2 f2f1 f5h6'],
  'b3p1 d5c3': [
    6,
    'e7b7 c3d5 d5b6 d5c7 e7c7 c7b7 f2f3 b7b8 b7c7 b7d7 d7d8 d8a8 d5e7 b7b6 e7c8 f2g3 f1f2 f1g2 b7a7 a7a8',
  ],
  'z3p3 a6d6': [
    6,
    'd6g6 g6g7 g7e7 d6e7 f3g4 e7g7 g4g5 g4f5 d6f6 f5e6 f6e7 f5g6 f6d8 g6f7 f5f6 d6d8 e7e8 e7e6 g4h4 h4g4 f6g7',
  ],
};
function matesLater(p, u, n) {
  const long = LONG[p.id + ' ' + u];
  only = long && new Set(long[1].split(' '));
  for (const budget of long ? [Infinity] : [60, 1200])
    for (const [length, moves] of long ? [[long[0], Infinity]] : PLANS) {
      if (length <= n) continue;
      refuted.clear();
      killer.length = 0;
      width = moves;
      nodes = budget;
      load(p.f + ' w');
      try {
        if (after(u, () => mated(length))) return true;
      } catch (e) {
        if (e !== STOP) throw e;
      }
    }
  return false;
}
for (const [p, u, n] of later)
  assert(matesLater(p, u, n), `${p.id} ${u} code 2: no forced mate found`);
done(`${later.length} moves mate later`);
width = nodes = Infinity;
only = undefined;
refuted.clear();

// Hints: each text has a check, run for every accepted first move `u` from the start position.
// `on` gives the piece on a square: white in capitals, black in small letters.
const on = (s) => {
  const p = B[index(s)];
  return p > 0 ? TYPES[p].toUpperCase() : TYPES[-p];
};
const find = (letter) => {
  const list = [];
  for (let i = 0; i < 120; i++) if (!(i & 0x88) && on(square(i)) === letter) list.push(square(i));
  return list;
};
const to = (u) => u.slice(2, 4);
const by = (u) => on(u.slice(0, 2));
// Squares a piece attacks; a slider also looks through the pieces in `through`.
function sees(a, b, through = []) {
  const from = index(a),
    piece = B[from],
    type = Math.abs(piece),
    target = index(b);
  if (type === 1) return [15, 17].includes((target - from) * piece);
  if (type === 2) return KNIGHT.includes(target - from);
  const directions = type === 3 ? DIAGONAL : type === 4 ? STRAIGHT : ALL;
  return directions.some((d) => {
    let i = from + d;
    while (type < 6 && !(i & 0x88) && i !== target && (!B[i] || through.includes(square(i))))
      i += d;
    return i === target;
  });
}
const check = (u) => after(u, () => inCheck());
const every = (u, test) => after(u, () => names().every((r) => after(r, () => test(r))));
const takes = (u) => on(to(u));
// Some mate after each reply is given by this piece.
const ends = (u, piece) => every(u, () => mating(1).some((m) => by(m) === piece));
const mateOn = (u, s) => every(u, () => mating(1).some((m) => to(m) === s));
const fork = (u, piece, target) =>
  by(u) === piece && after(u, () => sees(to(u), find('k')[0]) && sees(to(u), target) && inCheck());
const sameFile = (a, b) => a[0] === b[0];
const second = (p, u) => (p.alt?.[u] || p.d).flatMap(([r, next]) => next.map(([a]) => [r, a]));
const allChecks = (p, u) =>
  check(u) && second(p, u).every(([r, a]) => after(u, () => after(r, () => check(a))));
const secondBy = (p, u, test) =>
  second(p, u).some(([r, a]) => after(u, () => after(r, () => test(a))));
// Moving `u` clears the line of another piece to the target, or to the king in front of it.
const opens = (u, target) => {
  const others = [...find('B'), ...find('R'), ...find('Q')].filter((s) => s !== u.slice(0, 2));
  const lined = () => others.filter((s) => sees(s, target, find('k')));
  const before = lined();
  return after(u, () => inCheck() && lined().some((s) => !before.includes(s)));
};
const HINTS = {
  'Caută toate șahurile. Doar unul e mat.': () => mating(1).length === 1,
  'Un turn închide coloana f. Celălalt ia coloana g.': (u) =>
    by(u) === 'R' && to(u)[0] === 'g' && find('R').some((s) => s[0] === 'f'),
  'Turnul de pe c6 păzește linia 6. Ia-i și linia 7.': (u) => on('c6') === 'R' && to(u)[1] === '7',
  'Turnul păzește linia 6. Dama ia linia 7.': (u) =>
    find('R').some((s) => s[1] === '6') && by(u) === 'Q' && to(u)[1] === '7',
  'Întâi turnul, apoi dama.': (u) => by(u) === 'R' && ends(u, 'Q'),
  'Cine ajunge pe linia 8?': (u) => to(u)[1] === '8',
  'Negrul va pune un turn în față. Te oprește?': (u) =>
    every(u, (r) => on(to(r)) === 'r' && mating(1).some((m) => to(m) === to(r))),
  'Calul negru vine în față. Îl poți lua?': (u) =>
    every(u, (r) => on(to(r)) === 'n' && mating(1).some((m) => to(m) === to(r))),
  'Pionul g7 atacă dama ta. Dă șah pe linia 8.': (u) =>
    on('g7') === 'p' && sees('g7', find('Q')[0]) && check(u) && to(u)[1] === '8',
  'Calul alb păzește g2.': () => sees(find('N')[0], 'g2'),
  'Ia o piesă cu șah.': (u) => 'nbrq'.includes(takes(u)) && check(u),
  'Calul alb păzește g7 și e7.': () => sees(find('N')[0], 'g7') && sees(find('N')[0], 'e7'),
  'Dama stă după regele tău. Ce e dacă regele pleacă?': (u) =>
    by(u) === 'K' && after(u, () => inCheck() && sees(find('Q')[0], find('k')[0])),
  'Dama și turnul stau pe aceeași coloană. Cine merge primul?': () =>
    find('R').some((s) => sameFile(s, find('Q')[0])),
  'Dama neagră păzește linia 8. Fă-o să ia o piesă.': (u) =>
    sees(find('q')[0], to(u)) && to(u)[1] === '8' && every(u, (r) => on(to(r)) === 'q'),
  'Nebunul negru păzește f8. Cum îl scoți de acolo?': (u) =>
    after('e7e8', () => names().includes(find('b').find((s) => sees(s, 'f8')) + 'f8')) &&
    every(u, (r) => on(to(r)) === 'b' && !sees(to(r), 'f8')),
  'Ia cu șah. Nebunul tău păzește e8.': (u) =>
    takes(u) !== ' ' && check(u) && find('B').some((s) => sees(s, 'e8')),
  'Două piese albe pe o coloană se ajută.': () =>
    [...find('R'), ...find('Q')].some((a, i, all) => all.some((b) => a !== b && sameFile(a, b))),
  'Ce e dacă dai dama?': (u) => by(u) === 'Q' && every(u, (r) => to(r) === to(u)),
  'Prima mutare nu e șah. Ia-i regelui o coloană.': (u) => !check(u) && by(u) === 'R',
  'Prima mutare nu e șah. Adu regele aproape.': (u) => !check(u) && by(u) === 'K',
  'Întâi dama dă șah. Unde rămâne regele?': (u) => by(u) === 'Q' && check(u),
  'Caută un șah cu calul. Ce mai atacă de acolo?': (u, p) => fork(u, 'N', to(p.l[2])),
  'Ce turn mută întâi? Celălalt termină.': (u) =>
    by(u) === 'R' &&
    every(u, () => mating(1).some((m) => by(m) === 'R' && m.slice(0, 2) !== to(u))),
  'Dama dă șah și atacă o piesă fără paznic.': (u, p) =>
    fork(u, 'Q', to(p.l[2])) && !attacked(index(to(p.l[2])), -1),
  'Ia un pion cu șah. Apoi dai doar șahuri.': (u, p) => takes(u) === 'p' && allChecks(p, u),
  'Pune regele față în față cu regele negru. Pionul așteaptă.': (u) =>
    by(u) === 'K' && index(find('k')[0]) - index(to(u)) === 32,
  'Dama dă șah și mai atacă ceva pe coloană.': (u, p) =>
    fork(u, 'Q', to(p.l[2])) && sameFile(to(u), to(p.l[2])),
  'Calul dă șah. Pe ce coloană vine apoi turnul?': (u) =>
    by(u) === 'N' && check(u) && every(u, () => mating(1).every((m) => by(m) === 'R')),
  'Calul dă șah și ia câmpurile regelui. Cine dă mat?': (u) => by(u) === 'N' && check(u),
  'Un turn dă șah. Apoi ajută celălalt turn. Nebunul termină.': (u, p) =>
    by(u) === 'R' &&
    check(u) &&
    secondBy(p, u, (a) => by(a) === 'R' && a.slice(0, 2) !== to(u) && ends(a, 'B')),
  'Calul pleacă cu șah. Ce piesă a ta e în spatele lui?': (u, p) =>
    by(u) === 'N' && opens(u, to(p.l[2])),
  'Regele merge înainte, pe partea unde nu e regele negru.': (u) =>
    to(u)[1] > u[1] && to(u)[0] > find('P')[0][0] && find('k')[0][0] < find('P')[0][0],
  'Turnul ia cu șah. Calul termină.': (u) =>
    by(u) === 'R' &&
    takes(u) !== ' ' &&
    check(u) &&
    every(u, () => mating(1).every((m) => by(m) === 'N')),
  'Turnul pleacă cu șah. Cine vede acum dama neagră?': (u) =>
    by(u) === 'R' && opens(u, find('q')[0]),
  'Poți da dama? Vezi turnul de pe g4.': (u) =>
    by(u) === 'Q' &&
    on('g4') === 'R' &&
    attacked(index(to(u)), -1) &&
    sees('g4', to(u), [u.slice(0, 2)]),
  'Caută furculița cu calul: regele și încă o piesă.': (u, p) => fork(u, 'N', to(p.l[2])),
  'Turnul și nebunul se ajută. Dai doar șahuri.': (u, p) => allChecks(p, u),
  'Regele merge pe partea unde trece de regele negru.': (u) =>
    by(u) === 'K' && to(u)[0] >= find('P')[0][0] && find('k')[0][0] < find('P')[0][0],
  'Prima mutare nu e șah. Regele și dama neagră stau pe o linie.': (u) =>
    !check(u) && after(u, () => sees(to(u), find('q')[0]) && sees(to(u), find('k')[0], find('q'))),
  'Dai un cal. Celălalt dă mat.': (u) =>
    by(u) === 'N' && attacked(index(to(u)), -1) && ends(u, 'N'),
  'Prima mutare nu e șah. Ce face apoi pionul h7?': (u) => !check(u) && mateOn(u, 'h8'),
  'Dă șah pe linia 7. Ce e după rege?': (u, p) =>
    check(u) &&
    to(u)[1] === '7' &&
    after(u, () => sees(to(u), to(p.l[2]), find('k')) && !sees(to(u), to(p.l[2]))),
  'Prima mutare nu e șah. Unde vrea să ajungă turnul?': (u) => !check(u) && by(u) === 'R',
  // The answer line ends with the king in front of the pawn.
  'Pionul vrea regele în fața lui.': (u, p) =>
    sameFile(to(p.l[2]), find('P')[0]) && to(p.l[2])[1] > find('P')[0][1],
  'Cine păzește h7? Gonește-l.': (u) =>
    find('n').some(
      (s) =>
        sees(s, 'h7') &&
        after(u, () => after(s + to(u), () => mating(1).some((m) => to(m) === 'h7'))),
    ),
  'Un cal poate ataca regele și dama.': (u) => fork(u, 'N', find('q')[0]),
  'Caută un șah cu calul. Regele să nu-l poată lua.': (u) =>
    by(u) === 'N' &&
    check(u) &&
    after(u, () => !names().some((r) => by(r) === 'k' && to(r) === to(u))),
  'Caută un șah cu turnul. Cum se apără regele negru?': (u) => by(u) === 'R' && check(u),
  'Întâi dama ia un pion. Apoi vine calul.': (u, p) =>
    by(u) === 'Q' && takes(u) === 'p' && secondBy(p, u, (a) => by(a) === 'N'),
  'Pionul e în pericol. Pe unde vine regele tău?': (u) =>
    by(u) === 'K' && after(u, () => !attacked(index(find('P')[0]), -1)),
  'Dă un șah cu dama. Cum răspunde negrul?': (u) => by(u) === 'Q' && check(u),
  'Ia o piesă cu dama. Ce poate face apoi negrul?': (u) => by(u) === 'Q' && takes(u) !== ' ',
};
// The practice hints share a few texts, with other squares and pieces.
const LETTER = { calul: 'N', nebunul: 'B', turnul: 'R', dama: 'Q', turn: 'R', damă: 'Q' };
const TEMPLATES = [
  [
    /^De unde atacă (\S+) de pe (..) și regele, și (\S+)\?$/,
    ([, piece, from, other]) =>
      (u, p) =>
        u.slice(0, 2) === from &&
        fork(u, LETTER[piece], to(p.l[2])) &&
        on(to(p.l[2])) === LETTER[other].toLowerCase(),
  ],
  [
    /^Vezi linia dintre (..) și (..)\. Ce pion atacă piesa de pe (..)\?$/,
    ([, slider, king, pinned]) =>
      (u) =>
        on(king) === 'k' &&
        sees(slider, pinned) &&
        sees(slider, king, [pinned]) &&
        by(u) === 'P' &&
        after(u, () => sees(to(u), pinned)),
  ],
  [
    /^Dă șah cu (\S+) de pe (..)\. Ce poate lua (\S+) acum\?$/,
    ([, piece, from, other]) =>
      (u, p) =>
        u.slice(0, 2) === from &&
        by(u) === LETTER[piece] &&
        check(u) &&
        (p.alt?.[u] || p.d).every(([r, answers]) =>
          after(u, () => after(r, () => answers.some((a) => by(a) === LETTER[other]))),
        ),
  ],
  [
    /^Caută toate șahurile\. După care câștigi (\S+) de pe (..)\?$/,
    ([, piece, target]) =>
      (u, p) =>
        check(u) && target === to(p.l[2]) && on(target) === LETTER[piece].toLowerCase(),
  ],
  [
    /^Vezi linia de la (..) la (..)\. Dă șah cu (\S+) din partea cealaltă\.$/,
    ([, king, behind, piece]) =>
      (u, p) =>
        on(king) === 'k' &&
        behind === to(p.l[2]) &&
        by(u) === LETTER[piece] &&
        check(u) &&
        after(u, () => !sees(to(u), behind) && sees(to(u), behind, [king])),
  ],
  [
    /^Calul de pe (..) apără (..)\. Atrage-l cu un șah de (\S+)!$/,
    ([, knight, guarded, piece]) =>
      (u) =>
        on(knight) === 'n' &&
        sees(knight, guarded) &&
        by(u) === LETTER[piece] &&
        check(u) &&
        sees(knight, to(u)) &&
        mateOn(u, guarded),
  ],
  [
    /^Calul de pe (..) apără (..)\. Fă-l să plece de acolo!$/,
    ([, knight, guarded]) =>
      (u) =>
        on(knight) === 'n' &&
        sees(knight, guarded) &&
        every(u, (r) => on(knight) === ' ' && !sees(to(r), guarded)),
  ],
  [
    /^Calul de pe (..) apără (..)\. Caută toate șahurile!$/,
    ([, knight, guarded]) =>
      (u) =>
        on(knight) === 'n' && sees(knight, guarded) && check(u),
  ],
  [
    /^Pionii închid regele\. Cum ajunge (\S+) pe ultima linie\?$/,
    ([, piece]) =>
      (u) =>
        by(u) === LETTER[piece] &&
        to(u)[1] === '8' &&
        ['7'].every((rank) => find('p').some((s) => s[1] === rank && sees(find('k')[0], s))),
  ],
  [
    /^Vezi coloana piesei de pe (..)\. Cine dă al doilea șah\?$/,
    ([, from]) =>
      (u) =>
        u.slice(0, 2) === from &&
        check(u) &&
        every(u, () => mating(1).some((m) => sameFile(m, from))),
  ],
  [
    /^Regele de pe (..) e închis\. Cum dai șah cu calul\?$/,
    ([, king]) =>
      (u) =>
        on(king) === 'k' && by(u) === 'N' && after(u, () => inCheck() && !legal().length),
  ],
  [
    /^Dă șah cu dama pe un câmp apărat de calul de pe (..)\.$/,
    ([, knight]) =>
      (u) =>
        on(knight) === 'N' && by(u) === 'Q' && check(u) && sees(knight, to(u)),
  ],
  [
    /^Fă un pas într-o parte\. Pe unde trece pionul de pe (..)\?$/,
    ([, pawn]) =>
      (u) =>
        on(pawn) === 'P' && by(u) === 'K' && to(u)[1] === u[1],
  ],
  [
    /^Ajută pionul de pe (..)\. Încotro merge regele\?$/,
    ([, pawn]) =>
      (u) =>
        on(pawn) === 'P' && by(u) === 'K',
  ],
  [
    // Only one king move may be on the pawn's file, ahead of it.
    /^Treci cu regele în fața pionului de pe (..)\.$/,
    ([, pawn]) =>
      (u) => {
        const ahead = (m) => by(m) === 'K' && sameFile(to(m), pawn) && to(m)[1] > pawn[1];
        return on(pawn) === 'P' && String(names().filter(ahead)) === u;
      },
  ],
];
const falseHints = [];
for (const p of [...weekly, ...practice]) {
  const template = TEMPLATES.find(([text]) => text.test(p.h));
  const test = HINTS[p.h] || template?.[1](p.h.match(template[0]));
  assert(test, `${p.id}: no check for the hint "${p.h}"`);
  start(p);
  for (const [u] of accepted(p)) if (!test(u, p)) falseHints.push(`${p.id} ${u}: ${p.h}`);
}
assert.deepEqual(falseHints, []);
// The king lesson ends with the king next to the pawn, so its texts must not say "in front of".
const lesson = lessons.find((L) => L.id === 'opozitia');
load(lesson.f);
if (!sameFile(to(lesson.l[2]), find('P')[0]))
  assert(!/(în|din) fața/.test([lesson.sub, ...lesson.cap, lesson.end]), lesson.id);
// Series titles: each one stands above ten exercises and must be true for all of them.
// A black piece between a white line piece and the king.
const pinned = (s) =>
  [...find('B'), ...find('R'), ...find('Q')].some(
    (a) => !sees(a, find('k')[0]) && sees(a, s) && sees(a, find('k')[0], [s]),
  );
const skewer = (u, target) =>
  after(u, () => inCheck() && !sees(to(u), target) && sees(to(u), target, find('k')));
const checks = () => names().filter(check);
const mateBy = (u, pieces) => every(u, () => mating(1).every((m) => pieces.includes(by(m))));
const pawnRank = (rank) => () => find('P')[0][1] === rank;
const TITLES = {
  furculita: {
    'Calul atacă două piese': (u, p) => fork(u, 'N', to(p.l[2])),
    'Șah cu calul': (u) => by(u) === 'N' && check(u),
    'Ce piesă dă șah?': (u) => check(u),
    'Alege piesa': () => new Set(names().map(by)).size > 2,
    'Atac dublu': (u, p) => fork(u, by(u), to(p.l[2])),
  },
  legare: {
    'Calul legat': (u, p) => on(to(p.l[2])) === 'n' && pinned(to(p.l[2])),
    'Vezi linia': (u, p) => pinned(to(p.l[2])),
    'Ce piesă e legată?': (u, p) => pinned(to(p.l[2])),
    'Alege pionul': (u) => by(u) === 'P' && find('P').length > 1,
    'Ia piesa legată': (u, p) => pinned(to(p.l[2])),
  },
  descoperit: {
    'Calul face loc': (u, p) => by(u) === 'N' && opens(u, to(p.l[2])),
    'Șah și atac': (u, p) => opens(u, to(p.l[2])),
    'Ce piesă dă șah?': (u) => check(u),
    'Cine face loc?': (u, p) => opens(u, to(p.l[2])),
    'Fă loc și atacă': (u, p) => opens(u, to(p.l[2])),
  },
  frigare: {
    'Șah prin rege': (u, p) => skewer(u, to(p.l[2])),
    'Ce e după rege?': (u, p) => skewer(u, to(p.l[2])),
    'Linii și diagonale': (u, p) => skewer(u, to(p.l[2])),
    'Alege linia': (u, p) => skewer(u, to(p.l[2])),
    'Ia piesa din spate': (u, p) => skewer(u, to(p.l[2])),
  },
  aparator: {
    'Cine apără câmpul?': (u, p) => sees(p.l[1].slice(0, 2), to(p.l[2])),
    'Atrage calul': (u) => every(u, (r) => by(r) === ' ' && to(r) === to(u)),
    'Dai o piesă cu șah': (u) => check(u) && attacked(index(to(u)), -1),
    'Caută și alte șahuri': () => checks().length > 1,
    'Scapă de paznic': (u, p) => on(p.l[1].slice(0, 2)) === 'n' && sees(p.l[1].slice(0, 2), to(p.l[2])),
  },
  ultima: {
    'Mat în 1': (u) => mating(1).includes(u),
    'Două atacuri la rând': (u) => check(u) && every(u, () => mating(1).length > 0),
    'Turnuri și dame': (u) => 'QR'.includes(by(u)) && mateBy(u, 'QR'),
    'Iei cu șah': (u) => takes(u) !== ' ' && check(u),
    'Mat în 2': (u) => !mating(1).length && every(u, () => mating(1).length > 0),
  },
  sufocat: {
    'Mat cu calul': (u) => by(u) === 'N' && mating(1).includes(u),
    'Dai dama': (u) => by(u) === 'Q' && every(u, (r) => to(r) === to(u)),
    'Capcana de la margine': () => /[ah]|[18]$/.test(find('k')[0]),
    'Caută săritura': (u) => ends(u, 'N'),
    'Închide regele': (u) => mateBy(u, 'N'),
  },
  opozitia: Object.fromEntries([6, 5, 4, 3, 2].map((n) => ['Pion pe linia ' + n, pawnRank('' + n)])),
};
const falseTitles = [];
lessons.forEach((L, i) =>
  groups[i].forEach((id, n) => {
    const title = L.series[Math.floor(n / 10)],
      p = practice.find((q) => q.id === id);
    const test = TITLES[L.id][title];
    assert(test, `${L.id}: no check for the title "${title}"`);
    start(p);
    if (!test(p.m, p)) falseTitles.push(`${id}: ${title}`);
  }),
);
assert.deepEqual(falseTitles, []);
// Theme names, shown after the answer.
const THEMES = {
  furculiță: (u, p) => fork(u, by(u), to(p.l[2])),
  'atac dublu': (u, p) => fork(u, by(u), to(p.l[2])),
  'atac descoperit': (u, p) => opens(u, to(p.l[2])),
  'atac prin rege': (u, p) =>
    after(u, () => sees(to(u), to(p.l[2]), find('k')) && !sees(to(u), to(p.l[2]))),
  sacrificiu: (u) => after(u, () => names().some((r) => to(r) === to(u))),
  'mutare liniștită': (u) => !check(u),
  'mat sufocat': (u, p) => mates(u, p, (m) => by(m) === 'N'),
  'ultima linie': (u, p) =>
    mates(u, p, (m) => 'QR'.includes(by(m)) && to(m)[1] === '8' && find('k')[0][1] === '8'),
  legare: (u, p) => after(u, () => pinned(p.l[1].slice(0, 2)) || pinned(to(p.l[2]))),
  opoziție: (u) => by(u) === 'K' && index(find('k')[0]) - index(to(u)) === 32,
  'regele merge înainte': (u) => by(u) === 'K' && to(u)[1] > u[1],
  'drumul regelui': (u, p) => by(u) === 'K' && by(p.l[0]) === 'K' && p.l[2].startsWith(to(u)),
  // The king guards the pawn; after another king move the black king can attack it.
  'apără pionul la timp': (u) => {
    const pawn = find('P')[0],
      lost = () => names().some((r) => after(r, () => sees(find('k')[0], pawn)));
    return (
      after(u, () => sees(to(u), pawn)) &&
      names().some((o) => o !== u && by(o) === 'K' && after(o, lost))
    );
  },
  // Without the rook or without the knight it is no mate.
  'mat cu turnul și calul': (u) =>
    every(u, () =>
      mating(1).every((m) =>
        after(m, () =>
          ['R', 'N'].every((letter) => {
            const i = index(find(letter)[0]),
              piece = B[i];
            put(i, 0);
            const mate = inCheck() && !legal().length;
            put(i, piece);
            return !mate;
          }),
        ),
      ),
    ),
  // The guard of the mate square leaves it.
  'îndepărtarea apărătorului': (u, p) => {
    const [, reply, last] = p.l,
      guards = (s) => sees(s, to(last));
    return guards(reply.slice(0, 2)) && after(u, () => after(reply, () => !guards(to(reply))));
  },
  'șah și câștig de damă': (u, p) =>
    check(u) && after(u, () => after(p.l[1], () => takes(p.l[2]) === 'q')),
  'regele și pionul': (u, p) => p.f.replace(/[^a-z]/gi, '').length === 3 && find('P').length === 1,
};
const mates = (u, p, test) =>
  p.k === 'm1' ? test(u) : every(u, () => mating(1).every((m) => test(m)));
const falseThemes = [];
for (const p of [...weekly, ...practice]) {
  start(p);
  assert(!p.th || THEMES[p.th], `${p.id}: no check for the theme "${p.th}"`);
  if (p.th && !THEMES[p.th](p.m, p)) falseThemes.push(p.id + ' ' + p.th);
}
assert.deepEqual(falseThemes, []);
// Day titles. The first three exercises of a day in week 1 are a warm-up.
const DAYS = {
  Scara: (p) =>
    p.k === 'm1' ||
    ('QR'.includes(by(p.m)) &&
      every(p.m, () => mating(1).some((m) => 'QR'.includes(by(m)) && m.slice(0, 2) !== to(p.m)))),
  'Ultima linie': (p) => THEMES['ultima linie'](p.m, p),
  'Dama și ajutorul ei': (p) => mates(p.m, p, (m) => by(m) === 'Q'),
  Sacrificiul: (p) => p.k === 'm1' || THEMES.sacrificiu(p.m),
  'De toate': () => true,
  Concurs: () => true,
};
const falseDays = [];
weeks.forEach((w, i) => {
  assert.equal(w.n, 'Săptămâna ' + (i + 1));
  for (const d of w.d) {
    // Without a title the app shows "Mat, tactică și final".
    const kinds = new Set(d.p.map((p) => p.k[0]));
    if (!d.n && kinds.size < 3) falseDays.push(d.p[0].id + ' mate, tactic and ending');
    assert(!d.n || DAYS[d.n], `no check for the day title "${d.n}"`);
    for (const p of d.p) {
      start(p);
      if (d.n && !DAYS[d.n](p)) falseDays.push(p.id + ' ' + d.n);
    }
  }
});
assert.deepEqual(falseDays, []);
done('Hints, titles and theme names are true');

// The task sentence, the answer line and its Romanian text.
const ROMANIAN = { P: '', N: 'C', B: 'N', R: 'T', Q: 'D', K: 'R' };
function san(u) {
  const piece = by(u).toUpperCase(),
    takes = on(to(u)) !== ' ' || (piece === 'P' && u[0] !== u[2]);
  let from = piece === 'P' && takes ? u[0] : '';
  if (piece !== 'P') {
    const twins = names().filter((o) => o !== u && to(o) === to(u) && by(o) === by(u));
    if (twins.length)
      from = twins.every((o) => o[0] !== u[0])
        ? u[0]
        : twins.every((o) => o[1] !== u[1])
          ? u[1]
          : u.slice(0, 2);
  }
  const end = after(u, () => (!inCheck() ? '' : legal().length ? '+' : '#'));
  return ROMANIAN[piece] + from + (takes ? 'x' : '') + to(u) + (u[4] ? '=D' : '') + end;
}
const falseTexts = [];
for (const p of [...weekly, ...practice, ...lessons]) {
  start(p);
  const texts = [],
    walk = (i) => {
      if (i === p.l.length) return;
      texts.push(san(p.l[i]));
      after(p.l[i], () => walk(i + 1));
    };
  walk(0);
  if (String(texts) !== String(p.s)) falseTexts.push(`${p.id}: ${p.s} is ${texts}`);
  if (lessons.includes(p)) continue;
  // The answer starts with the main move and follows the branches the app plays.
  let branch = p.d;
  if (p.l[0] !== p.m) falseTexts.push(`${p.id}: the answer starts with ${p.l[0]}`);
  for (let i = 1; p.k > 'm1' && i < p.l.length; i += 2) {
    const reply = branch.find(([r]) => r === p.l[i]),
      next = reply?.[1]?.map((a) => [].concat(a)).filter(([a]) => a === p.l[i + 1]);
    // The last move of a mate is free: the walk above has shown the mate.
    if (!reply || next?.length === 0)
      falseTexts.push(`${p.id}: the app does not play ${p.l[i]} ${p.l[i + 1]}`);
    branch = next?.map(([, r]) => [r]) || [];
  }
  const target = p.k === 't' && to(p.l[2]);
  const task =
    p.k !== 't' || (weekly.includes(p) && !p.task)
      ? undefined
      : weekly.includes(p)
        ? on(target) === 'q' && 'Câștigă dama neagră'
        : p.th === 'legare'
          ? 'Atacă piesa legată cu un pion și câștig-o'
          : 'nbrq'.includes(on(target)) && 'Dă șah și câștigă piesa de pe ' + target;
  if (p.task !== task) falseTexts.push(`${p.id}: the task is "${p.task}", not "${task}"`);
}
assert.deepEqual(falseTexts, []);
done('Tasks and answers are true');
