const fs = require('fs'),
  vm = require('vm'),
  assert = require('assert/strict');
const { Chess } = require('../vendor/chess.js');
const OPENINGS = vm.runInNewContext(fs.readFileSync('data/openings.js', 'utf8') + ';OPENINGS');
const ids = new Set();
for (const o of OPENINGS) {
  assert(!ids.has(o.id), o.id + ' duplicate');
  ids.add(o.id);
  const g = new Chess(),
    s = o.m.split(' ');
  for (const x of s) assert.equal(g.move(x)?.san, x, `${o.id}: ${x}`);
  assert.equal(s.length % 2, o.me == 'w' ? 1 : 0, o.id + ' must end with the pupil move');
  assert.equal(o.t.length, Math.ceil(s.length / 2), o.id + ' captions');
  assert.equal(g.in_checkmate(), s.at(-1).endsWith('#'), o.id + ' mate');
}
console.log(OPENINGS.length + ' opening lines are legal');

// A guarded square can still be entered. Check each example in the lesson.
for (const [id, plies, entries, capture] of [
  ['siciliana', 10, ['Ndb5', 'Ncb5', 'Bb5+'], 'axb5'],
]) {
  const lesson = OPENINGS.find((o) => o.id === id);
  const g = new Chess();
  for (const san of lesson.m.split(' ').slice(0, plies)) assert(g.move(san));
  for (const entry of entries) {
    assert(g.move(entry), id + ' ' + entry);
    assert(g.move(capture)?.captured, id + ' ' + capture);
    g.undo();
    g.undo();
  }
}

// "Calul atacă e5" must hold on the board. An enemy pawn put on the target makes a guard a capture.
function attacks(g, from, to) {
  const { color } = g.get(from),
    fen = g.fen().split(' ');
  fen[1] = color;
  fen[3] = '-';
  const b = new Chess(fen.join(' '));
  b.put({ type: 'p', color: color === 'w' ? 'b' : 'w' }, to);
  return b.moves({ square: from, verbose: true }).some((m) => m.to === to);
}
const PIECES = { pionul: 'p', calul: 'n', nebunul: 'b', turnul: 'r', dama: 'q' };
let claims = 0;
// ponytail: only sentences like "Calul ... atacă e5"; other wording needs a human check.
function checkClaims(g, text, from, id) {
  for (const sentence of text.toLowerCase().split(/[.!:]/)) {
    const [, who, what] = sentence.match(/^(.*?) (?:atacă|apără|păzește|vede) (.*)/) || [];
    if (!who || what.includes(' care ')) continue;
    for (const [name] of who.matchAll(/(pionul|calul|nebunul|turnul|dama)(?= |,|$)/g)) {
      const own = from.filter((q) => g.get(q)?.type === PIECES[name]);
      if (from.length === 1 && !own.length) continue; // the sentence is about another piece
      for (const [to] of what.matchAll(/[a-h][1-8]/g)) {
        assert(own.some((q) => attacks(g, q, to)), `${id}: ${name} ${to}: ${text}`);
        claims++;
      }
    }
  }
}
for (const o of OPENINGS) {
  const g = new Chess();
  let turn = 0;
  for (const san of o.m.split(' ')) {
    const m = g.move(san);
    if (m.color === o.me) checkClaims(g, o.t[turn++], [m.to], o.id);
  }
  checkClaims(g, o.end, g.SQUARES.filter((q) => g.get(q)?.color === o.me), o.id);
}
assert(claims > 0);
console.log(claims + ' attack claims match the board');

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
    });
  const doc = Object.assign(el('document'), { documentElement: el('html'), querySelector: el });
  const ctx = vm.createContext({
    document: doc,
    addEventListener() {},
    history: { replaceState() {} },
    location: { hash: '#deschideri' },
    scrollTo() {},
    matchMedia: () => ({ matches: true }),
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
const defense = OPENINGS.find((o) => o.g === 1);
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
  assert(el('#m').innerHTML.includes('data-a="les:' + o.id + '"'));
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
