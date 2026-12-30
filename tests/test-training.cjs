// The training screen: a day done in two sittings, stored mistakes, keyboard focus, end screen.
const fs = require('node:fs'),
  vm = require('node:vm'),
  assert = require('node:assert/strict');
const { Chess } = require('../vendor/chess.js');

const scripts = [...fs.readFileSync('index.html', 'utf8').matchAll(/<script src="([^"?]+)/g)].map(
  ([, file]) => {
    let code = fs.readFileSync(file, 'utf8');
    if (file === 'src/board.js')
      code = code.replace(/const Board\s*=[^{]+\{/, '$&globalThis.board=o;');
    if (file === 'src/app.js')
      code = code.replace(/}\s*$/, ';globalThis.api={D,P,go,session,actions:()=>act};}');
    return new vm.Script(code, { filename: file });
  },
);

// One page load. `storage` keeps the saved values between loads.
function load(storage, clock = { now: Date.now() }, browser = {}) {
  const elements = {};
  const element = (selector, html = '') => ({
    selector,
    get innerHTML() {
      return html;
    },
    // New content replaces the buttons, so the browser drops the focus of a button.
    set innerHTML(value) {
      html = value;
      if (selector === '#act' && document.activeElement.dataset)
        document.activeElement = document.body;
    },
    closest: () => null,
    style: { setProperty() {} },
    classList: { toggle() {}, add() {} },
    setAttribute() {},
    addEventListener() {},
    insertAdjacentHTML() {
      this.nextElementSibling = { nextElementSibling: {} };
    },
    focus() {
      document.activeElement = this;
    },
  });
  const buttons = () => [...elements['#act'].innerHTML.matchAll(/<button[^>]*>/g)].map(([b]) => b);
  // A button of the training screen, as the browser would find it now.
  const button = (test) => {
    const html = buttons().find(test);
    const action = html?.match(/data-a="(\w+)"/)[1];
    return (
      html && {
        ...element(action),
        dataset: { a: action },
        closest() {
          return this;
        },
      }
    );
  };
  const document = {
    querySelector(selector) {
      const action = selector.match(/^#act \[data-a="(\w+)"\]$/)?.[1];
      if (action) return button((b) => b.includes(`data-a="${action}"`)) ?? null;
      if (selector === '#act .go') return button((b) => b.includes('class="go"')) ?? null;
      return (elements[selector] ??= element(selector));
    },
    documentElement: element('html'),
    body: element('body'),
    addEventListener() {},
  };
  document.activeElement = document.body;
  const context = vm.createContext({
    Chess,
    Date: class extends Date {
      constructor(...a) {
        super(...(a.length ? a : [clock.now]));
      }
      static now() {
        return clock.now;
      }
    },
    addEventListener() {},
    document,
    history: { replaceState() {} },
    location: { hash: '#lectii' },
    localStorage: { getItem: (k) => storage[k] ?? null, setItem: (k, v) => (storage[k] = v) },
    scrollTo() {},
    matchMedia: () => ({ matches: true }),
    queueMicrotask,
    setTimeout: (f) => f(),
    ...browser,
  });
  vm.runInContext('Math.random = () => 0;', context);
  for (const script of scripts) script.runInContext(context);
  const { api } = context;
  return {
    ...api,
    html: (selector) => elements[selector].innerHTML,
    position: () => elements['#pn'].textContent,
    act: (name) => api.actions()[name](),
    move: (u) => assert(context.board.move(u.slice(0, 2), u.slice(2, 4)), u),
    focus: (selector) => document.querySelector(selector).focus(),
    focused: () => document.activeElement.selector,
    // Press a button with the keyboard and return where the focus is afterwards.
    press(name) {
      document.querySelector(`#act [data-a="${name}"]`).focus();
      api.actions()[name]();
      return document.activeElement.selector;
    },
  };
}
const mv = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: 'q' });
// Mate in 1 or 2: Black plays the first stored reply, because Math.random gives 0 here.
function solve(page, p) {
  page.move(p.m);
  if (p.k === 'm1') return;
  const g = new Chess(p.f + ' w - - 0 1');
  g.move(mv(p.m));
  g.move(mv(p.d[0][0]));
  const mate = g.moves({ verbose: true }).find((m) => m.san.endsWith('#'));
  page.move(mate.from + mate.to);
}
const wrong = (p) => Object.entries(p.x).find(([, x]) => x[0] && x[1] === 0)[0];
const stats = (page) =>
  [...page.html('#m').matchAll(/<p><b>([^<]*)<\/b>([^<]*)<\/p>/g)].map(([, a, b]) => a + ' ' + b);
const minute = 60000;

// A day of 7 problems, interrupted twice: the end screen counts the whole day.
{
  const storage = {},
    clock = { now: new Date(2026, 5, 10, 12).getTime() };
  let page = load(storage, clock);
  const day = page.D[0].d[0].p;
  assert.equal(day.length, 7);
  page.go('acasa');
  page.act('start');
  clock.now += 5 * minute;
  solve(page, day[0]);
  page.act('next');
  page.move(wrong(day[1]));

  // The break itself does not count as training time.
  clock.now += 60 * minute;
  page = load(storage, clock);
  page.go('acasa');
  page.act('start');
  assert.equal(page.position(), '2 din 7');
  solve(page, day[1]);
  assert.equal(page.html('#msg'), 'Bravo! Șah mat.');
  for (const p of day.slice(2, 4)) {
    page.act('next');
    solve(page, p);
  }

  page = load(storage, clock);
  page.go('acasa');
  page.act('start');
  clock.now += 2 * minute;
  assert.equal(page.position(), '5 din 7');
  for (const p of day.slice(4)) {
    solve(page, p);
    page.act('next');
  }
  assert.deepEqual(stats(page), ['6/7 din prima', '+65 de puncte', '7 minute']);

  // Doing the finished day again gives no points and counts only the new attempt.
  page.session(
    day.map((p) => p.id),
    { w: 0, d: 0 },
  );
  for (const p of day) {
    solve(page, p);
    page.act('next');
  }
  assert.equal(stats(page)[1], '+0 puncte');
}
// After a reload the second mistake is the last one, as without a reload.
{
  const storage = {};
  let page = load(storage);
  const p = page.D[0].d[0].p[1];
  page.session([p.id], {});
  assert(page.html('#pips').includes('2 șanse'));
  page.move(wrong(p));
  page = load(storage);
  page.session([p.id], {});
  assert(page.html('#pips').includes('o șansă'), 'the stored mistake has used one chance');
  page.move(wrong(p));
  assert.match(page.html('#msg'), /Apasă › ca să vezi\. O faci iar peste 2 zile\.$/);
  const { s, errors } = JSON.parse(storage.sahT1)[p.id];
  assert.deepEqual([s, errors], [0, 2]);
}
// Romanian says "20 de puncte" and "21 de minute", but "110 puncte" and "19 minute".
// Points come in fives, so 1, 19, 21, 101 and 119 are possible only for minutes.
for (const [solved, minutes, expected] of [
  [1, 1, ['+10 puncte', '1 minut']],
  [1, 19, ['+10 puncte', '19 minute']],
  [2, 20, ['+20 de puncte', '20 de minute']],
  [3, 21, ['+30 de puncte', '21 de minute']],
  [10, 100, ['+100 de puncte', '100 de minute']],
  [11, 101, ['+110 puncte', '101 minute']],
  [11, 119, ['+110 puncte', '119 minute']],
  [12, 120, ['+120 de puncte', '120 de minute']],
]) {
  const clock = { now: new Date(2026, 5, 10, 12).getTime() };
  const page = load({}, clock);
  const list = Object.values(page.P)
    .filter((p) => p.k === 'm1')
    .slice(0, solved);
  page.session(
    list.map((p) => p.id),
    {},
  );
  clock.now += minutes * minute;
  for (const p of list) {
    solve(page, p);
    page.act('next');
  }
  assert.deepEqual(stats(page).slice(1), expected);
}
// Buttons are replaced after each press. The keyboard focus goes to the same button,
// to the main button, or to the board when it is time to move.
{
  const page = load({});
  const list = page.D[0].d[0].p.slice(1, 3);
  page.session(
    list.map((p) => p.id),
    {},
  );
  assert.equal(page.press('hint'), 'hint');
  // A move made on the board leaves the focus there.
  page.focus('#bd');
  page.move(wrong(list[0]));
  assert.equal(page.focused(), '#bd');
  assert.equal(page.press('retry'), '#bd');
  assert.equal(page.press('give'), 'next');
  assert.equal(page.press('redo'), '#bd');
  solve(page, list[0]);
  assert.equal(page.press('next'), '#bd');
}
// Creating the sound blocks the page. It happens in idle time, before the first tap, and only with
// the sound on. The browser keeps it suspended until the tap.
for (const sound of [1, 0]) {
  const idle = [],
    log = [];
  const node = { connect: (next) => next, start: () => log.push('play'), stop() {} };
  const page = load({ sahOpt: JSON.stringify({ sound }) }, undefined, {
    requestIdleCallback: (f) => idle.push(f),
    AudioContext: class {
      constructor() {
        log.push('create');
        this.state = 'suspended';
      }
      resume() {
        log.push('resume');
        this.state = 'running';
      }
      createOscillator() {
        return { ...node, frequency: {} };
      }
      createGain() {
        return { ...node, gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} } };
      }
    },
  });
  idle.forEach((f) => f());
  assert.deepEqual(log, sound ? ['create'] : []);
  const [, exercise] = page.D[0].d[0].p;
  page.session([exercise.id], {});
  page.move(wrong(exercise));
  assert.deepEqual(log.slice(0, 3), sound ? ['create', 'resume', 'play'] : []);
  assert.equal(log.filter((x) => x === 'create').length, sound);
}
console.log('Training screen checks passed');
