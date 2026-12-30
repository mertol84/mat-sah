// Shared by the dedicated worker and the cooperative offline fallback.
if (typeof importScripts === 'function') importScripts('../vendor/chess.js' + self.location.search);

const ChessEngine = {};
{
  const values = { p: 100, n: 320, b: 334, r: 505, q: 925, k: 20000 };
  const MATE = 30000,
    INF = 32000,
    STOP = Symbol('deadline');
  // `variety`: how much worse than the best move, in centipawns, the robot's move can be.
  const levels = [
    { depth: 1, ms: 220, local: 100, variety: 600 },
    { depth: 1, ms: 220, local: 100, variety: 400 },
    { depth: 2, ms: 220, local: 100, variety: 280 },
    { depth: 2, ms: 220, local: 100, variety: 180 },
    { depth: 2, ms: 220, local: 100, variety: 95 },
    { depth: 3, ms: 400, local: 180, variety: 70 },
    { depth: 3, ms: 400, local: 180, variety: 25 },
    { depth: 4, ms: 700, local: 310, variety: 25 },
    { depth: 5, ms: 1200, local: 480, variety: 10 },
    { depth: 8, ms: 1950, local: 670, variety: 0 },
  ];
  const clock = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const distance = (a, b) => Math.max(Math.abs((a & 7) - (b & 7)), Math.abs((a >> 4) - (b >> 4)));
  const center = (s) => 7 - Math.abs(2 * (s & 7) - 7) / 2 - Math.abs(2 * (s >> 4) - 7) / 2;
  const rankOf = (s, c) => (c ? s >> 4 : 7 - (s >> 4));
  const index = (m) => (m.from << 7) + m.to;
  const same = (a, b) => a && b && index(a) === index(b) && a.promotion === b.promotion;

  // Without a worker the search shares the page: it yields after each slice of time.
  class Pace {
    constructor(local, ms) {
      this.local = local;
      this.ms = ms;
      this.start();
    }

    start() {
      this.from = clock();
    }

    due() {
      return this.local && clock() - this.from >= this.ms;
    }
  }

  // What the bonuses need to know about the whole board. Index 0 is White, 1 is Black.
  const survey = (board) => {
    const pawns = [Array(8).fill(0), Array(8).fill(0)];
    const front = [Array(8).fill(8), Array(8).fill(8)];
    const bishops = [0, 0],
      kings = [0, 0],
      material = [0, 0];
    let phase = 0,
      shade = 0;
    for (let s = 0; s < 120; s++) {
      if (s & 8) {
        s += 7;
        continue;
      }
      const p = board[s];
      if (!p) continue;
      const c = +(p.color === 'b'),
        f = s & 7;
      if (p.type === 'k') {
        kings[c] = s;
        continue;
      }
      material[c] += values[p.type];
      if (p.type === 'p') {
        pawns[c][f]++;
        front[c][f] = Math.min(front[c][f], rankOf(s, c));
      } else phase += values[p.type];
      if (p.type === 'b') {
        bishops[c]++;
        shade = (f + (s >> 4)) & 1;
      }
    }
    return { pawns, front, bishops, kings, material, shade, opening: Math.min(1, phase / 5000) };
  };

  const pawnBonus = (f, rank, own, enemyFront, opening) => {
    let bonus = 0;
    if (own[f] > 1) bonus -= 14;
    if (!own[f - 1] && !own[f + 1]) bonus -= 11;
    if (f === 3 || f === 4) bonus += rank <= 1 ? -9 : 16;
    const passed = [f - 1, f, f + 1].every((x) => x < 0 || x > 7 || enemyFront[x] >= 7 - rank);
    bonus += rank * 4;
    if (passed) bonus += [0, 4, 8, 16, 30, 58, 115, 0][rank] * (1.65 - opening);
    return bonus;
  };

  const kingBonus = (board, s, rank, opening) => {
    const { color } = board[s],
      f = s & 7;
    let shelter = (rank === 0 && (f <= 2 || f >= 6) ? 34 : 0) - rank * 19;
    for (const d of [-1, 0, 1]) {
      const a = s + (color === 'b' ? 16 : -16) + d;
      if (!(a & 136) && board[a]?.type === 'p' && board[a].color === color) shelter += 11;
    }
    return opening * shelter + (1 - opening) * center(s) * 11;
  };

  const pieceBonus = (board, s, c, { pawns, front, opening }) => {
    const f = s & 7,
      rank = rankOf(s, c);
    switch (board[s].type) {
      case 'p':
        return pawnBonus(f, rank, pawns[c], front[1 - c], opening);
      case 'n':
        return 12 * center(s) - 43 - (rank === 0 ? 16 : 0);
      case 'b':
        return 5 * center(s) - (rank === 0 ? 16 : 0);
      case 'r':
        return (!pawns[c][f] ? (pawns[1 - c][f] ? 12 : 23) : 0) + (rank === 6 ? 24 : 0);
      case 'q':
        return 2 * center(s) - (rank > 1 ? opening * 14 : 0);
      default:
        return kingBonus(board, s, rank, opening);
    }
  };

  const materialOf = (c, { bishops, kings, material, shade }) => {
    const enemy = 1 - c;
    const v = material[c] + (bishops[c] >= 2 ? 34 : 0);
    if (material[enemy] || material[c] < 500) return v;
    // Drive the lone king to the rim and bring our king up to support mate.
    // Bishop and knight mate only in a corner of the bishop's colour.
    const k = kings[enemy],
      x = k & 7,
      y = k >> 4;
    const edge =
      bishops[c] === 1 && material[c] === values.b + values.n
        ? Math.abs(shade ? x - y : 7 - x - y)
        : 6 - center(k);
    return v + (35 * edge - 19 * distance(kings[c], k));
  };

  // Centipawns, relative to the side to move. 0x88 square numbering matches chess.js.
  const evaluate = (board, side) => {
    const facts = survey(board);
    let score = 0;
    for (let s = 0; s < 120; s++) {
      if (s & 8) {
        s += 7;
        continue;
      }
      if (!board[s]) continue;
      const c = +(board[s].color === 'b');
      score += (c ? -1 : 1) * pieceBonus(board, s, c, facts);
    }
    score += materialOf(0, facts);
    score -= materialOf(1, facts);
    return Math.round(side === 'w' ? score : -score);
  };

  // King and pawn versus king. Normalize the stronger side to White. Solve
  // only this file, from rank seven back to the pawn, caching finished layers.
  // Zero means draw. Positive distances count plies to the next winning push.
  const kpk = new Map();
  const squares = Array.from({ length: 64 }, (_, i) => i);
  const close = (a, b) => Math.max(Math.abs((a & 7) - (b & 7)), Math.abs((a >> 3) - (b >> 3))) <= 1;
  const near = squares.map((a) => squares.filter((b) => a !== b && close(a, b)));
  const placement = (a, b, defense) => a * 128 + b * 2 + Number(defense);

  // One square of the pawn, with every placement of the two kings.
  class PawnLayer {
    constructor(p) {
      this.p = p;
      this.scores = new Uint8Array(8192);
      this.parents = new Array(8192);
      this.waiting = new Uint8Array(8192);
      this.queue = [];
    }

    threatened(b) {
      return close(this.p, b) && (b === this.p + 7 || b === this.p + 9);
    }

    add(id, child) {
      (this.parents[child] ??= []).push(id);
    }

    mark(id, d) {
      if (!this.scores[id]) {
        this.scores[id] = d;
        this.queue.push(id);
      }
    }

    link(a, b) {
      const { p, waiting } = this;
      if (a === p || b === p || close(a, b)) return;
      const white = placement(a, b, false),
        black = white + 1;
      for (const z of near[b]) {
        if (close(z, a) || this.threatened(z)) continue;
        waiting[black]++;
        // Capturing the pawn is a permanent escape.
        if (z !== p) this.add(black, placement(a, z, false));
      }
      if (this.threatened(b)) return;
      for (const z of near[a]) if (z !== p && !close(z, b)) this.add(white, placement(z, b, true));
      const dest = p + 8;
      if (dest === a || dest === b) return;
      if (p >= 48) {
        if (!close(dest, b) || close(dest, a)) this.mark(white, 1);
      } else if (
        kpk.get(dest)[black] ||
        (p < 16 && p + 16 !== a && p + 16 !== b && kpk.get(p + 16)[black])
      )
        this.mark(white, 1);
    }

    *solve(pace) {
      for (const a of squares) {
        if (pace.due()) {
          yield;
          pace.start();
        }
        for (const b of squares) this.link(a, b);
      }
      for (const child of this.queue) {
        if (pace.due()) {
          yield;
          pace.start();
        }
        for (const id of this.parents[child] || []) {
          if (!(id & 1) || !--this.waiting[id]) this.mark(id, this.scores[child] + 1);
        }
      }
      return this.scores;
    }
  }

  function* solvePawn(square, pace) {
    for (let p = 48 + (square & 7); p >= square; p -= 8)
      if (!kpk.has(p)) kpk.set(p, yield* new PawnLayer(p).solve(pace));
  }

  // The same table for tools/generate.cjs. White has the pawn, and squares go from a1 = 0 to h8 = 63.
  ChessEngine.pawnWins = (pawn, white, black, blackToMove) => {
    solvePawn(pawn, new Pace(false, 0)).next();
    return kpk.get(pawn)[placement(white, black, blackToMove)] > 0;
  };

  // The three pieces seen from the stronger side, or nothing for any other ending.
  const readPawnEnding = (G, pos) => {
    const units = [];
    pos.board.forEach((unit, i) => {
      if (unit) units.push({ ...unit, i });
    });
    const pawn = units.find((p) => p.type === 'p');
    if (units.length !== 3 || !pawn) return;
    const normalize = (s) => (s & 7) + 8 * (pawn.color === 'w' ? 7 - (s >> 4) : s >> 4);
    const king = (own) =>
      normalize(units.find((u) => u.type === 'k' && (u.color === pawn.color) === own).i);
    return {
      normalize,
      square: normalize(pawn.i),
      attacker: G.turn() === pawn.color,
      strong: king(true),
      weak: king(false),
    };
  };

  // Plies to the next winning push after this move; zero when the move does not win.
  const pushDistance = (G, pos, move, { normalize, square, attacker, strong, weak }) => {
    const z = normalize(move.to);
    if (move.promotion) {
      pos.make(move);
      const safe = !G.in_stalemate() && !pos.moves().some((m) => m.captured);
      pos.undo();
      return safe && 'qr'.includes(move.promotion) ? 1 : 0;
    }
    if (move.piece === 'p') return kpk.get(z)[placement(strong, weak, true)] ? 1 : 0;
    if (move.captured) return 0;
    const next = attacker ? placement(z, weak, true) : placement(strong, z, false);
    const remaining = kpk.get(square)[next];
    return remaining && remaining + pos.halfmoves() < 100 ? 1 + remaining : 0;
  };

  function* pawnEnding(G, pos, roots, local) {
    const ending = readPawnEnding(G, pos);
    if (!ending) return;
    yield* solvePawn(ending.square, new Pace(local, 5));
    let choice,
      best = -Infinity;
    for (const move of roots) {
      const d = pushDistance(G, pos, move, ending);
      const score =
        (ending.attacker ? 1 : -1) * (d ? 1000 - d : 0) +
        (move.captured ? 2 : 0) +
        (move.promotion === 'q' ? 0.1 : 0);
      if (score > best) {
        choice = move;
        best = score;
      }
    }
    return choice;
  }

  const usable = (cached, d, alpha, beta) =>
    cached?.depth >= d &&
    (cached.bound === 'exact' ||
      (cached.bound === 'lower' && cached.value >= beta) ||
      (cached.bound === 'upper' && cached.value <= alpha));

  // One request: the position, the time left and what the search has learned so far.
  class Search {
    constructor(request, local) {
      const { fen, level } = request;
      this.request = request;
      this.local = local;
      this.G = new Chess(fen);
      this.pos = this.G.searchPosition();
      // A low depth or random variety shuffles until the 50-move draw against a lone king.
      const lone = !(this.G.turn() === 'w' ? /[qrbnp]/ : /[QRBNP]/).test(fen.split(' ')[0]);
      const strongest = levels[levels.length - 1];
      this.settings =
        lone && levels[level] !== strongest ? { ...strongest, ms: 700 } : levels[level];
      this.pace = new Pace(local, 6);
      this.deadline = this.pace.from + (local ? this.settings.local : this.settings.ms);
      this.nodes = 0;
      this.depth = 0;
      this.table = new Map();
      this.killers = [];
      this.history = new Int32Array(16384);
      this.path = new Map();
      for (const key of request.previous || []) this.path.set(key, (this.path.get(key) || 0) + 1);
    }

    result(m, source) {
      const { pos, depth, nodes } = this;
      return {
        id: this.request.id,
        from: pos.square(m.from),
        to: pos.square(m.to),
        promotion: m.promotion || 'q',
        depth,
        nodes,
        source,
      };
    }

    order(m, preferred, ply) {
      if (same(m, preferred)) return 100000;
      if (m.promotion || m.captured)
        return (
          30000 +
          (values[m.promotion] || 0) * 10 +
          (values[m.captured] || 0) * 10 -
          values[m.piece] / 10
        );
      if (same(m, this.killers[ply])) return 18000;
      return this.history[index(m)] + (m.flags & 96 ? 60 : 0) + center(m.to) - center(m.from);
    }

    mates(m) {
      this.pos.make(m);
      const mate = this.G.in_checkmate();
      this.pos.undo();
      return mate;
    }

    *run() {
      const { G, pos, path, request } = this;
      const root = pos.key();
      if (path.get(root) >= 2 || pos.halfmoves() >= 100 || G.insufficient_material()) return null;
      path.set(root, (path.get(root) || 0) + 1);
      const roots = pos.moves();
      if (!roots.length) return null;
      roots.sort((a, b) => this.order(b) - this.order(a));
      // Always check immediate mates, even with a very small computation budget.
      const mate = roots.find((m) => this.mates(m));
      if (mate) return this.result(mate, 'mate');
      const ending = yield* pawnEnding(G, pos, roots, this.local);
      if (ending) return this.result(ending, 'pawn');
      const encode = (m) => pos.square(m.from) + pos.square(m.to) + (m.promotion || '');
      const book = roots.filter((m) => request.book?.includes(encode(m)));
      if (book.length) return this.result(book[Math.floor(Math.random() * book.length)], 'book');
      if (roots.length === 1) return this.result(roots[0], 'forced');
      return this.result(yield* this.deepen(roots), 'search');
    }

    // Publish only completed iterations. Search a small score window on the
    // teaching levels so the bot can vary moves without overlooking forced mates.
    *deepen(roots) {
      const { depth, variety } = this.settings;
      let selected = roots[0];
      try {
        for (let d = 1; d <= depth; d++) {
          const scored = yield* this.scoreRoots(d, roots);
          this.depth = d;
          scored.sort((a, b) => b.score - a.score);
          const best = scored[0].score;
          const pool = scored.filter(
            (x) => x.score >= best - (Math.abs(best) > MATE - 100 ? 0 : variety),
          );
          selected = pool[Math.floor(Math.random() * pool.length)].m;
          if (best >= MATE - 3 || clock() >= this.deadline) break;
          roots = scored.map((x) => x.m);
        }
      } catch (error) {
        if (error !== STOP) throw error;
      }
      return selected;
    }

    *scoreRoots(d, roots) {
      const { pos } = this;
      const scored = [];
      let best = -INF;
      for (const m of roots) {
        pos.make(m);
        const beta = Math.min(INF, -best + this.settings.variety + 1);
        let score;
        try {
          score = -(yield* this.visit(d - 1, -INF, beta, 1));
        } finally {
          pos.undo();
        }
        best = Math.max(best, score);
        scored.push({ m, score });
        if (best >= MATE - 3) break;
      }
      return scored;
    }

    hasLegal(moves, side) {
      return moves.some((m) => {
        this.pos.make(m);
        const ok = !this.pos.attacked(side);
        this.pos.undo();
        return ok;
      });
    }

    *visit(d, alpha, beta, ply) {
      if ((++this.nodes & 15) === 0) {
        if (this.pace.due()) {
          yield;
          this.pace.start();
        }
        if (clock() >= this.deadline) throw STOP;
      }
      const { G, pos, path, table } = this;
      const check = G.in_check(),
        side = G.turn(),
        key = pos.key();
      const prior = path.get(key) || 0;
      if (prior >= 2 || pos.halfmoves() >= 100) return check && G.in_checkmate() ? -MATE + ply : 0;
      if (G.insufficient_material()) return 0;
      const quiet = d <= 0;
      const cacheKey = key + ' ' + pos.halfmoves();
      const cached = table.get(cacheKey);
      if (!quiet && !prior && usable(cached, d, alpha, beta)) return cached.value;
      const moves = pos.moves({ legal: false });
      const original = alpha;
      let best = -INF;
      if (quiet && !check) {
        best = evaluate(pos.board, side);
        // A static evaluation isn't a legal option in stalemate.
        if (best >= beta || d <= -6) return this.hasLegal(moves, side) ? best : 0;
        alpha = Math.max(alpha, best);
      }
      for (const m of moves) m.priority = this.order(m, cached?.move, ply);
      moves.sort((a, b) => b.priority - a.priority);
      path.set(key, prior + 1);
      let choice,
        legal = 0;
      try {
        for (const m of moves) {
          const skip = quiet && !check && !m.captured && !m.promotion;
          if (skip && legal) break;
          pos.make(m);
          let score;
          try {
            if (pos.attacked(side)) continue;
            legal++;
            if (skip) break;
            score =
              ply >= 32
                ? -evaluate(pos.board, G.turn())
                : -(yield* this.visit(d - 1, -beta, -alpha, ply + 1));
          } finally {
            pos.undo();
          }
          if (score > best) {
            best = score;
            choice = m;
          }
          alpha = Math.max(alpha, best);
          if (alpha >= beta) {
            if (!quiet) this.praise(m, d, ply);
            break;
          }
        }
      } finally {
        if (prior) path.set(key, prior);
        else path.delete(key);
      }
      if (!legal) return check ? -MATE + ply : 0;
      if (!quiet && !prior && Math.abs(best) < MATE - 100 && table.size < 30000) {
        const bound = best <= original ? 'upper' : best >= beta ? 'lower' : 'exact';
        table.set(cacheKey, { depth: d, value: best, move: choice, bound });
      }
      return best;
    }

    // A quiet move that refutes one line is tried early in the next ones.
    praise(m, d, ply) {
      if (m.captured || m.promotion) return;
      this.killers[ply] = m;
      this.history[index(m)] = Math.min(15000, this.history[index(m)] + d * d);
    }
  }

  ChessEngine.search = function* (request, local = false) {
    return yield* new Search(request, local).run();
  };
}
if (typeof importScripts === 'function') {
  onmessage = (event) => postMessage(ChessEngine.search(event.data).next().value);
}
