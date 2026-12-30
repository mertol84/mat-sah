const fs = require('fs'),
  vm = require('vm'),
  assert = require('assert/strict');
const read = (file) => fs.readFileSync(file, 'utf8');
const elements = {},
  storage = {};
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
  });
const env = {
  addEventListener() {},
  Chess: require('../vendor/chess.js').Chess,
  document: { querySelector: element, documentElement: element('html'), addEventListener() {} },
  history: { replaceState() {} },
  location: { hash: '#lectii' },
  localStorage: { getItem: (k) => storage[k], setItem: (k, v) => (storage[k] = v) },
  scrollTo() {},
  matchMedia: () => ({ matches: true }),
  queueMicrotask,
  setTimeout: (f) => f(),
};
const tags = Array.from(
  read('index.html').matchAll(/<(?:script src|link rel="stylesheet" href)="([^"?:]+)(\?[^"]*)?"/g),
);
const files = tags.map((m) => m[1]);
const scripts = files.filter((file) => file.endsWith('.js'));
// The deploy job replaces "dev" with the commit, so a file without it would come from an old cache.
for (const [, file, query] of tags) assert.equal(query, '?v=dev', `index.html: load ${file}?v=dev`);
const context = vm.createContext(env);
vm.runInContext('Math.random=()=>0;', context);
for (const file of scripts) {
  let code = read(file);
  if (file === 'src/board.js') code = code.replace(/const Board\s*=[^{]+\{/, '$&globalThis.board=o;');
  if (file === 'src/app.js')
    code = code.replace(
      /}\s*$/,
      ';globalThis.api={D,next,LS,P,go,session,todo,xp,actions:()=>act,R:state.results,Progress};}',
    );
  vm.runInContext(code, context, { filename: file });
}
const { LS, P, go, actions, R } = env.api;
const ids = LS.flatMap((l) => l.ex);
assert.equal(new Set(ids).size, 400);
assert.equal(new Set(ids.map((id) => P[id].f)).size, 400);
let alternatives = 0;
for (const l of LS) {
  assert.equal(l.ex.length, 50);
  for (let i = 0; i < 50; i += 10) {
    const tier = l.ex.slice(i, i + 10);
    const expected = Array.from({ length: 10 }, (_, j) => l.id + '-v2-' + (i + j + 1));
    assert.deepEqual(new Set(tier), new Set(expected));
    assert.notEqual(tier.join(), expected.join());
    if (l.id === 'furculita' && i >= 20) {
      const pattern = tier.map((id) => P[id].s[0][0]).join('');
      assert.notEqual(pattern.slice(4), pattern.slice(0, 6));
    }
  }
  go('lectii');
  actions().les(l.id);
  for (let i = 0; i < 10; i++) {
    actions().start(i);
    for (const id of l.ex.slice(i * 5, i * 5 + 5)) {
      const p = P[id],
        g = new env.Chess(p.f + ' w - - 0 1');
      const play = (u) =>
        assert(g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || 'q' }), id + u);
      for (const [m, branches] of Object.entries(p.alt || {})) {
        play(m);
        assert.equal(g.moves().length, branches.length);
        for (const [r, answers] of branches) {
          play(r);
          assert(answers?.length || g.moves().some((s) => s.endsWith('#')));
          g.undo();
          alternatives++;
        }
        g.undo();
      }
      for (const u of p.l) play(u);
      if (p.k.startsWith('m')) assert(g.in_checkmate(), id);
      for (let j = 0; j < p.l.length; j += 2) {
        if (j && p.k === 'e') break;
        let u = p.l[j];
        assert(env.board.move(u.slice(0, 2), u.slice(2, 4)), id);
      }
      assert.equal(R[id]?.s, 2, id);
      actions().next();
    }
    actions().sets();
  }
}
assert.equal(Object.keys(JSON.parse(storage.sahT1)).length, 400);
console.log('400 positions, 80 sets, alternate replies:', alternatives);
const { session, todo, xp } = env.api;
const clickMove = (u) => assert(env.board.move(u.slice(0, 2), u.slice(2, 4)));
const set = ids.slice(0, 5);
const p = P[set[0]];
const firstGame = new env.Chess(p.f + ' w - - 0 1');
const wrong = firstGame
  .moves({ verbose: true })
  .map((m) => m.from + m.to)
  .find((m) => m !== p.m && !p.alt?.[m]);
const best = xp();
session(set, { lesson: LS[0].id, rev: 1 });
clickMove(wrong);
actions().retry();
clickMove(wrong);
assert(todo().includes(p.id));
assert.equal(xp(), best);
actions().fwd();
actions().prev();
actions().redo();
clickMove(p.m);
clickMove(p.l[2]);
assert(todo().includes(p.id));
R[p.id].d = '2000-01-01';
actions().redo();
clickMove(p.m);
clickMove(p.l[2]);
assert(!todo().includes(p.id));
assert.equal(xp(), best);
actions().quit();
for (const id of set) delete R[id];
actions().start(0);
actions().give();
actions().quit();
actions().start(0);
assert.equal(elements['#pn'].textContent, '2 din 5');
for (const id of set.slice(1)) {
  actions().hint();
  const q = P[id];
  clickMove(q.m);
  clickMove(q.l[2]);
  assert.equal(R[id].s, 1);
  actions().next();
}
actions().sets();
actions().start(0);
assert.equal(elements['#pn'].textContent, '1 din 5');
const points = xp();
clickMove(p.m);
clickMove(p.l[2]);
assert.equal(xp(), points);
assert.equal(R[p.id].first, 0);
assert.equal(R[p.id].reveals, 1);
assert(todo().includes(p.id));
assert(!elements['#msg'].innerHTML.includes('Din prima!'));
for (const [n, first, answer] of [
  [41, 'e2e4', 'e4d5'],
  [46, 'd2d4', 'd4c5'],
  [49, 'f3f4', 'f4g5'],
]) {
  const id = 'legare-v2-' + n;
  session([id], { rev: 1 });
  clickMove(first);
  clickMove(answer);
  assert(elements['#msg'].innerHTML.includes('Ai câștigat o piesă'));
}
go('parinte');
actions().copy();
const report = elements['#rep'].textContent;
for (const lesson of LS) assert(report.includes(lesson.n + ' — '));
assert(report.includes('Indicii 4'));
assert(report.includes('Soluții cerute 1'));
assert(report.includes('Timp mediu pe rezolvare'));
const { Progress } = env.api;
const legacy = { s: 1, t: 12, d: '2025-01-01' };
const reviewed = Progress.record(legacy, {
  ok: true,
  seconds: 20,
  errors: 0,
  hints: 0,
  revealed: false,
  today: '2025-01-03',
  cutoff: '2025-01-01',
});
assert.equal(reviewed.first, 1);
assert(!Progress.pending(reviewed));
assert(Progress.report([{ ex: ['a'], n: 'Test' }], { a: reviewed }).includes('16 s'));
go('acasa');
go('progres');
go('lectii');
for (const kind of ['m2', 't']) {
  const q = Object.values(P).find((q) => q.k === kind && q.alt);
  const [m, branches] = Object.entries(q.alt)[0];
  session([q.id], { rev: 1 });
  const g = new env.Chess(q.f + ' w - - 0 1');
  const apply = (u) => g.move({ from: u.slice(0, 2), to: u.slice(2) });
  clickMove(m);
  apply(m);
  const [r, answers] = branches[0];
  apply(r);
  const mate = g.moves({ verbose: true }).find((a) => a.san.endsWith('#'));
  const next = answers ? answers[0] : mate.from + mate.to;
  clickMove(next);
  apply(next);
  const last = g
    .history()
    .at(-1)
    .replace(/[KQRBN]/g, (c) => ({ K: 'R', Q: 'D', R: 'T', B: 'N', N: 'C' })[c]);
  assert(elements['#line'].innerHTML.replace(/<[^>]+>/g, '').includes(last));
  actions().prev();
  actions().fwd();
}
for (const q of env.api.D.flatMap((w) => w.d.flatMap((d) => d.p))) {
  session([q.id], { rev: 1 });
  for (let n = 0; n < q.l.length; n += 2) {
    if (n && q.k === 'e') break;
    clickMove(q.l[n]);
  }
  assert.equal(R[q.id]?.s, 2, q.id);
}
console.log('Resume, mistakes, hints, replay, alternatives and 65 weekly exercises passed');
for (const id of Object.keys(R)) delete R[id];
const { D, next: nextDay } = env.api;
const at = () => Object.values(nextDay() || {}).join('-');
assert.equal(at(), '0-0');
go('acasa');
assert(elements['#m'].innerHTML.includes('Săptămâna 1, ziua 1'));
for (const p of D[0].d[0].p) R[p.id] = { s: 2 };
assert.equal(at(), '0-1');
for (const d of D[0].d) for (const p of d.p) R[p.id] = { s: 2 };
assert.equal(at(), '1-0');
for (const d of D[1].d) for (const p of d.p) R[p.id] = { s: 2 };
assert.equal(nextDay(), null);
go('acasa');
assert(elements['#m'].innerHTML.includes('Toate zilele sunt făcute!'));
const [, have, goal] = elements['#m'].innerHTML.match(/(\d+) din (\d+) de puncte/);
for (const screen of ['acasa', 'progres']) {
  go(screen);
  const [, barWidth] = elements['#m'].innerHTML.match(/class="bar"[^>]*><i style="width:([\d.]+)%/);
  assert.equal(+barWidth, (have / goal) * 100, screen);
}
console.log('Home starts at week 1 and advances in order');
const message = () => elements['#msg'].innerHTML.replace(/<[^>]+>/g, '');
for (const [id, first, quiet, capture] of [
  ['b4p4', 'a4a7', 'a7a8', 'a7f7'],
  ['b1p2', 'd3e5', 'h5h6', 'e5f3'],
]) {
  delete R[id];
  session([id], { rev: 1 });
  clickMove(first);
  clickMove(quiet);
  assert(message().includes(' nu câștigă acum o piesă. '), id + ' ' + message());
  assert.equal(R[id], undefined, id);
  actions().retry();
  clickMove(capture);
  assert.equal(message(), 'Bravo! Ai câștigat o piesă.');
  assert.equal(R[id].s, 1, id);
}
// Walk every first move, reply and answer: later hints and the final message must fit the board.
{
  const mated = (m) => m.san.endsWith('#');
  const checkHint = (id, answers) => {
    actions().hint();
    const square = message().match(/^Ce piesă poți lua pe (..)\?$/)?.[1];
    const fits = square
      ? (m) => m.captured && m.to === square
      : (m) => message().startsWith('Caută un șah.') && /[+#]/.test(m.san);
    assert(answers.some(fits), `${id} ${answers.map((m) => m.san)}: ${message()}`);
  };
  let walks = 0;
  for (const q of Object.values(P).filter((q) => ['t', 'm2', 'm3'].includes(q.k)))
    for (const [first, branches] of Object.entries({ [q.m]: q.d, ...q.alt }))
      branches.forEach(([reply, listed = []], i) => {
        const g = new env.Chess(q.f + ' w - - 0 1');
        const apply = (u) =>
          assert(g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: 'q' }), q.id + u);
        apply(first);
        apply(reply);
        const next = new Map(q.k === 'm3' ? listed : listed.map((u) => [u]));
        const legal = () => g.moves({ verbose: true }).filter((m) => (m.promotion || 'q') === 'q');
        const answers = legal().filter((m) => mated(m) || next.has(m.from + m.to));
        assert(answers.length, q.id);
        vm.runInContext(`Math.random=()=>${(i + 0.5) / branches.length};`, context);
        for (const m of answers) {
          const start = g.fen();
          session([q.id], { rev: 1 });
          clickMove(first);
          checkHint(q.id, answers);
          clickMove(m.from + m.to);
          apply(m.from + m.to);
          let last = m;
          if (q.k === 'm3' && !mated(m)) {
            apply(next.get(m.from + m.to));
            const mates = legal().filter(mated);
            checkHint(q.id, mates);
            last = mates[0];
            clickMove(last.from + last.to);
          }
          const won = mated(last) ? 'Șah mat.' : last.captured && 'Ai câștigat o piesă.';
          assert(won && message().endsWith(won), `${q.id} ${last.san}: ${message()}`);
          g.load(start);
          walks++;
        }
      });
  console.log(walks, 'lines have true hints and messages');
}
// A wrong move costs one chance, and the message says only which part of the task is missing.
// Many of these moves still win later, so the message must not praise them or say Black escapes.
for (const [id, moves, text] of [
  ['z2p2', ['c3d3'], 'Dd3 nu dă mat în 2. Negrul joacă Tbxf2.'],
  ['b3p3', ['a6b7'], 'axb7 nu dă mat în 2. Negrul joacă Te5+.'],
  ['b5p2', ['h5e2'], 'După De2 negrul joacă fxe6. Nu câștigi dama la mutarea următoare.'],
  ['opozitia-v2-2', ['g4f3'], 'După Rf3 Rb8 e remiză.'],
  ['legare-v2-26', ['d7e8'], 'Re8 nu atacă piesa legată cu un pion.'],
  ['legare-v2-21', ['e2e4'], 'e4 nu atacă piesa legată cu un pion.'],
  ['legare-v2-19', ['e2e4'], 'După e4 nu câștigi sigur piesa legată la a doua mutare.'],
  ['frigare-v2-50', ['c8h3'], 'După Dh3+ nu câștigi sigur piesa de pe f1 la a doua mutare.'],
  ['descoperit-v2-30', ['c4d4'], 'Td4 nu dă șah.'],
  ['z1w1', ['g6g4'], 'Tg4 nu e mat.'],
  ['furculita-v2-35', ['f2g3', 'g5h6', 'a3e7'], 'Ne7 nu câștigă acum piesa de pe h2.'],
]) {
  const [first, reply, second] = moves,
    { d = [], alt } = P[id];
  const replies = alt?.[first] || d,
    i = replies.findIndex(([r]) => r === reply);
  vm.runInContext(`Math.random=()=>${(i + 0.5) / replies.length};`, context);
  delete R[id];
  session([id], { rev: 1 });
  clickMove(first);
  if (second) clickMove(second);
  assert.equal(message(), text + ' Mai ai o șansă.', id);
  assert(elements['#pips'].innerHTML.includes('o șansă'), id);
  assert.equal(JSON.parse(storage.sahPending)[id].errors, 1, id);
}
// The answer line names the theme only for the lesson move: 1. c5a5 b7a6 2. a5a6 is no smothered mate.
{
  const q = P['sufocat-v2-30'];
  for (const [first, last, named] of [
    [q.m, q.l[2], true],
    ['c5a5', 'a5a6', false],
  ]) {
    session([q.id], { rev: 1 });
    clickMove(first);
    clickMove(last);
    assert(message().endsWith('Șah mat.'), first);
    assert.equal(elements['#line'].innerHTML.includes('(mat sufocat)'), named, first);
  }
}
// A refuted move is saved as an error before Black's delayed reply is shown.
{
  const q = P.z1p4,
    u = 'd8d6';
  const errors = () => JSON.parse(storage.sahPending)[q.id].errors;
  const held = [];
  session([q.id], { rev: 1 });
  env.setTimeout = (f) => held.push(f);
  clickMove(u);
  assert.equal(errors(), 1, 'saved before the reply');
  held.forEach((f) => f());
  assert.equal(errors(), 1, 'counted once');
  console.log('Refuted move is recorded before the reply');
}
