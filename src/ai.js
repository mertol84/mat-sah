// Shared by the dedicated worker and the cooperative offline fallback.
if (typeof importScripts === 'function') importScripts('../vendor/chess.js' + self.location.search);

const ChessEngine = (() => {
  const values = { p: 100, n: 320, b: 334, r: 505, q: 925, k: 20000 };
  const MATE = 30000,
    INF = 32000;
  const levels = [
    { depth: 2, ms: 220, local: 100, variety: 95 },
    { depth: 4, ms: 700, local: 310, variety: 25 },
    { depth: 8, ms: 1950, local: 670, variety: 0 },
  ];
  const clock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const distance = (a, b) => Math.max(Math.abs((a & 7) - (b & 7)), Math.abs((a >> 4) - (b >> 4)));
  const center = (s) => 7 - Math.abs(2 * (s & 7) - 7) / 2 - Math.abs(2 * (s >> 4) - 7) / 2;
  const index = (m) => (m.from << 7) + m.to;
  const same = (a, b) => a && b && index(a) === index(b) && a.promotion === b.promotion;

  // Centipawns, relative to the side to move. 0x88 square numbering matches chess.js.
  function evaluate(board, side) {
    const pawns = [Array(8).fill(0), Array(8).fill(0)];
    const front = [Array(8).fill(8), Array(8).fill(8)];
    const bishops = [0, 0],
      kings = [0, 0],
      material = [0, 0];
    let score = 0,
      phase = 0,
      shade = 0;
    for (let s = 0; s < 120; s++) {
      if (s & 8) {
        s += 7;
        continue;
      }
      const p = board[s];
      if (!p) continue;
      const c = +(p.color === 'b'),
        f = s & 7,
        rank = c ? s >> 4 : 7 - (s >> 4);
      if (p.type === 'k') {
        kings[c] = s;
        continue;
      }
      material[c] += values[p.type];
      if (p.type === 'p') {
        pawns[c][f]++;
        front[c][f] = Math.min(front[c][f], rank);
      } else phase += values[p.type];
      if (p.type === 'b') {
        bishops[c]++;
        shade = (f + (s >> 4)) & 1;
      }
    }
    const opening = Math.min(1, phase / 5000);
    for (let s = 0; s < 120; s++) {
      if (s & 8) {
        s += 7;
        continue;
      }
      const p = board[s];
      if (!p) continue;
      const c = +(p.color === 'b'),
        f = s & 7,
        rank = c ? s >> 4 : 7 - (s >> 4);
      const own = pawns[c],
        enemy = pawns[1 - c];
      let bonus = 0;
      switch (p.type) {
        case 'p': {
          if (own[f] > 1) bonus -= 14;
          if (!own[f - 1] && !own[f + 1]) bonus -= 11;
          if (f === 3 || f === 4) bonus += rank <= 1 ? -9 : 16;
          const passed = [f - 1, f, f + 1].every(
            (x) => x < 0 || x > 7 || front[1 - c][x] >= 7 - rank,
          );
          bonus += rank * 4;
          if (passed) bonus += [0, 4, 8, 16, 30, 58, 115, 0][rank] * (1.65 - opening);
          break;
        }
        case 'n':
          bonus = 12 * center(s) - 43 - (rank === 0 ? 16 : 0);
          break;
        case 'b':
          bonus = 5 * center(s) - (rank === 0 ? 16 : 0);
          break;
        case 'r':
          bonus = (!own[f] ? (enemy[f] ? 12 : 23) : 0) + (rank === 6 ? 24 : 0);
          break;
        case 'q':
          bonus = 2 * center(s) - (rank > 1 ? opening * 14 : 0);
          break;
        case 'k': {
          let shelter = (rank === 0 && (f <= 2 || f >= 6) ? 34 : 0) - rank * 19;
          for (const d of [-1, 0, 1]) {
            const a = s + (c ? 16 : -16) + d;
            if (!(a & 136) && board[a]?.type === 'p' && board[a].color === p.color) shelter += 11;
          }
          bonus = opening * shelter + (1 - opening) * center(s) * 11;
          break;
        }
      }
      score += (c ? -1 : 1) * bonus;
    }
    for (const c of [0, 1]) {
      const enemy = 1 - c;
      let v = material[c] + (bishops[c] >= 2 ? 34 : 0);
      if (!material[enemy] && material[c] >= 500) {
        // Drive the lone king to the rim and bring our king up to support mate.
        // Bishop and knight mate only in a corner of the bishop's colour.
        const k = kings[enemy],
          x = k & 7,
          y = k >> 4;
        const edge =
          bishops[c] === 1 && material[c] === values.b + values.n
            ? Math.abs(shade ? x - y : 7 - x - y)
            : 6 - center(k);
        v += 35 * edge - 19 * distance(kings[c], kings[enemy]);
      }
      score += (c ? -1 : 1) * v;
    }
    return Math.round(side === 'w' ? score : -score);
  }

  // King and pawn versus king. Normalize the stronger side to White. Solve
  // only this file, from rank seven back to the pawn, caching finished layers.
  // Zero means draw. Positive distances count plies to the next winning push.
  const kpk = new Map();
  const squares = Array.from({ length: 64 }, (_, i) => i);
  const close = (a, b) => Math.max(Math.abs((a & 7) - (b & 7)), Math.abs((a >> 3) - (b >> 3))) <= 1;
  const near = squares.map((a) => squares.filter((b) => a !== b && close(a, b)));
  function* pawnEnding(g, position, roots, local) {
    const units = [];
    position.board.forEach((unit, i) => {
      if (unit) units.push({ ...unit, i });
    });
    const pawn = units.find((p) => p.type === 'p');
    if (units.length !== 3 || !pawn) return;
    const attacker = g.turn() === pawn.color;
    const normalize = (s) => (s & 7) + 8 * (pawn.color === 'w' ? 7 - (s >> 4) : s >> 4);
    const square = normalize(pawn.i);
    const king = (own) =>
      normalize(units.find((u) => u.type === 'k' && (u.color === pawn.color) === own).i);
    const strong = king(true),
      weak = king(false);
    const state = (a, b, defense) => a * 128 + b * 2 + Number(defense);
    let slice = clock();
    for (let p = 48 + (square & 7); p >= square; p -= 8) {
      if (kpk.has(p)) continue;
      const scores = new Uint8Array(8192);
      const parents = new Array(8192),
        waiting = new Uint8Array(8192),
        queue = [];
      const threatened = (b) => close(p, b) && (b === p + 7 || b === p + 9);
      const add = (id, child) => (parents[child] ??= []).push(id);
      function mark(id, d) {
        if (!scores[id]) {
          scores[id] = d;
          queue.push(id);
        }
      }
      for (const a of squares) {
        if (local && clock() - slice >= 5) {
          yield;
          slice = clock();
        }
        for (const b of squares) {
          if (a === p || b === p || close(a, b)) continue;
          const white = state(a, b, false),
            black = white + 1;
          for (const z of near[b]) {
            if (close(z, a) || threatened(z)) continue;
            waiting[black]++;
            // Capturing the pawn is a permanent escape.
            if (z !== p) add(black, state(a, z, false));
          }
          if (threatened(b)) {
            if (!waiting[black]) mark(black, 1);
            continue;
          }
          for (const z of near[a]) if (z !== p && !close(z, b)) add(white, state(z, b, true));
          const dest = p + 8;
          if (dest === a || dest === b) continue;
          if (p >= 48) {
            if (!close(dest, b) || close(dest, a)) mark(white, 1);
          } else if (
            kpk.get(dest)[black] ||
            (p < 16 && p + 16 !== a && p + 16 !== b && kpk.get(p + 16)[black])
          )
            mark(white, 1);
        }
      }
      for (const child of queue) {
        if (local && clock() - slice >= 5) {
          yield;
          slice = clock();
        }
        for (const id of parents[child] || []) {
          if (!(id & 1) || !--waiting[id]) mark(id, scores[child] + 1);
        }
      }
      kpk.set(p, scores);
    }
    let choice,
      best = -Infinity;
    for (const move of roots) {
      const z = normalize(move.to);
      let d = 0;
      if (move.promotion) {
        position.make(move);
        const safe = !g.in_stalemate() && !position.moves().some((m) => m.captured);
        position.undo();
        if (safe && 'qr'.includes(move.promotion)) d = 1;
      } else if (move.piece === 'p') {
        if (kpk.get(z)[state(strong, weak, true)]) d = 1;
      } else if (!move.captured) {
        const next = attacker ? state(z, weak, true) : state(strong, z, false);
        const remaining = kpk.get(square)[next];
        if (remaining && remaining + position.halfmoves() < 100) d = 1 + remaining;
      }
      const score =
        (attacker ? 1 : -1) * (d ? 1000 - d : 0) +
        (move.captured ? 2 : 0) +
        (move.promotion === 'q' ? 0.1 : 0);
      if (score > best) {
        choice = move;
        best = score;
      }
    }
    return choice;
  }

  function* search(request, local = false) {
    const { id, fen } = request,
      G = new Chess(fen),
      pos = G.searchPosition();
    // A low depth or random variety shuffles until the 50-move draw against a lone king.
    const lone = !(G.turn() === 'w' ? /[qrbnp]/ : /[QRBNP]/).test(fen.split(' ')[0]);
    const settings =
      lone && request.level !== 2 ? { ...levels[2], ms: 700 } : levels[request.level] || levels[0];
    const start = clock(),
      deadline = start + (local ? settings.local : settings.ms);
    let slice = start,
      nodes = 0,
      depth = 0;
    const table = new Map(),
      killers = [],
      history = new Int32Array(16384);
    const path = new Map();
    for (const key of request.previous || []) path.set(key, (path.get(key) || 0) + 1);
    const keyOf = () => G.fen().split(' ', 4).join(' ');
    const root = keyOf();
    const encode = (m) => pos.square(m.from) + pos.square(m.to) + (m.promotion || '');
    const result = (m, source) => ({
      id,
      from: pos.square(m.from),
      to: pos.square(m.to),
      promotion: m.promotion || 'q',
      depth,
      nodes,
      source,
    });
    if (path.get(root) >= 2 || pos.halfmoves() >= 100 || G.insufficient_material()) return null;
    path.set(root, (path.get(root) || 0) + 1);
    const roots = pos.moves();
    if (!roots.length) return null;
    const order = (m, preferred, ply) => {
      if (same(m, preferred)) return 100000;
      if (m.promotion || m.captured)
        return (
          30000 +
          (values[m.promotion] || 0) * 10 +
          (values[m.captured] || 0) * 10 -
          values[m.piece] / 10
        );
      if (same(m, killers[ply])) return 18000;
      return history[index(m)] + (m.flags & 96 ? 60 : 0) + center(m.to) - center(m.from);
    };
    roots.sort((a, b) => order(b) - order(a));
    // Always check immediate mates, even with a very small computation budget.
    for (const m of roots) {
      pos.make(m);
      const mate = G.in_checkmate();
      pos.undo();
      if (mate) return result(m, 'mate');
    }
    const ending = yield* pawnEnding(G, pos, roots, local);
    if (ending) return result(ending, 'pawn');
    const book = roots.filter((m) => request.book?.includes(encode(m)));
    if (book.length) return result(book[Math.floor(Math.random() * book.length)], 'book');
    if (roots.length === 1) return result(roots[0], 'forced');

    const STOP = Symbol('deadline');
    function* visit(d, alpha, beta, ply) {
      if ((++nodes & 15) === 0) {
        if (local && clock() - slice >= 6) {
          yield;
          slice = clock();
        }
        if (clock() >= deadline) throw STOP;
      }
      const check = G.in_check(),
        side = G.turn(),
        key = keyOf();
      const prior = path.get(key) || 0;
      if (prior >= 2 || pos.halfmoves() >= 100) return check && G.in_checkmate() ? -MATE + ply : 0;
      if (G.insufficient_material()) return 0;
      const quiet = d <= 0;
      const cacheKey = key + ' ' + pos.halfmoves();
      const cached = table.get(cacheKey);
      if (!quiet && !prior && cached?.depth >= d) {
        if (
          cached.bound === 'exact' ||
          (cached.bound === 'lower' && cached.value >= beta) ||
          (cached.bound === 'upper' && cached.value <= alpha)
        )
          return cached.value;
      }
      const moves = pos.moves({ legal: false });
      const original = alpha;
      let best = -INF,
        choice,
        legal = 0;
      if (quiet && !check) {
        best = evaluate(pos.board, side);
        // A static evaluation isn't a legal option in stalemate.
        if (best >= beta || d <= -6) {
          for (const m of moves) {
            pos.make(m);
            const ok = !pos.attacked(side);
            pos.undo();
            if (ok) return best;
          }
          return 0;
        }
        alpha = Math.max(alpha, best);
      }
      for (const m of moves) m.priority = order(m, cached?.move, ply);
      moves.sort((a, b) => b.priority - a.priority);
      path.set(key, prior + 1);
      try {
        for (const m of moves) {
          const skip = quiet && !check && !m.captured && !m.promotion;
          if (skip && legal) break;
          pos.make(m);
          if (pos.attacked(side)) {
            pos.undo();
            continue;
          }
          legal++;
          if (skip) {
            pos.undo();
            break;
          }
          let score;
          try {
            score =
              ply >= 32
                ? -evaluate(pos.board, G.turn())
                : -(yield* visit(d - 1, -beta, -alpha, ply + 1));
          } finally {
            pos.undo();
          }
          if (score > best) {
            best = score;
            choice = m;
          }
          alpha = Math.max(alpha, best);
          if (alpha >= beta) {
            if (!quiet && !m.captured && !m.promotion) {
              killers[ply] = m;
              history[index(m)] = Math.min(15000, history[index(m)] + d * d);
            }
            break;
          }
        }
      } finally {
        if (prior) path.set(key, prior);
        else path.delete(key);
      }
      if (!legal) return check ? -MATE + ply : 0;
      if (!quiet && !prior && Math.abs(best) < MATE - 100 && table.size < 30000) {
        table.set(cacheKey, {
          depth: d,
          value: best,
          move: choice,
          bound: best <= original ? 'upper' : best >= beta ? 'lower' : 'exact',
        });
      }
      return best;
    }

    let selected = roots[0];
    // Publish only completed iterations. Search a small score window on the
    // teaching levels so the bot can vary moves without overlooking forced mates.
    try {
      for (let d = 1; d <= settings.depth; d++) {
        let best = -INF;
        const scored = [];
        for (const m of roots) {
          pos.make(m);
          let score;
          try {
            score = -(yield* visit(d - 1, -INF, Math.min(INF, -best + settings.variety + 1), 1));
          } finally {
            pos.undo();
          }
          best = Math.max(best, score);
          scored.push({ m, score });
          if (best >= MATE - 3) break;
        }
        depth = d;
        scored.sort((a, b) => b.score - a.score);
        const pool = scored.filter(
          (x) => x.score >= best - (Math.abs(best) > MATE - 100 ? 0 : settings.variety),
        );
        selected = pool[Math.floor(Math.random() * pool.length)].m;
        if (best >= MATE - 3 || clock() >= deadline) break;
        roots.splice(0, roots.length, ...scored.map((x) => x.m));
      }
    } catch (error) {
      if (error !== STOP) throw error;
    }
    return result(selected, 'search');
  }
  return { search };
})();
if (typeof importScripts === 'function') {
  onmessage = (event) => postMessage(ChessEngine.search(event.data).next().value);
}
