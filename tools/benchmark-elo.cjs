// Usage: npm run benchmark -- path/to/stockfish.js [pairs] [workers] [reference Elo] [levels]
// Requires a standalone UCI Stockfish build. No dependency in the application.
const fs = require('node:fs'),
  vm = require('node:vm'),
  path = require('node:path');
const { spawn, fork } = require('node:child_process');
const readline = require('node:readline');
const { Chess } = require('../vendor/chess.js');
// Combine matches with different reference settings, e.g.
// npm run benchmark -- --estimate 1320:11:1:0 1800:5:2:5
// Arguments: reference:wins:draws:losses. The score interval assumes independent
// games and fixed opponents. It cannot account for clock or calibration bias.
function estimate(matches) {
  const score = matches.reduce((s, [, w, d]) => s + w + d / 2, 0);
  const games = matches.reduce((s, [, w, d, l]) => s + w + d + l, 0);
  function rating(z) {
    if (score === 0 && z <= 0) return '-infinity';
    if (score === games && z >= 0) return '+infinity';
    let low = -5000,
      high = 8000;
    for (let i = 0; i < 60; i++) {
      const mid = (low + high) / 2;
      let expected = 0,
        variance = 0;
      for (const [elo, w, d, l] of matches) {
        const p = 1 / (1 + 10 ** ((elo - mid) / 400));
        expected += (w + d + l) * p;
        variance += (w + d + l) * p * (1 - p);
      }
      if (expected - score < z * Math.sqrt(variance)) low = mid;
      else high = mid;
    }
    return Math.round((low + high) / 2);
  }
  return { games, score, performance: rating(0), approx95: [rating(-1.96), rating(1.96)] };
}
if (process.argv[2] === '--estimate') {
  const matches = process.argv.slice(3).map((s) => s.split(':').map(Number));
  if (
    !matches.length ||
    matches.some(
      (a) =>
        a.length !== 4 ||
        !a.every((v) => Number.isInteger(v) && v >= 0) ||
        !a[0] ||
        !a.slice(1).some(Boolean),
    )
  )
    throw Error('Use reference:wins:draws:losses');
  console.log(estimate(matches));
  process.exit(0);
}
const [file, pairArg = '6', parallelArg = '4', elo = '1320', levels = '012', offset = '0'] =
  process.argv.slice(2);
if (!Number.isInteger(+offset) || +offset < 0 || !Number.isInteger(+pairArg) || +pairArg < 1)
  throw Error('Invalid opening range');
const starts = [
  'e4 e5',
  'd4 d5',
  'e4 c5',
  'd4 Nf6',
  'e4 e6',
  'e4 c6',
  'Nf3 d5',
  'c4 e5',
  'e4 d5',
  'd4 f5',
  'e4 d6',
  'c4 c5',
  'e4 Nf6',
  'd4 e6',
  'Nf3 Nf6',
  'e4 g6',
];
const jobs = [];
for (let i = +offset; i < Number(pairArg) + Number(offset); i++)
  for (const level of levels)
    for (const color of ['w', 'b']) {
      if (!starts[i]) throw Error('Maximum 16 pairs');
      jobs.push({ level: +level, color, start: starts[i], elo: +elo });
    }
if (!process.send) {
  if (
    !file ||
    !fs.existsSync(file) ||
    !jobs.length ||
    !Number.isInteger(+parallelArg) ||
    +parallelArg < 1 ||
    !/^[012]+$/.test(levels) ||
    !Number.isInteger(+elo) ||
    +elo < 1320 ||
    +elo > 3190
  )
    throw Error('Provide a UCI engine, 1-16 opening pairs, workers, Elo 1320-3190 and levels 012');
  const results = [];
  function next(child) {
    if (jobs.length) child.send(jobs.shift());
    else child.disconnect();
  }
  const concurrency = Math.min(+parallelArg, jobs.length);
  for (let i = 0; i < concurrency; i++) {
    const child = fork(__filename, process.argv.slice(2), { windowsHide: true });
    child.on('message', (data) => {
      results.push(data);
      if (!process.env.SAH_PGN) delete data.pgn;
      console.log(JSON.stringify(data));
      next(child);
    });
    child.on('exit', (code) => {
      if (code) process.exitCode = 1;
    });
    next(child);
  }
  process.on('exit', () => {
    for (const level of levels) {
      const rows = results.filter((r) => r.level === +level);
      const counts = [1, 0.5, 0].map((v) => rows.filter((r) => r.score === v).length);
      if (rows.length)
        console.log('Level', level, 'W/D/L', ...counts, estimate([[+elo, ...counts]]));
    }
  });
} else {
  const sf = spawn(
    file.endsWith('.js') ? process.execPath : file,
    file.endsWith('.js') ? [path.resolve(file)] : [],
    { windowsHide: true, stdio: ['pipe', 'pipe', 'inherit'] },
  );
  const send = (s) => sf.stdin.write(s + '\n');
  let handler;
  const output = readline.createInterface({ input: sf.stdout });
  output.on('line', (line) => handler?.(line));
  function waitFor(cmd, prefix) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('Timeout ' + cmd)), 30000);
      handler = (line) => {
        if (line.startsWith(prefix)) {
          clearTimeout(timer);
          handler = null;
          resolve(line);
        }
      };
      send(cmd);
    });
  }
  process.on('disconnect', () => sf.kill());
  const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const { search } = new Function('Chess', read('src/ai.js') + ';return ChessEngine')(Chess);
  const lines = vm
    .runInNewContext(read('data/openings.js') + ';OPENINGS')
    .filter((o) => o.g !== 2)
    .map((o) => {
      const g = new Chess();
      return o.m.split(' ').map((s) => {
        const m = g.move(s);
        return m.from + m.to;
      });
    });
  const init = waitFor('uci', 'uciok');
  process.on('message', async (job) => {
    try {
      await init;
      send('setoption name Hash value 8');
      send('setoption name UCI_LimitStrength value true');
      send('setoption name UCI_Elo value ' + elo);
      send('ucinewgame');
      await waitFor('isready', 'readyok');
      const game = new Chess(),
        moves = [],
        depths = [];
      function push(m) {
        if (!m) throw Error('Invalid move ' + game.fen());
        moves.push(m.from + m.to + (m.promotion || ''));
      }
      for (const san of job.start.split(' ')) push(game.move(san));
      while (!game.game_over() && moves.length < 300) {
        if (game.turn() === job.color) {
          const book = [
            ...new Set(
              lines
                .filter((l) => l.length > moves.length && moves.every((m, i) => l[i] === m))
                .map((l) => l[moves.length]),
            ),
          ];
          const r = search({
            fen: game.fen(),
            previous: game.searchPosition().previous(),
            level: job.level,
            book,
          }).next().value;
          if (r.source === 'search') depths.push(r.depth);
          push(game.move(r));
        } else {
          send('position startpos moves ' + moves.join(' '));
          const u = (await waitFor('go movetime 100', 'bestmove ')).split(' ')[1];
          push(game.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || 'q' }));
        }
      }
      const score = game.in_checkmate() ? Number(game.turn() !== job.color) : 0.5;
      process.send({
        ...job,
        score,
        plies: moves.length,
        reason: game.in_checkmate() ? 'mate' : game.game_over() ? 'draw' : 'cap',
        depth: depths.length ? +(depths.reduce((x, y) => x + y) / depths.length).toFixed(1) : null,
        pgn: game.pgn(),
      });
    } catch (e) {
      console.error(e);
      sf.kill();
      process.exit(1);
    }
  });
}
