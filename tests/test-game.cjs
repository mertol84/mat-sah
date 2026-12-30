// Regulile partidei cu robotul, folosite direct, fără pagină și fără un document fals.
// Rezultatele așteptate vin din regulile șahului și din textele aplicației, nu din ce întoarce codul.
const fs = require('fs'),
  assert = require('assert/strict'),
  { test } = require('node:test');
const { Chess } = require('../vendor/chess.js');

const read = (file) => fs.readFileSync(file, 'utf8');
const { RobotGame } = new Function(
  'Chess',
  'OPENINGS',
  'Pieces',
  read('src/game.js') + ';return { RobotGame };',
)(
  Chess,
  [{ l: ['e2e4', 'e7e5', 'g1f3'], s: ['e4', 'e5', 'Nf3'], me: 'w', g: 0, t: ['Centrul.', 'Calul iese.'] }],
  { the: { p: 'pionul', n: 'calul', q: 'dama' } },
);

const game = (moves, me = 'w') => {
  const g = new RobotGame();
  g.start(me);
  for (const san of moves.split(' ').filter(Boolean)) assert(g.move(san), san);
  return g;
};
const at = (fen, me = 'w') => {
  const g = new RobotGame();
  g.me = me;
  g.G = new Chess(fen);
  return g;
};

test('White moves first, then the sides take turns', () => {
  assert.deepEqual([game('').studentTurn, game('').robotTurn], [true, false]);
  assert.deepEqual([game('', 'b').studentTurn, game('', 'b').robotTurn], [false, true]);
  assert.deepEqual([game('e4').studentTurn, game('e4').robotTurn], [false, true]);
  assert.equal(game('').move({ from: 'e2', to: 'e5' }), null);
});

test('after the end nobody is to move, and the message fits the winner', () => {
  const lost = game('f3 e5 g4 Qh4#'),
    won = game('f3 e5 g4 Qh4#', 'b');
  for (const g of [lost, won])
    assert.deepEqual([g.over, g.studentTurn, g.robotTurn], [true, false, false]);
  assert.deepEqual(lost.result(), {
    text: 'Șah mat. Robotul a câștigat. Unde ai greșit?',
    mood: 'bad',
  });
  assert.deepEqual(won.result(), { text: 'Șah mat! Ai câștigat!', mood: 'good' });
});

test('every kind of draw ends the game and says why', () => {
  const draws = [
    [at('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'), 'Pat. E remiză.'],
    [at('7k/8/6K1/8/8/8/8/6N1 w - - 0 1'), 'Prea puține piese pentru mat. E remiză.'],
    [game('Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1 Ng8'), 'Aceeași poziție de trei ori. E remiză.'],
    [
      at('7k/8/6K1/8/8/8/8/R7 w - - 100 80'),
      'În 50 de mutări nu s-a luat nicio piesă și nu s-a mutat niciun pion. E remiză.',
    ],
  ];
  for (const [g, text] of draws) {
    assert.equal(g.over, true, text);
    assert.deepEqual(g.result(), { text, mood: '' });
  }
  assert.equal(at('7k/8/6K1/8/8/8/8/R7 w - - 99 80').over, false);
  assert.equal(game('Nf3 Nf6 Ng1 Ng8').over, false);
});

test('undo gives the move back to the student', () => {
  const g = game('e4 e5 Nf3');
  assert.equal(g.undo(), true);
  assert.deepEqual([g.G.history(), g.last], [['e4', 'e5'], []]);
  assert.equal(g.undo(), true);
  assert.deepEqual(g.G.history(), []);
  assert.equal(g.undo(), false);
  const black = game('e4 e5 Nf3', 'b');
  black.undo();
  assert.deepEqual(black.G.history(), ['e4']);
  black.undo();
  assert.deepEqual([black.G.history(), black.robotTurn], [[], true]);
});

test('only a pawn that can reach the last row asks for a piece', () => {
  const g = at('3r3k/4P3/8/8/8/8/R7/K7 w - - 0 1');
  assert.equal(g.needsPromotion('e7', 'e8'), true);
  assert.equal(g.needsPromotion('e7', 'd8'), true);
  assert.equal(g.needsPromotion('e7', 'f8'), false);
  assert.equal(g.needsPromotion('a2', 'a8'), false);
  assert.equal(g.needsPromotion('c4', 'c8'), false);
  assert.equal(game('').needsPromotion('e2', 'e4'), false);
  assert.equal(at('7k/8/8/8/8/8/4p3/K7 b - - 0 1', 'b').needsPromotion('e2', 'e1'), true);
});

test('a saved game comes back whole', () => {
  const g = game('e4 e5', 'b');
  g.level = 5;
  const back = new RobotGame(JSON.parse(JSON.stringify(g.save())));
  assert.deepEqual([back.G.history(), back.me, back.level], [['e4', 'e5'], 'b', 5]);
  assert.deepEqual([back.last, back.robotTurn], [['e7', 'e5'], true]);
});

test('a damaged save starts a new game', () => {
  for (const saved of [undefined, null, {}, { pgn: 7 }, { pgn: 'xx', logged: true }]) {
    const g = new RobotGame(saved);
    assert.deepEqual([g.G.history(), g.me, g.level, g.logged], [[], 'w', 0, false]);
  }
  assert.equal(new RobotGame({ pgn: '', lv: 9 }).level, 0);
});

test('a save with damaged moves keeps the level and the colour', () => {
  for (const pgn of [7, null, undefined, 'xx']) {
    const g = new RobotGame({ pgn, me: 'b', lv: 2, logged: true });
    assert.deepEqual([g.G.history(), g.me, g.level, g.logged], [[], 'b', 9, false], String(pgn));
  }
});

test('a finished game counts once, also after undo and reload', () => {
  const g = game('f3 e5 g4');
  assert.equal(g.countOnce(), false);
  g.move('Qh4#');
  assert.deepEqual([g.countOnce(), g.countOnce()], [true, false]);
  g.undo();
  const back = new RobotGame(g.save());
  for (const san of ['g4', 'Qh4#']) back.move(san);
  assert.deepEqual([back.over, back.countOnce()], [true, false]);
  back.start('w');
  for (const san of ['f3', 'e5', 'g4', 'Qh4#']) back.move(san);
  assert.equal(back.countOnce(), true);
});

test('the prompt follows the turn', () => {
  assert.equal(game('').prompt(false), 'E rândul tău. Ce vrea robotul?');
  assert.equal(game('').prompt(true), 'Robotul se gândește...');
  assert.equal(game('e4').prompt(false), 'Robotul se gândește...');
  assert.equal(game('e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 Nxe5 Qd4 O-O Qxe5 d4 Qxe4 Re1 Qxe1+').prompt(false),
    'Ești în șah! Apără regele.');
});

test('the robot gets the position and the book, and only its legal answers count', () => {
  const g = game('e4'),
    q = g.question(1);
  assert.equal(q.level, 1);
  assert.equal(q.fen.split(' ').slice(0, 2).join(' '), 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b');
  assert.deepEqual(q.book, ['e7e5']);
  assert.deepEqual(game('d4').question(1).book, []);
  assert.equal(g.legal({ from: 'e7', to: 'e5' }).san, 'e5');
  assert.equal(g.legal({ from: 'e7', to: 'e4' }), undefined);
  const promotion = at('7k/4P3/8/8/8/8/8/K7 w - - 0 1');
  assert.equal(promotion.legal({ from: 'e7', to: 'e8' }), undefined);
  assert.equal(promotion.legal({ from: 'e7', to: 'e8', promotion: 'n' }).promotion, 'n');
});

test('a hint says why the move is good', () => {
  const why = (g, from, to, promotion) => g.explain(g.legal({ from, to, promotion }));
  assert.equal(why(game('f3 e5 g4', 'b'), 'd8', 'h4'), 'Șah mat! Regele nu mai are nicio scăpare.');
  assert.equal(why(game('e4 e5'), 'g1', 'f3'), 'Calul iese.');
  assert.equal(why(game('d4 d5 c4 e5'), 'd4', 'e5'), 'Iei pionul.');
  assert.equal(
    why(at('7k/4P3/8/8/8/8/8/K7 w - - 0 1'), 'e7', 'e8', 'n'),
    'Pionul ajunge la capăt. Alege calul.',
  );
});
