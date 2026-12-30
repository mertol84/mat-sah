// Checks data/endings.js with its own solver. The tables use neither vendor/chess.js nor src/ai.js.
const fs = require('node:fs'),
  vm = require('node:vm'),
  assert = require('node:assert/strict');

// Squares are 0..63 (a1 = 0, h8 = 63). NONE stands for a missing second piece.
const NONE = 64;
const all = Array.from({ length: 64 }, (_, i) => i);
const at = (s) => 'abcdefgh'.indexOf(s[0]) + 8 * (s[1] - 1);
const name = (s) => 'abcdefgh'[s & 7] + (1 + (s >> 3));
const dist = (a, b) => Math.max(Math.abs((a & 7) - (b & 7)), Math.abs((a >> 3) - (b >> 3)));
const line = [[1, 0], [-1, 0], [0, 1], [0, -1]]; // prettier-ignore
const slant = [[1, 1], [1, -1], [-1, 1], [-1, -1]]; // prettier-ignore
const jump = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]; // prettier-ignore
const rays = {};
for (const [type, dirs, far] of [
  ['k', [...line, ...slant], 1],
  ['n', jump, 1],
  ['r', line, 7],
  ['b', slant, 7],
  ['q', [...line, ...slant], 7],
  ['-', [], 0],
])
  rays[type] = [...all, NONE].map((s) =>
    dirs.map(([dx, dy]) => {
      const ray = [];
      for (let i = 1, x = (s & 7) + dx, y = (s >> 3) + dy; i <= far; i++, x += dx, y += dy)
        if (x >= 0 && x < 8 && y >= 0 && y < 8) ray.push(x + 8 * y);
        else break;
      return ray;
    }),
  );
const near = rays.k.map((r) => r.flat());
const between = new Uint8Array(65 * 65 * 65),
  sees = {};
for (const type in rays) {
  sees[type] = new Uint8Array(65 * 65);
  for (const a of all)
    for (const ray of rays[type][a])
      ray.forEach((b, i) => {
        sees[type][a * 65 + b] = 1;
        for (const c of ray.slice(0, i)) between[(a * 65 + b) * 65 + c] = 1;
      });
}
const hits = (type, a, b, x, y) =>
  sees[type][a * 65 + b] && !between[(a * 65 + b) * 65 + x] && !between[(a * 65 + b) * 65 + y];

// The board has 8 symmetries. They bring the black king into the triangle a1-d1-d4.
const turns = all.slice(0, 8).map((t) =>
  [...all, NONE].map((s) => {
    if (s === NONE) return s;
    const x = t & 1 ? 7 - (s & 7) : s & 7,
      y = t & 2 ? 7 - (s >> 3) : s >> 3;
    return t & 4 ? y + 8 * x : x + 8 * y;
  }),
);
const triangle = all.filter((s) => (s & 7) < 4 && s >> 3 <= (s & 7));
const home = all.map((s) => turns.findIndex((t) => triangle.includes(t[s])));
const slot = all.map((s) => triangle.indexOf(s));
const pack = (t, b, w, p, q) => ((slot[t[b]] * 64 + t[w]) * 65 + t[p]) * 65 + t[q];
function index(b, w, p, q) {
  const t = turns[home[b]],
    id = pack(t, b, w, p, q),
    c = t[b];
  return c % 9 ? id : Math.min(id, pack(turns[4], c, t[w], t[p], t[q]));
}

// King and one or two pieces against a king. Values: 0 = no win, otherwise 1 + plies to mate.
const cache = {};
function table(P, Q = '-') {
  if (cache[P + Q]) return cache[P + Q];
  const size = triangle.length * 64 * 65 * 65,
    white = new Uint8Array(size),
    black = new Uint8Array(size),
    levels = Array.from({ length: 256 }, () => []);
  const placed = (b, w, p, q) =>
    b !== p && b !== q && w !== p && w !== q && p !== q && dist(b, w) > 1;
  const check = (b, w, p, q) => hits(P, p, b, w, q) || hits(Q, q, b, w, p);
  // Black to move: 0 if one legal move escapes, otherwise 1 + the longest defence.
  function lost(b, w, p, q) {
    let worst = 0;
    for (const z of near[b]) {
      if (dist(z, w) < 2) continue;
      let v;
      if (z === p) {
        if (hits(Q, q, z, w, NONE)) continue;
        v = Q === '-' ? 0 : table(Q).white(z, w, q);
      } else if (z === q) {
        if (hits(P, p, z, w, NONE)) continue;
        v = table(P).white(z, w, p);
      } else {
        if (check(z, w, p, q)) continue;
        v = white[index(z, w, p, q)];
      }
      if (!v) return 0;
      worst = Math.max(worst, v);
    }
    return worst ? worst + 1 : +!!check(b, w, p, q);
  }
  const mark = (values, v, b, w, p, q) => {
    const id = index(b, w, p, q);
    if (values[id]) return;
    values[id] = v;
    levels[v].push(id);
  };
  const seconds = Q === '-' ? [NONE] : all;
  for (const b of triangle)
    for (const w of all)
      for (const p of all)
        for (const q of seconds)
          if (placed(b, w, p, q) && check(b, w, p, q) && lost(b, w, p, q) === 1)
            mark(black, 1, b, w, p, q);
  levels.forEach((ids, v) => {
    for (const id of ids) {
      const q = id % 65,
        p = Math.floor(id / 65) % 65,
        w = Math.floor(id / 4225) % 64,
        b = triangle[Math.floor(id / 270400)];
      if (v % 2) {
        // Without captures or pawns, every white move can be taken back along the same path.
        const before = (w, p, q) => {
          if (placed(b, w, p, q) && !check(b, w, p, q)) mark(white, v + 1, b, w, p, q);
        };
        for (const z of near[w]) before(z, p, q);
        for (const ray of rays[P][p])
          for (const z of ray) {
            if (z === b || z === w || z === q) break;
            before(w, z, q);
          }
        for (const ray of rays[Q][q])
          for (const z of ray) {
            if (z === b || z === w || z === p) break;
            before(w, p, z);
          }
      } else
        for (const z of near[b])
          if (placed(z, w, p, q) && !black[index(z, w, p, q)]) {
            const d = lost(z, w, p, q);
            if (d) mark(black, d, z, w, p, q);
          }
    }
  });
  return (cache[P + Q] = {
    placed,
    check,
    seconds,
    white: (b, w, p, q = NONE) => white[index(b, w, p, q)],
    black: (b, w, p, q = NONE) => black[index(b, w, p, q)],
    longest: white.reduce((a, b) => Math.max(a, b)) >> 1,
  });
}

// King and pawn against king: 1 = White wins. Solved from rank 7 down, because pushes are final.
const pawnWhite = new Uint8Array(1 << 18),
  pawnBlack = new Uint8Array(1 << 18);
const key = (b, w, p) => (p * 64 + w) * 64 + b;
const guards = (p, z) => dist(p, z) === 1 && (z === p + 7 || z === p + 9);
const pawnPlaced = (b, w, p) => b !== p && w !== p && dist(b, w) > 1;
const blackSteps = (b, w, p) => near[b].filter((z) => dist(z, w) > 1 && !guards(p, z));
function whiteSteps(b, w, p) {
  const steps = near[w].filter((z) => z !== p && dist(z, b) > 1).map((z) => [w, z]);
  const free = (z) => z !== w && z !== b;
  if (free(p + 8)) {
    steps.push([p, p + 8]);
    if (p < 16 && free(p + 16)) steps.push([p, p + 16]);
  }
  return steps;
}
const pushed = (b, w, z) =>
  z < 56 ? pawnBlack[key(b, w, z)] : +!!(table('q').black(b, w, z) || table('r').black(b, w, z));
const wins = (b, w, p, [from, to]) => (from === w ? pawnBlack[key(b, to, p)] : pushed(b, w, to));
const escapes = (b, w, p, z) => z === p || !pawnWhite[key(z, w, p)];
for (let p = 55; p > 7; p--) {
  let changed = true;
  while (changed) {
    changed = false;
    for (const w of all)
      for (const b of all) {
        if (!pawnPlaced(b, w, p)) continue;
        const id = key(b, w, p);
        if (!pawnWhite[id] && !guards(p, b))
          if (whiteSteps(b, w, p).some((m) => wins(b, w, p, m))) pawnWhite[id] = changed = true;
        if (!pawnBlack[id]) {
          const steps = blackSteps(b, w, p);
          if (steps.length ? !steps.some((z) => escapes(b, w, p, z)) : guards(p, b))
            pawnBlack[id] = changed = true;
        }
      }
  }
}

// Known results: Stockfish counts 111282 king and pawn wins on files a-d; the longest mates are
// 10 moves with a queen, 16 with a rook, 19 with two bishops and 33 with bishop and knight.
let pawnWins = 0;
for (const p of all.slice(8, 56))
  if ((p & 7) < 4)
    for (let id = p << 12; id < (p + 1) << 12; id++) pawnWins += pawnWhite[id] + pawnBlack[id];
assert.equal(pawnWins, 111282);
for (const [types, longest] of [
  ['q', 10],
  ['r', 16],
  ['bb', 19],
  ['bn', 33],
])
  assert.equal(table(...types).longest, longest, types);

// The real lesson code, without a page. Replies wait in a queue.
const { Chess } = require('../vendor/chess.js');
let seed = 1;
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const page = {},
  queue = [];
let board, actions;
const context = vm.createContext({
  Chess,
  Board: (_, handlers) => (board = { ...handlers, set() {}, draw() {} }),
});
vm.runInContext('Math.random = random', Object.assign(context, { random }));
for (const file of [
  'data/tactics.js',
  'data/openings.js',
  'data/endings.js',
  'src/game.js',
  'src/lessons.js',
])
  vm.runInContext(fs.readFileSync(file, 'utf8').replace('const defend', 'let defend'), context);
const { ENDINGS, PAWNS, defend } = vm.runInContext('({ ENDINGS, PAWNS, defend })', context);
const setDefend = vm.runInContext('(f) => (defend = f)', context);
const state = { lessons: {}, results: {} };
const lessons = context.createLessons({
  $: (id) => (page[id] ??= { style: {} }),
  state,
  store() {},
  ago: () => '2025-01-01',
  log() {},
  snd: { mv() {}, ok() {}, no() {} },
  fen: (f) => f + ' w - - 0 1',
  mv: (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: 'q' }),
  nt: (t) => t,
  pc() {},
  shell() {},
  view() {},
  wait: (f) => queue.push(f),
  go() {},
  setActions: (a) => (actions = a),
});
const said = () => page['#msg'].innerHTML;

// Pawn lessons: every pupil move is the only one that keeps the result.
const parse = (f) => {
  const at = {};
  f.split('/').forEach((row, r) => {
    let x = 0;
    for (const c of row)
      if (c > '0' && c < '9') x += +c;
      else (at[c] ??= []).push(x++ + 8 * (7 - r));
  });
  return at;
};
const story = {};
for (const o of PAWNS) {
  const start = parse(o.f);
  let [b, w, p, queen] = [start.k[0], start.K[0], start.P[0], false];
  const states = (story[o.id] = [{ b, w, p }]);
  o.m.split(' ').forEach((san, ply) => {
    const white = ply % 2 === 0,
      to = at(san.match(/[a-h][1-8]/)[0]);
    let options, good;
    if (white) {
      options = whiteSteps(b, w, p).map(([a, z]) => [a, z]);
      good = options.filter((m) => wins(b, w, p, m));
      if (o.me === 'b')
        assert(
          options.some(([, z]) => z === to),
          o.id + ' ' + san,
        );
      else assert.deepEqual(good, [[san[0] === 'K' ? w : p, to]], o.id + ' ' + san);
      if (san[0] === 'K') w = to;
      else p = to;
      queen = san.endsWith('=Q');
    } else {
      options = near[b].filter((z) =>
        queen ? dist(z, w) > 1 && !hits('q', p, z, w, NONE) : blackSteps(b, w, p).includes(z),
      );
      good = options.filter((z) =>
        queen ? z === p || !table('q').white(z, w, p) : escapes(b, w, p, z),
      );
      if (o.me === 'w') assert(options.includes(to), o.id + ' ' + san);
      else assert.deepEqual(good, [to], o.id + ' ' + san);
      b = to;
    }
    states.push({ b, w, p });
  });
}

// Captions. Each sentence is a fact with a check here, or advice that no machine can check.
const corner = (p, size = 7 - (p >> 3)) =>
  [p, p - size, p - size + 8 * size, p + 8 * size].map(name).join();
const inside = (b, p) => {
  const rank = Math.max(2, p >> 3);
  return Math.abs((b & 7) - (p & 7)) <= 7 - rank && b >> 3 >= rank;
};
const shade = (s) => (s + (s >> 3)) % 2;
const opposed = ({ b, w }) => Math.abs(b - w) === 16;
const pawnStates = [];
for (const p of all.slice(8, 56))
  for (const w of all) for (const b of all) if (pawnPlaced(b, w, p)) pawnStates.push([b, w, p]);
const lone = (types, test) => {
  const t = table(...types),
    q = types[1] ? all : [NONE];
  return triangle.every((b) =>
    all.every((w) =>
      all.every((p) => q.every((q) => !t.placed(b, w, p, q) || test(t, b, w, p, q))),
    ),
  );
};
// Take the white king off every mate: the black king must get a move.
const needsKing = (types) =>
  lone(
    types,
    (t, b, w, p, q) => t.black(b, w, p, q) !== 1 || near[b].some((z) => !t.check(z, NONE, p, q)),
  );
const steps = (b, attacked) => near[b].filter((z) => !attacked(z));
const ladder = (types) => {
  // One piece holds rank 5, the other checks on rank 6: the king on rank 6 must go to rank 7.
  const [P, Q] = types;
  return [40, 41, 42, 43].every((b) =>
    steps(b, (z) => hits(Q, 39, z, 47, NONE) || hits(P, 47, z, 39, NONE)).every(
      (z) => z >> 3 === 6,
    ),
  );
};
const wall = (b1, b2, from) => {
  const seen = new Set([from]);
  for (const x of seen)
    for (const z of near[x])
      if (z === b1 || z === b2) {
        if (!hits('b', z === b1 ? b2 : b1, z, NONE, NONE)) return false;
      } else if (!hits('b', b1, z, b2, NONE) && !hits('b', b2, z, b1, NONE)) seen.add(z);
  return seen;
};
const oppositionCheck = lone('r', (t, b, w, p) => {
  const file = Math.abs(b - w) === 16 && p >> 3 === b >> 3,
    rank = Math.abs(b - w) === 2 && b >> 3 === w >> 3 && (p & 7) === (b & 7);
  if (!(file || rank) || dist(p, b) < 2 || !t.check(b, w, p, NONE)) return true;
  return near[b].every((z) => dist(z, w) < 2 || t.check(z, w, p, NONE) || dist(z, w) === 3);
});
const seventh = (files, close) => {
  // White has just pushed to rank 7 without check, with the king next to the new square.
  const seen = pawnStates.filter(
    ([b, w, p]) =>
      p >> 3 === 6 &&
      files.includes(name(p)[0]) &&
      dist(w, p) === 1 &&
      w !== p - 8 &&
      !guards(p, b) &&
      !guards(p - 8, b) &&
      b !== p - 8 &&
      dist(b, p + 8) <= close,
  );
  return seen.filter((s) => pawnBlack[key(...s)]).length / seen.length;
};
// A step of a mate is a rule: it gives every move that fits the sentence, or none when it is not its
// turn. `follow` plays the rules and gives the walk: each position with its moves and what comes next.
const rule = (moves, proof = () => true) => ({ moves, proof });
const rank = (s) => s >> 3;
const file = (s) => s & 7;
const knight = (a, b) => sees.n[a * 65 + b] === 1;
const closest = (list, f) => {
  const best = Math.min(...list.map(f));
  return list.filter((x) => f(x) === best);
};
const far = (m) => dist(m.to, m.b) > 2;
// Two pieces on the stairs: one keeps the rank below the king, the other checks.
const keeper = ({ b, units }) => units.find((u) => rank(u.s) === rank(b) - 1);
const guard = (fits) =>
  rule((g) => (keeper(g) ? [] : g.men.filter((m) => rank(m.to) === rank(g.b) - 1 && fits(m))));
const stairs = (fits) =>
  rule((g) =>
    g.men.filter((m) => keeper(g) && m.from !== keeper(g).s && rank(m.to) === rank(g.b) && fits(m)),
  );
const flee = (fits) =>
  rule((g) =>
    g.men.filter(
      (m) => dist(m.from, g.b) === 1 && rank(m.to) === rank(m.from) && far(m) && fits(m),
    ),
  );
const apart = ({ units: [p, q] }) => file(p.s) !== file(q.s);
const climbs = ({ walk }) =>
  walk.every(
    ({ b, next, mates }) =>
      next.every(({ node }) => rank(node.b) >= rank(b)) && (!mates.length || rank(b) === 7),
  );
// After a check the king goes up, so the piece that checked keeps the new rank and the other moves.
const inTurn = ({ walk }) =>
  walk.every(({ b, next }) =>
    next.every(({ move, node }) => rank(move.to) !== rank(b) || rank(node.b) === rank(b) + 1),
  );
const stalemates = ({ walk }) =>
  walk.some((g) => whiteMoves(g).some((m) => !replies(m).length && !watched(m, m.b)));
const cornered = ({ walk }) => walk.every((g) => ['a8', 'b8'].includes(name(g.b)));
const kingTo = ({ w, king }, s) => king.filter((m) => dist(m.w, at(s)) < dist(w, at(s)));
const checkAndMate = (ready) =>
  rule(
    (g) => (!ready(g) ? [] : g.mates.length ? g.mates : g.men.filter((m) => watched(m, m.b))),
    ({ walk }) =>
      walk.every(({ next }) =>
        next.every(({ move, node }) => node.mates.every((m) => m.from !== move.to)),
      ),
  );
// The squares that the black king can reach while the pieces stand still, without the white king.
const room = (g) => {
  const seen = new Set([g.b]);
  for (const s of seen) for (const z of near[s]) if (!watched({ ...g, w: NONE }, z)) seen.add(z);
  return seen.size;
};
// Queen: the lines beside the rim where the black king stands.
const beside = (b, s) =>
  [[rank, 0, 1], [rank, 7, 6], [file, 0, 1], [file, 7, 6]] // prettier-ignore
    .some(([f, rim, next]) => f(b) === rim && f(s) === next);
const jumpAway = () => rule(({ b, men }) => men.filter((m) => knight(b, m.to)));
// Rook: it keeps the rank below the king.
const boxed = ({ b, units }) => rank(units[0].s) === rank(b) - 1;
const slide = (ready) =>
  rule((g) =>
    boxed(g) && ready(g) ? g.men.filter((m) => rank(m.to) === rank(m.from) && far(m)) : [],
  );
const below = (g, turn) => boxed(g) && rank(g.w) === rank(g.b) - 2 && turn;
const shrinks = ({ walk }) =>
  walk.every(({ units, next }, i) =>
    next.every(({ node }) => boxed(node) && rank(node.units[0].s) >= (i && rank(units[0].s))),
  );
const has = (g, square) => g.units.some((u) => u.s === at(square));
// The square rule, with the double step counted from rank 3.
const squareRule = (b, w, p) => {
  const free = !((w & 7) === (p & 7) && w > p),
    moves = blackSteps(b, w, p);
  return (
    !free || !moves.length || pawnBlack[key(b, w, p)] || moves.some((z) => z === p || inside(z, p))
  );
};
// FACTS and ADVICE: lesson, place, sentence. The places are n, sub, idea, end and the number of the
// caption. Each check gets the position on the board, the one after the pupil's move, and all.
const FACTS = {
  'patrat-alb': {
    n: {
      'Pătratul: fugi': (now, next, s) =>
        s.every(({ w }) => w === now.w) && s.at(-1).p === at('h8') && !inside(now.b, now.p),
    },
    sub: { 'Ajunge pionul singur la capăt?': (now, next, s) => s.at(-1).p === at('h8') },
    idea: {
      'Regele negru nu intră în el? Pionul scapă.': () => pawnStates.every((s) => squareRule(...s)),
    },
    1: {
      'Pătratul pionului are colțurile h4, d4, d8 și h8.': ({ p }) => corner(p) === 'h4,d4,d8,h8',
      'Regele negru e pe c4, lângă el.': ({ b, p }) =>
        name(b) === 'c4' && !inside(b, p) && near[b].some((z) => inside(z, p)),
    },
    2: {
      'Pătratul e mai mic: începe la coloana e.': ({ p }) => corner(p) === 'h5,e5,e8,h8',
      'Regele e tot afară.': ({ b, p }) => !inside(b, p),
    },
    3: {
      'Regele fuge.': ({ b }, next, s) => dist(b, at('h8')) < dist(s[2].b, at('h8')),
      'Dar și pătratul se face mai mic.': ({ p }) => corner(p) === 'h6,f6,f8,h8',
    },
    4: { 'Încă un pas!': (now, next) => now.p + 8 === next.p && next.p === at('h8') },
    end: {
      'Regele negru nu a intrat în pătrat.': (now, next, s) => s.every(({ b, p }) => !inside(b, p)),
      'Nu a prins pionul.': ({ b, p }) => dist(b, p) > 1,
      'Atenție: pionul de pe linia 2 sare două câmpuri.': () =>
        whiteSteps(at('a8'), at('a1'), at('e2')).some(([, z]) => z === at('e4')),
      'Fă pătratul de pe linia 3.': () =>
        pawnStates.filter(([, , p]) => p < 16).every((s) => squareRule(...s)),
    },
  },
  'patrat-negru': {
    n: { 'Pătratul: prinde': (now, next, s) => s.at(-1).b === s.at(-1).p },
    sub: { 'Acum tu ești regele': (now, next, s, o) => o.me === 'b' },
    idea: {
      'Regele alb e departe.': (now, next, s) => s.every(({ w, p }) => dist(w, p) > 5),
      'Regele tău intră în pătratul pionului? Îl prinde.': ({ w }) =>
        pawnStates.every(
          (s) =>
            s[1] !== w ||
            s[2] % 8 < 7 ||
            pawnBlack[key(...s)] === 0 ||
            !blackSteps(...s).some((z) => inside(z, s[2])),
        ),
      'Mergi pe diagonală, e drumul scurt.': ({ b }, next, s) =>
        [2, 4, 6, 8].every((i) => s[i].b === b + 9 * (i / 2)) && dist(b, at('h8')) === 4,
    },
    1: {
      'Pătratul pionului de pe h5 începe la coloana e.': ({ p }) => corner(p) === 'h5,e5,e8,h8',
      'Intră în el!': (now, next) => !inside(now.b, now.p) && inside(next.b, next.p),
    },
    2: {
      'Pionul a mers și pătratul e mai mic.': ({ p }) => corner(p) === 'h6,f6,f8,h8',
      'Intră iar în el.': (now, next) => !inside(now.b, now.p) && inside(next.b, next.p),
    },
    3: {
      'Pionul mai are un pas.': ({ p }) => p + 8 === at('h8'),
      'Păzește h8!': (now, next) => dist(next.b, at('h8')) === 1,
    },
    4: {
      'E damă acum, dar ești lângă ea.': ({ b, p }) => p === at('h8') && dist(b, p) === 1,
    },
    end: {
      'După fiecare mutare, regele era în pătrat.': (now, next, s) =>
        [2, 4, 6].every((i) => inside(s[i].b, s[i].p)),
      'Așa a prins pionul.': ({ b, p }) => b === p,
      'Acum a pornit cu un câmp mai aproape.': (now, next, [s]) =>
        s.b === story['patrat-alb'][0].b + 1 && s.p === story['patrat-alb'][0].p,
    },
  },
  'opozitie-ia': {
    n: {
      'Opoziția: ia-o și ține-o': (now, next, s) =>
        !opposed(now) && [1, 3, 5].every((i) => opposed(s[i])),
    },
    sub: { 'Regii față în față': (now, next) => opposed(next) },
    idea: {
      'Regii stau față în față, cu un câmp între ei.': (now, next) => opposed(next),
      'Cine mută pierde opoziția: merge la o parte sau înapoi.': () =>
        all
          .slice(16)
          .every((b) =>
            near[b].every(
              (z) => dist(z, b - 16) < 2 || (z >> 3 >= b >> 3 && !opposed({ b: z, w: b - 16 })),
            ),
          ),
    },
    1: {
      'Regele negru e pe c6.': ({ b }) => name(b) === 'c6',
      'Stai în fața lui, cu un câmp între voi.': (now, next) => opposed(next),
    },
    2: {
      'Regele negru s-a dat la o parte.': ({ b }, next, s) => b === s[1].b + 1,
      'Ia iar opoziția.': (now, next) => !opposed(now) && opposed(next),
    },
    3: {
      'Încă o dată.': (now, next) => !opposed(now) && opposed(next),
      'Regele tău stă în fața pionului.': (now, next) => next.w === next.p + 8,
    },
    end: {
      'Ai opoziția și negrul mută.': (now, next, s) => opposed(now) && s.length % 2 === 0,
      'El se dă la o parte sau înapoi.': ({ b, w, p }) =>
        blackSteps(b, w, p).every((z) => z >> 3 >= b >> 3),
      'Regele tău merge în față.': ({ b, w, p }) =>
        blackSteps(b, w, p).every((z) =>
          whiteSteps(z, w, p).some((m) => m[0] === w && m[1] > w + 6 && wins(z, w, p, m)),
        ),
      'La sfârșit pionul se face damă.': ({ b, w, p }) => pawnBlack[key(b, w, p)] === 1,
    },
  },
  'opozitie-dama': {
    n: {
      'Opoziția: fă drum pionului': (now, next, s) =>
        s[4].b === at('e8') &&
        !blackSteps(s.at(-1).b, s.at(-1).w, s.at(-1).p).includes(s.at(-1).p + 8),
    },
    sub: { 'Pionul e aproape de capăt': ({ p }) => p >> 3 === 5 },
    idea: {
      'Cu opoziția scoți regele negru din drumul pionului.': (now, next, s) =>
        opposed(s[3]) &&
        s[4].b === at('e8') &&
        blackSteps(s[5].b, s[5].w, s[5].p).every((z) => z % 8 !== s[5].p % 8),
    },
    1: { 'Ia opoziția!': (now, next) => !opposed(now) && opposed(next) },
    2: {
      'Regele negru a dat înapoi pe ultima linie.': ({ b }, next, s) =>
        b >> 3 === 7 && s[1].b >> 3 === 6,
      'Ia iar opoziția.': (now, next) => !opposed(now) && opposed(next),
    },
    3: {
      'Acum merge pionul.': (now, next) => next.p === now.p + 8,
      'Dă șah? Nu, și de aceea câștigi.': (now, { b, w, p }) =>
        !guards(p, b) && pawnBlack[key(b, w, p)] === 1,
    },
    4: {
      'Regele negru a plecat.': ({ b, p }, next, s) => s[5].b === p + 8 && b !== p + 8,
      'Păzește e8.': (now, next) => dist(now.w, at('e8')) > 1 && dist(next.w, at('e8')) === 1,
    },
    end: {
      'Regele tău păzește e8 și pionul se face damă.': ({ b, w, p }) =>
        dist(w, p + 8) === 1 &&
        blackSteps(b, w, p).every((z) => z !== p && z !== p + 8 && table('q').black(z, w, p + 8)),
      'Ține minte: pionul ajunge pe linia 7 fără șah? Câștigi aproape mereu.': () =>
        seventh('bcdefg', 7) > 0.99,
      'La pionii a și h regula nu merge dacă regele negru e lângă colț.': () => seventh('ah', 1) === 0,
    },
  },
  'opozitie-remiza': {
    n: {
      'Opoziția: scapă cu remiză': ({ b, w, p }, next, s) =>
        !pawnWhite[key(b, w, p)] && !pawnWhite[key(s.at(-1).b, s.at(-1).w, s.at(-1).p)],
    },
    sub: { 'Te aperi doar cu regele': (now, next, s, o) => o.me === 'b' && !/[a-jl-z]/.test(o.f) },
    idea: {
      'Dai înapoi? Mergi drept, în fața pionului.': (now, next, s) =>
        s[2].b === s[1].b + 8 && s[2].b % 8 === s[2].p % 8,
      'Așa poți lua opoziția.': (now, next, s) => opposed(s[4]),
    },
    1: {
      'Trebuie să dai înapoi.': ({ b, w, p }) =>
        blackSteps(b, w, p).every((z) => z >> 3 > b >> 3 || !escapes(b, w, p, z)),
      'Ce câmp îți lasă opoziția?': ({ b, w, p }, next) =>
        blackSteps(b, w, p).every((z) => z === next.b || pawnWhite[key(z, w, p)]),
    },
    2: {
      'Regele alb a venit pe d6.': ({ w }) => name(w) === 'd6',
      'Stai în fața lui!': (now, next) => opposed(next),
    },
    3: {
      'Pionul dă șah.': ({ b, p }) => guards(p, b),
      'Stai în drumul lui!': (now, next) => next.b === next.p + 8,
    },
    end: {
      'Dacă regele alb merge la e6 ca să apere pionul de pe e7, este pat.': ({ b, p }) =>
        name(p) === 'e7' && !blackSteps(b, at('e6'), p).length && !guards(p, b),
      'Dacă pleacă, iei pionul.': ({ b, w, p }) =>
        whiteSteps(b, w, p).every(([, z]) => name(z) === 'e6' || blackSteps(b, z, p).includes(p)),
      'Remiză!': ({ b, w, p }) => !pawnWhite[key(b, w, p)],
    },
  },
  'mat-2t': {
    n: { 'Două turnuri': ({ types }) => types === 'rr' },
    sub: { 'Matul în scară': climbs },
    idea: { 'Turnurile împing regele la margine, linie cu linie.': climbs },
    1: {
      'Un turn păzește o linie.': guard(() => true),
      'Regele nu trece de ea.': () => ladder('rr'),
    },
    2: {
      'Celălalt turn dă șah pe linia de alături.': stairs(() => true),
      'Regele dă înapoi.': () => ladder('rr'),
    },
    3: { 'Turnurile mută pe rând, până la margine.': (v) => inTurn(v) && climbs(v) },
    4: { 'Regele atacă un turn? Mută turnul departe, pe aceeași linie.': flee(() => true) },
  },
  'mat-dt': {
    n: { 'Damă și turn': ({ types }) => types === 'qr' },
    sub: { 'Tot o scară.': climbs, 'Atenție la pat!': stalemates },
    idea: { 'Dama și turnul urcă scara pe rând.': (v) => inTurn(v) && climbs(v) },
    1: {
      'O piesă păzește o linie.': guard(apart),
      'Cealaltă dă șah pe linia de alături.': stairs(apart),
    },
    2: { 'Regele atacă o piesă? Mută piesa departe, pe aceeași linie.': flee(apart) },
    3: {
      'Ține-le pe coloane diferite.': ({ walk }) => walk.every(apart),
      'Altfel se încurcă.': ({ e }) =>
        follow(
          e,
          [flee, guard, stairs].map((f) => f(() => true)),
          appReplies,
        ).longest > 50,
    },
    4: { 'Muți fără șah? Vezi întâi: regele mai are un câmp liber?': stalemates },
  },
  'mat-d': {
    n: { Dama: ({ types }) => types === 'q' },
    sub: {
      'Dama închide, regele ajută': ({ walk }) =>
        needsKing('q') &&
        walk.every(({ next }) =>
          next.every(({ move, node }) =>
            node.moves.every((m) => !replies(m).length || room(m) <= room(move)),
          ),
        ),
    },
    idea: {
      'Dama nu dă mat singură.': () => needsKing('q'),
      'Regele tău o ajută.': ({ walk }) =>
        walk.every(({ mates }) =>
          mates.every((m) => steps(m.b, (z) => watched({ ...m, w: NONE }, z)).length),
        ),
    },
    1: { 'Pune dama la o săritură de cal de regele negru.': jumpAway() },
    2: {
      'Regele mută? Mută dama la fel.': rule(({ b, prev, units: [q], men }) =>
        men.filter((m) => prev !== undefined && knight(prev, q.s) && m.to - q.s === b - prev),
      ),
      'Nu e loc? Pune-o iar la o săritură de cal.': rule((g) =>
        g.prev === undefined ? [] : jumpAway().moves(g),
      ),
    },
    3: {
      'Regele e la margine? Pune dama pe linia sau coloana de alături.': rule(({ b, men }) =>
        men.filter((m) => beside(b, m.to)),
      ),
      'Lasă-i un câmp liber.': ({ walk }) =>
        walk.every(
          ({ b, units: [q], men }) =>
            all.every((s) => !beside(b, s)) ||
            beside(b, q.s) ||
            men.some((m) => beside(b, m.to) && replies(m).length),
        ),
      'Altfel e pat!': ({ walk }) => stalemates({ walk: walk.filter((g) => rank(g.b) % 7 === 0) }),
    },
    4: {
      'Adu regele tău aproape, dar nu în drumul damei.': rule(({ b, units: [q], king, mates }) =>
        beside(b, q.s) && !mates.length
          ? closest(
              king.filter((m) => !beside(b, m.w)),
              (m) => dist(m.w, b),
            )
          : [],
      ),
      'Apoi dă mat.': rule(({ mates }) => mates),
    },
  },
  'mat-t': {
    n: { Turnul: ({ types }) => types === 'r' },
    sub: { 'Cutia tot mai mică': shrinks },
    idea: {
      'Turnul închide regele într-o cutie.': shrinks,
      'Cu regele tău, cutia se face tot mai mică.': shrinks,
    },
    1: {
      'Pune turnul pe linia de lângă regele negru, departe de el.': rule((g) =>
        boxed(g) ? [] : g.men.filter((m) => boxed(m) && far(m)),
      ),
      'Regele negru rămâne închis.': () =>
        // Rook on a4, king above: every step stays above, unless it takes the rook.
        all
          .slice(32)
          .every((b) =>
            steps(b, (z) => hits('r', 24, z, NONE, NONE)).every((z) => z > 31 || z === 24),
          ),
    },
    2: {
      'Adu regele tău aproape, dar rămâi sub linia turnului.': rule((g) =>
        boxed(g)
          ? closest(
              g.king.filter((m) => rank(m.w) < rank(g.b) - 1),
              (m) => dist(m.w, g.b),
            )
          : [],
      ),
    },
    3: {
      'Regii stau față în față, cu un câmp între ei? Dă șah cu turnul, de departe.': rule((g) =>
        below(g, opposed(g)) ? g.men.filter((m) => watched(m, m.b) && dist(m.to, m.b) > 1) : [],
      ),
      'Regele negru dă înapoi.': () => oppositionCheck,
    },
    4: {
      'Regii stau la o săritură de cal? Mută turnul pe linia lui, departe de rege, și așteaptă.':
        slide((g) => below(g, knight(g.w, g.b))),
    },
    5: {
      'Regele atacă turnul? Mută turnul departe, pe aceeași linie.': slide(
        (g) => dist(g.units[0].s, g.b) === 1,
      ),
    },
  },
  'mat-2n': {
    n: { 'Doi nebuni': ({ types }) => types === 'bb' },
    sub: { 'Închizi regele în colț': cornered },
    idea: {
      'Doi nebuni alături fac un zid.': ({ start }) => wall(at('a6'), at('b6'), start.b),
      'Regele nu trece de el.': () =>
        [...wall(at('d4'), at('e4'), at('d5') + 16)].every((z) => z >> 3 > 4),
    },
    1: {
      'Pune nebunii unul lângă altul, pe a6 și b6.': rule((g) =>
        [at('b6'), at('c6')].includes(g.w) ? [] : g.men.filter((m) => has(m, 'a6') && has(m, 'b6')),
      ),
      'Regele negru rămâne în colț.': cornered,
    },
    2: {
      'Adu regele tău pe c6.': rule((g) => (has(g, 'b6') ? kingTo(g, 'c6') : [])),
      'Fără el nu poți da mat.': () => needsKing('bb'),
    },
    3: {
      'Mută nebunul de pe b6 înapoi, spre g1.': rule(({ w, men }) =>
        w === at('c6') ? men.filter((m) => m.from === at('b6') && dist(m.to, at('g1')) < 5) : [],
      ),
      'Regele tău îi ia locul.': rule((g) => (g.w === at('c6') ? kingTo(g, 'b6') : [])),
    },
    4: { 'Dă șah cu un nebun, apoi mat cu celălalt.': checkAndMate((g) => g.w === at('b6')) },
    5: { 'Muți fără șah? Vezi întâi să nu fie pat.': stalemates },
  },
  'mat-nc': {
    n: { 'Nebun și cal': ({ types }) => types === 'bn' },
    sub: {
      'Cel mai greu.': () =>
        ['q', 'r', 'rr', 'qr', 'bb'].every((t) => table(...t).longest < table('b', 'n').longest),
      'Lasă-l la urmă': ({ e }) => ENDINGS.at(-1) === e,
    },
    idea: {
      'Închide regele într-un colț de culoarea nebunului tău.': (v) =>
        cornered(v) && v.walk.every(({ units: [b] }) => shade(b.s) === shade(at('a8'))),
      // Against any reply, not only against the replies of the app.
      'Acolo poți forța matul.': ({ longest }) => longest <= 50,
      'Aici e a8, un colț alb.': (v) => cornered(v) && shade(at('a8')) === 1,
    },
    1: {
      'Pune calul pe b5.': rule((g) =>
        g.w === at('b6') ? [] : g.men.filter((m) => has(m, 'a6') && has(m, 'b5')),
      ),
      'Nebunul și calul închid regele în colț.': cornered,
    },
    2: {
      'Adu regele tău pe b6.': rule((g) => (has(g, 'b5') ? kingTo(g, 'b6') : [])),
      'Nebunul și calul stau pe loc.': ({ walk }) =>
        walk.every(({ w, moves }) =>
          moves.every((m) => m.w === w || (has(m, 'a6') && has(m, 'b5'))),
        ),
    },
    3: {
      'Nebunul păzește numai câmpuri albe.': ({ walk }) =>
        walk.every(({ units: [b] }) => rays.b[b.s].flat().every(shade)),
      'Pe cele negre le închid regele și calul.': ({ walk }) =>
        walk.every(({ mates }) =>
          mates.every(({ b, w, units: [, n] }) =>
            [b, ...near[b]].every((z) => shade(z) || dist(z, w) === 1 || knight(n.s, z)),
          ),
        ),
    },
    4: {
      'Mută calul pe d4.': rule(({ w, men }) =>
        w === at('b6') ? men.filter((m) => m.from === at('b5') && m.to === at('d4')) : [],
      ),
      'De acolo ajunge pe c6.': () => knight(at('d4'), at('c6')),
    },
    5: {
      'Dă șah cu o piesă, apoi mat cu cealaltă.': checkAndMate(
        (g) => g.w === at('b6') && !has(g, 'b5'),
      ),
    },
    6: { 'Muți fără șah? Vezi întâi să nu fie pat.': stalemates },
  },
};
// Questions and thinking habits. There is nothing in them to prove.
const ADVICE = {
  'patrat-alb': {
    idea: ['Fă în gând un pătrat de la pion până la capăt.'],
    1: ['Cine mută?'],
    2: ['Ce faci?'],
  },
};
let facts = 0;
// Every sentence needs a source in its own place, and every source needs its sentence.
function captions(o, holds) {
  const places = { n: o.n, sub: o.sub, idea: o.idea, ...['', ...(o.t || o.st)], end: o.end };
  const left = { ...FACTS[o.id] };
  for (const place in places) {
    const checks = { ...left[place] },
      advice = new Set(ADVICE[o.id]?.[place]);
    delete left[place];
    // A question belongs to the sentence that answers it.
    for (const [part] of (places[place] || '').matchAll(/(?:[^.!?]*\?)*[^.!?]*[.!]?/g)) {
      const sentence = part.trim(),
        where = `${o.id}, ${place}: ${sentence}`;
      if (!sentence || advice.delete(sentence)) continue;
      assert(checks[sentence], 'Needs a check in FACTS or a place in ADVICE: ' + where);
      assert(holds(checks[sentence], place), 'False: ' + where);
      delete checks[sentence];
      facts++;
    }
    assert.deepEqual([...Object.keys(checks), ...advice], [], `Stale check: ${o.id}, ${place}`);
  }
  assert.deepEqual(left, {}, 'Stale checks: ' + o.id);
}
for (const o of PAWNS) {
  const s = story[o.id];
  captions(o, (check, place) => {
    const ply = place === 'end' ? s.length - 1 : place > 0 ? 2 * (place - 1) + (o.me === 'b') : 0;
    return check(s[ply], s[ply + 1], s, o);
  });
}
// The six mates, played through the lesson code.
const value = ({ b, w, units: [p, q] }, side) =>
  p ? table(p.type, q?.type)[side](b, w, p.s, q?.s) : 0;
const watched = ({ w, units }, z) =>
  units.some(({ type, s }, i) => s !== z && hits(type, s, z, w, units[1 - i]?.s ?? NONE));
const replies = (g) => near[g.b].filter((z) => dist(z, g.w) > 1 && !watched(g, z));
const reply = (g, z) => ({ ...g, b: z, units: g.units.filter((u) => u.s !== z) });
const whiteMoves = (g) => {
  const taken = (z) => z === g.b || z === g.w || g.units.some((u) => u.s === z),
    list = near[g.w]
      .filter((z) => !taken(z) && dist(z, g.b) > 1)
      .map((z) => ({ ...g, w: z, from: g.w, to: z }));
  g.units.forEach(({ type, s }, i) => {
    for (const ray of rays[type][s])
      for (const z of ray) {
        if (taken(z)) break;
        list.push({ ...g, units: g.units.with(i, { type, s: z }), from: s, to: z });
      }
  });
  return list;
};
const setup = (e) => {
  const at = parse(e.f);
  const units = ['q', 'r', 'b', 'n'].flatMap((type) =>
    (at[type.toUpperCase()] || []).map((s) => ({ type, s })),
  );
  return { b: at.k[0], w: at.K[0], units };
};
const place = (g) => {
  const cells = Array(64).fill('1');
  cells[g.b] = 'k';
  cells[g.w] = 'K';
  for (const { type, s } of g.units) cells[s] = type.toUpperCase();
  return [7, 6, 5, 4, 3, 2, 1, 0]
    .map((r) =>
      cells
        .slice(8 * r, 8 * r + 8)
        .join('')
        .replace(/1+/g, (x) => x.length),
    )
    .join('/');
};
const DRAW = 'Regele ți-a luat piesa. Nu mai poți da mat. E remiză.';
// Plays one white move on the lesson board, then the reply. Checks the message against the rules.
function step(g, choose) {
  let answer;
  setDefend((G) => (answer = choose(G, g)));
  assert(board.can());
  assert(board.move(name(g.from), name(g.to)), place(g));
  if (!replies(g).length) {
    const mate = watched(g, g.b);
    assert.equal(said(), mate ? 'Șah mat! Bravo!' : 'Pat! Regele nu are unde muta. E remiză.');
    assert.equal(queue.length, 0);
    assert(!board.can());
    return mate ? 'mate' : 'stalemate';
  }
  assert.equal(said(), 'Regele negru mută...');
  queue.shift()();
  const z = at(answer.to);
  assert(replies(g).includes(z));
  const next = reply(g, z),
    left = next.units.map((u) => u.type).join(''),
    lost = left.length < g.units.length;
  const over = lost && ['', 'b', 'n'].includes(left);
  assert.equal(
    said(),
    over ? DRAW : lost ? 'Regele ți-a luat o piesă! Mai poți da mat?' : 'E rândul tău.',
  );
  assert.equal(board.can(), !over);
  return next;
}
const least = (list, f) => list.reduce((a, b) => (f(b) < f(a) ? b : a));
// A lost piece can mean no win (0), so the longest defence prefers it to any mate.
const longest = (G, g) => {
  const z = least(replies(g), (z) => -(value(reply(g, z), 'white') || 999));
  return { from: name(g.b), to: name(z) };
};
function game(e, choose) {
  lessons.ending(e.id);
  let g = setup(e),
    n = 0,
    exact = 0;
  while (g !== 'mate') {
    const before = value(g, 'white');
    g = step(
      least(whiteMoves(g), (m) => value(m, 'black') || 999),
      choose,
    );
    n++;
    if (g !== 'mate') exact += value(g, 'white') === before - 2;
  }
  return { n, exact };
}
function* positions(types) {
  const { placed, seconds } = table(...types);
  for (const b of triangle)
    for (const w of all)
      for (const p of all)
        for (const q of seconds)
          if (placed(b, w, p, q))
            yield { b, w, units: [...types].map((type, i) => ({ type, s: [p, q][i] })) };
}

// The model of the lesson defender. Each reply has a score and the plies to mate that it leaves.
const centre = (z) => Math.abs((z & 7) - 3.5) + Math.abs((z >> 3) - 3.5);
const scored = (g) =>
  replies(g).map((z) => {
    const taken = g.units.find((u) => u.s === z)?.type,
      plies = value(reply(g, z), 'white') || Infinity,
      prize = taken ? (taken === 'q' ? 200 : 100) : 0;
    return { z, plies, score: prize - (plies === 2 ? 50 : 0) - centre(z) };
  });
// Chance only decides between equals.
const picks = (list) => {
  const best = Math.max(...list.map((r) => r.score));
  return list.filter((r) => r.score === best);
};
const modelled = (g) => {
  const { to } = defend(new Chess(place(g) + ' b - - 0 1'));
  assert(
    picks(scored(g)).some((r) => name(r.z) === to),
    'The model of defend: ' + place(g),
  );
};
// A pupil who only follows the steps, and does not leave a piece or stalemate. A later step goes
// before an earlier one. All moves that the step allows are tried, against all the given answers.
function follow(e, rules, answers) {
  const seen = new Map();
  const visit = ({ b, w, units }, prev) => {
    const id = place({ b, w, units }) + prev;
    if (seen.has(id)) return seen.get(id);
    const node = { b, w, units, prev, next: [], length: Infinity };
    seen.set(id, node);
    const safe = whiteMoves(node).filter((m) =>
      replies(m).length ? !replies(m).some((z) => m.units.some((u) => u.s === z)) : watched(m, m.b),
    );
    node.king = safe.filter((m) => m.from === w);
    node.men = safe.filter((m) => m.from !== w);
    node.mates = safe.filter((m) => !replies(m).length);
    node.moves = [];
    for (const r of rules) if (!node.moves.length) node.moves = (node.by = r).moves(node);
    for (const move of node.moves)
      for (const z of answers(move)) node.next.push({ move, node: visit(reply(move, z), b) });
    // A position that comes back is still Infinity, and so is a step without a move.
    if (node.moves.length) node.length = 1 + Math.max(0, ...node.next.map((n) => n.node.length));
    return node;
  };
  return { longest: visit(setup(e)).length, walk: [...seen.values()] };
}
const appReplies = (g) => picks(scored(g)).map((r) => r.z);
const followed = [];
for (const e of ENDINGS) {
  const rules = [6, 5, 4, 3, 2, 1].flatMap((i) =>
      Object.values(FACTS[e.id][i] ?? {}).filter((c) => c.moves),
    ),
    start = setup(e),
    types = start.units.map((u) => u.type).join(''),
    any = follow(e, rules, replies),
    // The steps of the two hard mates win against every defence, not only against the app.
    v = { e, start, types, ...(types[0] === 'b' ? any : follow(e, rules, appReplies)) };
  assert(v.longest <= 50, `${e.id}: the steps take ${v.longest} moves`);
  assert(types.includes(e.pc), e.id + ': the icon');
  for (const move of v.walk.flatMap((g) => g.moves).filter((m) => replies(m).length))
    modelled(move);
  captions(e, (check) =>
    check.moves ? any.walk.some((g) => g.by === check) && check.proof(v) : check(v),
  );
  followed.push(`${e.id} ${v.longest}`);
}

// The comment on the defender gives its worst move for each mate. Every position is tried.
const source = fs.readFileSync('data/endings.js', 'utf8');
for (const e of ENDINGS) {
  const types = setup(e)
    .units.map((u) => u.type)
    .join('');
  let worst = 0,
    draws = 0,
    seen = 0,
    example;
  for (const g of positions(types)) {
    // Two equal pieces need one order only, and two bishops stand on squares of both colours.
    if (types[0] === types[1] && g.units[0].s > g.units[1].s) continue;
    if (types === 'bb' && shade(g.units[0].s) === shade(g.units[1].s)) continue;
    const list = scored(g);
    if (!list.length) continue;
    const longest = Math.max(...list.map((r) => r.plies)),
      shortest = Math.min(...picks(list).map((r) => r.plies));
    if (++seen % 9973 === 0) modelled(g);
    if (longest === Infinity) draws += shortest < Infinity;
    else if (longest - shortest > 2 * worst) {
      worst = (longest - shortest) / 2;
      example = g;
    }
  }
  modelled(example);
  assert.equal(
    +source.match(new RegExp(`^//.* ${e.n}: (\\d+)\\.`, 'm'))?.[1],
    worst,
    `${e.id}: the worst move of the defender, for example in ${place(example)}`,
  );
  assert.equal(draws > 0, ['mat-2n', 'mat-nc'].includes(e.id), e.id + ': missed draws');
}

const report = [],
  played = { captures: 0, stalemates: 0 };
for (const e of ENDINGS) {
  const start = setup(e),
    types = start.units.map((u) => u.type).join('');
  const { n } = game(e, longest);
  assert.equal(n, value(start, 'white') >> 1, e.id);
  assert(n <= 50 && state.lessons[e.id], e.id);

  const games = Array.from({ length: 20 }, () => game(e, defend));
  const total = (k) => games.reduce((a, g) => a + g[k], 0);
  report.push(
    `${e.id}: best defence ${n}, app ${Math.min(...games.map((g) => g.n))}-${Math.max(...games.map((g) => g.n))} moves, longest reply ${Math.round((100 * total('exact')) / (total('n') - 20))}%`,
  );

  // The lone king takes a loose piece wherever it stands, and a stalemate is reported.
  const cases = [];
  let seen = 0,
    free = 0;
  for (const g of positions(types)) {
    if (types[1] && ++seen % 101) continue;
    // The lesson has one bishop of each colour.
    if (types === 'bb' && shade(g.units[0].s) === shade(g.units[1].s)) continue;
    const loose = replies(g).some((z) => g.units.some((u) => u.s === z)),
      stuck = !replies(g).length && !watched(g, g.b);
    if ((loose && ++free % 29 === 0) || (stuck && !cases.some((c) => c.stuck)))
      cases.push({ g, stuck });
  }
  assert(cases.some((c) => c.stuck) && cases.length > 5, e.id);
  for (const { g, stuck } of cases) {
    // Take back a white move, so that the lesson plays into this position.
    const before = whiteMoves(g).find((m) => !watched(m, m.b));
    if (!before) continue;
    const f = e.f;
    e.f = place(before);
    lessons.ending(e.id);
    e.f = f;
    const after = step({ ...g, from: before.to, to: before.from }, defend);
    if (stuck) assert.equal(after, 'stalemate');
    else assert(after.units.length < g.units.length, place(g));
    if (!board.can()) actions.undo();
    assert(board.can());
    played[stuck ? 'stalemates' : 'captures']++;
  }
}
assert(played.stalemates === 6 && played.captures > 100, JSON.stringify(played));
console.log(
  `${facts} sentences hold. A pupil who only follows the steps mates within: ${followed.join(', ')}`,
);
console.log(report.join('\n'));
console.log(`The lone king took ${played.captures} loose pieces; 6 stalemates were reported`);
