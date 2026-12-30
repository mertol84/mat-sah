const fs = require('fs'),
  vm = require('vm');
const read = (file) => fs.readFileSync(file, 'utf8');
// Only the offline generator uses the fast internal move representation.
const Chess = vm.runInNewContext(
  read('vendor/chess.js').replace(
    'moves: function(options)',
    'raw:generate_moves, push:make_move, pop:undo_move, moves: function(options)',
  ) + ';Chess',
);
const fromTo = (m) => [m.from, m.to].map((a) => files[a % 16] + (8 - (a >> 4))).join('');

const { weeks, lessons } = vm.runInNewContext(
  read('data/weeks.js') + read('data/tactics.js') + ';({ weeks: WEEKS, lessons: TACTICS })',
);
const old = weeks.flatMap((w) => w.d.flatMap((d) => d.p));
const seen = new Set([...old, ...lessons].map((p) => p.f));
const groups = lessons.map(() => []);
let seed = 123456;
const rand = (n) => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) >>> 8) % n;
const pick = (a) => a[rand(a.length)],
  files = 'abcdefgh';
const sq = (x, y) => (x >= 0 && x < 8 && y >= 1 && y <= 8 ? files[x] + y : '');
const offset = (a, x, y) => sq(files.indexOf(a[0]) + x, +a[1] + y);
const all = Array.from({ length: 64 }, (_, i) => sq(i % 8, 1 + (i >> 3)));
const knights = (a) =>
  all.filter((b) => Math.abs((files.indexOf(a[0]) - files.indexOf(b[0])) * (a[1] - b[1])) === 2);
function fen(pieces) {
  let b = Array(64).fill('1');
  for (let p of pieces) {
    if (p.length !== 3 || !all.includes(p.slice(1))) return;
    let i = all.indexOf(p.slice(1)) ^ 56;
    if (b[i] != '1') return;
    b[i] = p[0];
  }
  return b
    .join('')
    .match(/.{8}/g)
    .join('/')
    .replace(/1+/g, (s) => s.length);
}
const play = (g, u) => g.move({ from: u.slice(0, 2), to: u.slice(2), promotion: 'q' });
const moves = (g) => g.moves({ verbose: true });
const u = (m) => m.from + m.to;
const game = (f, c = 'w') => new Chess(f + ' ' + c + ' - - 0 1');
const bank = [];
function add(i, f, l, h, d, th = lessons[i].th[0], x = {}) {
  let g = game(f),
    s = l.map((a) =>
      play(g, a).san.replace(/[KQRBN]/g, (c) => ({ K: 'R', Q: 'D', R: 'T', B: 'N', N: 'C' })[c]),
    );
  let id =
    lessons[i].id + '-v2-' + (bank.filter((p) => p.id.startsWith(lessons[i].id + '-')).length + 1);
  bank.push({ id, f, k: i < 4 ? 't' : i < 7 ? 'm2' : 'e', m: l[0], l, h, d, th, s, x });
  groups[i].push(id);
  seen.add(f);
}
function generate(i, fn) {
  for (let j = 0; groups[i].length < 50; j++) {
    if (j > 1000000) throw Error('stuck ' + i + ' ' + groups[i].length);
    fn(j);
  }
  console.log(i, groups[i].length);
}
const stage = (i) => Math.floor(groups[i].length / 10);
const names = { q: 'dama', r: 'turnul', b: 'nebunul', n: 'calul', p: 'pionul', k: 'regele' };
const name = (c) => names[c.toLowerCase()];
const rays = [
  [1, 0],
  [0, 1],
  [0, -1],
  [-1, 0],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];
function along(a, [x, y], n) {
  return offset(a, n * x, n * y);
}
const randomKing = () => pick(all);
const linesSeen = new Set();
// Add more pieces only after the basic pattern has been learnt.
function context(i, p) {
  const n = stage(i);
  if (n >= 1) p.push('P' + pick(files) + pick('23'));
  if (n >= 2) p.push('p' + pick(files) + pick('67'));
  if (n >= 3) p.push(pick('NB') + pick(files) + pick('123'));
  if (n >= 4) p.push('P' + pick(files) + '2', 'p' + pick(files) + '7');
  return p;
}
const worth = { p: 1, n: 3, b: 3, r: 5, q: 9 };
const taken = (m) => (worth[m.captured] || 0) + (m.promotion ? worth[m.promotion] - 1 : 0);
// The most the side to move can win by captures alone.
function exchange(g) {
  if (g.insufficient_material()) return g.turn() === 'b' ? 99 : -99;
  let best = 0;
  for (const m of g.raw()) {
    if (!taken(m)) continue;
    g.push(m);
    best = Math.max(best, taken(m) - exchange(g));
    g.pop();
  }
  return best;
}
// Every first move that does the task: a check (`pin`: a pawn attack on the pinned piece), then
// after each reply all captures that win the target, also when it has moved.
function winningLines(f, target, [main, , capture], pin = false) {
  const g = game(f),
    lines = {};
  for (const first of g.raw()) {
    const move = fromTo(first);
    g.push(first);
    const attack = pin
      ? first.piece === 'p' && [-1, 1].some((x) => offset(move.slice(2), x, 1) === target)
      : g.in_check();
    const branches = attack
      ? g.raw().map((reply) => {
          const r = fromTo(reply),
            at = r.slice(0, 2) === target ? r.slice(2) : target;
          g.push(reply);
          const answers = g.raw().filter((m) => {
            if (!m.captured || fromTo(m).slice(2) !== at) return;
            g.push(m);
            const won = taken(first) - taken(reply) + taken(m) - exchange(g);
            const good = won >= 2 && !g.in_draw();
            g.pop();
            return good;
          });
          g.pop();
          return [r, answers.map(fromTo).sort((a, b) => (b === capture) - (a === capture))];
        })
      : [];
    g.pop();
    if (branches.length && branches.every(([, answers]) => answers.length)) lines[move] = branches;
  }
  const { [main]: d, ...alt } = lines;
  return { d, ...(Object.keys(alt).length && { alt }) };
}
function tactic(i, p, m, t, h) {
  if (m.length !== 4 || t.length !== 4 || linesSeen.has(i + m + t)) return;
  const f = fen(context(i, p));
  if (!f || seen.has(f) || game(f, 'b').in_check()) return;
  const g = game(f),
    target = t.slice(2);
  if (g.in_check() || moves(g).some((a) => a.to === target || a.san.endsWith('#'))) return;
  const a = play(g, m);
  if (!a || !g.in_check()) return;
  const replies = moves(g);
  if (!replies.length) return;
  for (const r of replies) {
    if (r.captured) return;
    play(g, u(r));
    const c = play(g, t);
    if (
      !c ||
      !c.captured ||
      g.in_draw() ||
      g.in_checkmate() ||
      moves(g).some((b) => b.captured && b.captured !== 'p')
    )
      return;
    g.undo();
    g.undo();
  }
  linesSeen.add(i + m + t);
  const l = [m, u(replies[0]), t];
  add(i, f, l, h);
  Object.assign(bank.at(-1), winningLines(f, target, l), {
    task: 'Dă șah și câștigă piesa de pe ' + target,
  });
}
generate(0, () => {
  const a = pick(all),
    n = knights(a),
    type = stage(0) < 2 ? 'N' : 'BRQN'[groups[0].length % 4];
  // A sliding target on the same line could simply capture the checking piece.
  const victim = type === 'R' ? 'b' : type === 'N' ? pick('qr') : 'r';
  let b, k, q;
  if (type === 'N') {
    b = pick(n);
    k = pick(n);
    q = pick(n);
    if (knights(b).filter((z) => knights(k).includes(z) && knights(q).includes(z)).length !== 1)
      return;
  } else {
    const dirs = type === 'R' ? rays.slice(0, 4) : type === 'B' ? rays.slice(4) : rays;
    const point = () => along(a, pick(dirs), 1 + rand(3));
    b = point();
    k = point();
    q = along(a, pick(type === 'Q' ? rays.slice(4) : dirs), 1 + rand(3));
    if (!b || !q || !k || a === b) return;
  }
  const extra = 'NBR'.includes(type) && type !== 'R' ? ['R' + pick(all)] : [];
  tactic(
    0,
    ['K' + randomKing(), type + b, 'k' + k, victim + q, ...extra],
    b + a,
    a + q,
    'De unde atacă ' +
      name(type) +
      ' de pe ' +
      b +
      ' și regele, și ' +
      name(victim) +
      '?',
  );
});
generate(1, () => {
  const x = 1 + rand(6),
    y = 4 + rand(3),
    s = pick([-1, 1]),
    b = sq(x, y),
    a = sq(x + s, y - 2),
    z = sq(x + s, y - 1);
  const diag = stage(1) > 0 && rand(2),
    dir = diag ? s : 0;
  const at = (n) => sq(x + n * dir, y + n);
  const r = at(-2 - rand(y - 3)),
    k = at(2 + rand(7 - y)),
    guard = sq(x - s, y + 1);
  const target = stage(1) < 2 ? 'n' : pick(diag ? 'nr' : 'nb');
  const f = fen(
    context(1, [
      'K' + randomKing(),
      (diag ? 'B' : 'R') + r,
      'P' + a,
      'k' + k,
      target + b,
      'p' + guard,
    ]),
  );
  if (!f || seen.has(f) || game(f, 'b').in_check() || linesSeen.has(1 + a + z + b + target)) return;
  const g = game(f);
  const pin = game(f, 'b');
  pin.remove(b);
  if (!pin.in_check() || !moves(g).some((m) => m.from === r && m.to === b)) return;
  if (
    g.in_check() ||
    moves(g).some((m) => m.san.endsWith('#') || (m.to === b && m.from !== r)) ||
    !play(g, a + z)
  )
    return;
  const replies = moves(g);
  for (const rep of replies) {
    if (rep.captured || rep.from === b) return;
    play(g, u(rep));
    if (!play(g, z + b) || g.in_draw() || moves(g).some((m) => m.captured && m.captured !== 'p'))
      return;
    g.undo();
    g.undo();
  }
  if (!replies.length) return;
  linesSeen.add(1 + a + z + b + target);
  const l = [a + z, u(replies[0]), z + b];
  add(1, f, l, 'Vezi linia dintre ' + r + ' și ' + k + '. Ce pion atacă piesa de pe ' + b + '?');
  Object.assign(bank.at(-1), winningLines(f, b, l, true), {
    task: 'Atacă piesa legată cu un pion și câștig-o',
  });
});
generate(2, () => {
  const a = pick(all),
    dir = pick(rays),
    r = along(a, dir, -1 - rand(3)),
    q = along(a, dir, 1 + rand(3));
  if (!r || !q) return;
  const c = stage(2) < 2 ? 'N' : pick('RBN');
  const dirs = c === 'R' ? rays.slice(0, 4) : rays.slice(4);
  const jump = (z) => (c === 'N' ? pick(knights(z)) : along(z, pick(dirs), 1 + rand(3)));
  const b = jump(a);
  if (!b) return;
  const k = jump(b);
  if (!k) return;
  const back = dir[0] * dir[1] ? 'B' : 'R';
  if (c === back) return;
  tactic(
    2,
    ['K' + randomKing(), back + r, c + a, 'k' + k, 'q' + q],
    a + b,
    r + q,
    'Dă șah cu ' + name(c) + ' de pe ' + a + '. Ce poate lua ' + name(back) + ' acum?',
  );
});
generate(3, () => {
  const a = pick(all),
    dir = pick(rays),
    n = 2 + rand(2),
    k = along(a, dir, n),
    q = along(a, dir, n + 2);
  const r = along(a, [-dir[1], dir[0]], pick([-1, 1]) * (1 + rand(5)));
  if (!r || !k || !q) return;
  const c = stage(3) >= 2 && rand(2) ? 'Q' : dir[0] * dir[1] ? 'B' : 'R';
  tactic(
    3,
    [
      'K' + randomKing(),
      c + r,
      'k' + k,
      (c === 'R' ? 'q' : 'r') + q,
      ...(c === 'B' ? ['R' + pick(all)] : []),
    ],
    r + a,
    a + q,
    'Vezi linia de la ' + k + ' la ' + q + '. Dă șah cu ' + name(c) + ' din partea cealaltă.',
  );
});

function mateLines(f) {
  const g = new Chess(f + ' w - - 0 1');
  function tryMove(m, test) {
    g.push(m);
    let result = test();
    g.pop();
    return result;
  }
  const solutions = g.raw().filter((m) =>
    tryMove(m, () => {
      const replies = g.raw();
      return (
        replies.length &&
        replies.every((r) =>
          tryMove(r, () => g.raw().some((t) => tryMove(t, () => g.in_checkmate()))),
        )
      );
    }),
  );
  return Object.fromEntries(
    solutions.map((m) => [fromTo(m), tryMove(m, () => g.raw().map((r) => [fromTo(r)]))]),
  );
}
const counts = new Map();
function mate(i, p, m, t, h, transform) {
  const transformText = (s) => s.replace(/[a-h][1-8]/g, transform);
  if (p.some((piece) => piece.length !== 3) || m.length !== 4 || (t && t.length !== 4)) return;
  const f = fen(p.map(transformText));
  m = transformText(m);
  t = transformText(t);
  if (!f || seen.has(f) || linesSeen.has(i + m + t) || game(f, 'b').in_check()) return;
  const g = game(f);
  if (g.in_check() || (t && moves(g).some((a) => a.san.endsWith('#')))) return;
  const a = play(g, m);
  if (!a || !g.in_check()) return;
  const d = moves(g).map((a) => [u(a)]);
  if (t && (d.length !== 1 || !play(g, d[0][0]) || !play(g, t))) return;
  if (!g.in_checkmate()) return;
  const sig = i + g.history().join(' '),
    used = counts.get(sig) || 0;
  if (used >= (i === 4 ? 3 : 2)) return;
  const lines = t ? mateLines(f) : {};
  if (t && !lines[m]) throw Error(f);
  linesSeen.add(i + m + t);
  counts.set(sig, used + 1);
  add(i, f, t ? [m, d[0][0], t] : [m], transformText(h), d, i === 6 ? 'mat sufocat' : undefined);
  const last = bank.at(-1);
  if (!t) last.k = 'm1';
  delete lines[m];
  if (Object.keys(lines).length) last.alt = lines;
}
function orientation(i, pawns) {
  const mirror = rand(2),
    turn = pawns || (i !== 4 && stage(i) < 2) ? 0 : rand(4);
  return (a) => {
    let x = files.indexOf(a[0]),
      y = +a[1] - 1;
    if (mirror) x = 7 - x;
    for (let j = 0; j < turn; j++) [x, y] = [7 - y, x];
    return sq(x, y + 1);
  };
}
generate(4, () => {
  const n = stage(4),
    r = pick(['e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7', 'a4', 'b5', 'c6', 'd7']);
  const b = pick(['b1', 'c2', 'd3', 'e4', 'f5']),
    c = pick('RQ'),
    fin = n === 0 ? 'Q' : pick('BQ');
  const p = [
    'K' + pick(['b1', 'g1', 'c1', 'a2']),
    c + r,
    fin + b,
    'Bh6',
    'Ng5',
    'kg8',
    'Nf7',
    'nf6',
  ];
  if (c === 'Q' && fin === 'Q') return;
  if (n >= 1) p.push('r' + pick(['d4', 'b4', 'a5', 'a3', 'b6', 'c5']));
  if (n >= 1 && rand(2)) p.push(pick(['ne8', 'be8', 'bh7', 'rh7']));
  if (n >= 3) p.push('b' + pick(['b8', 'a6', 'b5', 'c7']));
  if (n >= 4) p.push('Pa2', 'pb7', 'pa7');
  mate(
    4,
    p,
    r + 'e8',
    b + 'h7',
    'Calul de pe f6 apără h7. Atrage-l cu un șah de ' + (c === 'R' ? 'turn' : 'damă') + '!',
    orientation(4, n === 4),
  );
});
generate(5, () => {
  const n = stage(5),
    x = pick('abcdef'),
    a = x + pick('34567'),
    b = x + pick('12'),
    z = x + '8';
  const c = pick('RQ'),
    p = ['K' + pick(['g1', 'h1', 'f2']), c + a, 'kg8', 'pf7', 'pg7', 'ph7'];
  let t = '';
  if (n) {
    const side = pick('abcde');
    if (side >= x) return;
    p.push((n >= 2 ? pick('rqr') : 'r') + side + '8', (c === 'R' && n >= 2 ? pick('QR') : 'R') + b);
    t = b + z;
    if (n >= 3) p.push(pick('nb') + z, 'Pg2');
    if (n >= 4) p.push('Ph2', 'pa7', 'B' + pick(['c1', 'c3', 'd3', 'b2']));
  }
  mate(
    5,
    p,
    a + z,
    t,
    n
      ? 'Vezi coloana piesei de pe ' + a + '. Cine dă al doilea șah?'
      : 'Pionii închid regele. Cum ajunge ' + name(c) + ' pe ultima linie?',
    orientation(5, true),
  );
});
generate(6, () => {
  const n = stage(6);
  if (!n) {
    const k = pick(['a8', 'b8', 'c8', 'd8', 'e8', 'f8', 'g8', 'h8']),
      p = ['K' + pick(['c1', 'e1', 'g1']), 'k' + k];
    for (const dir of rays) {
      const b = along(k, dir, 1);
      if (b) p.push((b[1] === '7' ? 'p' : pick('rb')) + b);
    }
    const z = pick(knights(k)),
      a = pick(knights(z));
    mate(
      6,
      [...p, 'N' + a],
      a + z,
      '',
      'Regele de pe ' + k + ' e închis. Cum dai șah cu calul?',
      (a) => a,
    );
    return;
  }
  const q = pick(['a2', 'b3', 'c4', 'd5', 'e6', 'f7']),
    r = pick('abcdef') + '8';
  const shift = rand(4),
    tr = (a) => offset(a, -shift, 0);
  const rotated = n >= 2 && n < 4;
  const p = [
    'K' + pick(['g1', 'b1', 'c2']),
    'Q' + tr(q),
    'N' + tr('h6'),
    'k' + tr('h8'),
    'r' + tr(r),
  ];
  for (const x of [6, 7, 8]) {
    if (x === 8 && !shift) continue;
    p.push((rotated ? pick('brn') : 'p') + sq(x - shift, 7));
  }
  if (shift) p.push('b' + sq(8 - shift, 8));
  if (n >= 2 && rand(2)) p.push(pick('nb') + tr('g8'));
  if (n >= 3) p.push('B' + pick(['d2', 'c1', 'b3', 'e3']));
  if (n >= 4) p.push('Pg2', 'Ph2', 'pa7');
  mate(
    6,
    p,
    tr(q) + tr('g8'),
    tr('h6') + tr('f7'),
    'Dă șah cu dama pe un câmp apărat de calul de pe ' + tr('h6') + '.',
    orientation(6, !rotated),
  );
});

// Solve king and pawn vs king. White needs one winning move, Black must
// have no drawing reply. Cycles outside the winning set are draws.
const dist = (a, b) => Math.max(Math.abs((a % 8) - (b % 8)), Math.abs((a >> 3) - (b >> 3)));
const near = all.map((_, a) => all.map((_, b) => b).filter((b) => dist(a, b) === 1));
const win = new Uint8Array(64 * 8192);
const key = (p, w, b, c) => p * 8192 + w * 128 + b * 2 + c;
const attacks = (p, b) => b >> 3 === (p >> 3) + 1 && Math.abs((p % 8) - (b % 8)) === 1;
function promotion(p, w, b) {
  if (dist(p, b) === 1 && dist(p, w) > 1) return false;
  return ['Q', 'R'].some((t) => {
    const g = game(fen([t + all[p], 'K' + all[w], 'k' + all[b]]), 'b');
    return !g.in_stalemate();
  });
}
const endings = [];
for (let p = 55; p >= 8; p--) {
  const states = [];
  for (let w = 0; w < 64; w++)
    for (let b = 0; b < 64; b++) {
      if (dist(w, b) <= 1 || p === b || p === w) continue;
      let id = key(p, w, b, 0);
      const black = near[b]
        .filter((a) => dist(a, w) > 1 && !attacks(p, a))
        .map((a) => (a === p ? 0 : key(p, w, a, 0)));
      if (black.length) states.push([id + 1, black]);
      else if (attacks(p, b)) win[id + 1] = 1;
      if (attacks(p, b)) continue;
      const white = near[w].filter((a) => dist(a, b) > 1 && a !== p).map((a) => key(p, a, b, 1));
      if (p + 8 !== w && p + 8 !== b) {
        if (p >= 48) win[id] = +promotion(p + 8, w, b);
        else white.push(key(p + 8, w, b, 1));
        if (p < 16 && p + 16 !== w && p + 16 !== b) white.push(key(p + 16, w, b, 1));
      }
      states.push([id, white]);
    }
  let changed;
  do {
    changed = false;
    for (let [id, list] of states)
      if (!win[id] && (id % 2 ? list.every((a) => win[a]) : list.some((a) => win[a]))) {
        win[id] = 1;
        changed = true;
      }
  } while (changed);
  if (p >= 48 || p % 8 === 0 || p % 8 === 7) continue;
  for (let [id, list] of states) {
    if (id % 2 || !win[id]) continue;
    let w = (id >> 7) % 64,
      b = (id >> 1) % 64,
      good = list.filter((a) => win[a]);
    if (good.length !== 1 || dist(w, p) > 3 || dist(b, p) > 4 || b < p - 8) continue;
    let z = (good[0] >> 7) % 64;
    if (z === w || z < w - 1) continue;
    let f = fen(['K' + all[w], 'k' + all[b], 'P' + all[p]]);
    if (seen.has(f)) continue;
    let m = all[w] + all[z],
      g = game(f);
    play(g, m);
    let r = moves(g).sort((a, b) => dist(all.indexOf(a.to), p) - dist(all.indexOf(b.to), p))[0];
    if (!r) continue;
    play(g, u(r));
    let t = moves(g).find(
      (a) => a.piece === 'k' && win[key(p, all.indexOf(a.to), all.indexOf(r.to), 1)],
    );
    if (t)
      endings.push([
        f,
        [m, u(r), u(t)],
        list
          .filter((a) => !win[a])
          .map((a) => (a >> 13 === p ? all[w] + all[(a >> 7) % 64] : all[p] + all[a >> 13])),
      ]);
  }
}
generate(7, () => {
  let [f, l, bad] = pick(endings);
  if (f.split('/').findIndex((v) => v.includes('P')) !== stage(7) + 2 || linesSeen.has(7 + l[0]))
    return;
  linesSeen.add(7 + l[0]);
  if (seen.has(f)) return;
  const x = {};
  for (let m of bad) {
    const g = game(f);
    play(g, m);
    let a = g.board().flat();
    const pos = (t) => a.findIndex((q) => q && q.type === t && q.color === 'w') ^ 56;
    let r = moves(g).find((q) => q.captured || !win[key(pos('p'), pos('k'), all.indexOf(q.to), 0)]);
    if (r) x[m] = [u(r), 0];
  }
  const pawn =
    all[
      game(f)
        .board()
        .flat()
        .findIndex((q) => q?.type === 'p') ^ 56
    ];
  const dest = l[0].slice(2);
  const offFile = (square) => Math.abs(square.charCodeAt(0) - pawn.charCodeAt(0));
  // "In front of the pawn" must not point to a square that throws the win away.
  const misleads = bad.some(
    (m) =>
      m.slice(0, 2) === l[0].slice(0, 2) && m[3] > pawn[1] && offFile(m.slice(2)) <= offFile(dest),
  );
  const hint =
    dest[1] === l[0][1]
      ? 'Fă un pas într-o parte. Pe unde trece pionul de pe ' + pawn + '?'
      : dest[1] > pawn[1] && dest[0] === pawn[0] && !misleads
        ? 'Treci cu regele în fața pionului de pe ' + pawn + '.'
        : 'Ajută pionul de pe ' + pawn + '. Încotro merge regele?';
  add(7, f, l, hint, undefined, 'regele și pionul', x);
});
// Here the rook stands behind the king, so the bishop attacks through the king.
Object.assign(
  bank.find((p) => p.id === 'furculita-v2-33'),
  { h: 'Vezi linia de la c3 la e1. Dă șah cu nebunul din partea cealaltă.', th: 'atac prin rege' },
);
// One more white pawn. Without it Black could give the queen for a draw with bare kings,
// and moves that do the task would win nothing.
for (const [id, pawn] of [
  ['furculita-v2-5', 'h3'],
  ['descoperit-v2-8', 'a2'],
  ['descoperit-v2-20', 'h2'],
]) {
  const p = bank.find((q) => q.id === id),
    g = game(p.f);
  g.put({ type: 'p', color: 'w' }, pawn);
  p.f = g.fen().split(' ')[0];
  Object.assign(p, winningLines(p.f, p.l[2].slice(2), p.l));
}
// Moves that force mate or win a piece, but skip the task (code 3).
// tests/verify-exercises.cjs searches for them and fails when this list misses one or has one too many.
for (const [id, list] of Object.entries({
  'furculita-v2-35': 'a3e7 a3c1',
  'furculita-v2-39': 'e3h6 e4b7',
  'furculita-v2-43': 'g1b6',
  'legare-v2-15': 'a4a5',
  'legare-v2-17': 'g2g3 g2g4 g2g1',
  'legare-v2-21': 'a3a4 b2a1 b2c3 b2d4 e2e4 g3f2 g3f3 g3g2 g3h2 g3h3',
  'legare-v2-26': 'c2b1 c2d3 c2e4 c2f5 c3c4 d7c6 d7c7 d7c8 d7d6 d7d8 d7e6 d7e7 d7e8',
  'legare-v2-33': 'c3c4 d2b1 d2b3 d2c4 d2f1 e3d3 e3e2 e3f2 g2c6 g2d5 g2e4 g2f3 g2h1',
  'legare-v2-34': 'b4a3 b4a4 b4b3 c3a1 c3b2 c3d4 c3e5 f1a6 f1b5 f1c4 f1d3 f1e2 f1g2 h3h4',
  'legare-v2-40': 'b1a3 b1c3 b1d2 b3a2 b3c4 b3d5 g3f2 g3f3 g3f4 g3g2 g3g4 g3h2 g3h3 g3h4',
  'legare-v2-42':
    'a2a3 a2a4 b1a1 b1b2 b1c1 c2c4 f2d4 f2e3 f2g1 h3c8 h3d7 h3e6 h3f1 h3f5 h3g2 h3g4',
  'legare-v2-48': 'a2b3 a2c4 a2d5 a2e6 b2a1 b2a3 b2b1 b2c1 b2c2 b2c3 d3d4 h1f2 h1g3 h2h3 h2h4',
  'descoperit-v2-30': 'c4d4',
  'frigare-v2-32': 'e8e3',
  'frigare-v2-45':
    'b6a7 b6b5 b6b7 b6c7 d2a5 d2b4 d2c3 d2e1 d2e3 d2g5 e2e4 e6d5 e6d7 e6e3 e6e4 e6e5 e6e7 e6f7 e6g6 e6g8 f2f3 f2f4',
  'frigare-v2-46': 'c2d3 d7c6 d7c7',
  'frigare-v2-50': 'c8h3',
}))
  bank.find((p) => p.id === id).x = Object.fromEntries(
    list.split(' ').map((m) => [m, ['', 3]]),
  );
// The generated hint leads to one move. These exercises accept others too, so the hint
// must hold for each of them (tests/verify-exercises.cjs plays them all).
for (const [n, text] of [
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 16, 17].map((n) => [n, 'Fă-l să plece de acolo!']),
  ...[11, 15, 18, 22, 26, 35, 36, 40, 44, 46, 47, 48, 49].map((n) => [n, 'Caută toate șahurile!']),
]) {
  const p = bank.find((q) => q.id === 'aparator-v2-' + n);
  p.h = p.h.replace(/Atrage-l.*/, text);
}
for (const id of [
  'furculita-v2-3',
  'furculita-v2-5',
  'furculita-v2-41',
  'furculita-v2-42',
  'descoperit-v2-6',
  'descoperit-v2-29',
  'descoperit-v2-37',
  'frigare-v2-37',
]) {
  const p = bank.find((q) => q.id === id),
    target = p.l[2].slice(2);
  p.h =
    'Caută toate șahurile. După care câștigi ' +
    name(game(p.f).get(target).type) +
    ' de pe ' +
    target +
    '?';
}
bank.find((p) => p.id === 'sufocat-v2-30').h = 'Dă un șah cu dama. Cum răspunde negrul?';
bank.find((p) => p.id === 'sufocat-v2-43').h = 'Ia o piesă cu dama. Ce poate face apoi negrul?';
// Shuffle only the display order after generation, keeping IDs and the
// positions attached to saved results stable across regeneration.
for (const group of groups) {
  for (let start = 0; start < group.length; start += 10) {
    for (let i = start + 9; i > start; i--) {
      const j = start + rand(i - start + 1);
      [group[i], group[j]] = [group[j], group[i]];
    }
  }
}
fs.writeFileSync('data/practice.js', 'const PRACTICE = ' + JSON.stringify({ groups, bank }) + ';\n');
