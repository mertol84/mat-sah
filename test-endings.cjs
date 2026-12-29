const fs = require('fs'),
  vm = require('vm'),
  assert = require('assert/strict');
const { Chess } = require('./chess.js');
// Mutările albului vin din baza de finaluri Lichess, contra apărării cu Math.random = 0.
const LINES = {
  'mat-2t': 'a1a5 h1h4 a5c5 c5c3',
  'mat-dt': 'a1a5 e1f2 d1f3',
  'mat-d': 'd1d7 e1e2 e2e3 e3f4 d7e7 f4f5 e7g5',
  'mat-t': 'a1a5 e1d1 d1d2 d2c3 c3d3 d3e3 e3f3 a5h5',
  'mat-2n': 'c1b2 f1g2 g2d5 e1d2 d2d3 d5e6 d3e4 b2e5 e6f7 e5f4 e4f3 f4g5 f3f2 f7e6 g5f4 e6d5',
  'mat-nc': 'd3c4 b6c6 c5d7 c6d6 c4a2 a2f7 d7c5 c5e6 d6c6 c6b6 f7e8 e8d7 e6c5 c5a6 d7c6',
};
// Pornește aplicația într-o pagină simulată. Fără Worker, motorul rulează în pagină.
const boot = (Worker) => {
  const elements = {},
    storage = {},
    timers = [],
    deadlines = new Set();
  const element = (id) =>
    (elements[id] ??= {
      style: { setProperty() {} },
      classList: { toggle() {}, add() {} },
      setAttribute() {},
      addEventListener() {},
    });
  const context = vm.createContext({
    Chess,
    Worker,
    addEventListener() {},
    document: { querySelector: element, documentElement: element('html'), addEventListener() {} },
    history: { replaceState() {} },
    location: { hash: '#lectii' },
    localStorage: { getItem: (k) => storage[k], setItem: (k, v) => (storage[k] = v) },
    scrollTo() {},
    matchMedia: () => ({ matches: true }),
    setTimeout(f, ms) {
      if (ms >= 3000) deadlines.add(f);
      else timers.push(f);
      return f;
    },
    clearTimeout(f) {
      deadlines.delete(f);
      const i = timers.indexOf(f);
      if (i >= 0) timers.splice(i, 1);
    },
  });
  vm.runInContext('Math.random=()=>0;', context);
  for (const [, file] of fs
    .readFileSync('index.html', 'utf8')
    .matchAll(/<script src="([^"?]+)[^"]*"/g)) {
    let code = fs.readFileSync(file, 'utf8');
    if (file === 'board.js') code = code.replace(/const Board\s*=[^{]+\{/, '$&globalThis.board=o;');
    if (file === 'endings.js') code += ';Object.assign(globalThis,{ENDINGS,PAWNS,defend});';
    if (file === 'app.js')
      code = code.replace(/}\s*$/, ';globalThis.api={go,LD,ending,actions:()=>act};}');
    vm.runInContext(code, context, { filename: file });
  }
  const flush = () => timers.splice(0).forEach((f) => f());
  return {
    context,
    elements,
    timers,
    deadlines,
    flush,
    api: context.api,
    settle: () => {
      while (timers.length) flush();
    },
    text: () => elements['#msg'].innerHTML.replace(/<[^>]+>/g, ''),
    play: (u) => assert(context.board.move(u.slice(0, 2), u.slice(2, 4)), u),
    game: () => {
      const G = new Chess(),
        pgn = JSON.parse(storage.sahJoc).pgn;
      assert(!pgn || G.load_pgn(pgn), 'saved game has only legal moves');
      return G.history();
    },
  };
};
const { context, elements, timers, flush, api, settle, text, play, game } = boot();
const { ENDINGS, PAWNS, defend } = context;

assert.deepEqual(Array.from(ENDINGS, (e) => e.id).sort(), Object.keys(LINES).sort());
for (const e of ENDINGS) {
  api.go('lectii');
  assert(elements['#m'].innerHTML.includes('mat:' + e.id));
  api.actions().mat(e.id);
  assert(!api.LD[e.id]);
  for (const u of LINES[e.id].split(' ')) {
    assert(context.board.can(), e.id + ' ' + u);
    play(u);
    flush();
  }
  assert(text().startsWith('Șah mat!'), e.id);
  assert(api.LD[e.id], e.id);
  assert(!context.board.can());
}

for (const o of PAWNS) {
  api.go('lectii');
  assert(elements['#m'].innerHTML.includes('pion:' + o.id));
  api.actions().pion(o.id);
  assert.equal(o.t.length, (o.m.split(' ').length + (o.me === 'w')) >> 1, o.id + ' captions');
  if (o.me === 'b') flush();
  for (let i = +(o.me === 'b'); i < o.l.length; i += 2) {
    assert.equal(text(), o.t[i >> 1], o.id);
    play(o.l[i]);
    flush();
  }
  assert(text().startsWith(o.end), o.id);
  assert(api.LD[o.id], o.id);
}

// Piesa lăsată lângă rege se pierde; „Mutare înapoi” repară greșeala.
api.ending('mat-d');
play('d1d4');
api.actions().undo();
assert(!context.board.can(), 'no undo while the king is thinking');
flush();
assert(text().includes('Nu mai poți da mat'));
assert(!context.board.can());
api.actions().undo();
assert(context.board.can());
play('d1d7');
flush();
assert.equal(text(), 'E rândul tău.');

// Pat: aceeași poziție de start înlocuită cu una la o mutare de pat.
ENDINGS.find((e) => e.id === 'mat-d').f = '7k/8/4K3/8/8/8/8/6Q1';
api.ending('mat-d');
play('g1g6');
assert(text().startsWith('Pat!'));
assert.equal(timers.length, 0);
api.actions().undo();
assert(context.board.can());

const YOURS = 'E rândul tău. Ce vrea robotul?';
// Worker nu pornește: robotul răspunde totuși cu o mutare legală și elevul joacă din nou.
api.go('joaca');
play('e2e4');
assert.equal(text(), 'Robotul se gândește...');
assert(!context.board.can());
settle();
assert.equal(game().length, 2);
assert.equal(text(), YOURS);
play('g1f3');
settle();
assert.equal(game().length, 4);
api.actions().tip();
settle();
assert(text().startsWith('Vezi '), text());
api.actions().tip();
assert(text().includes(' · '), text());
assert.equal(game().length, 4);

// Cu Worker: răspunsurile vin când le livrează testul, deci pot sosi târziu.
const jobs = [];
let bot;
const w = boot(
  class {
    constructor() {
      bot = this;
    }
    postMessage(q) {
      jobs.push(q);
    }
  },
);
const answer = (q) => {
  const m = new Chess(q.fen).moves({ verbose: true })[0];
  bot.onmessage({ data: { id: q.id, from: m.from, to: m.to, promotion: 'q' } });
};
w.api.go('joaca');
w.play('e2e4');
w.settle();
assert.equal(w.text(), 'Robotul se gândește...');
answer(jobs.pop());
assert.equal(w.game().length, 2);
assert.equal(w.text(), YOURS);

// „Înapoi” în timp ce robotul gândește: răspunsul vechi nu mai mută nimic.
w.play('g1f3');
w.settle();
w.api.actions().undo();
assert(w.context.board.can());
answer(jobs.pop());
assert.equal(w.game().length, 2);
assert.equal(w.text(), YOURS);
w.play('g1f3');
w.settle();
answer(jobs.pop());
assert.equal(w.game().length, 4);

// Sfatul cerut în partida veche nu apare în cea nouă.
w.api.actions().tip();
w.api.actions().new('w');
answer(jobs.pop());
assert.equal(w.text(), YOURS);
assert.equal(w.game().length, 0);
w.api.actions().tip();
answer(jobs.pop());
assert(w.text().startsWith('Vezi '), w.text());

// Cu negrul, „Înapoi” înainte de prima mutare a robotului: robotul mută totuși.
w.api.actions().new('b');
w.api.actions().undo();
answer(jobs.pop());
assert.equal(w.game().length, 1);
assert(w.context.board.can());
answer(jobs.pop());
assert.equal(w.game().length, 1);

// Worker cade după pornire: motorul din pagină preia cererea.
w.play('e7e5');
w.settle();
bot.onerror();
w.settle();
assert.equal(w.game().length, 3);
assert(w.context.board.can());
assert.equal(jobs.length, 1);

// Each failure must end in exactly one legal move, never a stuck turn.
for (const mode of ['timeout', 'invalid', 'send', 'decode']) {
  let transport, request;
  const sim = boot(
    class {
      constructor() {
        transport = this;
      }
      postMessage(data) {
        request = data;
        if (mode === 'send') throw Error('offline');
      }
    },
  );
  sim.api.go('joaca');
  sim.play('e2e4');
  sim.flush();
  const late = () => transport.onmessage({ data: { id: request.id, from: 'e7', to: 'e5' } });
  if (mode === 'timeout') [...sim.deadlines][0]();
  if (mode === 'invalid') transport.onmessage({ data: { id: request.id, from: 'a1', to: 'a8' } });
  if (mode === 'decode') transport.onmessageerror();
  late();
  sim.settle();
  late();
  assert.equal(sim.game().length, 2, mode);
  assert.equal(sim.deadlines.size, 0);
  assert(sim.context.board.can());
}

const delayed = [];
let transport;
const sim = boot(
  class {
    constructor() {
      transport = this;
    }
    postMessage(q) {
      delayed.push(q);
    }
  },
);
sim.api.go('joaca');
sim.play('e2e4');
sim.api.actions().new('b');
sim.settle();
assert.equal(delayed.length, 1, 'no duplicate after changing color');
sim.api.go('lectii');
assert.equal(sim.deadlines.size, 0);
sim.api.go('joaca');
sim.api.actions().new('w');
for (const [white, black] of [
  ['a2a4', 'h7h5'],
  ['a4a5', 'h5h4'],
  ['a5a6', 'h4h3'],
  ['a6b7', 'h3g2'],
]) {
  sim.play(white);
  sim.settle();
  transport.onmessage({
    data: { id: delayed.at(-1).id, from: black.slice(0, 2), to: black.slice(2) },
  });
}
assert(sim.elements['#m'].innerHTML.includes('id="promotion"'));
sim.play('b7a8');
assert(sim.elements['#promotion'].innerHTML.includes('promote:n'));
sim.api.actions().promote('cancel');
assert.equal(sim.game().length, 8);
sim.play('b7a8');
sim.api.actions().promote('n');
assert.equal(sim.game().at(-1), 'bxa8=N');
console.log('Timeout, corrupt replies, cancellation, hints and promotion passed');

assert.equal(defend(new Chess('8/8/8/3k4/3Q4/8/8/K7 b - - 0 1')).to, 'd4');
console.log('Pawn endings, six lone-king mates, lost piece, stalemate, undo and robot game passed');
