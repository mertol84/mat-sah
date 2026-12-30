const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');

// The tools run in a copy, so a test can change the app and see if the tool follows it.
function copyApp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sah-tools-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const folder of ['data', 'src', 'tools', 'vendor'])
    fs.cpSync(path.join(ROOT, folder), path.join(dir, folder), { recursive: true });
  return dir;
}

function run(dir, tool, ...args) {
  const { status, stdout, stderr } = spawnSync(process.execPath, [path.join('tools', tool), ...args], {
    cwd: dir,
    encoding: 'utf8',
    env: { ...process.env, SAH_PGN: '1' },
  });
  assert.equal(status, 0, stderr);
  return stdout;
}

// A robot that answers at once: a book move, or else the first legal move.
const FAST_ROBOT = `const ChessEngine = {
  *search({ fen, book = [] }) {
    const moves = new Chess(fen).moves({ verbose: true });
    yield moves.find((m) => book.includes(m.from + m.to)) || moves[0];
  },
};`;

test('the generator still writes the exercises in data/practice.js', (t) => {
  const dir = copyApp(t),
    file = path.join(dir, 'data/practice.js');
  fs.rmSync(file);
  run(dir, 'generate.cjs');
  const text = (f) => fs.readFileSync(f, 'utf8').replaceAll('\r\n', '\n');
  assert(text(file) === text(path.join(ROOT, 'data/practice.js')), 'run npm run generate');
});

test('the generator takes the king and pawn results from the robot', (t) => {
  const dir = copyApp(t),
    file = path.join(dir, 'data/practice.js');
  const withPawnOnD = () =>
    [...fs.readFileSync(file, 'utf8').matchAll(/"f":"([^"]*)","k":"e"/g)].filter(([, f]) =>
      f
        .replace(/\d/g, (n) => '1'.repeat(n))
        .split('/')
        .some((rank) => rank[3] === 'P'),
    ).length;
  assert(withPawnOnD() > 0);
  fs.appendFileSync(
    path.join(dir, 'src/ai.js'),
    `
    const { pawnWins } = ChessEngine;
    ChessEngine.pawnWins = (pawn, ...rest) => pawn % 8 !== 3 && pawnWins(pawn, ...rest);`,
  );
  run(dir, 'generate.cjs');
  assert.equal(withPawnOnD(), 0);
});

test('the generator makes one kind of positions for each title of a lesson', (t) => {
  const dir = copyApp(t);
  // With 10 titles, each one covers 5 exercises. Only the first 5 have no black rook.
  fs.appendFileSync(path.join(dir, 'data/tactics.js'), '\nTACTICS[4].series.length = 10;');
  run(dir, 'generate.cjs');
  const { groups, bank } = vm.runInNewContext(
    fs.readFileSync(path.join(dir, 'data/practice.js'), 'utf8') + ';PRACTICE',
  );
  const rook = groups[4].map((id) => bank.find((p) => p.id === id).f.includes('r'));
  assert.equal(rook.indexOf(true), 5);
  assert.equal(rook.lastIndexOf(false), 4);
});

test('self-play uses the level names of the app', (t) => {
  const dir = copyApp(t);
  fs.writeFileSync(path.join(dir, 'src/ai.js'), FAST_ROBOT);
  fs.appendFileSync(path.join(dir, 'src/game.js'), "\nRobotGame.LEVELS = ['Unu', 'Doi', 'Trei'];");
  const out = run(dir, 'self-play.cjs', '2', '1', 'nodes', '1');
  assert.match(out, /^Trei - Doi: 2 games/m);
  assert.match(out, /^Doi - Unu: 2 games/m);
});

// The games of the benchmark after a change in src/game.js.
function benchmark(t, change) {
  const dir = copyApp(t);
  fs.writeFileSync(path.join(dir, 'src/ai.js'), FAST_ROBOT);
  fs.appendFileSync(path.join(dir, 'src/game.js'), '\n' + change);
  // A UCI engine that plays the first legal move.
  fs.writeFileSync(
    path.join(dir, 'uci.js'),
    `const { Chess } = require('./vendor/chess.js');
    let game;
    require('node:readline').createInterface({ input: process.stdin }).on('line', (line) => {
      const [command, , , ...moves] = line.split(' ');
      if (command === 'uci') console.log('uciok');
      if (command === 'isready') console.log('readyok');
      if (command === 'position') {
        game = new Chess();
        for (const m of moves) game.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
      }
      if (command === 'go') {
        const m = game.moves({ verbose: true })[0];
        console.log('bestmove ' + m.from + m.to + (m.promotion || ''));
      }
    });`,
  );
  return run(dir, 'benchmark-elo.cjs', 'uci.js', '1', '1', '1320', '0')
    .split('\n')
    .filter((line) => line.startsWith('{'))
    .map(JSON.parse);
}

test('the benchmark takes the opening book from the robot game of the app', (t) => {
  const games = benchmark(
    t,
    "RobotGame.prototype.lines = () => [{ l: ['e2e4', 'e7e5', 'h2h4'] }];",
  );
  assert.deepEqual(games.map((g) => g.color), ['w', 'b']);
  assert.match(games[0].pgn, /^1\. e4 e5 2\. h4 /m);
});

test('the benchmark reads the moves of the openings as the app does', (t) => {
  const [game] = benchmark(
    t,
    "addMoves = (o) => Object.assign(o, { s: ['e4', 'e5', 'h4'], l: ['e2e4', 'e7e5', 'h2h4'] });",
  );
  assert.match(game.pgn, /^1\. e4 e5 2\. h4 /m);
});
