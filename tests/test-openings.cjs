const fs = require('fs'),
  vm = require('vm'),
  assert = require('assert/strict');
const { Chess } = require('../vendor/chess.js');
const OPENINGS = vm.runInNewContext(fs.readFileSync('data/openings.js', 'utf8') + ';OPENINGS');
const ids = new Set();
for (const o of OPENINGS) {
  assert(!ids.has(o.id) && !ids.has(o.n), o.id + ' duplicate');
  ids.add(o.id).add(o.n);
  const g = new Chess(),
    s = o.m.split(' ');
  for (const x of s) assert.equal(g.move(x)?.san, x, `${o.id}: ${x}`);
  assert.equal(s.length % 2, o.me == 'w' ? 1 : 0, o.id + ' must end with the pupil move');
  assert.equal(o.t.length, Math.ceil(s.length / 2), o.id + ' captions');
  assert.equal(g.in_checkmate(), s.at(-1).endsWith('#'), o.id + ' mate');
}
console.log(OPENINGS.length + ' opening lines are legal');

// The same board with this side to move.
function turn(g, color) {
  const fen = g.fen().split(' ');
  if (fen[1] !== color) fen[3] = '-';
  fen[1] = color;
  return new Chess(fen.join(' '));
}
// "Calul atacă e5" must hold on the board. An enemy pawn put on the target makes a guard a capture.
function attacks(g, from, to) {
  if (!g.get(from)) return false;
  const { color } = g.get(from),
    b = turn(g, color);
  b.put({ type: 'p', color: color === 'w' ? 'b' : 'w' }, to);
  return b.moves({ square: from, verbose: true }).some((m) => m.to === to);
}
const PIECES = { pionul: 'p', calul: 'n', nebunul: 'b', turnul: 'r', dama: 'q' };
const { SQUARES } = new Chess();
// Plain sentences like "Calul iese și atacă pionul e5". Any other wording returns nothing and needs a
// check in FACTS.
const UNIT = '(?:pionul|calul|nebunul|turnul|dama)',
  WHO = `${UNIT}(?: [a-h][1-8])?`,
  WHAT = `(?:${UNIT} )?[a-h][1-8]`;
const CLAIM = new RegExp(
  `^(?:acum )?(${WHO}(?:(?:, | și )${WHO})*)(?: iese și)? (atacă|apără|păzește|vede) ((?:și )?${WHAT}(?:,? și ${WHAT})*)[.]?$`,
);
function claim(g, sentence, from, me) {
  const [, who, verb, what] = sentence.toLowerCase().match(CLAIM) || [];
  if (!who) return;
  let holds;
  for (const [, name, home] of who.matchAll(/(\p{L}{4,})(?: ([a-h][1-8]))?/gu)) {
    const own = from.filter((q) => g.get(q).type === PIECES[name] && (!home || q === home));
    if (from.length === 1 && !own.length) return; // the sentence is about another piece
    for (const [, unit, to] of what.matchAll(/(?:(\p{L}{4,}) )?([a-h][1-8])/gu)) {
      const target = g.get(to);
      holds =
        holds !== false &&
        own.some((q) => attacks(g, q, to)) &&
        (!unit || target?.type === PIECES[unit]) &&
        // You attack an enemy piece and guard your own.
        (!target || verb === 'vede' || (target.color === me) === (verb !== 'atacă'));
    }
  }
  return holds;
}
// The moves that give an opening its name, from general opening theory.
const NAMES = {
  'Partida italiană': 'e4 e5 Nf3 Nc6 Bc4',
  'Partida spaniolă': 'e4 e5 Nf3 Nc6 Bb5',
  'Partida scoțiană': 'e4 e5 Nf3 Nc6 d4',
  'Gambitul damei': 'd4 d5 c4',
  'Sistemul Londra': 'd4 d5 Bf4',
  'Apărarea siciliană': 'e4 c5',
  'Varianta Najdorf': 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6',
  'Apărarea franceză': 'e4 e6',
  'Apărarea Caro-Kann': 'e4 c6',
  'Indiana regelui': 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6',
  'Apărarea slavă': 'd4 d5 c4 c6',
  'Capcana lui Blackburne': 'e4 e5 Nf3 Nc6 Bc4 Nd4',
};
const named = (line, name) => (line.join(' ') + ' ').startsWith(NAMES[name] + ' ');

const other = { w: 'b', b: 'w' };
const has = (g, unit, ...squares) =>
  squares.every((q) => g.get(q)?.color === unit[0] && g.get(q).type === unit[1]);
const guards = (g, to, color) =>
  SQUARES.filter((q) => q !== to && g.get(q)?.color === color && attacks(g, q, to));
const king = (g, color) => SQUARES.find((q) => has(g, color + 'k', q));
const around = (s) =>
  SQUARES.filter(
    (q) => q !== s && [0, 1].every((i) => Math.abs(q.charCodeAt(i) - s.charCodeAt(i)) < 2),
  );
const without = (g, square) => {
  const b = turn(g, g.turn());
  b.remove(square);
  return b;
};
// The piece on `square` hides `target` from the piece on `from`.
const pin = (g, from, square, target) =>
  attacks(g, from, square) &&
  !attacks(g, from, target) &&
  attacks(without(g, square), from, target);
// The move is legal, also when it is not this side's turn.
const can = (g, color, san) => !!turn(g, color).move(san);
const play = (g, ...sans) => {
  const b = new Chess(g.fen());
  for (const san of sans) assert(b.move(san), san);
  return b;
};

// Engine scores measured once and kept in the repo: the engine itself is not needed here.
const position = (g) => g.fen().split(' ').slice(0, 4).join(' ');
const SCORES = new Map(
  fs
    .readFileSync('tests/openings-scores.tsv', 'utf8')
    .split(/\r?\n/)
    .filter((row) => row && row[0] !== '#')
    .map((row) => row.split('\t'))
    .flatMap(([fen, san, ...cells]) =>
      // A plan has one cell for each reply: "reply best ours".
      cells[0].includes(' ')
        ? cells.map((cell) => {
            const [reply, best, ours] = cell.split(' ');
            return [position(play(new Chess(fen + ' 0 1'), reply)), san, best, ours];
          })
        : [[fen, san, ...cells]],
    )
    .map(([fen, san, best, ours]) => [fen + ' ' + san, { ours: +ours, loss: best - ours }]),
);
const stale = new Set(SCORES.keys());
function score(g, san) {
  const key = position(g) + ' ' + san;
  assert(SCORES.has(key), 'measure this move for tests/openings-scores.tsv: ' + key);
  stale.delete(key);
  return SCORES.get(key);
}
// The replies that attack nothing new: each of your pieces has no more attackers than before.
const quiet = (g) => {
  const hits = (b) =>
    turn(b, g.turn())
      .moves({ verbose: true })
      .filter((m) => m.captured)
      .map((m) => m.to);
  const count = (list, square) => list.filter((q) => q === square).length;
  const before = hits(g);
  return g.moves().filter((san) => {
    const after = hits(play(g, san));
    return after.every((q) => count(after, q) <= count(before, q));
  });
};
// A plan like "Apoi vrei să joci d4" must be good after each reply. It may lose a pawn or more against
// the best move only when the reply was a mistake. After a check there is no choice.
const holds = (g, san, replies = g.moves()) =>
  replies.every((reply) => {
    const b = play(g, reply);
    if (b.in_check()) return true;
    if (!can(b, b.turn(), san)) return false;
    const { ours, loss } = score(b, san);
    return ours > -100 && (loss < 100 || ours + loss >= 100);
  });
const opens = (c, square) =>
  turn(c.now, c.me).moves({ square }).length > turn(c.was, c.me).moves({ square }).length;
const castled = (g, color) => has(g, color + 'k', color === 'w' ? 'g1' : 'g8');
// How many of the two knights or bishops have left home.
const out = (g, unit) =>
  (unit[1] === 'n' ? ['b', 'g'] : ['c', 'f']).filter(
    (file) => !has(g, unit, file + (unit[0] === 'w' ? 1 : 8)),
  ).length;
const back = ({ m }) => m.from[1] > m.to[1] === (m.color === 'w') && m.from[1] !== m.to[1];
const smothered = (g) =>
  g.in_checkmate() && around(king(g, g.turn())).every((q) => g.get(q)?.color === g.turn());
const material = (g) =>
  SQUARES.reduce((sum, q) => {
    const p = g.get(q);
    return (
      sum + (p ? { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }[p.type] * (p.color === 'w' ? 1 : -1) : 0)
    );
  }, 0);
// The side to move gives a check that allows mate on the next move, whatever the reply.
const forcesMate = (g) =>
  g.moves().some((san) => {
    const b = play(g, san);
    return (
      b.in_check() &&
      b.moves().every((reply) =>
        play(b, reply)
          .moves()
          .some((x) => x.endsWith('#')),
      )
    );
  });

// Checks for the other sentences. Each key starts with the place of the sentence: `n`, `sub`, `idea`,
// `end`, or the pupil move that the caption belongs to. c.was and c.now are the boards around the pupil
// move c.m, c.end is the last board, and c.at(n) is the board after n half-moves.
const FACTS = {
  // Captions that mean the same in every lesson.
  '': {
    'Pionul ia centrul.': ({ m }) => m.piece === 'p' && /^[de][45]$/.test(m.to),
    'Rocada mică: regele e la adăpost.': ({ m, end }) => m.flags === 'k' && castled(end, m.color),
    'Nebunul dă înapoi.': (c) => c.m.piece === 'b' && back(c),
    'Iei pionul înapoi.': ({ m, line, ply }) => m.captured === 'p' && /x/.test(line[ply - 2]),
    'Dă mat!': ({ now }) => now.in_checkmate(),
    'Mat sufocat!': ({ now, m }) => m.piece === 'n' && smothered(now),
    'Șah!': ({ now }) => now.in_check(),
  },
  italiana: {
    'sub: Nebunul vede f7': ({ at, end }) => [at(5), end].every((g) => attacks(g, 'c4', 'f7')),
    'idea: Pion în centru.': ({ end }) => has(end, 'wp', 'e4'),
    'idea: Scoți un cal și un nebun.': ({ end }) => out(end, 'wn') === 1 && out(end, 'wb') === 1,
    'idea: Apoi faci rocada.': ({ at, m }) => m.flags === 'k' && holds(at(9), 'O-O', quiet(at(9))),
    'e4: Face loc damei și nebunului.': (c) => opens(c, 'd1') && opens(c, 'f1'),
    'Bc4: E câmpul slab al negrului.': ({ now }) => !guards(now, 'f7', 'b').some((q) => q !== 'e8'),
    'c3: Te ajută să joci d4.': ({ now, end }) =>
      [now, end].every((g) => can(g, 'w', 'd4') && attacks(g, 'c3', 'd4')),
    'd3: Aperi pionul e4.': ({ now, m }) => has(now, 'wp', 'e4') && attacks(now, m.to, 'e4'),
    'd3: Faci loc nebunului c1.': (c) => opens(c, 'c1'),
    'O-O: Turnul intră în joc.': ({ now, was }) => has(was, 'wr', 'h1') && has(now, 'wr', 'f1'),
    'end: Ai pion în centru.': ({ end }) => has(end, 'wp', 'e4'),
    'end: Un cal și un nebun au ieșit.': ({ end }) => out(end, 'wn') === 1 && out(end, 'wb') === 1,
    'end: Regele e la adăpost.': ({ end }) => castled(end, 'w'),
  },
  spaniola: {
    'sub: Ataci calul care apără e5': ({ at }) =>
      attacks(at(5), 'b5', 'c6') && attacks(at(5), 'c6', 'e5'),
    'idea: Nebunul nu atacă regele.': ({ at }) => !at(5).in_check(),
    'idea: Atacă paznicul centrului.': ({ at }) =>
      guards(at(5), 'e5', 'b').join() === 'c6' && attacks(at(5), 'b5', 'c6'),
    'Bb5: Nebunul atacă calul care apără e5.': ({ now }) =>
      has(now, 'bn', 'c6') && attacks(now, 'b5', 'c6') && attacks(now, 'c6', 'e5'),
    'Ba4: Tot vede calul.': ({ now }) => has(now, 'bn', 'c6') && attacks(now, 'a4', 'c6'),
    'Bb3: Nebunul fuge de pion.': ({ was, now, m }) =>
      attacks(was, 'b5', m.from) && !guards(now, m.to, 'b').length,
    'Bb3: Acum vede f7.': ({ was, now }) => !attacks(was, 'a4', 'f7') && attacks(now, 'b3', 'f7'),
    'c3: Faci loc nebunului la c2.': ({ was, now }) =>
      !can(was, 'w', 'Bc2') && can(now, 'w', 'Bc2'),
    // After Nd4 the pawn takes the knight on d4.
    'c3: Apoi vrei să joci d4.': ({ now }) =>
      can(play(now, 'Nd4'), 'w', 'cxd4') &&
      holds(
        now,
        'd4',
        now.moves().filter((san) => san !== 'Nd4'),
      ),
    'end: Asta e partida spaniolă.': ({ line }) => named(line, 'Partida spaniolă'),
  },
  gambit: {
    'sub: Dai un pion pentru centru': ({ at }) => can(at(3), 'b', 'dxc4'),
    'idea: Pionul c atacă centrul negru dintr-o parte.': ({ at }) => attacks(at(3), 'c4', 'd5'),
    'd4: Pionul damei ia centrul.': ({ m }) => m.from === 'd2' && m.to === 'd4',
    'd4: Dama îl apără.': ({ now }) => attacks(now, 'd1', 'd4'),
    'c4: Dai un pion.': ({ now }) => can(now, 'b', 'dxc4') && !guards(now, 'c4', 'w').length,
    'c4: Dacă negrul îl ia, joci e3 și îl ataci cu nebunul.': ({ now }) =>
      score(play(now, 'dxc4'), 'e3').loss < 50 && attacks(play(now, 'dxc4', 'e3'), 'f1', 'c4'),
    'Bg5: Nebunul leagă calul f6 de damă.': ({ now }) =>
      pin(now, 'g5', 'f6', 'd8') && has(now, 'bq', 'd8'),
    'Bg5: Nebunul negru îl va dezlega.': ({ at, end }) =>
      has(at(8), 'bb', 'e7') && !pin(end, 'g5', 'f6', 'd8'),
    'e3: Faci loc nebunului f1.': (c) => opens(c, 'f1'),
    'e3: El apără pionul c4.': ({ now, end }) =>
      [now, end].every((g) => has(g, 'wp', 'c4') && attacks(g, 'f1', 'c4')),
    'Nf3: Iese și al doilea cal.': ({ was, now }) => out(was, 'wn') === 1 && out(now, 'wn') === 2,
    'Nf3: Între rege și turn mai e doar nebunul.': ({ now }) =>
      has(now, 'wk', 'e1') && has(now, 'wb', 'f1') && !now.get('g1') && has(now, 'wr', 'h1'),
    'end: Negrul nu a luat pionul.': ({ end }) => has(end, 'wp', 'c4'),
    'end: Ai mai mult loc în centru.': ({ end }) =>
      has(end, 'wp', 'c4', 'd4') && !has(end, 'bp', 'c5') && !has(end, 'bp', 'e5'),
  },
  londra: {
    'idea: Întâi iese nebunul.': ({ line }) =>
      line.indexOf('Bf4') < line.indexOf('e3') && line.indexOf('e3') < line.indexOf('c3'),
    'idea: Apoi pionii fac un zid.': ({ end }) => has(end, 'wp', 'c3', 'd4', 'e3'),
    'Bf4: Nebunul iese acum.': ({ m, was }) => m.piece === 'b' && out(was, 'wb') === 0,
    'Bf4: Altfel pionul e3 i-ar închide drumul.': ({ was }) => {
      const g = turn(was, 'w');
      g.move('e3');
      return can(was, 'w', 'Bf4') && !can(g, 'w', 'Bf4');
    },
    'e3: Face loc celuilalt nebun.': (c) => opens(c, 'f1'),
    'c3: Pionii c3, d4 și e3 fac un zid tare.': ({ now, end }) =>
      [now, end].every((g) => has(g, 'wp', 'c3', 'd4', 'e3') && guards(g, 'd4', 'w').length > 2),
    'Nbd2: Calul iese la d2.': ({ m }) => m.from === 'b1' && m.to === 'd2',
    'Nbd2: Pe c3 stă pionul.': ({ now }) => has(now, 'wp', 'c3'),
    'Bg3: Dacă negrul îl ia, iei cu pionul h.': ({ now, end }) =>
      [now, end].every((g) => score(play(g, 'Bxg3'), 'hxg3').loss < 50),
    'Bd3: Nebunul vede rocada neagră.': ({ now }) => castled(now, 'b') && attacks(now, 'd3', 'h7'),
    'end: Caii și nebunii au ieșit.': ({ end }) => out(end, 'wn') === 2 && out(end, 'wb') === 2,
    'end: Dacă negrul nu atacă nimic nou, faci rocada mică.': ({ end }) =>
      holds(end, 'O-O', quiet(end)),
  },
  scotiana: {
    'sub: Deschizi centrul repede': ({ line }) => line[4] === 'd4' && line[5] === 'exd4',
    'idea: Schimbi pionii din centru.': ({ end }) =>
      !SQUARES.some(
        (q) => (q[0] === 'd' && has(end, 'wp', q)) || (q[0] === 'e' && has(end, 'bp', q)),
      ),
    'idea: Piesele au loc liber.': ({ at, end }) =>
      turn(end, 'w').moves({ square: 'd1' }).length >
      turn(at(4), 'w').moves({ square: 'd1' }).length,
    'd4: Lovești centrul pe loc.': ({ now }) => attacks(now, 'd4', 'e5'),
    'Nxd4: Calul stă tare în centru.': ({ now }) =>
      has(now, 'wn', 'd4') && !guards(now, 'd4', 'b').some((q) => has(now, 'bp', q)),
    'Nxc6: Schimbi caii.': ({ m, now }) => m.captured === 'n' && can(now, 'b', 'bxc6'),
    'Nxc6: Negrul va avea doi pioni pe coloana c.': ({ now, end }) =>
      has(end, 'bp', 'c6', 'c7') && has(play(now, 'dxc6'), 'bp', 'c6', 'c7'),
    'Bd3: Calul c3 e legat de rege.': ({ now }) =>
      pin(now, 'b4', 'c3', 'e1') && !turn(now, 'w').moves({ square: 'c3' }).length,
    'end: Centrul e deschis.': ({ end }) =>
      ['d4', 'd5', 'e5'].every((q) => !end.get(q)) &&
      turn(end, 'w').moves({ square: 'd1' }).length > 3,
    'end: Ești gata de rocadă.': ({ end }) => holds(end, 'O-O'),
  },
  siciliana: {
    'sub: Ataci centrul dintr-o parte': ({ at }) => attacks(at(2), 'c5', 'd4'),
    'idea: Un răspuns tare la 1. e4.': ({ line, at }) =>
      line[0] === 'e4' && score(at(1), line[1]).loss < 50,
    'c5: Pionul atacă d4 dintr-o parte.': ({ now, m }) =>
      m.piece === 'p' && attacks(now, m.to, 'd4'),
    'd6: Faci loc nebunului c8.': (c) => opens(c, 'c8'),
    'd6: Păzești e5.': ({ now, m }) => attacks(now, m.to, 'e5'),
    'cxd4: Dai pionul c pentru pionul din centru.': ({ m, now }) =>
      m.from === 'c5' && m.to === 'd4' && m.captured === 'p' && can(now, 'w', 'Nxd4'),
    'a6: Dacă vine un cal sau un nebun, îl iei.': ({ now }) =>
      ['Ndb5', 'Ncb5', 'Bb5+'].every((san) => score(play(now, san), 'axb5').loss < 50),
    'end: Asta e varianta Najdorf.': ({ line }) => named(line, 'Varianta Najdorf'),
  },
  franceza: {
    'sub: Un zid tare, apoi ataci': ({ at }) =>
      has(at(4), 'bp', 'e6', 'd5') && attacks(at(4), 'e6', 'd5') && attacks(at(6), 'c5', 'd4'),
    'idea: Lași albul să vină.': ({ at }) => has(at(5), 'wp', 'd4', 'e5'),
    'idea: Apoi lovești pionul d4.': ({ at }) => attacks(at(6), 'c5', 'd4'),
    'e6: Acest pion te ajută să joci d5.': ({ now, m }) => attacks(now, m.to, 'd5'),
    'd5: Ataci pionul e4.': ({ now, m }) => has(now, 'wp', 'e4') && attacks(now, m.to, 'e4'),
    'c5: Albul a închis centrul.': ({ was }) =>
      has(was, 'wp', 'd4', 'e5') && has(was, 'bp', 'd5', 'e6'),
    'c5: Lovești pionul d4.': ({ now, m }) => has(now, 'wp', 'd4') && attacks(now, m.to, 'd4'),
    'Nc6: Încă o piesă atacă d4.': ({ was, now }) =>
      guards(now, 'd4', 'b').length === guards(was, 'd4', 'b').length + 1,
    'Qb6: Dama stă în spatele pionului c5 și atacă b2.': ({ now }) =>
      has(now, 'bp', 'c5') &&
      has(now, 'wp', 'b2') &&
      attacks(now, 'b6', 'c5') &&
      attacks(now, 'b6', 'b2'),
    'end: Dama îi sprijină din spate.': ({ end }) =>
      attacks(end, 'b6', 'c5') && attacks(end, 'b6', 'c6'),
    'end: Albul apără mereu d4.': ({ at }) =>
      [7, 9, 10].every((n) => guards(at(n), 'd4', 'w').length >= guards(at(n), 'd4', 'b').length),
  },
  carokann: {
    'sub: Tare, cu nebunul scos la timp': ({ line, end }) =>
      named(line, 'Apărarea Caro-Kann') && has(end, 'bb', 'g6') && has(end, 'bp', 'e7'),
    // One pawn step first, then d5 with a guard.
    'idea: Ca în franceză.': ({ line }) => {
      const french = OPENINGS.find((o) => o.id === 'franceza').m.split(' ');
      return [0, 2, 3].every((i) => line[i] === french[i]);
    },
    'idea: Dar nebunul c8 iese în fața pionilor.': ({ end }) =>
      has(end, 'bb', 'g6') && has(end, 'bp', 'e7', 'f7'),
    'c6: Vrei să joci d5.': ({ line, now }) => line[3] === 'd5' && holds(now, 'd5'),
    'c6: Dacă albul ia, iei cu pionul.': ({ now }) =>
      ['d4', 'c4', 'Nc3', 'Nf3'].every(
        (san) => score(play(now, san, 'd5', 'exd5'), 'cxd5').loss < 50,
      ),
    'd5: Ataci pionul e4.': ({ now, m }) => has(now, 'wp', 'e4') && attacks(now, m.to, 'e4'),
    'dxe4: Schimbi pionul din centru.': ({ m, now }) => m.captured === 'p' && can(now, 'w', 'Nxe4'),
    'Bf5: Nebunul iese și atacă calul.': ({ was, now }) =>
      has(was, 'bb', 'c8') && has(now, 'wn', 'e4') && attacks(now, 'f5', 'e4'),
    'Bg6: Rămâne pe diagonală.': ({ now, end }) =>
      [now, end].every((g) => attacks(g, 'g6', 'f5') && attacks(g, 'g6', 'e4')),
    'Nd7: Lasă f6 liber pentru celălalt cal.': ({ now }) =>
      !now.get('f6') && has(now, 'bn', 'g8') && attacks(now, 'g8', 'f6'),
    'end: Nebunul c8 a ieșit la timp.': ({ end }) => has(end, 'bb', 'g6') && has(end, 'bp', 'e7'),
    'end: Dacă albul joacă h4, joci h6 și faci loc nebunului la h7.': ({ end }) =>
      !can(end, 'b', 'Bh7') &&
      score(play(end, 'h4'), 'h6').loss < 50 &&
      score(play(end, 'h4', 'h6', 'h5'), 'Bh7').loss < 50,
  },
  indiana: {
    'sub: Nebunul la g7 și rocada': ({ end }) => has(end, 'bb', 'g7') && castled(end, 'b'),
    'idea: Lași albul să ia centrul.': ({ end }) => has(end, 'wp', 'd4', 'e4'),
    'idea: Apoi îl ataci.': ({ end }) => attacks(end, 'e5', 'd4'),
    'g6: Faci loc nebunului pe diagonala mare.': (c) => opens(c, 'f8') && can(c.now, 'b', 'Bg7'),
    'Bg7: Nebunul stă pe diagonala mare.': ({ m, end }) => m.to === 'g7' && has(end, 'bb', 'g7'),
    'Bg7: Calul f6 îi închide încă drumul.': ({ now, end }) =>
      [now, end].every((g) => has(g, 'bn', 'f6') && !attacks(g, 'g7', 'e5')),
    'd6: Te ajută să joci e5.': ({ now, line }) => attacks(now, 'd6', 'e5') && line.at(-1) === 'e5',
    'e5: Acum lovești centrul alb.': ({ now, m }) =>
      has(now, 'wp', 'd4') && attacks(now, m.to, 'd4'),
    'end: Albul are mai mult loc.': ({ end }) =>
      has(end, 'wp', 'c4', 'd4', 'e4') &&
      guards(end, 'd5', 'w').length > guards(end, 'd5', 'b').length,
    'end: Tu ai regele la adăpost și un atac gata.': ({ end }) =>
      castled(end, 'b') && has(end, 'wp', 'd4') && attacks(end, 'e5', 'd4'),
  },
  slava: {
    'sub: Răspuns tare la gambitul damei': ({ line, at }) =>
      named(line, 'Gambitul damei') && score(at(3), line[3]).loss < 50,
    'idea: Aperi centrul.': ({ at }) => attacks(at(4), 'c6', 'd5'),
    'idea: Nu închizi nebunul c8.': ({ at }) => [4, 6, 8].every((n) => can(at(n), 'b', 'Bf5')),
    'c6: Aperi pionul d5.': ({ now, m }) => has(now, 'bp', 'd5') && attacks(now, m.to, 'd5'),
    'c6: Nebunul c8 rămâne liber.': ({ at }) => [4, 6, 8].every((n) => can(at(n), 'b', 'Bf5')),
    'dxc4: Acum iei pionul.': ({ m }) => m.captured === 'p' && m.to === 'c4',
    // Any move that prepares to take on c4 allows b5. White needs a4 first, then one more move.
    'dxc4: Albul pierde timp ca să-l ia înapoi.': ({ now }) => {
      const takes = (g) =>
        turn(g, 'w')
          .moves({ verbose: true })
          .some((m) => m.to === 'c4');
      const later = play(now, 'a4', 'Bf5');
      return (
        !takes(now) &&
        now.moves().every((san) => {
          const g = play(now, san);
          return !takes(g) || (can(g, 'b', 'b5') && attacks(play(g, 'b5'), 'b5', 'c4'));
        }) &&
        !takes(later) &&
        takes(play(later, 'e3', 'e6'))
      );
    },
    'Bf5: Nebunul iese în fața pionilor.': ({ now }) =>
      has(now, 'bb', 'f5') && has(now, 'bp', 'e7', 'f7'),
    'end: Nebunul tău e liber.': ({ end }) => turn(end, 'b').moves({ square: 'f5' }).length > 5,
    'end: Dacă albul nu atacă nimic nou, joci e6.': ({ end }) => holds(end, 'e6', quiet(end)),
    'end: Așa faci loc nebunului f8.': ({ end }) =>
      opens({ me: 'b', was: end, now: play(turn(end, 'b'), 'e6') }, 'f8'),
  },
  mat2: {
    'n: Matul în 2 mutări': ({ line, end }) => line.length === 4 && end.in_checkmate(),
    'sub: Cel mai rapid mat': () => {
      // No game ends in mate after three half-moves.
      const g = new Chess();
      return g.moves().every((a) => {
        g.move(a);
        const none = g.moves().every((b) => {
          g.move(b);
          const mate = g.moves().some((san) => san.endsWith('#'));
          g.undo();
          return !mate && !b.endsWith('#');
        });
        g.undo();
        return none;
      });
    },
    'idea: Albul își deschide singur drumul spre rege.': ({ at }) =>
      ['f2', 'g2'].every((q) => at(0).get(q) && !at(3).get(q)),
    'e5: Albul și-a slăbit regele.': ({ was }) => !was.get('f2'),
    'e5: Fă loc damei.': (c) => opens(c, 'd8'),
    'Qh4#: Drumul de la h4 la e1 e gol.': ({ now }) =>
      !now.get('g3') && !now.get('f2') && attacks(now, 'h4', 'e1'),
    'end: Pionii f și g păzesc regele.': ({ end }) =>
      // With either pawn at home the same check is not mate.
      [
        ['f3', 'f2'],
        ['g4', 'g2'],
      ].every(([from, to]) => {
        const g = without(end, from);
        g.put({ type: 'p', color: 'w' }, to);
        return !turn(g, 'w').in_checkmate();
      }),
  },
  mat4: {
    'n: Matul în 4 mutări': ({ line, end }) => line.length === 7 && end.in_checkmate(),
    'sub: Dama și nebunul atacă f7': ({ at }) => guards(at(6), 'f7', 'w').join() === 'h5,c4',
    'idea: Doar regele apără f7.': ({ at }) =>
      [0, 1, 2, 3, 4, 5, 6].every((n) => !guards(at(n), 'f7', 'b').some((q) => q !== 'e8')),
    'e4: Faci loc damei și nebunului.': (c) => opens(c, 'd1') && opens(c, 'f1'),
    'Qh5: Vede și f7.': ({ now }) => attacks(now, 'h5', 'f7'),
    'Bc4: Două piese atacă f7.': ({ now }) => guards(now, 'f7', 'w').join() === 'h5,c4',
    'Bc4: Doar regele îl apără.': ({ now, end }) =>
      !guards(now, 'f7', 'b').some((q) => q !== 'e8') && has(end, 'bk', 'e8'),
    'Qxf7#: Negrul a uitat de f7.': ({ was }) => can(was, 'w', 'Qxf7#'),
    // A good reply leaves Black at least equal. The reply in the line allows the mate.
    'end: Merge doar cu cei care abia învață.': ({ at }) => {
      const { ours, loss } = score(at(5), 'Nf6');
      return ours + loss > -50 && loss >= 100;
    },
    'end: În lecția următoare înveți să-l oprești.': ({ o }) =>
      OPENINGS[OPENINGS.indexOf(o) + 1].id === 'apara4',
  },
  apara4: {
    'n: Oprește matul în 4': ({ at }) =>
      at(6).fen().endsWith(' 4') && can(at(5), 'w', 'Qxf7#') && !can(at(6), 'w', 'Qxf7#'),
    'sub: Aperi f7 și câștigi timp': ({ end, line }) =>
      !can(end, 'w', 'Qxf7#') && line.filter((san) => /^Q/.test(san)).length === 2,
    'idea: După prima mutare, scoți câte un cal sau gonești dama.': ({ at }) =>
      out(at(4), 'bn') === 1 && attacks(at(6), 'g6', 'h5') && out(at(8), 'bn') === 2,
    'Nc6: Dama atacă pionul e5.': ({ was }) => has(was, 'bp', 'e5') && attacks(was, 'h5', 'e5'),
    'Nc6: Apără-l cu calul.': ({ now, m }) => m.piece === 'n' && attacks(now, m.to, 'e5'),
    'g6: Închizi drumul damei spre f7.': ({ was, now }) =>
      attacks(was, 'h5', 'f7') && !attacks(now, 'h5', 'f7'),
    'g6: O și ataci.': ({ now, m }) => has(now, 'wq', 'h5') && attacks(now, m.to, 'h5'),
    'Nf6: Dama vrea iar mat la f7.': ({ was }) => can(was, 'w', 'Qxf7#'),
    'Nf6: Calul îi închide drumul.': ({ now, m }) => m.piece === 'n' && !attacks(now, 'f3', 'f7'),
    'end: Dama albă a mutat de două ori degeaba.': ({ line, end }) =>
      line.filter((san) => /^Q/.test(san)).length === 2 && !can(end, 'w', 'Qxf7#'),
    'end: Tu ai scos doi cai.': ({ end }) => out(end, 'bn') === 2,
  },
  legal: {
    // The pinned knight leaves, the queen falls, and the small pieces mate.
    'n: Matul lui Legal': ({ at, line, end }) =>
      pin(at(8), 'g4', 'f3', 'd1') &&
      line.slice(8).join(' ') === 'Nxe5 Bxd1 Bxf7+ Ke7 Nd5#' &&
      end.in_checkmate(),
    'sub: Lași dama și dai mat': ({ end }) =>
      end.in_checkmate() && !SQUARES.some((q) => has(end, 'wq', q)),
    'idea: Calul pare legat.': ({ at }) => pin(at(8), 'g4', 'f3', 'd1'),
    // Every move of the knight gives up the queen. Only one of them mates for it.
    'idea: Dar poate pleca, dacă apoi dai mat.': ({ at }) =>
      at(8)
        .moves({ square: 'f3' })
        .every((san) => forcesMate(play(at(8), san, 'Bxd1')) === (san === 'Nxe5')),
    'Nc3: Mai iese o piesă.': ({ m }) => m.piece === 'n' && m.from === 'b1',
    'Nc3: Calul f3 pare legat de damă.': ({ now }) =>
      pin(now, 'g4', 'f3', 'd1') && has(now, 'wq', 'd1'),
    'Nxe5: Calul pleacă!': ({ m }) => m.from === 'f3',
    'Nxe5: Dacă negrul ia dama, dai mat.': ({ now }) => forcesMate(play(now, 'Bxd1')),
    'Bxf7+: Regele are un singur câmp.': ({ now }) => now.moves().join() === 'Ke7',
    'Nd5#: Al doilea cal dă mat.': ({ m, now }) => m.from === 'c3' && now.in_checkmate(),
    'end: Negrul trebuia să ia calul, nu dama.': ({ at }) =>
      forcesMate(play(at(9), 'Bxd1')) &&
      !forcesMate(play(at(9), 'dxe5')) &&
      score(at(9), 'dxe5').loss < 50,
  },
  sufocatck: {
    'n: Mat sufocat în 6 mutări': ({ line, end }) => line.length === 11 && smothered(end),
    'sub: O capcană din Caro-Kann': ({ line }) => named(line, 'Apărarea Caro-Kann'),
    'idea: Dama stă după cal.': ({ at }) => has(at(9), 'wq', 'e2') && has(at(9), 'wn', 'e4'),
    'idea: Ea leagă pionul care păzește matul.': ({ end }) =>
      pin(end, 'e2', 'e7', 'e8') && has(end, 'bp', 'e7') && attacks(without(end, 'e2'), 'e7', 'd6'),
    'd4: Al doilea pion în centru.': ({ now }) => has(now, 'wp', 'd4', 'e4'),
    'Qe2: Dama vine după cal, pe coloana regelui negru.': ({ now }) =>
      has(now, 'wq', 'e2') && has(now, 'wn', 'e4') && has(now, 'bk', 'e8'),
    'Nd6#: Pionul e7 e legat și nu poate lua calul.': ({ now }) =>
      pin(now, 'e2', 'e7', 'e8') && !can(now, 'b', 'exd6'),
    'end: Regele negru era închis de piesele lui.': ({ end }) => smothered(end),
    'end: Dacă negrul juca întâi e6, nu era mat.': ({ at }) =>
      !play(at(9), 'e6')
        .moves()
        .some((san) => san.endsWith('#')),
  },
  blackburne: {
    'sub: Albul ia doi pioni și primește mat': ({ at, line, end }) =>
      line[6] === 'Nxe5' &&
      has(at(6), 'bp', 'e5') &&
      line[8] === 'Nxf7' &&
      has(at(8), 'bp', 'f7') &&
      end.in_checkmate(),
    'idea: Lași un pion.': ({ at }) => can(at(6), 'w', 'Nxe5') && !guards(at(6), 'e5', 'b').length,
    'idea: Când albul îl ia, ataci cu dama.': ({ at }) =>
      attacks(at(8), 'g5', 'e5') && attacks(at(8), 'g5', 'g2'),
    'Nd4: Capcana: lași pionul e5 fără paznic.': ({ now }) =>
      has(now, 'bp', 'e5') && !guards(now, 'e5', 'b').length,
    // Measured between 97 and 140 in different runs, so the limit is half a pawn.
    'Nd4: Nu e cea mai bună mutare: albul poate schimba caii.': ({ was, now, m }) =>
      score(was, m.san).loss > 50 && score(now, 'Nxd4').ours > 50 && !!play(now, 'Nxd4', 'exd4'),
    'Qxg2: Lasă turnul!': ({ now }) => has(now, 'br', 'h8') && attacks(now, 'f7', 'h8'),
    'Qxg2: Dama intră la g2 și atacă turnul alb.': ({ now, m }) =>
      m.to === 'g2' && has(now, 'wr', 'h1') && attacks(now, 'g2', 'h1'),
    'Qxe4+: Albul trebuie să se apere.': ({ now }) => now.in_check(),
    'Nf3#: Nebunul e legat.': ({ now }) => pin(now, 'e4', 'e2', 'e1') && has(now, 'wb', 'e2'),
    'Nf3#: Regele e închis de piesele lui.': ({ now }) => smothered(now),
    // Bxf7+ is check, so Black has no time for Qxg2. After Nxf7 he has.
    'end: Albul a greșit când a luat și pionul f7 cu calul.': ({ at }) =>
      can(at(9), 'b', 'Qxg2') &&
      !can(play(at(8), 'Bxf7+'), 'b', 'Qxg2') &&
      score(at(8), 'Nxf7').loss >= 100 &&
      score(at(8), 'Bxf7+').loss < 50,
    'end: Capcana are risc.': ({ at }) => score(at(5), 'Nd4').ours < -50,
    'end: Dacă albul schimbă caii la mutarea 4, nu câștigi nimic.': ({ at }) =>
      material(play(at(6), 'Nxd4', 'exd4')) === 0 && score(play(at(6), 'Nxd4'), 'exd4').ours < 0,
  },
};
// No machine can check these: history and advice.
const OPINIONS = {
  italiana: ['end: Așa începi bine!'],
  spaniola: ['end: Campionii o joacă de peste 100 de ani.'],
  londra: ['sub: Joci la fel aproape mereu'],
  siciliana: ['end: Lui Fischer și Kasparov le plăcea mult.'],
  mat2: ['end: Nu-i muta pe amândoi la început.'],
  legal: ['end: Vezi șahurile înainte să iei o piesă!'],
  blackburne: ['end: Joac-o rar.'],
};
let claims = 0,
  opinions = 0;
const headings = {};
for (const o of OPENINGS) {
  const line = o.m.split(' '),
    boards = [new Chess()];
  for (const san of line) boards.push(play(boards.at(-1), san));
  const at = (n) => boards[n],
    end = boards.at(-1),
    advice = OPINIONS[o.id] || [],
    unused = new Set([...Object.keys(FACTS[o.id] || {}), ...advice]);
  // A quick mate is given in the line, or threatened and stopped.
  const mate = boards.some(
    (g) =>
      g.in_checkmate() ||
      (g.turn() === o.me &&
        turn(g, other[o.me])
          .moves()
          .some((san) => san.endsWith('#'))),
  );
  headings[o.id] = mate ? 'Mat rapid' : o.me === 'w' ? 'Cu albul' : 'Cu negrul';
  // `place` is n, sub, idea or end. A caption has none: its place is its move.
  function check(text, ply, place) {
    for (const sentence of text.split(/(?<=[.!?]) (?=\p{Lu})/u)) {
      const was = at(ply - 1),
        now = at(ply),
        m = new Chess(was.fen()).move(line[ply - 1]),
        key = `${place || m.san}: ${sentence}`,
        label = `${o.id}: ${key}`;
      // A plain claim speaks of the board on the screen. The title and the idea come before the line.
      const own = place ? SQUARES.filter((q) => now.get(q)?.color === o.me) : [m.to];
      const seen = !place || place === 'end' ? claim(now, sentence, own, o.me) : undefined;
      assert(seen !== false, label + ' is false');
      const [, name, target] = sentence.match(/^(Calul|Nebunul) iese(?: la ([a-h][1-8]))?/) || [];
      if (name)
        assert(
          PIECES[name.toLowerCase()] === m.piece &&
            m.from[1] === (o.me === 'w' ? '1' : '8') &&
            (!target || m.to === target),
          label + ' is false',
        );
      const fact =
        FACTS[o.id]?.[key] ||
        (!place && FACTS[''][sentence]) ||
        (place === 'n' && NAMES[sentence] && (() => named(line, sentence)));
      unused.delete(key);
      const c = { o, me: o.me, line, ply, at, was, now, m, end };
      if (fact) assert(fact(c), label + ' is false');
      // A move caption disappears after the move. Unless it speaks of the future, it must be true by then.
      if (fact && !place && !/(^| )(apoi|dacă|va|vei|vrei)(?= )/i.test(sentence))
        assert(fact({ ...c, at: (n) => at(Math.min(n, ply)), end: now }), label + ' is false yet');
      if (fact || seen) claims++;
      else {
        assert(advice.includes(key), label + ' needs a check in FACTS or a place in OPINIONS');
        opinions++;
      }
    }
  }
  check(o.n, line.length, 'n');
  check(o.sub, line.length, 'sub');
  check(o.idea, line.length, 'idea');
  o.t.forEach((text, i) => {
    const ply = 2 * i + (o.me === 'w' ? 1 : 2);
    check(text, ply);
    assert(
      score(at(ply - 1), line[ply - 1]).loss < 100 || text.includes('Nu e cea mai bună mutare: '),
      `${o.id}: ${line[ply - 1]} loses a pawn or more, and the caption does not say why`,
    );
  });
  check(o.end, line.length, 'end');
  assert.equal([...unused].join(), '', o.id + ' has a stale check');
}
assert.equal([...stale].join(), '', 'stale rows in openings-scores.tsv');
console.log(claims + ' caption claims match the board; ' + opinions + ' sentences are opinions');

// Drive the actual board and navigation handlers in a simulated DOM.
// Keep replies queued to exercise input locks and leaving during a reply.
const read = (file) => fs.readFileSync(file, 'utf8');
const storage = {};
function start() {
  const elements = {},
    timers = [];
  const el = (id) =>
    (elements[id] ??= {
      style: { setProperty() {} },
      classList: { toggle() {}, add() {} },
      setAttribute() {},
      focus() {},
      setPointerCapture() {},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 360, height: 360 }),
      addEventListener(name, fn) {
        this[name] = fn;
      },
      insertAdjacentHTML() {
        this.nextElementSibling = { nextElementSibling: {} };
      },
    });
  const doc = Object.assign(el('document'), { documentElement: el('html'), querySelector: el });
  const ctx = vm.createContext({
    document: doc,
    addEventListener() {},
    history: { replaceState() {} },
    location: { hash: '#deschideri' },
    scrollTo() {},
    matchMedia: () => ({ matches: true }),
    queueMicrotask,
    localStorage: { getItem: (k) => storage[k], setItem: (k, v) => (storage[k] = v) },
    setTimeout: (fn) => timers.push(fn),
  });
  for (const [, file] of read('index.html').matchAll(/<script src="([^"?]+)[^"]*"/g))
    vm.runInContext(read(file), ctx, { filename: file });
  const click = (a) => doc.click({ target: { closest: () => ({ dataset: { a } }) } });
  function tap(square, black) {
    const x = 'abcdefgh'.indexOf(square[0]),
      y = 8 - Number(square[1]);
    const event = {
      button: 0,
      clientX: 45 * ((black ? 7 - x : x) + 0.5),
      clientY: 45 * ((black ? 7 - y : y) + 0.5),
    };
    el('#bd').pointerdown(event);
    el('#bd').pointerup(event);
  }
  return { el, timers, click, tap };
}
const { el, timers, click, tap } = start();
const saved = () => JSON.parse(storage.sahLec || '{}');
const defense = OPENINGS.find((o) => o.me === 'b');
click('les:' + defense.id);
click('quit');
const before = el('#bd').innerHTML;
timers.shift()();
assert.equal(el('#bd').innerHTML, before);
assert.equal(Object.keys(saved()).length, 0);
let pupil = 0,
  automatic = 0;
function playLine(o) {
  const black = o.me === 'b',
    g = new Chess();
  const move = (m) => {
    tap(m.from, black);
    tap(m.to, black);
  };
  let turn = 0;
  const text = () => el('#msg').innerHTML.replace(/<[^>]+>/g, '');
  for (const san of o.m.split(' ')) {
    if (g.turn() === o.me) {
      assert.equal(timers.length, 0);
      assert(text().endsWith(o.t[turn++]), o.id + ' caption');
      click('mk');
      assert(el('#bd').innerHTML.includes('opacity="0.95"'));
      const wrong = g.moves({ verbose: true }).find((m) => m.san !== san && !m.san.endsWith('#'));
      if (wrong) {
        move(wrong);
        assert.equal(el('#msg').className, 'msg bad', o.id + ' wrong move');
      }
      move(g.move(san));
      pupil++;
    } else {
      assert.equal(timers.length, 1);
      const frozen = el('#bd').innerHTML;
      click('mk');
      move(g.moves({ verbose: true })[0]);
      assert.equal(el('#bd').innerHTML, frozen);
      timers.shift()();
      g.move(san);
      automatic++;
    }
    const drawn = Object.fromEntries(
      Array.from(el('#bd').innerHTML.matchAll(/data-p="(\w\d)" href="#(\w\w)"/g), (m) => [
        m[1],
        m[2],
      ]),
    );
    const expected = {};
    for (const q of g.SQUARES) {
      const p = g.get(q);
      if (p) expected[q] = p.color + p.type;
    }
    assert.deepEqual(drawn, expected, o.id + ' ' + san);
  }
  assert.equal(el('#pg').style.width, '100%');
  assert.equal(el('#msg').className, 'msg good');
  assert(text().includes(o.end));
  assert(saved()[o.id]);
}
for (const [i, o] of OPENINGS.entries()) {
  const section = el('#m')
    .innerHTML.split('<h2>')
    .find((part) => part.includes(`data-a="les:${o.id}"`));
  assert.equal(section?.split('<')[0], headings[o.id], o.id + ' is in the wrong section');
  click('les:' + o.id);
  playLine(o);
  assert.equal(Object.keys(saved()).length, i + 1);
  click('nx');
  if (i + 1 < OPENINGS.length) {
    assert(el('#m').innerHTML.includes(OPENINGS[i + 1].n));
    click('quit');
    while (timers.length) timers.shift()();
  }
}
assert.equal(
  (
    start()
      .el('#m')
      .innerHTML.match(/✓ făcută/g) || []
  ).length,
  OPENINGS.length,
);
console.log(
  pupil +
    ' pupil moves, ' +
    automatic +
    ' automatic replies, hints, wrong moves, navigation and reload passed',
);
