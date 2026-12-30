// The shape of the code: no long function in src/, one home for each result rule, and a README map
// that matches the files.
const fs = require('node:fs'),
  vm = require('node:vm'),
  { Session } = require('node:inspector'),
  test = require('node:test'),
  assert = require('node:assert/strict');
const LIMIT = 80;

// V8 reports where each function starts and ends. The scripts compile here, but nothing in them runs.
// V8 leaves out a function inside a function that never ran. The outer one is reported, and it is longer.
function functions(sources) {
  const session = new Session(),
    found = [];
  const post = (method, params) => {
    let answer;
    session.post(method, params, (error, result) => {
      if (error) throw error;
      answer = result;
    });
    return answer;
  };
  session.connect();
  post('Profiler.enable');
  post('Profiler.startPreciseCoverage', { callCount: true, detailed: false });
  for (const [file, source] of sources) {
    const code = 'if (globalThis.never) {' + source + '}';
    new vm.Script(code, { filename: 'measure:' + file }).runInNewContext();
    const { result } = post('Profiler.takePreciseCoverage');
    for (const { functionName, ranges } of result.find((r) => r.url === 'measure:' + file).functions) {
      const { startOffset, endOffset } = ranges[0],
        line = (offset) => code.slice(0, offset).split('\n').length;
      if (startOffset)
        found.push({
          at: `${file}:${line(startOffset)} ${functionName || '(no name)'}`,
          lines: line(endOffset) - line(startOffset) + 1,
        });
    }
  }
  session.disconnect();
  return found;
}

test('the measurement sees every kind of function', () => {
  const body = '\n'.repeat(9);
  const kinds = {
    declaration: `function f() {${body}}`,
    arrow: `const f = () => {${body}};`,
    generator: `function* f() {${body}}`,
    method: `class A { x = 1; f() {${body}} }`,
    constructor: `class A { constructor() {${body}} }`,
    getter: `const a = { get f() {${body}} };`,
    wrapper: `const M = (() => {${body}return {}; })();`,
    'function in a function': `function f() { return () => {${body}}; }`,
  };
  for (const [kind, source] of Object.entries(kinds))
    assert.equal(Math.max(...functions([[kind, source]]).map((f) => f.lines)), 10, kind);
});

test(`no function in src/ has more than ${LIMIT} lines`, () => {
  const all = functions(
    fs.readdirSync('src').map((file) => ['src/' + file, fs.readFileSync('src/' + file, 'utf8')]),
  );
  assert(all.length > 50, `only ${all.length} functions found`);
  const long = all.filter((f) => f.lines > LIMIT).map((f) => `${f.at}: ${f.lines} lines`);
  assert.deepEqual(long, []);
});

// The whole app without a browser, with other values for the result rules.
function boot(rules, storage = {}) {
  const elements = {};
  const element = () => ({
    style: { setProperty() {} },
    classList: { toggle() {}, add() {} },
    setAttribute() {},
    addEventListener() {},
    insertAdjacentHTML() {
      this.nextElementSibling = { nextElementSibling: {} };
    },
    focus() {},
  });
  const context = vm.createContext({
    Chess: require('../vendor/chess.js').Chess,
    addEventListener() {},
    document: {
      querySelector: (s) => (elements[s] ??= element()),
      documentElement: element(),
      addEventListener() {},
    },
    history: { replaceState() {} },
    location: { hash: '#acasa' },
    localStorage: { getItem: (key) => storage[key] ?? null, setItem() {} },
    scrollTo() {},
    matchMedia: () => ({ matches: true }),
    queueMicrotask,
    setTimeout: (f) => f(),
  });
  for (const [, file] of fs.readFileSync('index.html', 'utf8').matchAll(/<script src="([^"?]+)/g)) {
    let code = fs.readFileSync(file, 'utf8');
    if (file === 'src/progress.js')
      for (const [name, value] of Object.entries(rules)) {
        const parts = code.split(new RegExp(`(?<=\\b${name} = )(?:\\d+|\\[.*?\\])`));
        assert.equal(parts.length, 2, name);
        code = parts.join(value);
      }
    if (file === 'src/board.js') code = code.replace(/const Board\s*=[^{]+\{/, '$&globalThis.board=o;');
    if (file === 'src/app.js')
      code = code.replace(/}\s*$/, ';globalThis.api={go,session,ago,actions:()=>act};}');
    vm.runInContext(code, context, { filename: file });
  }
  return { elements, context };
}

test('a damaged saved game has one rule: a new game starts, and it counts', () => {
  const counts = (pgn, logged) => {
    const sahJoc = JSON.stringify({ pgn, me: 'w', lv: 0, over: false, logged });
    return vm.runInContext(
      `const game = new RobotGame(state.game);
      ['f3', 'e5', 'g4', 'Qh4#'].forEach((m) => game.move(m));
      game.over && game.countOnce()`,
      boot({}, { sahJoc }).context,
    );
  };
  for (const pgn of ['1. zz9', '1. e5', 5, null]) assert.equal(counts(pgn, true), true, String(pgn));
  // With all its moves taken back, a game that already counted is not damaged.
  assert.equal(counts('', true), false);
  assert.equal(counts('', false), true);
});

test('a saved level that does not exist becomes the first level', () => {
  const level = (lv) =>
    vm.runInContext(
      'new RobotGame(state.game).level',
      boot({}, { sahJoc: JSON.stringify({ pgn: '', me: 'w', lv }) }).context,
    );
  // Saves from the app with three levels.
  assert.deepEqual([0, 1, 2].map(level), [0, 7, 9]);
  for (const lv of [3, -1, 'x', 'length', null]) assert.equal(level(lv), 0, String(lv));
});

test('each result rule has one home: a new value there changes the app and its texts', () => {
  const { elements, context } = boot({
    LESSON_POINTS: '20',
    POINTS: '[0, 7, 30]',
    REVIEW_DAYS: '5',
    CHANCES: '4',
  });
  const { go, session, ago, actions } = context.api,
    { results, lessons } = vm.runInContext('state', context),
    html = (s) => elements[s].innerHTML,
    screen = (id) => (go(id), html('#m')),
    has = (text, ...parts) => parts.forEach((part) => assert(text.includes(part), part));

  has(screen('acasa'), 'Lecție nouă, +20 de puncte');
  has(screen('lectii'), '<em>+20</em>');
  has(
    screen('parinte'),
    '<li>30 pentru o problemă rezolvată din prima',
    '<li>7 din a doua încercare',
    '<li>20 pentru fiecare lecție nouă',
    'Greșelile revin după 5 zile.',
  );

  // Every chance is lost with a move that is not mate.
  const [mate, other, third] = vm.runInContext('WEEKS[0].d[0].p', context);
  const wrong = () => {
    const g = new context.Chess(mate.f + ' w - - 0 1');
    const m = g.moves({ verbose: true }).find((m) => !m.san.endsWith('#'));
    context.board.move(m.from, m.to);
  };
  session([mate.id], {});
  has(html('#pips'), '4 șanse');
  for (const left of ['3 șanse', '2 șanse', 'o șansă']) {
    wrong();
    has(html('#msg'), `Mai ai ${left}.`);
    has(html('#pips'), left);
    actions().retry();
  }
  wrong();
  has(html('#msg'), 'O faci iar peste 5 zile.');
  has(screen('acasa'), 'Mai bine peste 5 zile');
  // Three mistakes still leave the points of a second try.
  assert.equal(vm.runInContext('Progress.score(true, { errors: 3, hints: 0 })', context), 1);
  for (const [days, text] of [
    [3, 'Mai bine poimâine'],
    [4, 'Mai bine mâine'],
    [5, '1 problemă de refăcut'],
  ]) {
    results[mate.id].d = ago(days);
    has(screen('acasa'), text);
  }
  Object.assign(results, { [other.id]: { s: 2 }, [third.id]: { s: 1, review: false } });
  lessons.furculita = 1;
  has(screen('acasa'), '>57 din 150 de puncte');
});

test('the README map names every file once, and only files that exist', () => {
  const [, map] = /## Unde se află codul([^]*?)\n## /.exec(fs.readFileSync('README.md', 'utf8'));
  const mapped = [...map.matchAll(/^\| `([^`]+)` \|/gm)].map((m) => m[1]);
  const files = ['src', 'data', 'vendor', 'tools'].flatMap((folder) =>
    fs.readdirSync(folder).map((file) => folder + '/' + file),
  );
  const unmapped = files.filter((file) => !mapped.includes(file));
  assert.deepEqual(unmapped, [], 'Add a row to "Unde se află codul" in README.md for: ' + unmapped);
  const gone = mapped.filter((file) => !fs.existsSync(file));
  assert.deepEqual(gone, [], 'README.md maps files that do not exist: ' + gone);
  const repeated = mapped.filter((file, i) => mapped.indexOf(file) !== i);
  assert.deepEqual(repeated, [], 'README.md has more than one row for: ' + repeated);
});
