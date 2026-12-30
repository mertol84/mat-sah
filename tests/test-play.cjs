// Uses the app the way a child does: presses the buttons that are on the screen, taps squares and lets time pass.
const fs = require('node:fs'),
  vm = require('node:vm'),
  assert = require('node:assert/strict');
const { Chess } = require('../vendor/chess.js');
const SCRIPTS = Array.from(
  fs.readFileSync('index.html', 'utf8').matchAll(/<script src="([^"?]+)[^"]*"/g),
  ([, file]) => new vm.Script(fs.readFileSync(file, 'utf8'), { filename: file }),
);
const plain = (html) => html.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ');
const squares = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || 'q' });
const RO = { k: 'R', q: 'D', r: 'T', b: 'N', n: 'C', p: '' };
const roman = (san) => san.replace(/[KQRBN]/g, (c) => RO[c.toLowerCase()]);
const NOON = new Date(2026, 2, 5, 12).getTime();
const date = (back = 0) => {
  const t = new Date(2026, 2, 5 - back);
  return [t.getFullYear(), t.getMonth() + 1, t.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
};

function start({ saved = {}, hash = '', worker = true, clipboard = true, audio = 'running', motion = false } = {}) {
  const storage = Object.fromEntries(Object.entries(saved).map(([k, v]) => [k, JSON.stringify(v)])),
    robots = [],
    copied = [],
    slides = [],
    tones = [],
    addresses = [],
    page = {},
    timers = new Set();
  let elements = {},
    clock = NOON,
    resumed = 0,
    scrolled = 0;
  const makeElement = (id, tag = '') => {
    let html = '';
    const own = { buttons: {} };
    return Object.assign(own, {
      id,
      className: '',
      hidden: / hidden/.test(tag),
      attributes: {},
      classes: new Set(),
      on: {},
      style: { setProperty: (k, v) => (own.style[k] = v) },
      classList: {
        add: (c) => own.classes.add(c),
        toggle: (c, yes) => own.classes[yes ? 'add' : 'delete'](c),
      },
      setAttribute: (k, v) => (own.attributes[k] = v),
      addEventListener: (name, f) => (own.on[name] = f),
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 360, height: 360 }),
      setPointerCapture() {},
      focus() {},
      insertAdjacentHTML() {
        this.nextElementSibling = { nextElementSibling: {} };
      },
      // A piece of the board. A dragged piece gets its new place in the drawing.
      querySelector: (s) => ({
        animate: () => slides.push(s),
        setAttribute(k, v) {
          const place = new RegExp(`(data-p="${s.slice(8, -1)}"[^>]* ${k}=")[^"]*`);
          html = html.replace(place, (_, start) => start + v);
        },
      }),
    }) && Object.defineProperties(own, {
      innerHTML: {
        get: () => html,
        set(text) {
          assert.doesNotMatch(text, /undefined|NaN/);
          html = text;
          own.buttons = {};
          if (id === '#m') elements = Object.fromEntries(Object.entries(elements).filter(([k]) => ROOTS.has(k)));
        },
      },
      textContent: { get: () => plain(html), set: (text) => (own.innerHTML = text) },
    });
  };
  const ROOTS = new Set(['#m', '#nav', '#app', 'html']);
  // An element exists only while the current screen contains it.
  const find = (id) => {
    if (elements[id]) return elements[id];
    if (id === '#m h1, #m h2') {
      const text = elements['#m'].innerHTML.match(/<(h[12])\b[^>]*>([^]*?)<\/\1>/)?.[2];
      return text === undefined ? null : Object.assign(makeElement(id), { innerHTML: text });
    }
    if (id.startsWith('[data-a=')) return button(id.slice(9, -2));
    const tag = elements['#m']?.innerHTML.match(new RegExp(`<[^>]* id="${id.slice(1)}"[^>]*>`))?.[0];
    return ROOTS.has(id) || tag ? (elements[id] = makeElement(id, tag)) : null;
  };
  const location = { hash };
  const context = vm.createContext({
    document: {
      querySelector: find,
      documentElement: find('html'),
      addEventListener: (name, f) => (page[name] = f),
      currentScript: { src: 'https://example.test/src/app.js?v=1' },
    },
    addEventListener(name, f) {
      const before = page[name];
      page[name] = (e) => (before?.(e), f(e));
    },
    history: {
      replaceState(state, title, address) {
        addresses.push(address);
        location.hash = address;
      },
    },
    location,
    localStorage: {
      getItem: (k) => storage[k] ?? null,
      setItem: (k, v) => (storage[k] = v),
      removeItem: (k) => delete storage[k],
    },
    navigator: {
      clipboard: {
        async writeText(text) {
          if (!clipboard) throw Error('not allowed');
          copied.push(text);
        },
      },
    },
    queueMicrotask,
    scrollTo: (x, y) => (scrolled = [x, y]),
    matchMedia: () => ({ matches: !motion }),
    now: () => clock,
    setTimeout(f, ms) {
      const timer = { f, at: clock + ms };
      timers.add(timer);
      return timer;
    },
    clearTimeout: (timer) => timers.delete(timer),
    ...(worker && {
      Worker: class {
        constructor(url) {
          Object.assign(this, { url, sent: [], stopped: false });
          robots.push(this);
          if (worker === 'broken') throw Error('not allowed');
        }
        postMessage(q) {
          this.sent.push(q);
        }
        terminate() {
          this.stopped = true;
        }
      },
    }),
    AudioContext: class {
      constructor() {
        this.currentTime = 7;
        this.state = audio;
      }
      resume() {
        resumed++;
      }
      createOscillator() {
        const tone = { frequency: {} };
        tone.connect = (gain) => ((tone.gain = gain), gain);
        tone.start = (at) => tones.push({ tone, at });
        tone.stop = (at) => (tones.at(-1).until = at);
        return tone;
      }
      createGain() {
        const levels = [];
        return {
          levels,
          gain: {
            setValueAtTime: (v, at) => levels.push([v, at]),
            exponentialRampToValueAtTime: (v, at) => levels.push([v, at]),
          },
          connect: (end) => end,
        };
      }
    },
  });
  vm.runInContext(
    `Math.random = () => 0;
    Date = class extends Date {
      constructor(...a) { a.length ? super(...a) : super(now()); }
      static now() { return now(); }
    };`,
    context,
  );
  for (const script of SCRIPTS) script.runInContext(context);

  const all = () => Object.values(elements).filter((e) => e.id !== 'html');
  const button = (name) => {
    for (const e of all())
      for (const [, tag, label] of e.innerHTML.matchAll(/<button\b([^>]*)>([^]*?)<\/button>/g)) {
        const [, kind, action] = tag.match(/data-(a|go)="([^"]*)"/);
        if (action !== name && 'go ' + action !== name) continue;
        const id = tag.match(/ id="([^"]*)"/)?.[1],
          state = id ? find('#' + id) : {};
        return (e.buttons[name] ??= {
          dataset: { [kind]: action },
          get disabled() {
            return state.disabled ?? / disabled/.test(tag);
          },
          get hidden() {
            return state.hidden ?? false;
          },
          on: /aria-pressed="true"/.test(tag),
          setAttribute(k, v) {
            if (k === 'aria-pressed') this.on = String(v) === 'true';
          },
          here: /aria-current/.test(tag),
          get textContent() {
            return this.text ?? (state.textContent || plain(label));
          },
          set textContent(text) {
            this.text = text;
          },
          html: label,
        });
      }
    return null;
  };
  const board = () => find('#bd');
  const pieces = () =>
    [...board().innerHTML.matchAll(/data-p="(..)" href="#(..)" x="([^"]+)"/g)].map(([, q, type, x]) => ({
      q,
      type,
      x: +x,
    }));
  const flipped = () => pieces()[0].x !== 45 * 'abcdefgh'.indexOf(pieces()[0].q[0]);
  const lit = (opacity) =>
    [...board().innerHTML.matchAll(/<rect x="(\d+)" y="(\d+)"[^>]*fill="#\w+" opacity="([\d.]+)"/g)]
      .filter((m) => m[3] === opacity)
      .map(([, x, y]) => {
        const [a, b] = flipped() ? [7 - x / 45, 7 - y / 45] : [x / 45, y / 45];
        return 'abcdefgh'[a] + (8 - b);
      })
      .sort()
      .join(' ');
  const app = {
    data: vm.runInContext('({ WEEKS, TACTICS, PRACTICE, OPENINGS, PAWNS, ENDINGS })', context),
    context,
    page,
    addresses,
    location,
    copied,
    slides,
    robots,
    storage,
    find,
    button,
    flipped,
    pieces,
    resumed: () => resumed,
    scrolled: () => scrolled,
    // "20 de puncte" and "10 puncte" are both good Romanian; test-endings.cjs has that rule.
    screen: () => plain(find('#m').innerHTML).replace(/de (?=puncte)/g, ''),
    html: () => find('#m').innerHTML,
    message: () => find('#msg').textContent,
    mood: () => find('#msg').className.replace(/^msg ?/, ''),
    stored: (k) => JSON.parse(storage[k] ?? 'null'),
    press(name) {
      const b = button(name);
      assert(b && !b.hidden, `the screen has a button ${name}`);
      page.click({ target: { closest: () => b } });
    },
    tap(q) {
      const [x, y] = ['abcdefgh'.indexOf(q[0]), 8 - q[1]].map((v) => 45 * (flipped() ? 7 - v : v) + 20);
      const event = { button: 0, clientX: x, clientY: y };
      board().on.pointerdown(event);
      board().on.pointerup(event);
    },
    move(u) {
      app.tap(u.slice(0, 2));
      app.tap(u.slice(2, 4));
    },
    drag(u, during = () => {}) {
      const event = (q) => ({ clientX: 45 * 'abcdefgh'.indexOf(q[0]) + 20, clientY: 45 * (8 - q[1]) + 20 });
      board().on.pointerdown({ button: 0, ...event(u.slice(0, 2)) });
      board().on.pointermove(event(u.slice(2, 4)));
      during();
      board().on.pointerup(event(u.slice(2, 4)));
    },
    pass(ms) {
      const end = clock + ms;
      for (;;) {
        const [next] = [...timers].filter((t) => t.at <= end).sort((a, b) => a.at - b.at);
        if (!next) break;
        timers.delete(next);
        clock = Math.max(clock, next.at);
        next.f();
      }
      clock = end;
    },
    // The position on the board, as piece letters and squares.
    position: () => pieces().map((p) => p.type + p.q).sort().join(' '),
    last: () => lit('0.6'),
    marked: () => lit('0.95'),
    // The sounds since the last call.
    heard() {
      const heard = tones.splice(0).map(({ tone, at, until }) => ({
        pitch: tone.frequency.value,
        type: tone.type,
        at,
        until,
        levels: tone.gain.levels,
      }));
      for (const t of heard) {
        assert(t.at >= 7 && t.until > t.at && t.until < 8, 'a sound starts now and stops soon');
        assert(t.levels[0][0] > 0.05 && t.levels[0][0] < 0.5 && t.levels[1][0] < 0.01, 'a sound fades out');
        assert.equal(t.levels[1][1], t.until, 'a sound is quiet when it stops');
      }
      return heard.map((t) => t.pitch).join(' ');
    },
    question: () => robots.at(-1)?.sent.at(-1),
    answer(u, id = app.question().id) {
      robots.at(-1).onmessage({ data: { id, ...squares(u) } });
    },
  };
  return app;
}
const board = (G) =>
  G.SQUARES.filter((q) => G.get(q))
    .map((q) => G.get(q).color + G.get(q).type + q)
    .sort()
    .join(' ');
const at = (f) => board(new Chess(f.includes(' ') ? f : f + ' w - - 0 1'));
const settle = () => new Promise(setImmediate);
const THINKS = 'Robotul se gândește...',
  YOURS = 'E rândul tău. Ce vrea robotul?';
const SOUND = (() => {
  // Three moves tell the sounds apart: a quiet move, a capture, and the end of a lesson.
  const s = start({ hash: '#joaca' });
  s.move('e2e4');
  const quiet = s.heard();
  s.pass(200);
  s.answer('d7d5');
  s.heard();
  s.move('e4d5');
  const capture = s.heard();
  s.press('go parinte');
  s.press('snd');
  assert.equal(s.heard(), '', 'no sound after it is switched off');
  s.press('snd');
  const well = s.heard();
  assert(quiet && capture && well && new Set([quiet, capture, well]).size === 3);
  return { quiet, capture, well };
})();
const { WEEKS, TACTICS, PRACTICE, OPENINGS, PAWNS, ENDINGS } = start().data;
const WEEKLY = WEEKS.flatMap((w) => w.d.flatMap((d) => d.p));
const EVERY = [...WEEKLY, ...PRACTICE.bank];
const byId = (id) => EVERY.find((p) => p.id === id);

/* ---------- The game against the robot ---------- */

const game = (pgn, me = 'w', extra = {}) =>
  start({ hash: '#joaca', saved: { sahJoc: { pgn, me, lv: 0, ...extra } } });
const from = (fen, me = 'w') => game(`[SetUp "1"]\n[FEN "${fen}"]\n\n*`, me);
{
  const s = start({ hash: '#joaca' });
  assert.equal(s.message(), YOURS);
  assert.equal(s.find('#mv').textContent, 'Mutările apar aici.');
  assert.deepEqual([0, 1, 2].map((i) => s.button('lv:' + i).on), [true, false, false]);
  assert(s.button('retry').hidden);
  assert(!s.button('tip').disabled);
  assert.equal(s.position(), board(new Chess()));
  assert.equal(s.robots.length, 0);

  s.move('e2e5');
  assert.equal(s.position(), board(new Chess()), 'an illegal move does nothing');
  assert.equal(s.marked(), '', 'the piece is no longer chosen');
  s.move('e2e4');
  assert.equal(s.message(), THINKS);
  assert.equal(s.last(), 'e2 e4');
  assert(s.button('tip').disabled);
  s.move('d2d4');
  s.pass(1000);
  assert.equal(s.robots.length, 1);
  assert.equal(s.robots[0].url, 'https://example.test/src/ai.js?v=1');
  assert.equal(s.robots[0].sent.length, 1);
  const G = new Chess();
  G.move('e4');
  assert.equal(s.question().fen, G.fen());
  assert.equal(s.question().level, 0);
  assert(s.button('tip').disabled, 'no hint while the robot thinks');
  s.move('e7e5');
  assert.equal(s.position(), board(G), 'the child cannot move for the robot');
  s.heard();
  s.answer('e7e5');
  s.answer('e7e5');
  s.pass(1000);
  assert.equal(s.heard(), SOUND.quiet);
  G.move('e5');
  assert.equal(s.position(), board(G));
  assert.equal(s.last(), 'e5 e7');
  assert.equal(s.message(), YOURS);
  s.move('g1f3');
  s.pass(1000);
  s.answer('d7d5', s.robots[0].sent[0].id);
  assert.equal(s.message(), THINKS, 'an old answer is ignored');
  s.answer('b8c6');
  assert.equal(s.find('#mv').textContent, '1. e4 e5 2. Cf3 Cc6');
  assert(s.find('#mv').scrollTop > 5000, 'a long list shows its last moves');
  assert.equal(s.robots.length, 1, 'one robot plays the whole game');
  s.move('f3e5');
  s.pass(1000);
  s.heard();
  s.answer('c6e5');
  assert.equal(s.heard(), SOUND.capture);

  s.press('lv:2');
  assert.deepEqual([0, 1, 2].map((i) => s.button('lv:' + i).on), [false, false, true]);
  assert.equal(s.stored('sahJoc').lv, 2);
  s.move('d2d4');
  s.pass(1000);
  assert.equal(s.question().level, 2);
  s.press('go acasa');
  assert(s.robots[0].stopped, 'the robot stops when the child leaves');
  assert.match(s.html(), /Ai una începută/);
  s.press('go joaca');
  s.pass(1000);
  assert.equal(s.robots.length, 2, 'a new robot goes on with the game');
  assert.equal(s.question().level, 2);
  s.answer('e5c6');
  assert.equal(s.stored('sahJoc').over, false);

  // A new game.
  s.press('new:b');
  assert(s.flipped());
  assert.equal(s.position(), board(new Chess()));
  assert.equal(s.last(), '');
  assert.equal(s.message(), THINKS);
  assert.equal(s.stored('sahJoc').me, 'b');
  s.answer('d2d4');
  s.move('d7d5');
  s.pass(1000);
  s.press('new:w');
  assert(!s.flipped());
  assert.equal(s.message(), YOURS);
  s.press('undo');
  assert.equal(s.message(), YOURS, 'nothing to take back');
}
// Taking a move back.
{
  const s = game('1. e4 e5 2. Nf3 Nc6');
  assert.equal(s.last(), 'b8 c6', 'the last move is still marked');
  s.press('undo');
  assert.equal(s.position(), board(new Chess('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2')));
  assert.equal(s.last(), '');
  assert.equal(s.message(), YOURS);
  assert.match(s.stored('sahJoc').pgn, /1\. e4 e5$/);
  s.press('undo');
  assert.equal(s.position(), board(new Chess()));
  assert.equal(s.robots.length, 0);

  // When the child has Black, taking back the first move gives the robot its turn again.
  const black = game('1. e4', 'b');
  black.press('undo');
  assert.equal(black.position(), board(new Chess()));
  assert.equal(black.message(), THINKS);
  assert.equal(black.question().fen, new Chess().fen());

  // Before the robot has started to think, taking back cancels its turn.
  s.move('e2e4');
  s.press('undo');
  s.pass(1000);
  assert.equal(s.robots.length, 0);
}
// The robot knows the openings of the lessons, but not the traps.
{
  const book = (moves) =>
    [
      ...new Set(
        OPENINGS.filter((o) => o.g !== 2 && o.m.startsWith(moves + ' ')).map((o) => {
          const G = new Chess();
          moves.split(' ').forEach((m) => G.move(m));
          const m = G.move(o.m.split(' ')[moves.split(' ').length]);
          return m.from + m.to;
        }),
      ),
    ].sort();
  const italian = OPENINGS.find((o) => o.id === 'italiana').m.split(' ');
  const s = start({ hash: '#joaca' }),
    G = new Chess();
  italian.forEach((san, i) => {
    const m = G.move(san);
    if (i % 2) return s.answer(m.from + m.to);
    s.move(m.from + m.to);
    s.pass(1000);
    assert.deepEqual([...s.question().book].sort(), book(italian.slice(0, i + 1).join(' ')), san);
  });
  assert.equal(book(italian.join(' ')).length, 0);
  s.press('new:w');
  s.move('a2a3');
  s.pass(1000);
  assert.equal(s.question().book.length, 0);
}
// A hint has two steps: first the piece, then the move and its reason.
{
  const captions = (id) => OPENINGS.find((o) => o.id === id).t;
  for (const [name, s, u, piece, san, reason] of [
    ['opening', start({ hash: '#joaca' }), 'e2e4', 'pionul de pe e2', 'e4', captions('italiana')[0]],
    ['opening, move 2', game('1. e4 e5'), 'g1f3', 'calul de pe g1', 'Cf3', captions('italiana')[1]],
    ['opening for Black', game('1. e4', 'b'), 'c7c5', 'pionul de pe c7', 'c5', captions('siciliana')[0]],
    ['an opening of the other side', game('1. e4', 'b'), 'e7e5', 'pionul de pe e7', 'e5', /centrul/],
    ['mate', from('7k/8/6K1/8/8/8/8/R7 w - - 0 1'), 'a1a8', 'turnul de pe a1', 'Ta8#', /^Șah mat!/],
    ['castles', from('4k3/8/8/8/8/8/8/4K2R w K - 0 1'), 'e1g1', 'regele de pe e1', 'O-O', /rocada/],
    ['castles long', from('4k3/8/8/8/8/8/8/R3K3 w Q - 0 1'), 'e1c1', 'regele de pe e1', 'O-O-O', /rocada/],
    ['promotes', from('8/P6k/8/8/8/8/8/K7 w - - 0 1'), 'a7a8r', 'pionul de pe a7', 'a8=T', /turnul/],
    ['en passant', from('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1'), 'e5d6', 'pionul de pe e5', 'exd6', /trecere/],
    ['takes', from('4k3/8/8/3p4/8/8/3Q4/4K3 w - - 0 1'), 'd2d5', 'dama de pe d2', 'Dxd5', /Iei pionul\.$/],
    ['takes with check', from('4k3/3n4/8/8/8/8/3Q4/4K3 w - - 0 1'), 'd2d7', 'dama', 'Dxd7+', /calul și dai șah\.$/],
    ['leaves a check', from('4k3/8/8/8/8/8/4r3/K3R3 b - - 0 1', 'b'), 'e2e1', 'turnul', 'Txe1+', /turnul și dai șah/],
    ['is in check', from('4r1k1/8/8/8/8/8/8/4K3 w - - 0 1'), 'e1d2', 'regele de pe e1', 'Rd2', /aperi regele/],
    ['gives check', from('4k3/8/8/8/8/8/8/K2Q4 w - - 0 1'), 'd1h5', 'dama de pe d1', 'Dh5+', /Dai șah/],
    ['centre', from('4k3/8/8/8/8/8/3P4/K7 w - - 0 1'), 'd2d4', 'pionul de pe d2', 'd4', /centrul/],
    ['develops', from('7k/8/8/8/8/8/P7/K5N1 w - - 0 1'), 'g1f3', 'calul de pe g1', 'Cf3', /Scoate o piesă/],
    ['develops a bishop', from('2b4k/p7/8/8/8/8/8/K7 b - - 0 1', 'b'), 'c8e6', 'nebunul de pe c8', 'Ne6', /Scoate o piesă/],
    ['already in play', from('7k/8/8/8/8/5N2/P7/K7 w - - 0 1'), 'f3h4', 'calul de pe f3', 'Ch4', /de pe h4/],
    ['a rook', from('7k/8/8/8/8/8/8/KR6 w - - 0 1'), 'b1b3', 'turnul de pe b1', 'Tb3', /de pe b3/],
  ]) {
    const before = s.position();
    s.press('tip');
    assert.equal(s.message(), THINKS, name);
    s.press('tip');
    assert.equal(s.message(), THINKS, 'a second tap while thinking changes nothing');
    assert.equal(s.question().level, 2, 'hints are always strong');
    s.answer(u);
    assert(s.message().startsWith('Vezi ' + piece), `${name}: ${s.message()}`);
    assert.equal(s.marked(), u.slice(0, 2), name);
    assert.equal(s.button('tip').textContent, 'Arată mutarea');
    s.press('tip');
    const [shown, why] = s.message().split(' · ');
    assert.equal(shown, san, name);
    if (typeof reason === 'string') assert.equal(why, reason, name);
    else assert.match(why, reason, name);
    assert.equal(s.last(), [u.slice(0, 2), u.slice(2, 4)].sort().join(' '), name);
    assert.equal(s.position(), before, 'a hint moves nothing');
    assert.equal(s.robots[0].sent.length, 1);
  }
  const s = start({ hash: '#joaca' });
  s.press('tip');
  s.answer('e2e4');
  s.move('d2d4');
  assert.equal(s.message(), THINKS, 'the hint goes away after a move');
  assert.equal(s.button('tip').textContent, 'Sfat');
  s.pass(1000);
  s.answer('d7d5');
  assert.equal(s.message(), YOURS);
  s.press('tip');
  s.answer('c2c4');
  s.press('undo');
  assert.equal(s.button('tip').textContent, 'Sfat');
  assert.equal(s.message(), YOURS);
  s.press('tip');
  s.answer('c2c4');
  s.press('new:w');
  assert.equal(s.button('tip').textContent, 'Sfat');
  assert.equal(s.message(), YOURS);
}
// The robot finds no move: the child can ask again.
{
  const s = start({ hash: '#joaca', worker: false });
  const find = (u) => {
    s.context.reply = u && squares(u);
    vm.runInContext(
      // In the page the search must stop often, or the screen freezes.
      'ChessEngine.search = function* ({ id }, short) { yield; return short && reply && { ...reply, id }; }',
      s.context,
    );
  };
  find('e7e2');
  s.move('e2e4');
  s.pass(1000);
  assert.match(s.message(), /Mai încercăm\?$/);
  assert(!s.button('retry').hidden);
  find('e7e5');
  s.press('retry');
  assert.equal(s.message(), THINKS);
  assert(s.button('retry').hidden);
  s.pass(1000);
  assert.equal(s.message(), YOURS);
  assert(s.button('retry').hidden);
  assert.equal(s.find('#mv').textContent, '1. e4 e5');

  find(null);
  s.press('tip');
  s.pass(1000);
  assert.match(s.message(), /Mai încercăm\?$/);
  find('g1f3');
  s.press('retry');
  s.pass(1000);
  assert(s.message().startsWith('Vezi calul de pe g1'));

  // A search that breaks is like a search without an answer.
  vm.runInContext('ChessEngine.search = function* () { yield; throw Error(); }', s.context);
  s.press('new:w');
  s.press('tip');
  s.pass(1000);
  assert.match(s.message(), /Mai încercăm\?$/);

  for (const way of ['move', 'undo', 'new:w', 'tip']) {
    find(null);
    s.press('new:w');
    s.press('tip');
    s.pass(1000);
    assert(!s.button('retry').hidden);
    if (way === 'move') s.move('e2e4');
    else s.press(way);
    assert(s.button('retry').hidden, way + ' clears the error');
  }
}
// A browser that does not allow a worker is asked once. The page plays on without it.
{
  const s = start({ hash: '#joaca', worker: 'broken' });
  vm.runInContext(
    `const plan = ['e7e5', 'd7d5'];
    ChessEngine.search = function* ({ id }) { yield; const u = plan.shift(); return { id, from: u.slice(0, 2), to: u.slice(2) }; }`,
    s.context,
  );
  s.move('e2e4');
  s.pass(1000);
  s.move('d2d4');
  s.pass(1000);
  assert.equal(s.find('#mv').textContent, '1. e4 e5 2. d4 d5');
  assert.equal(s.robots.length, 1);
}
// A robot that answers with an impossible move is replaced at once.
{
  const s = start({ hash: '#joaca' });
  vm.runInContext(
    'ChessEngine.search = function* (q) { yield; return { id: q.id, from: "e7", to: "e6" }; }',
    s.context,
  );
  s.move('e2e4');
  s.pass(1000);
  s.answer('e7e2');
  s.pass(100);
  assert(s.robots[0].stopped);
  assert.equal(s.find('#mv').textContent, '1. e4 e6');
  s.press('undo');
  s.move('d2d4');
  s.pass(1000);
  s.robots[1].onmessage({ data: null });
  s.pass(100);
  assert.equal(s.find('#mv').textContent, '1. d4 e6');
}
// A piece dropped while the robot looks for a hint goes back.
{
  const s = start({ hash: '#joaca' });
  s.drag('e2e4', () => s.press('tip'));
  assert.equal(s.position(), board(new Chess()));
  assert.equal(s.marked(), '');
  assert.equal(s.message(), THINKS);
}
// A tapped move and an answer slide. A dragged piece is already there.
{
  const s = start({ hash: '#joaca', motion: true });
  s.move('e2e4');
  s.pass(1000);
  assert.deepEqual(s.slides.splice(0), ['[data-p=e4]']);
  s.answer('e7e5');
  assert.deepEqual(s.slides.splice(0), ['[data-p=e5]']);
  s.drag('g1f3');
  assert(s.position().includes('wnf3'));
  assert.deepEqual(s.slides, []);
  s.press('go acasa');
  s.press('start');
  const p = WEEKS[0].d[0].p[0];
  s.drag(p.m);
  assert.equal(s.mood(), 'good');
  assert.deepEqual(s.slides, []);
  s.press('redo');
  s.move(p.m);
  assert.deepEqual(s.slides, [`[data-p=${p.m.slice(2, 4)}]`]);
}
// The game goes on in another tab: this one shows it and forgets its own hint and its own question.
{
  const s = start({ hash: '#joaca' });
  const other = (pgn) => {
    s.storage.sahJoc = JSON.stringify({ pgn, me: 'w', lv: 0, over: false, tab: 2 });
    s.page.storage({ key: 'sahJoc' });
    const G = new Chess();
    G.load_pgn(pgn);
    assert.equal(s.position(), board(G));
    assert.equal(s.message(), YOURS);
  };
  s.press('tip');
  s.pass(1000);
  s.answer('g1f3');
  assert.match(s.message(), /^Vezi calul/);
  other('1. e4 e5');
  s.move('d2d4');
  s.pass(1000);
  assert.equal(s.message(), THINKS);
  other('1. d4 d5');
  const { id } = s.robots[0].sent.at(-1);
  s.robots[0].onmessage?.({ data: { id, ...squares('e5d4') } });
  s.pass(5000);
  assert.equal(s.find('#mv').textContent, '1. d4 d5');
}
// The robot in the page takes over after three seconds, not earlier.
{
  const s = start({ hash: '#joaca' });
  vm.runInContext(
    `const from = ['e7', 'd7'], to = ['e6', 'd5'];
    ChessEngine.search = function* (q) { yield; yield; return { id: q.id, from: from.shift(), to: to.shift() }; }`,
    s.context,
  );
  s.move('e2e4');
  s.pass(2900);
  assert(!s.robots[0].stopped);
  assert.equal(s.message(), THINKS);
  s.pass(1000);
  assert.equal(s.find('#mv').textContent, '1. e4 e6');
  s.answer('e7e5');
  assert.equal(s.find('#mv').textContent, '1. e4 e6', 'a late answer changes nothing');
  s.move('d2d4');
  s.pass(5000);
  assert.equal(s.find('#mv').textContent, '1. e4 e6 2. d4 d5', 'the game goes on');
}
// Promotion: the child chooses the piece.
for (const [fen, me, u, before] of [
  ['8/P6k/8/8/8/8/8/K7 w - - 0 1', 'w', 'a7a8', 'a7'],
  ['7k/8/8/8/8/8/p6K/8 b - - 0 1', 'b', 'a2a1', 'a2'],
]) {
  for (const [piece, name] of [
    ['q', 'Damă'],
    ['r', 'Turn'],
    ['b', 'Nebun'],
    ['n', 'Cal'],
  ]) {
    const s = from(fen, me);
    s.move(u);
    assert.match(s.message(), /pionul\?$/);
    assert.equal(s.button('promote:' + piece).textContent, name);
    assert(s.button('tip').disabled);
    s.tap(me === 'w' ? 'a1' : 'h8');
    assert.equal(s.marked(), before, 'the board waits for the choice');
    s.press('promote:' + piece);
    assert(s.position().includes(me + piece + u.slice(2)), name);
    assert.equal(s.button('promote:q'), null);
    assert.equal(s.last(), [u.slice(0, 2), u.slice(2)].sort().join(' '));
  }
  const s = from(fen, me);
  for (const way of ['promote:cancel', 'undo', 'new:' + me]) {
    s.move(u);
    s.press(way);
    assert.equal(s.button('promote:q'), null, way);
    if (way.startsWith('new')) break;
    assert(s.position().includes(me + 'p' + before), way);
    assert.equal(s.message(), YOURS);
  }
}
{
  const s = from('8/P6k/8/8/8/8/8/K7 w - - 0 1');
  s.move('a1b1');
  s.pass(1000);
  s.answer('h7g7');
  s.press('undo');
  s.move('a7a8');
  s.press('promote:cancel');
  assert.equal(s.last(), '', 'no move is marked after it was taken back');
  s.move('a7b8');
  assert.equal(s.button('promote:q'), null, 'no choice for an illegal move');
}
// "Renunță" puts the pawn back on its square, after a drag and after two taps.
for (const way of ['drag', 'move']) {
  const s = from('8/P6k/8/8/8/8/8/K7 w - - 0 1'),
    drawing = s.find('#bd').innerHTML;
  s[way]('a7a8');
  assert.notEqual(s.find('#bd').innerHTML, drawing);
  s.press('promote:cancel');
  assert.equal(s.find('#bd').innerHTML, drawing, way + ': the board is as before the move');
}
// The end of the game.
for (const [fen, u, text, mood, sound] of [
  ['7k/8/6K1/8/8/8/8/R7 w - - 0 1', 'a1a8', /Ai câștigat!$/, 'good', true],
  ['7k/8/4K3/8/8/8/8/6Q1 w - - 0 1', 'g1g6', /^Pat\. E remiză\.$/, '', false],
  ['7k/8/8/8/8/8/1r6/K7 w - - 0 1', 'a1b2', /^Prea puține piese.* E remiză\.$/, '', false],
]) {
  const s = from(fen);
  s.heard();
  s.move(u);
  assert.match(s.message(), text);
  assert.equal(s.mood(), mood);
  assert.equal(s.heard().endsWith(SOUND.well), sound);
  assert(s.button('tip').disabled);
  s.pass(5000);
  assert.equal(s.robots.length, 0, 'the robot does not think after the end');
  assert.equal(s.stored('sahJoc').over, true);
  assert.equal(s.stored('sahLog')[date()], 1);
  s.press('go acasa');
  assert.match(s.html(), /Cu robotul/);
}
{
  const s = start({ hash: '#joaca' });
  s.move('f2f3');
  s.pass(1000);
  s.answer('e7e5');
  s.move('g2g4');
  s.pass(1000);
  assert.equal(s.stored('sahLog'), null);
  s.answer('d8h4');
  assert.equal(s.stored('sahLog')[date()], 1, 'a finished game counts for the day');
  assert.match(s.message(), /Robotul a câștigat/);
  assert.equal(s.mood(), 'bad');
  s.press('new:w');
  assert.equal(s.mood(), '');
}
{
  const s = from('4r1k1/8/8/8/8/8/8/4K3 w - - 0 1');
  assert.match(s.message(), /Ești în șah/);
}

/* ---------- Exercises ---------- */

const practice = (list, saved, extra) => {
  // The first exercise set of a lesson is used, with other exercises in it.
  const s = start({ hash: '#lectii', saved, ...extra });
  const L = s.data.TACTICS[0];
  L.ex.splice(0, 5, ...list);
  s.press('les:' + L.id);
  s.press('start:0');
  return s;
};
const solve = (s, p) =>
  p.l.forEach((u, i) => {
    if (i % 2 || (i && p.k === 'e')) return;
    s.move(u);
    s.pass(1000);
  });
const TASKS = { m1: /mat în 1/, m2: /mat în 2/, m3: /mat în 3/, t: /câștigă (o piesă|dama)/i, e: /^Final/ };
{
  const s = start();
  const day = WEEKS[0].d[0].p;
  assert.match(s.screen(), /Săptămâna 1, ziua 1/);
  s.press('start');
  assert(s.find('#app').classes.has('focus'));
  day.forEach((p, i) => {
    assert.equal(s.find('#pn').textContent, `${i + 1} din ${day.length}`);
    assert.equal(parseFloat(s.find('#pg').style.width), (i / day.length) * 100);
    assert.match(s.find('#task').textContent, TASKS[p.k]);
    assert.equal(s.position(), at(p.f));
    assert.match(s.message(), i ? /Ce vezi\?$/ : /Întâi gândește!$/);
    assert.equal(s.find('#line').textContent, '');
    assert.match(s.find('#pips').textContent, /2 șanse/);
    assert.doesNotMatch(s.find('#pips').innerHTML, /class="no"/);
    const G = new Chess(p.f + ' w - - 0 1');
    // The position in words, to set it up on a real board.
    for (const [side, color] of [
      ['Alb', 'w'],
      ['Negru', 'b'],
    ]) {
      const men = G.SQUARES.filter((q) => G.get(q)?.color === color).map((q) => RO[G.get(q).type] + q);
      const listed = s.find('#pos').innerHTML.split('<br>').map(plain).find((t) => t.startsWith(side + ': '));
      assert.deepEqual(listed.slice(side.length + 2).split(', ').sort(), men.sort());
      assert.equal(listed[side.length + 2], 'R', 'the king comes first');
    }
    solve(s, p);
    assert.match(s.message(), /^Din prima! Șah mat\.$/);
    assert.equal(s.mood(), 'good');
    assert.equal(parseFloat(s.find('#pg').style.width), ((i + 1) / day.length) * 100);
    const line = s.find('#line').textContent;
    p.l.forEach((u) => assert(line.includes(roman(G.move(squares(u)).san)), line));
    assert(line.startsWith('Răspuns: 1. '), line);
    assert.equal(s.find('#pips').textContent, '');
    assert.equal(s.button('next').textContent, i < day.length - 1 ? 'Mai departe' : 'Gata');
    s.heard();
    s.press('next');
  });
  assert.equal(s.heard(), SOUND.well);
  assert.match(s.html(), /href="#wk"/);
  assert.match(s.screen(), /Toate din prima!7\/7din prima\+70puncte1minut/);
  assert.match(s.screen(), /Pe mâine!/);
  s.press('go acasa');
  assert(!s.find('#app').classes.has('focus'));
  assert.match(s.screen(), /Săptămâna 1, ziua 2/);
}
// Titles of the exercises. The contest day tells nothing before the answer.
WEEKS.forEach((w, i) =>
  w.d.forEach((d, j) => {
    const s = start();
    s.press(`day:${i}-${j}`);
    for (const p of d.p) {
      const contest = i === 1 && j === 4;
      if (contest) assert.match(s.find('#task').textContent, /^Concurs/);
      else assert.match(s.find('#task').textContent, TASKS[p.k], p.id);
      s.press('give');
      assert.match(s.find('#task').textContent, TASKS[p.k], p.id);
      s.press('next');
    }
    assert.match(s.screen(), /Refă greșelile/);
    assert.match(s.html(), /href="#wn"/);
  }),
);
// The end screen: the share solved at the first try, points and minutes.
for (const [bad, icon, minutes] of [
  [0, 'k', 0.2],
  [2, 'q', 1.6],
  [3, 'n', 5],
]) {
  const list = WEEKS[0].d[0].p.slice(0, 5).map((p) => p.id),
    s = practice(list);
  list.forEach((id, i) => {
    if (i < bad) s.press('hint');
    solve(s, byId(id));
    if (i === 4) s.pass(minutes * 60000 - 5000);
    s.press('next');
  });
  const shown = Math.max(1, Math.round(minutes));
  assert(s.html().includes(`<div class="end"><svg viewBox="0 0 45 45" aria-hidden="true"><use href="#w${icon}"/>`), bad);
  assert(s.screen().includes(`${5 - bad}/5din prima+${50 - 5 * bad}puncte${shown}${shown === 1 ? 'minut' : 'minute'}`), s.screen());
  assert.match(s.screen(), bad ? /Refă greșelile/ : /Pe mâine!/);
  assert.match(s.screen(), bad ? /Gata!/ : /Toate din prima!/);
  s.press('sets');
  assert.match(s.screen(), /Seria 1 · [^]*5 din 5/);
}
// Wrong moves. The message follows from what Black can do.
{
  const wrong = (kind, answered = true) => {
    for (const p of WEEKLY)
      if (p.k === kind)
        for (const { from, to } of new Chess(p.f + ' w - - 0 1').moves({ verbose: true }))
          if (from + to !== p.m && !!p.x[from + to] === answered) return { p, u: from + to, reply: p.x[from + to] };
  };
  for (const [{ p, u, reply }, text] of [
    [wrong('m1'), /^\S+ nu e mat\. Negrul joacă \S+\./],
    [wrong('m1', false), /^\S+ nu e mat\. Mai/],
    [wrong('m2'), /^\S+ nu dă mat în 2\. Negrul joacă \S+\./],
    [wrong('m3'), /^\S+ nu dă mat în 3\. Negrul joacă \S+\./],
    [wrong('t'), /^După \S+ negrul joacă \S+\. Nu câștigi o piesă la mutarea următoare\./],
    [wrong('e'), /^După \S+ \S+ e remiză\./],
  ]) {
    const s = practice([p.id]);
    const G = new Chess(p.f + ' w - - 0 1');
    s.heard();
    const m = G.move(squares(u));
    s.move(u);
    assert.equal(s.heard().startsWith(m.captured ? SOUND.capture : SOUND.quiet), true);
    if (reply) {
      assert.equal(s.message(), `${roman(m.san)}... negrul mută.`);
      assert.equal(s.position(), board(G));
      assert.equal(s.last(), [u.slice(0, 2), u.slice(2, 4)].sort().join(' '));
      s.press('hint');
      s.press('give');
      assert.equal(s.stored('sahPending')[p.id].hints, 0, 'no help while Black moves');
      s.pass(1000);
      const r = G.move(squares(reply));
      assert(s.message().includes(roman(r.san)), s.message());
      assert.equal(s.last(), [r.from, r.to].sort().join(' '));
      assert(s.heard().startsWith(r.captured ? SOUND.capture : SOUND.quiet));
    }
    assert(s.message().includes(roman(m.san)), s.message());
    assert.match(s.message(), text);
    assert.match(s.message(), /Mai ai o șansă\.$/);
    assert.equal(s.mood(), 'bad');
    assert.equal(s.position(), board(G));
    assert.match(s.find('#pips').innerHTML, /class="no"/);
    assert.match(s.find('#pips').textContent, /o șansă/);
    assert.equal(s.button('hint'), null);
    const stays = s.position();
    s.move(p.m);
    assert.equal(s.position(), stays, 'the board is locked until the child tries again');
    assert.deepEqual(s.stored('sahPending')[p.id], { errors: 1, hints: 0 });
    s.press('retry');
    assert.equal(s.position(), at(p.f));
    assert.equal(s.mood(), '');
    assert.doesNotMatch(s.message(), /Mai ai o șansă/);
    assert.equal(s.last(), '');

    s.heard();
    s.move(u);
    s.pass(1000);
    assert(s.heard().length > 3);
    assert.match(s.message(), /O faci iar peste 2 zile\.$/);
    assert.equal(s.mood(), 'bad');
    assert.equal(s.position(), at(p.f), 'the solution starts from the beginning');
    assert.equal(s.stored('sahT1')[p.id].s, 0);
    assert.equal(s.stored('sahT1')[p.id].errors, 2);
    assert.equal(s.stored('sahPending')[p.id], undefined);
    walkThrough(s, p);
    s.press('redo');
    assert.equal(s.position(), at(p.f));
    assert.match(s.find('#pips').textContent, /2 șanse/);
    solve(s, p);
    assert.match(s.message(), /^Bravo! /);
    assert.equal(s.stored('sahT1')[p.id].first, 0);
  }
  // A move that is not in the list of refutations: a stalemate is named.
  const s = start();
  s.press('start');
  const known = vm.runInContext('WEEKS[0].d[0].p[0]', s.context);
  Object.assign(known, { f: '7k/8/4K3/8/8/8/8/6Q1', x: {} });
  s.press('go acasa');
  s.press('start');
  s.move('g1g6');
  assert.match(s.message(), /^Dg6 e pat\. E remiză!/);
  s.press('retry');
  s.move('g1g5');
  assert.match(s.message(), /^Dg5 nu e mat\. Apasă/);
  // Black's pawn becomes the piece that the exercise names.
  Object.assign(known, { f: 'k7/8/8/8/8/8/K6p/8', x: { a2b2: 'h2h1n' } });
  s.press('redo');
  s.move('a2b2');
  s.pass(1000);
  assert.equal(s.position(), at('k7/8/8/8/8/8/1K6/7n'));
}
// ‹ and › show the solution one move at a time.
function walkThrough(s, p) {
  const G = new Chess(p.f + ' w - - 0 1');
  s.press('prev');
  assert.equal(s.position(), at(p.f), 'nothing before the first move');
  s.heard();
  p.l.forEach((u) => {
    s.press('fwd');
    G.move(squares(u));
    assert.equal(s.position(), board(G), u);
    assert.equal(s.last(), [u.slice(0, 2), u.slice(2, 4)].sort().join(' '));
    assert.equal(s.heard(), SOUND.quiet);
  });
  s.press('fwd');
  assert.equal(s.position(), board(G), 'nothing after the last move');
  assert.equal(s.heard(), '');
  p.l.forEach(() => {
    s.press('prev');
    G.undo();
    assert.equal(s.position(), board(G));
    assert.equal(s.heard(), '');
  });
  s.move(p.m);
  assert.equal(s.position(), at(p.f), 'the solution cannot be changed');
}
// The solution after "Arată-mi", with a pawn that becomes a queen. Only a step forward slides.
{
  const p = byId('b4p3'),
    s = practice([p.id], {}, { motion: true });
  s.press('give');
  s.press('fwd');
  assert.equal(s.slides.length, 1);
  s.press('prev');
  assert.equal(s.slides.length, 1);
  walkThrough(s, p);
}
// The hint for the second move names the square of the piece to win, with a check or not.
for (const id of ['b1p2', 'b4p1']) {
  const p = byId(id),
    s = practice([id]);
  s.move(p.l[0]);
  s.pass(1000);
  s.press('hint');
  assert(s.message().includes(`pe ${p.l[2].slice(2, 4)}?`), s.message());
}
// Each kind, solved: its message, its line, its sounds, and the move back.
for (const kind of ['m1', 'm2', 'm3', 't', 'e']) {
  const p = WEEKLY.find((p) => p.k === kind && (kind !== 't' || p.l.length === 3)),
    s = practice([p.id]);
  const G = new Chess(p.f + ' w - - 0 1');
  p.l.forEach((u, i) => {
    if (kind === 'e' && i) return;
    const m = G.move(squares(u));
    if (i % 2) {
      assert.match(s.message(), /^Bun! /);
      s.press('hint');
      s.move(p.l[i + 1]);
      s.pass(1000);
      assert(s.message().includes(roman(m.san)), s.message());
      assert(s.heard().endsWith(m.captured ? SOUND.capture : SOUND.quiet));
    } else s.move(u);
    assert.equal(s.position(), board(G), kind + ' ' + u);
    assert.equal(s.last(), [m.from, m.to].sort().join(' '));
  });
  assert.match(
    s.message(),
    kind === 'e' ? /^Din prima! Doar așa câștigi\.$/ : kind === 't' ? /o piesă\.$/ : /^Din prima! Șah mat\.$/,
  );
  assert(s.heard().endsWith(SOUND.well));
  const line = s.find('#line').textContent;
  assert(line.startsWith('Răspuns: 1. ' + p.s[0]), line);
  assert.equal(line.includes('('), !!p.th, line);
  if (p.l.length > 1) assert(line.includes(` ${p.s[1]} 2. ${p.s[2]}`), line);
  const saved = s.stored('sahT1')[p.id];
  assert.deepEqual([saved.s, saved.hints, saved.errors, saved.d], [2, 0, 0, date()]);
  assert.equal(s.stored('sahLog')[date()], 1);
  if (kind === 'e') {
    s.press('fwd');
    G.move(squares(p.l[1]));
  } else {
    s.press('prev');
    G.undo();
  }
  assert.equal(s.position(), board(G), 'the arrows go on from the last position');
}
// Another good answer counts too.
{
  const p = PRACTICE.bank.find((p) => p.k === 't' && p.alt),
    [u, branches] = Object.entries(p.alt)[0],
    s = practice([p.id]);
  s.move(u);
  s.pass(1000);
  s.move(branches[0][1][0]);
  assert.match(s.message(), /^Din prima! /);
  assert(s.find('#line').textContent.startsWith('Un răspuns: 1. '));
  assert.equal(s.find('#task').textContent, p.task);
}
// Help: the text first, then the piece to move.
{
  const p = byId('z1p1'),
    s = practice([p.id]);
  s.press('hint');
  assert.equal(s.message(), p.h);
  assert.equal(s.marked(), '');
  s.press('hint');
  assert(s.message().startsWith(p.h) && s.message().endsWith('Mută piesa marcată.'));
  assert.equal(s.marked(), p.m.slice(0, 2));
  s.press('hint');
  assert.equal(s.marked(), p.m.slice(0, 2));
  assert.deepEqual(s.stored('sahPending')[p.id], { errors: 0, hints: 3 });
  s.press('quit');
  assert.match(s.screen(), /Seria 1/);
  s.press('start:0');
  s.pass(70000);
  solve(s, p);
  assert.match(s.message(), /^Bravo! /, 'help from the last visit still counts');
  const saved = s.stored('sahT1')[p.id];
  assert.equal(saved.s, 1);
  assert.equal(saved.hints, 3);
  assert(saved.t >= 70 && saved.t < 75, String(saved.t));
  assert.equal(s.stored('sahPending')[p.id], undefined);
}
{
  const s = practice(['z1w1']);
  s.pass(800000);
  s.move('g6g8');
  assert.equal(s.stored('sahT1').z1w1.t, 800);
}
{
  const s = practice(['z1w1']);
  s.pass(3600000);
  s.move('g6g8');
  assert.equal(s.stored('sahT1').z1w1.t, 900, 'a forgotten exercise counts at most 15 minutes');
  s.press('go lectii');
}
{
  const s = start();
  s.press('start');
  s.move('g6g5');
  s.press('quit');
  s.pass(1000);
  assert.match(s.screen(), /Săptămâna 1, ziua 1/, 'closing returns home');
  s.press('start');
  s.tap('g6');
  s.tap('h8');
  assert.match(s.message(), /Mută iar\.$/);
}
// A set opens at the first exercise that is not done, then at the first one that failed.
{
  const list = WEEKS[0].d[0].p.slice(0, 5).map((p) => p.id);
  const results = (...s) => ({ sahT1: Object.fromEntries(s.map((s, i) => [list[i], { s, t: 5, d: date(1) }])) });
  for (const [scores, first] of [
    [[], 1],
    [[2, 0], 3],
    [[2, 2, 0, 1, 0], 3],
    [[2, 2, 1, 1, 2], 1],
  ])
    assert.equal(practice(list, results(...scores)).find('#pn').textContent, `${first} din 5`);
  // Solving again shows no new first-try results.
  const s = practice(list, results(2, 2, 2, 2, 2));
  for (const id of list) {
    solve(s, byId(id));
    assert.match(s.message(), /^Bravo! /);
    s.press('next');
  }
  assert.match(s.screen(), /0\/5din prima\+0puncte/);
}

/* ---------- Lessons ---------- */

{
  const L = TACTICS[0];
  const sahT1 = Object.fromEntries(
    [...L.ex.slice(0, 5).map((id) => [id, 2]), [L.ex[5], 1], [L.ex[6], 0]].map(([id, s]) => [id, { s, t: 5, d: date(1) }]),
  );
  const s = start({ hash: '#lectii', saved: { sahT1, sahLec: { [TACTICS[1].id]: date(1) } } });
  assert(s.button('les:' + L.id).textContent.includes('6 din 50 făcute+10'));
  assert.match(s.button('les:' + TACTICS[1].id).textContent, /✓/);
  s.press('les:' + L.id);
  for (let i = 0; i < 10; i++) {
    const row = s.button('start:' + i);
    const done = [5, 1][i] || 0;
    assert.equal(
      row.textContent,
      `Seria ${i + 1} · ${L.series[i >> 1]}Nr. ${5 * i + 1}–${5 * i + 5}${done} din 5`,
    );
    assert(row.html.includes(`#w${done === 5 ? 'k' : L.pc}"`));
  }
  assert.equal(s.button('start:10'), null);
  s.press('start:1');
  assert.equal(s.position(), at(byId(L.ex[7]).f), 'the first one not done');
  s.press('quit');
  s.press('demo');
  assert(s.find('#app').classes.has('focus'));
  assert.equal(s.message(), L.cap[0]);
  s.press('quit');
  assert.match(s.screen(), /^Lecții/);
}
const LISTS = [TACTICS, PAWNS, OPENINGS];
const open = (s, L) => {
  if (OPENINGS.includes(L)) {
    s.press('go deschideri');
    s.press('les:' + L.id);
  } else {
    s.press('go lectii');
    s.press((TACTICS.includes(L) ? 'les:' : 'pion:') + L.id);
    if (TACTICS.includes(L)) s.press('demo');
  }
};
for (const list of LISTS)
  for (const L of [list[0], list.find((L) => L.me === 'b'), list.at(-2), list.at(-1)].filter(Boolean)) {
    const s = start(),
      G = new Chess(L.f && L.f + ' w - - 0 1'),
      moves = L.l,
      black = L.me === 'b',
      captions = [...L.cap];
    open(s, L);
    s.heard();
    assert.equal(s.flipped(), black);
    let turn = 0;
    moves.forEach((u, i) => {
      assert.equal(parseFloat(s.find('#pg').style.width), (i / moves.length) * 100, `${L.id} ${i}`);
      if (i % 2 === +black) {
        assert.equal(s.message(), captions[turn], L.id);
        // The arrow button shows the piece. A wrong move goes back.
        s.press('mk');
        assert.equal(s.marked(), u.slice(0, 2));
        s.heard();
        const shown = s.message(),
          from = u.slice(0, 2),
          no = G.SQUARES.find(
            (q) => G.get(q)?.color !== G.turn() && !G.moves({ square: from, verbose: true }).some((m) => m.to === q),
          );
        s.move(from + no);
        assert.equal(s.position(), board(G), 'an impossible move changes nothing');
        assert.equal(s.message(), shown);
        assert.equal(s.marked(), '');
        const other = G.moves({ verbose: true }).find((m) => m.from + m.to !== u && !m.san.includes('#'));
        if (other) {
          const before = s.position();
          s.move(other.from + other.to);
          assert.equal(s.position(), before);
          assert(s.message().endsWith(captions[turn]) && s.message().startsWith('Nu încă.'));
          assert(!s.find('#bd').innerHTML.includes('r="7"'), 'the board drops the chosen piece');
          assert.equal(s.mood(), 'bad');
          assert(![SOUND.quiet, SOUND.capture, SOUND.well, ''].includes(s.heard()));
        }
        turn++;
        s.move(u);
      } else {
        assert.match(s.message(), i ? /^Bravo! / : /începe/);
        assert.match(s.message(), black ? /Albul/ : /Negrul/);
        s.press('mk');
        assert.equal(s.marked(), '', 'no mark while the other side moves');
        s.pass(1000);
      }
      const m = G.move(squares(u));
      assert.equal(s.position(), board(G), L.id + ' ' + m.san);
      assert.equal(s.last(), [m.from, m.to].sort().join(' '));
      assert(s.heard().startsWith(m.captured ? SOUND.capture : SOUND.quiet), L.id + ' ' + m.san);
    });
    assert(s.message().startsWith(L.end) || L.end.startsWith(s.message()), L.id);
    if (list !== TACTICS) {
      const played = G.history().map((san, i) => (i % 2 ? '' : i / 2 + 1 + '. ') + roman(san));
      const checks = (text) => text.replace(/[+#]/g, '');
      assert(checks(s.message()).endsWith(checks(` Toate mutările: ${played.join(' ')}`)), L.id);
    }
    assert.equal(s.mood(), 'good');
    assert.equal(parseFloat(s.find('#pg').style.width), 100);
    assert.equal(s.stored('sahLec')[L.id], date());
    assert.equal(s.stored('sahLog')[date()], 1);
    for (const { q } of s.pieces()) {
      s.tap(q);
      assert.equal(s.marked(), '', 'the lesson is over');
    }
    const next = list[list.indexOf(L) + 1];
    assert.equal(s.button('nx').textContent, next ? 'Mai departe' : 'Toate lecțiile');
    assert.equal(!!s.button('ex'), list === TACTICS);
    s.press('re');
    assert.equal(s.position(), at(L.f || new Chess().fen()));
    s.press('quit');
    assert.match(s.screen(), list === OPENINGS ? /^Deschideri/ : /^Lecții/);
    assert.match(s.button((list === PAWNS ? 'pion:' : 'les:') + L.id).textContent, /✓/);
    s.pass(5000);
  }
for (const list of LISTS)
  for (const L of [list[0], list.at(-1)]) {
    // The lesson after this one, or the list. A lesson learned long ago keeps its date.
    const s = start({ saved: { sahLec: { [L.id]: date(9) } } });
    open(s, L);
    if (L.me === 'b') s.pass(1000);
    L.l.forEach((u, i) => {
      if (i % 2 === +(L.me === 'b')) s.move(u);
      s.pass(1000);
    });
    assert.equal(s.stored('sahLec')?.[L.id] ?? date(9), date(9));
    if (list === TACTICS) {
      s.press('ex');
      assert.match(s.screen(), /Seria 10/);
      s.press('demo');
      L.l.forEach((u, i) => {
        if (i % 2 === 0) s.move(u);
        s.pass(1000);
      });
    }
    s.press('nx');
    const next = list[list.indexOf(L) + 1];
    if (next) assert(s.screen().includes(next.n + next.idea.slice(0, 10)), next.n);
    else assert.match(s.screen(), list === OPENINGS ? /^Deschideri/ : /^Lecții/);
  }
// Another mate on the last move is right as well, but only on the last move and only a mate.
{
  const s = start({ hash: '#lectii' }),
    L = s.data.TACTICS.find((L) => L.id === 'ultima');
  Object.assign(L, { f: '7k/8/6K1/8/8/8/8/R6Q', l: ['h1h7'], s: ['Dh7#'], cap: ['?'] });
  s.press('les:ultima');
  s.press('demo');
  s.move('a1b1');
  assert.match(s.message(), /^Nu încă/);
  s.move('a1a8');
  assert.equal(s.mood(), 'good');
}
// A dragged piece does not slide in a lesson.
{
  const s = start({ hash: '#lectii', motion: true }),
    L = TACTICS[0];
  s.press('les:' + L.id);
  s.press('demo');
  s.drag(L.l[0]);
  assert.deepEqual(s.slides, []);
  s.press('quit');
  s.press('les:' + L.id);
  s.press('demo');
  s.move(L.l[0]);
  assert.equal(s.slides.length, 1);
}
// The same against the lone king. His answer always slides.
{
  const s = start({ hash: '#lectii', motion: true });
  s.data.ENDINGS[0].f = '7k/8/8/8/8/8/8/KR6';
  s.press('mat:' + ENDINGS[0].id);
  s.drag('b1b2');
  assert.deepEqual(s.slides, []);
  s.pass(1000);
  assert.equal(s.slides.length, 1);
  s.move('b2b3');
  assert.equal(s.slides.length, 2);
}
// Mate against the lone king.
for (const [i, L] of ENDINGS.entries()) {
  const s = start({ hash: '#lectii' });
  s.press('mat:' + L.id);
  assert.equal(s.position(), at(L.f));
  assert.equal(s.find('#pn').textContent, '0 din 50');
  assert.equal(s.button('undo').textContent, 'Înapoi');
  const G = new Chess(L.f + ' w - - 0 1');
  const m = G.moves({ verbose: true }).find((m) => {
    G.move(m);
    const ok = !G.in_check() && G.moves().every((r) => !r.includes('x')) && !G.game_over();
    G.undo();
    return ok && m.piece !== 'k';
  });
  s.heard();
  s.move(m.from + m.to);
  G.move(m);
  assert.equal(s.heard(), SOUND.quiet);
  assert.equal(s.position(), board(G));
  assert.equal(s.last(), [m.from, m.to].sort().join(' '));
  assert.match(s.message(), /Regele negru mută/);
  s.press('undo');
  assert.equal(s.position(), board(G), 'no way back while the king moves');
  s.pass(1000);
  assert.equal(s.heard(), SOUND.quiet);
  assert.equal(s.message(), 'E rândul tău.');
  assert.equal(s.find('#pn').textContent, '1 din 50');
  assert.equal(parseFloat(s.find('#pg').style.width), 2);
  assert.equal(s.pieces().length, new Chess(L.f + ' w - - 0 1').SQUARES.filter((q) => G.get(q)).length);
  s.press('undo');
  assert.equal(s.position(), at(L.f));
  assert.equal(s.message(), 'E rândul tău.');
  s.press('re');
  assert.equal(s.position(), at(L.f));
  s.press('quit');
  assert.match(s.screen(), /^Lecții/);

  const mate = start({ hash: '#lectii' });
  mate.data.ENDINGS[i].f = '7k/8/6K1/8/8/8/8/R7';
  mate.press('mat:' + L.id);
  mate.heard();
  mate.move('a1a8');
  assert.match(mate.message(), /^Șah mat!/);
  assert.equal(mate.mood(), 'good');
  assert(mate.heard().endsWith(SOUND.well));
  assert.equal(mate.stored('sahLec')[L.id], date());
  assert.equal(mate.button('undo'), null);
  const next = ENDINGS[i + 1];
  assert.equal(mate.button('nx').textContent, next ? 'Mai departe' : 'Toate lecțiile');
  mate.pass(5000);
  mate.press('nx');
  if (next) assert.equal(mate.position(), at(next.f));
  else assert.match(mate.button('mat:' + L.id).textContent, /✓/);
}
{
  // The king takes one of two pieces: it is said, and the game goes on.
  const s = start({ hash: '#lectii' });
  s.data.ENDINGS[0].f = '8/8/8/3k4/8/8/8/R3K2R';
  s.press('mat:' + ENDINGS[0].id);
  s.heard();
  s.move('h1h5');
  s.pass(1000);
  s.move('h5e5');
  s.heard();
  s.pass(1000);
  assert.match(s.message(), /a luat o piesă! Mai poți da mat\?$/);
  assert.equal(s.mood(), '');
  assert.equal(s.heard(), SOUND.capture);
  s.data.ENDINGS[0].f = '7k/8/4K3/8/8/8/8/6Q1';
  s.press('re');
  s.move('g1g6');
  assert.match(s.message(), /^Pat!.* E remiză\.$/);
  assert.equal(s.mood(), 'bad');
  s.press('undo');
  assert.equal(s.message(), 'E rândul tău.');
  assert.equal(s.mood(), '');
}

/* ---------- Screens ---------- */

const SCREENS = ['acasa', 'lectii', 'deschideri', 'joaca', 'progres', 'parinte'];
{
  const s = start();
  assert.equal(s.find('#nav').innerHTML.match(/<button/g).length, 6);
  for (const id of SCREENS) {
    s.press('go ' + id);
    assert.equal(s.location.hash, '#' + id);
    assert.deepEqual(s.scrolled(), [0, 0]);
    for (const other of SCREENS) {
      const b = s.button('go ' + other);
      const icon = s.find('#nav').innerHTML.split(`data-go="${other}"`)[1].match(/href="#(.)/)[1];
      assert.equal(icon, other === id ? 'b' : 'w', `${other} on ${id}`);
      if (b.html.includes('</svg>') && !b.textContent.includes('partidă')) assert.equal(b.here, other === id);
    }
  }
  const count = s.addresses.length;
  for (const [hash, title] of [
    ['#lectii', /^Lecții/],
    ['#deschideri', /^Deschideri/],
    ['#nimic', /Săptămâna 1, ziua 1/],
  ]) {
    s.location.hash = hash;
    s.page.hashchange();
    assert.match(s.screen(), title);
  }
  assert.deepEqual(s.addresses.slice(count), ['#acasa'], 'the address changes only when it is wrong');
  s.page.click({ target: { closest: () => null } });
  s.page.click({ target: { closest: () => ({ dataset: { a: 'nothing' } }) } });
  s.press('rev');
  assert.match(s.screen(), /Nimic de refăcut/, 'a disabled button does nothing');
}
// Points, levels and what comes next.
{
  const lessons = [...TACTICS, ...PAWNS, ...ENDINGS, ...OPENINGS].map((L) => L.id);
  // 10 points for a first-try exercise or a lesson, 5 for a later one: see "Puncte" on the parent screen.
  const earn = (points) => {
    const n = Math.floor(points / 10);
    return {
      sahT1: Object.fromEntries([
        ...EVERY.slice(0, Math.min(n, 460)).map((p) => [p.id, { s: 2, t: 5, d: date(1) }]),
        ...(points % 10 ? [[EVERY[461].id, { s: 1, t: 5, d: date(1) }]] : []),
      ]),
      sahLec: Object.fromEntries(lessons.slice(0, Math.max(0, n - 460)).map((id) => [id, date(1)])),
    };
  };
  const levels = [
    ['Pion', 'p', 0],
    ['Cal', 'n', 150],
    ['Nebun', 'b', 500],
    ['Turn', 'r', 1200],
    ['Damă', 'q', 2200],
    ['Rege', 'k', 3600],
  ];
  levels.forEach(([name, icon, least], i) => {
    const next = levels[i + 1];
    for (const points of [least, next ? next[2] - 5 : 4900]) {
      const s = start({ saved: earn(points) });
      const text = next ? `${points} din ${next[2]} puncte` : `${points} puncte`;
      assert(s.screen().startsWith(name + text), `${points}: ${s.screen().slice(0, 60)}`);
      assert(s.html().startsWith(`<div class="me"><svg viewBox="0 0 45 45" aria-hidden="true"><use href="#w${icon}"/>`));
      const width = () => +s.html().match(/class="bar"[^>]*><i style="width:([\d.]+)%/)[1];
      assert.equal(width(), next ? (points / next[2]) * 100 : 100);
      s.press('go progres');
      assert(s.screen().startsWith('Nivel: ' + name + points + ' puncte'), s.screen().slice(0, 60));
      assert(s.screen().includes(next ? `${next[0]} vine la ${next[2]}.` : 'Cel mai sus!'));
      assert.equal(width(), next ? (points / next[2]) * 100 : 100);
    }
  });
}
// The path through the two weeks.
{
  const done = (list) => ({ sahT1: Object.fromEntries(list.map((p) => [p.id, { s: 2, t: 5, d: date(1) }])) });
  const days = WEEKS.flatMap((w, i) => w.d.map((d, j) => ({ ...d, i, j })));
  days.forEach(({ p, n, i, j }, k) => {
    const before = days.slice(0, k).flatMap((d) => d.p);
    const s = start({ saved: done([...before, p[0]]) });
    assert(s.screen().includes(`${WEEKS[i].n}, ziua ${j + 1}${n || ''}`), `${i}-${j}`);
    assert(s.screen().includes(`Ai făcut 1 din ${p.length}Mai departe`));
    const shown = () =>
      [...s.find('#mini').innerHTML.matchAll(/data-p="(..)" href="#(..)"/g)].map((m) => m[2] + m[1]).sort().join(' ');
    assert.equal(shown(), at(p[1].f), 'the small board shows the next exercise');
    assert.equal(s.find('#mini').attributes['aria-hidden'], 'true');
    assert.equal(s.find('#mini').attributes.tabindex, '-1');
    s.find('#mini').on.pointerdown({ button: 0, clientX: 1, clientY: 1 });
    assert.equal(shown(), at(p[1].f), 'a tap on the small board changes nothing');
    days.forEach((d, m) => {
      const b = s.button(`day:${d.i}-${d.j}`);
      assert(b.textContent.includes('Ziua ' + (d.j + 1)));
      assert(b.textContent.endsWith(`${m < k ? d.p.length : m === k ? 1 : 0} din ${d.p.length}`), b.textContent);
      assert.equal(b.textContent.startsWith('✓'), m < k);
      if (m > k) assert(b.textContent.startsWith(d.j + 1 + 'Ziua'), 'a day to come shows its number');
      assert.equal(b.here, m === k);
      assert.equal(b.html.includes('<svg'), m === k);
    });
    assert.deepEqual(
      [...s.html().matchAll(/<li class="(\w*)">/g)].map((m) => m[1]),
      Array.from(days, (d, m) => (m < k ? 'done' : m === k ? 'now' : '')),
    );
    s.press('start');
    assert.equal(s.find('#pn').textContent, `2 din ${p.length}`);
    assert.equal(s.position(), at(p[1].f));
    assert.equal(s.find('#task').textContent.startsWith('Concurs'), k === 9);
    s.press('quit');
    s.press(`day:${i}-${j}`);
    assert.equal(s.position(), at(p[1].f));
  });
  const fresh = start();
  assert.match(fresh.screen(), /7 problemeÎncepe/);
  const s = start({ saved: done(WEEKLY) });
  assert.match(s.screen(), /Toate zilele sunt făcute!/);
  assert.equal(s.html().match(/class="done"/g).length, 10);
  assert.equal(s.find('#mini').innerHTML.match(/data-p/g).length, 32);
}
// Which lesson the home screen offers, and the days of the week.
{
  const lessons = (n) => ({ sahLec: Object.fromEntries(TACTICS.slice(0, n).map((L) => [L.id, date(1)])) });
  for (const [n, id, text] of [
    [0, 0, 'Lecție nouă, +10 puncte'],
    [2, 2, 'Lecție nouă, +10 puncte'],
    [TACTICS.length, 0, 'Fă lecția iar'],
  ]) {
    const s = start({ saved: lessons(n) });
    assert.equal(s.button('les:' + TACTICS[id].id).textContent, TACTICS[id].n + text);
    s.press('les:' + TACTICS[id].id);
    assert.equal(s.position(), at(TACTICS[id].f));
  }
  const days = [1, 3, 5, 7, 9, 11, 13];
  const s = start({ saved: { sahLog: Object.fromEntries(days.map((d) => [date(d), d])) } });
  const dots = (html) => [...html.matchAll(/<i class="(on)?"(?: title="[^"]*")?><\/i>/g)].map((m) => +!!m[1]).join('');
  assert.equal(dots(s.html()), '0101010');
  assert.match(s.screen(), /1 zi la rând/);
  s.press('go progres');
  assert.equal(dots(s.html()), '10101010101010');
  assert.deepEqual(
    [...s.html().matchAll(/title="([^"]*)"/g)].map((m) => m[1]).reverse(),
    [...Array(14).keys()].map((d) => `${date(d)}: ${days.includes(d) ? d : 0}`),
  );
}
// "20 de lucruri" but "19 lucruri": Romanian needs "de" when the last two digits are 0 or from 20 up.
for (const [n, text] of [
  [0, '0 lucruri'],
  [1, '1 lucru'],
  [2, '2 lucruri'],
  [19, '19 lucruri'],
  [20, '20 de lucruri'],
  [99, '99 de lucruri'],
  [100, '100 de lucruri'],
  [101, '101 lucruri'],
  [119, '119 lucruri'],
  [120, '120 de lucruri'],
]) {
  const s = start({ hash: '#progres', saved: { sahLog: { [date()]: n } } });
  assert(s.screen().includes('Azi: ' + text), text);
}
// Results by kind, and the badges.
{
  const kinds = { m1: 'Mat în 1', m2: 'Mat în 2', m3: 'Mat în 3', t: 'Tactică', e: 'Final' };
  for (const [kind, name] of Object.entries(kinds)) {
    const list = EVERY.filter((p) => p.k === kind).slice(0, 5);
    const sahT1 = Object.fromEntries(list.map((p, i) => [p.id, { s: [2, 2, 2, 1, 0][i], t: 5, d: date(1) }]));
    const s = start({ hash: '#progres', saved: { sahT1 } });
    for (const other of Object.values(kinds))
      assert(s.screen().includes(other + (other === name ? '3 din 5' : 'încă nimic')), other);
    assert.match(s.screen(), /3din prima1din a doua sau cu ajutor1greșite/);
    assert.deepEqual(
      [...s.html().matchAll(/width:([\d.]+)%/g)].slice(1).map((m) => +m[1]),
      Object.keys(kinds).map((k) => (k === kind ? 60 : 0)),
    );
  }
  const badge = (saved, name) => {
    const s = start({ hash: '#progres', saved });
    const [, mark, state] = s.html().match(new RegExp(`<div class="(no)?"><svg[^>]*><use href="#w[pnbrqk]"[^>]*></svg><b>${name}</b><br>([^<]*)<`));
    assert.equal(!mark, state === 'O ai', name);
    return !mark;
  };
  const done = (list, s = 2) => ({ sahT1: Object.fromEntries(list.map((p) => [p.id, { s, t: 5, d: date(1) }])) });
  const week2 = WEEKS[1].d.flatMap((d) => d.p),
    contest = WEEKS[1].d[4].p;
  for (const [name, saved, has] of [
    ['Prima problemă', {}, false],
    ['Prima problemă', done(EVERY.slice(0, 1), 0), true],
    ['10 din prima', done(EVERY.slice(0, 9)), false],
    ['10 din prima', done(EVERY.slice(0, 10)), true],
    ['10 din prima', done(EVERY.slice(0, 20), 1), false],
    ['3 zile la rând', { sahLog: { [date(0)]: 1, [date(1)]: 1 } }, false],
    ['3 zile la rând', { sahLog: { [date(0)]: 1, [date(1)]: 1, [date(2)]: 1 } }, true],
    ['3 zile la rând', { sahLog: { [date(1)]: 1, [date(2)]: 1, [date(4)]: 1, [date(5)]: 1 } }, false],
    // The badge stays after a gap.
    ['3 zile la rând', { sahLog: { [date(7)]: 1, [date(8)]: 1, [date(9)]: 1 } }, true],
    ['3 zile la rând', { sahLog: { best: 3 } }, true],
    ['Săptămâna 2 gata', done(week2, 0), true],
    ...WEEKS[1].d.map((d) => ['Săptămâna 2 gata', done(week2.filter((p) => p !== d.p[0])), false]),
    ['Concurs fără greș', done(contest), true],
    ['Concurs fără greș', done(contest.slice(1)), false],
    ['Concurs fără greș', done(contest, 1), false],
    ['Concurs fără greș', done(week2.filter((p) => !contest.includes(p))), false],
  ])
    assert.equal(badge(saved, name), has, name + ' ' + Object.keys(saved.sahT1 || {}).length);
}
// Each solved exercise counts for today.
{
  const s = start({ saved: { sahLog: { [date(1)]: 1, [date(2)]: 1 } } });
  s.press('start');
  s.move('g6g8');
  assert.equal(s.stored('sahLog')[date()], 1);
  s.press('next');
  solve(s, byId('z1w2'));
  assert.equal(s.stored('sahLog')[date()], 2);
}
{
  const s = start({ saved: { sahLog: { [date(5)]: 1, best: 4 } } });
  s.press('start');
  s.move('g6g8');
  assert.equal(s.stored('sahLog').best, 4);
}
// Results from the old version of the app: solved, but not at the first try.
{
  const s = start({ hash: '#progres', saved: { mat2s1: { z1w1: 1, unknown: 1, z1w2: 1 }, sahT1: { z1w2: { s: 2, t: 5, d: date(1) } } } });
  assert.match(s.screen(), /^Nivel: Pion15 puncte/);
  assert.match(s.screen(), /1din prima0din a doua/, 'old results are not counted as tries');
  assert.match(s.screen(), /Mat în 11 din 1/);
  s.press('go acasa');
  assert(s.button('day:0-0').textContent.endsWith('2 din 7'));
}
// Mistakes to do again: the ones that are due, or all of them when none is due.
{
  const [a, b] = WEEKS[0].d[0].p;
  const mistakes = (...days) => ({
    sahT1: Object.fromEntries(days.map((d, i) => [[a, b][i].id, { s: 0, t: 5, d: date(d) }])),
  });
  for (const [days, length] of [
    [[2, 0], 1],
    [[3, 2], 2],
    [[1, 0], 2],
  ]) {
    const s = start({ saved: mistakes(...days) });
    s.press('rev');
    assert.equal(s.find('#pn').textContent, `1 din ${length}`, String(days));
  }
}
// Board colors.
{
  const s = start({ hash: '#parinte' }),
    style = s.find('html').style,
    seen = new Set();
  assert(s.button('brd:0').on, 'a new child gets the first color');
  const first = style['--dk'];
  for (const i of [1, 2, 0]) {
    s.press('brd:' + i);
    assert.deepEqual([0, 1, 2].map((k) => s.button('brd:' + k).on), [0, 1, 2].map((k) => k === i));
    assert(s.button('brd:' + i).html.includes('background:' + style['--dk']), 'the sample has the color of the board');
    seen.add(style['--lt'] + style['--dk']);
    const [light, dark] = ['--lt', '--dk'].map((k) =>
      style[k].match(/[\da-f]{2}/g).reduce((sum, c) => sum + parseInt(c, 16), 0),
    );
    assert(light > dark + 100, 'light squares are lighter');
    const again = start({ saved: { sahOpt: s.stored('sahOpt') } });
    assert.equal(again.find('html').style['--dk'], style['--dk'], 'the color is remembered');
    assert.equal(again.find('html').style['--lt'], style['--lt']);
  }
  assert.equal(seen.size, 3);
  assert.equal(first, style['--dk']);
  assert.equal(start({ saved: { sahOpt: { board: 9 } } }).find('html').style['--dk'], first);
  assert.equal(new Set([0, 1, 2].map((i) => s.button('brd:' + i).textContent)).size, 3);
  assert(!s.button('brd:0').textContent.includes('#'), 'a color has a name');
}
// Sound.
{
  const s = start({ hash: '#parinte', audio: 'suspended' });
  assert(s.button('snd').on);
  assert.match(s.button('snd').textContent, /pornit$/);
  s.press('snd');
  assert(!s.button('snd').on);
  assert.match(s.button('snd').textContent, /oprit$/);
  assert.equal(s.stored('sahOpt').sound, 0);
  s.press('go joaca');
  s.move('e2e4');
  assert.equal(s.heard(), '');
  s.press('go parinte');
  s.press('snd');
  assert.equal(s.stored('sahOpt').sound, 1);
  const notes = s.heard().split(' ').map(Number);
  assert(notes.length > 1 && notes.every((n, i) => !i || n > notes[i - 1]), 'the good sound goes up');
  assert(s.resumed() > 0, 'a sleeping sound system is woken up');
  const quiet = start({ saved: { sahOpt: { sound: 0 } }, hash: '#joaca' });
  quiet.move('e2e4');
  assert.equal(quiet.heard(), '');
}
// The parent screen: report, and a reset that asks twice.
(async () => {
  const [p, q, r, u, v] = WEEKS[0].d[0].p;
  const saved = {
    sahT1: {
      [p.id]: { s: 2, t: 12, d: date(1) },
      [q.id]: { s: 1, t: 34, d: date(1) },
      [r.id]: { s: 0, t: 56, d: date(1) },
    },
    mat2s1: { [u.id]: 1 },
    sahPending: { [v.id]: { errors: 2, hints: 1 } },
    sahLec: Object.fromEntries([TACTICS[1], TACTICS[2], PAWNS[0], ENDINGS[2], OPENINGS[3], OPENINGS[4]].map((L) => [L.id, date(1)])),
    sahLog: { [date(1)]: 3 },
  };
  let s = start({ hash: '#parinte', saved });
  s.press('copy');
  await settle();
  assert.equal(s.find('#rep').textContent, 'Raport copiat.');
  const [report] = s.copied;
  const lines = report.split('\n');
  assert.equal(lines[0], 'Săptămâna 1');
  assert.equal(
    lines[1],
    'Ziua 1: 1 din prima 12s, 2 a doua/indiciu 34s, 3 ratată 56s, 4 rezolvată (versiunea veche), 5 nefăcută (în curs: greșeli 2 · indicii 1), 6 nefăcută, 7 nefăcută',
  );
  assert.equal(lines[5].slice(0, 7), 'Ziua 5:');
  assert.equal(lines[6], 'Săptămâna 2');
  assert(lines.includes(`Lecții: ${TACTICS[1].n}, ${TACTICS[2].n}`));
  assert(lines.includes(`Rege și pion: ${PAWNS[0].n}`));
  assert(lines.includes(`Mat regelui singur: ${ENDINGS[2].n}`));
  assert(lines.includes(`Deschideri: ${OPENINGS[3].n}, ${OPENINGS[4].n}`));

  s.press('wipe');
  assert.match(s.button('wipe').textContent, /din nou/);
  s.pass(3000);
  assert.match(s.button('wipe').textContent, /din nou/);
  s.pass(2000);
  assert.equal(s.button('wipe').textContent, 'Șterge rezultatele', 'the question goes away');
  s.press('wipe');
  assert.deepEqual(s.stored('sahT1')?.[p.id] ?? saved.sahT1[p.id], saved.sahT1[p.id]);
  s.press('wipe');
  assert.match(s.find('#rep').textContent, /au fost șterse/);
  assert.equal(s.button('wipe').textContent, 'Șterge rezultatele');
  for (const k of ['sahT1', 'sahPending', 'sahLec', 'sahLog']) assert.deepEqual(s.stored(k), {}, k);
  assert.equal(s.storage.mat2s1, undefined);
  s.press('go acasa');
  assert(s.screen().startsWith('Pion0 din 150 puncte0 zile la rând'));

  s = start({ hash: '#parinte', clipboard: false });
  s.press('copy');
  await settle();
  assert.match(s.find('#rep').textContent, /^Săptămâna 1\nZiua 1: 1 nefăcută, 2 nefăcută/);
  for (const none of ['Lecții: niciuna', 'Rege și pion: niciuna', 'Mat regelui singur: niciunul', 'Deschideri: niciuna'])
    assert(s.find('#rep').textContent.includes('\n' + none + '\n'), none);

  // The game as text.
  s = game('1. e4 e5');
  s.press('pgn');
  await settle();
  assert.match(s.copied[0], /1\. e4 e5$/);
  assert.match(s.message(), /copiată/);
  s = start({ hash: '#joaca', clipboard: false, saved: { sahJoc: { pgn: '1. e4 e5', me: 'w', lv: 0 } } });
  s.press('pgn');
  await settle();
  assert.match(s.message(), /1\. e4 e5$/);

  // The saves without a page. The good values of a save stay as they are, and zero is a good value.
  const kept = { s: 2, first: 2, t: 0, review: false, d: date(), errors: 0, hints: 0, reveals: 0, solves: 1, seconds: 0 };
  const notices = [];
  const { state, store } = new Function(
    'localStorage',
    'addEventListener',
    'document',
    'setTimeout',
    fs.readFileSync('src/state.js', 'utf8') + ';return { state, store }',
  )(
    {
      getItem: (k) => (k === 'sahT1' ? JSON.stringify({ a: kept, b: { ...kept, first: 1, t: 'x' } }) : null),
      setItem() {
        throw Error('full');
      },
    },
    () => {},
    { createElement: () => ({ setAttribute() {} }), body: { prepend: (notice) => notices.push(notice) } },
    () => {},
  );
  const { t, ...rest } = { ...kept, first: 1 };
  assert.deepEqual(state.results, { a: kept, b: rest });
  store('sahT1', {});
  assert(fs.readFileSync('styles.css', 'utf8').includes(`.${notices[0].className}{`), 'the warning has a style');
  console.log('Robot game, exercises, lessons, screens, report and reset passed');
})();
