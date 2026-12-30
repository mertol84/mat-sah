// Usage: node tools/self-play.cjs [games per pairing] [seed] [nodes|wall] [processes]
// Each level against the one below it. Each random opening is played twice, with
// the colours swapped. "nodes" replaces the engine's clock with a node counter, so the
// result depends only on the seed, not on the CPU load. "wall" keeps the real clock:
// use it to check the time budget.
const fs = require('node:fs'),
  path = require('node:path');
const { fork } = require('node:child_process');
const { Chess } = require('../vendor/chess.js');
const read = (file) => fs.readFileSync(path.join(__dirname, '../src', file), 'utf8');
const NAMES = new Function(read('game.js') + ';return RobotGame.LEVELS')();
const STRONGER = [...NAMES.keys()].slice(1).reverse();
const OPENING_PLIES = 4;
// The engine reads the clock every 16 nodes. About 128 nodes take 1 ms on a desktop.
const TICK = 16 / 128;
const [games = 100, seed = 1, clock = 'nodes', processes = 8] = process.argv
  .slice(2)
  .map((v) => (/^\d+$/.test(v) ? +v : v));
if (!(games > 0) || games % 2 || !Number.isInteger(seed) || !/^(nodes|wall)$/.test(clock) || !(processes > 0))
  throw Error('Use: [even number of games] [seed] [nodes|wall] [processes]');

function random(state) {
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

function opening(pair) {
  const next = random(seed * 100003 + pair);
  for (;;) {
    const g = new Chess();
    for (let i = 0; i < OPENING_PLIES; i++) {
      const moves = g.moves();
      g.move(moves[Math.floor(next() * moves.length)]);
    }
    if (!g.game_over()) return g;
  }
}

function play({ strong, pair, strongColor }) {
  const next = random(seed * 200003 + pair * 2 + (strongColor === 'b'));
  let ticks = 0;
  const ai = new Function(
    'Chess',
    'Math',
    'performance',
    read('ai.js') + ';return ChessEngine',
  )(
    Chess,
    Object.assign(Object.create(Math), { random: next }),
    clock === 'nodes' ? { now: () => (ticks += TICK) } : performance,
  );
  const g = opening(pair),
    out = { strong, times: NAMES.map(() => []) };
  while (!g.game_over()) {
    const level = g.turn() === strongColor ? strong : strong - 1,
      fen = g.fen(),
      start = performance.now();
    let r;
    try {
      r = ai.search({ fen, level, previous: g.searchPosition().previous() }).next().value;
    } catch (error) {
      return { ...out, fault: 'exception', detail: `${fen} ${error.stack}` };
    }
    out.times[level].push(performance.now() - start);
    if (!r) return { ...out, fault: 'null', detail: fen };
    if (!g.move(r)) return { ...out, fault: 'illegal', detail: `${fen} ${JSON.stringify(r)}` };
  }
  return { ...out, score: g.in_checkmate() ? +(g.turn() !== strongColor) : 0.5 };
}

function report(results) {
  for (const strong of STRONGER) {
    const rows = results.filter((r) => r.strong === strong),
      count = (key, v) => rows.filter((r) => r[key] === v).length,
      n = rows.filter((r) => !r.fault).length,
      [won, drawn, lost] = [1, 0.5, 0].map((v) => count('score', v)),
      p = (won + drawn / 2) / n;
    // Wilson interval. Draws make the true variance smaller, so it is on the safe side.
    const z = 1.96,
      middle = (p + (z * z) / (2 * n)) / (1 + (z * z) / n),
      half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / (1 + (z * z) / n),
      percent = (v) => (100 * v).toFixed(1) + '%';
    console.log(
      `${NAMES[strong]} - ${NAMES[strong - 1]}: ${rows.length} games, ${won} wins, ${drawn} draws, ${lost} losses, ` +
        `score ${percent(p)}, 95% interval ${percent(middle - half)} to ${percent(middle + half)}`,
    );
    console.log(
      `  illegal ${count('fault', 'illegal')}, exceptions ${count('fault', 'exception')}, null ${count('fault', 'null')}`,
    );
  }
  for (const level of NAMES.keys()) {
    const t = results.flatMap((r) => r.times[level]).sort((a, b) => a - b),
      at = (q) => t[Math.ceil(q * t.length) - 1].toFixed(0);
    console.log(`${NAMES[level]}: ${t.length} moves, p50 ${at(0.5)} ms, p99 ${at(0.99)} ms, max ${at(1)} ms`);
  }
}

if (process.send) process.on('message', (job) => process.send(play(job)));
else {
  const jobs = [];
  for (let pair = 0; pair < games / 2; pair++)
    for (const strong of STRONGER)
      for (const strongColor of ['w', 'b']) jobs.push({ strong, pair, strongColor });
  const total = jobs.length,
    results = [];
  console.log(`${total} games, seed ${seed}, ${clock} clock, ${processes} processes`);
  for (let i = 0; i < Math.min(processes, total); i++) {
    const child = fork(__filename, process.argv.slice(2), { windowsHide: true });
    const next = () => (jobs.length ? child.send(jobs.shift()) : child.disconnect());
    child.on('message', (r) => {
      results.push(r);
      if (r.fault) {
        console.log(r.fault, r.detail);
        process.exitCode = 1;
      }
      next();
    });
    next();
  }
  process.on('exit', () => {
    if (results.length < total) process.exitCode = 1;
    report(results);
  });
}
