const fs = require('fs'),
  vm = require('vm'),
  assert = require('assert/strict');
const { Chess } = require('../vendor/chess.js');
// Mutările albului vin din baza de finaluri Lichess, contra apărării cu Math.random = 0.
const LINES = {
  'mat-2t': 'a1a5 h1h4 a5c5 c5c3',
  'mat-dt': 'a1a5 e1f2 d1f3',
  'mat-d': 'd1d7 e1e2 e2e3 e3f4 d7e7 f4f5 e7g5',
  'mat-t': 'a1a5 e1d1 d1d2 d2c3 c3d3 d3e3 e3f3 a5h5',
  'mat-2n': 'e3b6 e1e2 e2d3 d3c4 c4b5 b6c5 b5b6 a6b7 c5d6',
  'mat-nc': 'c3b5 e1e2 e2e3 e3d4 d4c5 c5b6 b5a7 a6b7 a7c6',
};
// Pornește aplicația într-o pagină simulată. Fără Worker, motorul rulează în pagină.
const boot = (Worker, saved = {}) => {
  const elements = {},
    storage = Object.fromEntries(Object.entries(saved).map(([k, v]) => [k, JSON.stringify(v)])),
    timers = [],
    deadlines = new Set();
  let time = 0;
  const element = (id) =>
    (elements[id] ??= {
      style: { setProperty() {} },
      classList: { toggle() {}, add() {} },
      setAttribute() {},
      focus() {},
      addEventListener() {},
      insertAdjacentHTML() {
        this.nextElementSibling = { nextElementSibling: {} };
      },
      get textContent() {
        return this.innerHTML;
      },
      set textContent(t) {
        this.innerHTML = t;
      },
    });
  const context = vm.createContext({
    Chess,
    Worker,
    addEventListener() {},
    document: {
      querySelector: element,
      documentElement: element('html'),
      addEventListener() {},
      currentScript: { src: 'https://example.test/src/app.js?v=test' },
    },
    history: { replaceState() {} },
    location: { hash: '#lectii' },
    localStorage: { getItem: (k) => storage[k], setItem: (k, v) => (storage[k] = v) },
    scrollTo() {},
    matchMedia: () => ({ matches: true }),
    // The robot thinks for a limited time. Here time passes with its work, so a busy computer gives the same moves.
    performance: { now: () => (time += 0.5) },
    queueMicrotask,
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
    if (file === 'src/board.js')
      code = code
        .replace(/const Board\s*=[^{]+\{/, '$&globalThis.board=o;')
        .replace('return S;', 'globalThis.shown=S;$&');
    if (file === 'data/endings.js') code += ';Object.assign(globalThis,{ENDINGS,PAWNS,defend});';
    if (file === 'src/app.js')
      code = code.replace(/}\s*$/, ';globalThis.api={go,LD:state.lessons,ending,actions:()=>act};}');
    vm.runInContext(code, context, { filename: file });
  }
  const flush = () => timers.splice(0).forEach((f) => f());
  return {
    context,
    elements,
    stored: (k) => JSON.parse(storage[k]),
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
// Lista arată titlul și subtitlul. Pagina lecției începe cu titlul, ideea și pașii.
const listed = (L, action) => {
  api.go('lectii');
  const row = elements['#m'].innerHTML.split('<button').find((x) => x.includes(action + L.id + '"'));
  assert(row.includes(`<b>${L.n}</b>${L.sub}</span>`), L.id);
};
const opened = (L) => {
  const html = elements['#m'].innerHTML,
    page = html.slice(html.indexOf('<h2>')).replace(/<[^>]+>/g, '');
  assert(page.startsWith(L.n + L.idea + (L.st || []).join('')), L.id);
  // Paginile scriu cu litere mari. Câmpurile rămân mici, ca pe tablă.
  assert.doesNotMatch(
    html.replace(/<span class="nt">[^<]*<\/span>|<[^>]+>/g, ' '),
    /\b[a-h][1-8]\b/,
    L.id,
  );
};
for (const e of ENDINGS) {
  listed(e, 'mat:');
  api.actions().mat(e.id);
  opened(e);
  assert.equal(text(), 'Joci cu albul. Dă mat în 50 de mutări.');
  assert(!api.LD[e.id]);
  LINES[e.id].split(' ').forEach((u, i) => {
    assert.equal(elements['#pn'].textContent, i + ' din 50', e.id);
    assert.equal(elements['#pg'].style.width, 2 * i + '%', e.id);
    assert(context.board.can(), e.id + ' ' + u);
    play(u);
    flush();
  });
  assert(text().startsWith('Șah mat!'), e.id);
  assert(api.LD[e.id], e.id);
  assert(!context.board.can());
}

for (const o of PAWNS) {
  // Finalul lecției arată mutările așa cum sunt scrise, cu + și #.
  const line = new Chess(o.f + ' w - - 0 1');
  for (const x of o.m.split(' ')) assert.equal(line.move(x)?.san, x, `${o.id}: ${x}`);
  listed(o, 'pion:');
  api.actions().pion(o.id);
  opened(o);
  assert.equal(o.t.length, (o.m.split(' ').length + (o.me === 'w')) >> 1, o.id + ' captions');
  if (o.me === 'b') {
    assert.equal(text(), 'Joci cu negrul. Albul începe...');
    flush();
  }
  for (let i = +(o.me === 'b'); i < o.l.length; i += 2) {
    assert.equal(text(), o.t[i >> 1], o.id);
    // Orice altă mutare legală e respinsă, iar piesa se întoarce.
    for (const m of new Chess(context.shown.G.fen()).moves({ verbose: true })) {
      if (m.from + m.to === o.l[i].slice(0, 4)) continue;
      play(m.from + m.to);
      assert.equal(text(), 'Nu încă. ' + o.t[i >> 1], o.id);
    }
    play(o.l[i]);
    if (i + 1 < o.l.length)
      assert.equal(text(), `Bravo! ${o.me === 'b' ? 'Albul' : 'Negrul'} mută...`);
    flush();
  }
  assert.equal(text(), o.end, o.id);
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
    constructor(url) {
      assert.equal(url, 'https://example.test/src/ai.js?v=test');
      bot = this;
    }
    postMessage(q) {
      jobs.push(q);
    }
    terminate() {}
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

// „Înapoi” la rândul elevului retrage și răspunsul robotului.
w.api.actions().undo();
assert.equal(w.game().length, 2);
assert(w.context.board.can());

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
assert.equal(w.context.shown.flip, true);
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
      terminate() {}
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
  // Mutarea următoare cere din nou răspunsul unui Worker.
  request = null;
  sim.play('g1f3');
  sim.flush();
  assert(request, mode + ': the next move asks a worker again');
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
    terminate() {}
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

// 50 de mutări fără mat: turnul se plimbă departe de rege până la remiză.
{
  const s = boot(),
    mirror = new Chess(s.context.ENDINGS.find((e) => e.id === 'mat-t').f + ' w - - 0 1');
  const far = (m) => {
    mirror.move(m);
    const king = mirror.moves({ verbose: true })[0]?.from,
      ok =
        king &&
        !mirror.in_check() &&
        Math.max(
          Math.abs(king.charCodeAt(0) - m.to.charCodeAt(0)),
          Math.abs(king[1] - m.to[1]),
        ) > 2;
    mirror.undo();
    return ok;
  };
  s.api.ending('mat-t');
  for (let i = 0; i < 50; i++) {
    assert(s.context.board.can(), 'move ' + i);
    const m = mirror.moves({ verbose: true }).find((m) => m.piece === 'r' && far(m));
    s.play(m.from + m.to);
    mirror.move(m);
    s.flush();
    mirror.move(s.context.defend(mirror));
  }
  assert.equal(s.text(), '50 de mutări fără mat. E remiză.');
  assert(!s.context.board.can());
}

// Progres: puncte, niveluri, zile la rând, insigne, reluări și ștergere.
const ago = (n) => {
  const t = new Date();
  t.setDate(t.getDate() - n);
  return [t.getFullYear(), t.getMonth() + 1, t.getDate()]
    .map((x) => String(x).padStart(2, '0'))
    .join('-');
};
const all = vm.runInContext(
  '[...TACTICS, ...PAWNS, ...ENDINGS, ...OPENINGS].map((x) => x.id)',
  context,
);
const problem = vm.runInContext('PRACTICE.bank[0].id', context);
const lessons = (n) => Object.fromEntries(all.slice(0, n).map((id) => [id, 1]));
const screen = (saved, id = 'acasa') => {
  const s = boot(undefined, saved);
  s.api.go(id);
  return s.elements['#m'].innerHTML;
};
assert.equal(all.length, 35);
let html = screen({ sahLec: lessons(14) });
assert(html.includes('<b>Pion</b>') && html.includes('140 din 150 de puncte'));
html = screen({ sahLec: lessons(15) });
assert(html.includes('<b>Cal</b>') && html.includes('150 din 500 de puncte'));
assert(screen({ sahLec: lessons(34) }, 'progres').includes('Toate lecțiile</b><br>Încă nu'));
assert(screen({ sahLec: lessons(35) }, 'progres').includes('Toate lecțiile</b><br>O ai'));
for (const [days, streak] of [
  [[0, 1, 3], '2 zile la rând'],
  [[1, 2], '2 zile la rând'],
  [[2, 3], '0 zile la rând'],
  [[...Array(19).keys()], '>19 zile la rând'],
  [[...Array(20).keys()], '>20 de zile la rând'],
])
  assert(screen({ sahLog: Object.fromEntries(days.map((d) => [ago(d), 1])) }).includes(streak));
for (const [days, badge] of [
  [2, 'Încă nu'],
  [3, 'O ai'],
]) {
  const sahLog = Object.fromEntries([...Array(days).keys()].map((d) => [ago(d), 1]));
  sahLog.best = days;
  assert(screen({ sahLog }, 'progres').includes('3 zile la rând</b><br>' + badge), days + ' days');
}

const bank = vm.runInContext('PRACTICE.bank.map((p) => p.id)', context);
const solved = (n, s) => Object.fromEntries(bank.slice(0, n).map((id) => [id, { s }]));
assert(screen({ sahT1: solved(1, 2) }).includes('>10 din 150 de puncte'));
assert(screen({ sahT1: solved(1, 1) }).includes('>5 din 150 de puncte'));
assert(screen({ sahT1: solved(119, 2) }).includes('<b>Nebun</b><span>1190 din 1200 de puncte'));
assert(screen({ sahT1: solved(120, 2) }).includes('<b>Turn</b><span>1200 din 2200 de puncte'));

// O greșeală se reface la două zile după ce a fost făcută.
const other = bank[1];
for (const [dates, when] of [
  [[0], 'Mai bine poimâine'],
  [[1], 'Mai bine mâine'],
  [[0, 1], 'Mai bine mâine'],
  [[2], '1 problemă de refăcut'],
  [[1, 2], '1 problemă de refăcut'],
]) {
  const sahT1 = Object.fromEntries(dates.map((d, i) => [[problem, other][i], { s: 0, d: ago(d) }]));
  assert(screen({ sahT1 }).includes(when), dates + ': ' + when);
}
// Termenul: prea devreme rămâne cel vechi, la timp dispare, iar o greșeală nouă sau un indiciu îl ia de azi.
for (const [d, act, saved, when] of [
  [1, 'solve', 1, 'Mai bine mâine'],
  [1, 'hint', 0, 'Mai bine poimâine'],
  [1, 'give', 0, 'Mai bine poimâine'],
  [2, 'solve', 0, 'Nimic de refăcut'],
  [2, 'give', 0, 'Mai bine poimâine'],
]) {
  const s = boot(undefined, { sahT1: { [problem]: { s: 0, d: ago(d) } } });
  s.api.go('acasa');
  s.api.actions().rev();
  if (act === 'hint') s.api.actions().hint();
  if (act === 'give') s.api.actions().give();
  else
    for (const u of vm.runInContext('PRACTICE.bank[0].l', s.context).filter((_, i) => i % 2 === 0)) {
      s.play(u);
      s.flush();
    }
  assert.equal(s.stored('sahT1')[problem].d, ago(saved), act + ' after ' + d);
  s.api.go('acasa');
  assert(s.elements['#m'].innerHTML.includes(when), act + ' after ' + d);
}

// Progres stricat: intrările bune rămân, cele stricate nu strică punctele și nu opresc salvarea.
{
  const good = { s: 2, t: 4, d: '2025-01-01' },
    s = boot(undefined, {
      sahT1: { [problem]: good, [other]: { t: 3 }, [bank[2]]: null, [bank[3]]: { s: 'x' } },
    });
  s.api.go('acasa');
  assert(s.elements['#m'].innerHTML.includes('>10 din 150 de puncte'));
  s.api.actions().start();
  s.api.actions().give();
  assert.deepEqual(s.stored('sahT1')[problem], good);
}
for (const sahT1 of [5, 'abc', [1]]) {
  const s = boot(undefined, { sahT1 });
  s.api.go('acasa');
  s.api.actions().start();
  s.api.actions().give();
  assert.equal(Object.values(s.stored('sahT1'))[0].reveals, 1, JSON.stringify(sahT1));
}
for (const [entry, errors, hints] of [
  [{ errors: 'a' }, 0, 1],
  [{ hints: 1 }, 0, 2],
  [5, 0, 1],
  [{ errors: 2, hints: 3 }, 2, 4],
]) {
  const s = boot(undefined, {
    sahT1: { [problem]: { s: 0, d: ago(2) } },
    sahPending: { [problem]: entry },
  });
  s.api.go('acasa');
  s.api.actions().rev();
  s.api.actions().hint();
  s.api.actions().give();
  const saved = s.stored('sahT1')[problem];
  assert.deepEqual([saved.errors, saved.hints], [errors, hints], JSON.stringify(entry));
}

// Raportul arată exercițiile întrerupte, iar după rezolvare le numără o singură dată.
{
  const s = boot();
  const report = () => {
    s.api.go('parinte');
    s.api.actions().copy();
    return s.elements['#rep'].textContent;
  };
  const start = () => {
    s.api.go('lectii');
    s.api.actions().les('furculita');
    s.api.actions().start(0);
  };
  const chapter = () => report().match(/Furculița — [^]*?(?=\n\n)/)[0];
  assert(chapter().includes('Nicio încercare'));
  start();
  s.api.actions().hint();
  s.api.actions().quit();
  assert(chapter().includes('Exerciții în curs 1 · Greșeli 0 · Indicii 1'), chapter());
  assert(!chapter().includes('Nicio încercare'));
  start();
  s.api.actions().give();
  assert(chapter().includes('Greșeli 0 · Indicii 1 · Soluții cerute 1'), chapter());
  assert(!chapter().includes('în curs'));

  s.api.go('acasa');
  s.api.actions().start();
  s.api.actions().hint();
  s.api.actions().quit();
  assert(report().includes('Ziua 1: 1 nefăcută (în curs: greșeli 0 · indicii 1), 2 nefăcută'));
}
{
  const s = boot(undefined, {
    sahT1: { [problem]: { s: 0, d: ago(2) } },
    sahLec: lessons(3),
    sahLog: { [ago(0)]: 2 },
  });
  s.api.go('parinte');
  const button = {};
  s.api.actions().wipe('', button);
  assert.deepEqual(s.stored('sahT1'), { [problem]: { s: 0, d: ago(2) } }, 'first press only arms');
  s.api.actions().wipe('', button);
  for (const k of ['sahT1', 'sahLec', 'sahLog']) assert.deepEqual(s.stored(k), {}, k);
  s.api.go('acasa');
  assert(s.elements['#m'].innerHTML.includes('Nimic de refăcut'));
  assert(s.elements['#m'].innerHTML.includes('0 din 150 de puncte'));
}

// Date stricate în localStorage: aplicația pornește și partida rămâne jucabilă.
for (const sahOpt of [{ sound: 1 }, { board: 7 }, 5]) boot(undefined, { sahOpt });
{
  const s = boot(undefined, { sahJoc: { pgn: '1. e4', lv: 9 } });
  s.api.go('joaca');
  s.settle();
  assert.equal(s.game().length, 2);
  assert(s.context.board.can());
  assert(s.elements['#lv'].innerHTML.includes('aria-pressed="true">Ușor'));
}

// Partida salvată revine cu aceeași culoare și același nivel; sfârșitul se notează o dată.
const logged = (s) =>
  Object.entries(s.stored('sahLog')).reduce((n, [k, v]) => n + (k === 'best' ? 0 : v), 0);
{
  const s = boot(undefined, { sahJoc: { pgn: '1. f3 e5 2. g4', me: 'b', lv: 1 } });
  s.api.go('joaca');
  assert.equal(s.game().length, 3);
  assert.equal(s.context.shown.flip, true);
  assert(s.elements['#lv'].innerHTML.includes('aria-pressed="true">Mediu'));
  s.play('d8h4');
  assert.equal(s.text(), 'Șah mat! Ai câștigat!');
  assert.equal(logged(s), 1);
  s.api.actions().undo();
  s.play('d8h4');
  assert.equal(logged(s), 1, 'same game is logged once');
  s.api.actions().undo();
  s.api.go('acasa');
  s.api.go('joaca');
  s.play('d8h4');
  assert.equal(logged(s), 1, 'resumed game is logged once');
  s.api.actions().pgn();
  assert(s.text().startsWith('Șah mat! Ai câștigat! 1. f3 e5'), s.text());
  s.api.actions().new('w');
  assert.equal(s.context.shown.flip, false);
}
{
  const s = boot(undefined, { sahJoc: { pgn: '1. f3 e5 2. g4', me: 'w', lv: 0 } });
  s.api.go('joaca');
  assert.equal(s.context.shown.flip, false);
  s.settle();
  assert.equal(s.text(), 'Șah mat. Robotul a câștigat. Unde ai greșit?');
  assert.equal(logged(s), 1);
}
for (const pgn of [5, {}, []]) {
  const s = boot(undefined, { sahJoc: { pgn, me: 'w', lv: 0 } });
  s.api.go('joaca');
  assert.equal(s.text(), YOURS);
  s.play('e2e4');
  s.settle();
  assert.equal(s.game().length, 2);
}

// Remiza își spune motivul.
const resume = (pgn) => {
  const s = boot(undefined, { sahJoc: { pgn, me: 'w', lv: 0 } });
  s.api.go('joaca');
  return s;
};
const from = (fen) => resume(`[SetUp "1"]\n[FEN "${fen}"]\n\n*`);
{
  const s = from('7k/8/8/8/8/8/1r6/K7 w - - 0 1');
  s.play('a1b2');
  assert.equal(s.text(), 'Prea puține piese pentru mat. E remiză.');
}
{
  const s = from('7k/8/8/8/8/8/8/KR6 w - - 99 80');
  s.play('b1b2');
  assert.equal(
    s.text(),
    'În 50 de mutări nu s-a luat nicio piesă și nu s-a mutat niciun pion. E remiză.',
  );
}
{
  // Robotul a pierdut dama. Știe istoricul partidei, deci se salvează prin repetare.
  const s = resume(
    '1. e4 e5 2. Nf3 Qh4 3. Nxh4 Nh6 4. Nf3 Ng8 5. Ng1 Nf6 6. Nf3 Ng8 7. Ng1 Nf6 8. Nf3',
  );
  s.settle();
  assert.equal(s.game().at(-1), 'Ng8');
  assert.equal(s.text(), 'Aceeași poziție de trei ori. E remiză.');
}

// Sfatul caută adânc și la nivelul „Ușor”: Dxh2+ duce la mat în două mutări.
{
  const s = from('8/K1Q5/8/8/8/7r/6nn/5Nnk w - - 0 1');
  s.api.actions().tip();
  s.settle();
  assert(s.text().startsWith('Vezi dama de pe c7.'), s.text());
}
console.log('Fifty-move draw, progress, corrupt storage and saved games passed');

// Regele singur ia piesa chiar dacă ajunge în colț. Dintre două piese ia dama.
assert.equal(defend(new Chess('R7/1k6/8/8/8/8/8/K7 b - - 0 1')).to, 'a8');
assert.equal(defend(new Chess('8/8/8/8/3R4/1Qk5/8/7K b - - 0 1')).to, 'b3');
console.log('Pawn endings, six lone-king mates, lost piece, stalemate, undo and robot game passed');
