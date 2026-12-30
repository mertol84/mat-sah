// Tabla pentru cine folosește tastatura sau un cititor de ecran: ce aude și ce vede.
const fs = require('fs'),
  vm = require('vm'),
  test = require('node:test'),
  assert = require('assert/strict');
const { Chess } = require('../vendor/chess.js');
const read = (file) => fs.readFileSync(file, 'utf8');

// Pornește aplicația într-o pagină simulată. `heard` ține, în ordine, tot ce ar citi un cititor de ecran.
function start(hash, saved = {}) {
  const storage = Object.fromEntries(Object.entries(saved).map(([k, v]) => [k, JSON.stringify(v)])),
    heard = [],
    timers = [],
    theme = {};
  let elements = {},
    keyboard = false;
  const node = (live) => {
    let text = '';
    const on = {};
    return {
      on,
      style: { setProperty: (k, v) => (theme[k] = v) },
      classList: { toggle() {}, add() {} },
      setAttribute() {},
      focus() {},
      setPointerCapture() {},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 360, height: 360 }),
      matches: () => keyboard,
      addEventListener: (type, f) => (on[type] = f),
      insertAdjacentHTML(_, html) {
        const made = html.match(/<p[^>]*>/g).map((tag) => node(/status|aria-live/.test(tag)));
        made.reduce((a, b) => (a.nextElementSibling = b), this);
      },
      get textContent() {
        return text.replace(/<[^>]+>/g, '');
      },
      set textContent(t) {
        if (live && t !== text) heard.push(t.replace(/<[^>]+>/g, ''));
        text = t;
      },
      get innerHTML() {
        return text;
      },
      set innerHTML(t) {
        this.textContent = t;
      },
    };
  };
  const find = (id) => {
    if (!elements[id]) {
      elements[id] = node(id === '#msg');
      if (id === '#m')
        Object.defineProperty(elements[id], 'innerHTML', {
          set: () => (elements = { '#m': elements['#m'], '#app': elements['#app'] }),
        });
    }
    return elements[id];
  };
  const root = node(),
    page = {};
  const context = vm.createContext({
    addEventListener() {},
    document: {
      querySelector: find,
      documentElement: root,
      addEventListener: (type, f) => (page[type] = f),
    },
    history: { replaceState() {} },
    location: { hash },
    localStorage: { getItem: (k) => storage[k], setItem: (k, v) => (storage[k] = v) },
    scrollTo() {},
    matchMedia: () => ({ matches: true }),
    queueMicrotask,
    setTimeout: (f) => timers.push(f),
    clearTimeout() {},
  });
  vm.runInContext('Math.random=()=>0;', context);
  for (const [, file] of read('index.html').matchAll(/<script src="([^"?]+)[^"]*"/g))
    vm.runInContext(read(file), context, { filename: file });
  // Întoarce ce s-a auzit în urma unei acțiuni.
  const during = async (f) => {
    heard.length = 0;
    f();
    await null;
    return [...heard];
  };
  const bd = () => find('#bd');
  let cursor = 'e2';
  const key = (k) => during(() => bd().on.keydown({ key: k, preventDefault() {} }));
  const app = {
    theme,
    bd,
    key,
    board: vm.runInContext('Board', context),
    node,
    click: (a) =>
      during(() =>
        page.click({ target: { closest: () => ({ dataset: { a }, disabled: false }) } }),
      ),
    level: (value) => during(() => find('#lv').onchange({ target: { value } })),
    focus: (byKeyboard) => {
      keyboard = byKeyboard;
      return during(() => bd().on.focus?.());
    },
    blur: () => bd().on.blur?.(),
    tap: (q) =>
      during(() => {
        const e = {
          button: 0,
          clientX: 45 * ('abcdefgh'.indexOf(q[0]) + 0.5),
          clientY: 45 * (8.5 - q[1]),
        };
        bd().on.pointerdown(e);
        bd().on.pointerup(e);
      }),
    // Mută cursorul cu săgețile; întoarce ce se aude la ultimul pas.
    async walk(to, black) {
      const s = black ? -1 : 1;
      let last = [];
      const go = async (n, plus, minus) => {
        for (let i = 0; i < Math.abs(n); i++) last = await key(n > 0 ? plus : minus);
      };
      await go(s * (to.charCodeAt(0) - cursor.charCodeAt(0)), 'ArrowRight', 'ArrowLeft');
      await go(s * (to[1] - cursor[1]), 'ArrowUp', 'ArrowDown');
      cursor = to;
      return last;
    },
    async play(from, to, black) {
      await app.walk(from, black);
      await key('Enter');
      await app.walk(to, black);
      return key('Enter');
    },
    timer: () => during(() => timers.shift()()),
    // Lasă robotul să calculeze până când se aude ceva.
    async reply() {
      for (;;) {
        assert(timers.length, 'the robot stopped without a move');
        const said = await app.timer();
        if (said.some((t) => /(alb|negru|neagră|albă) de pe/.test(t))) return said;
      }
    },
    game: () => JSON.parse(storage.sahJoc).pgn,
  };
  return app;
}
const count = (said, word) => said.join(' ').split(word).length - 1;

test('the cursor square and its piece are read after each arrow key', async () => {
  const app = start('#joaca');
  assert.deepEqual(await app.walk('e3'), ['e3, liber']);
  assert.deepEqual(await app.walk('e1'), ['e1, rege alb']);
  assert.deepEqual(await app.walk('d8'), ['d8, damă neagră']);
});

test('Enter reads the chosen piece and where it can go', async () => {
  const app = start('#joaca');
  await app.walk('g1');
  const [said] = await app.key('Enter');
  assert(said.includes('g1, cal alb'), said);
  assert.deepEqual(
    said
      .split('merge pe')[1]
      .match(/[a-h][1-8]/g)
      .sort(),
    ['f3', 'h3'],
  );
  assert.match((await app.walk('f3'))[0], /^f3, liber, poți muta aici$/);
  assert.match((await app.walk('g3'))[0], /^g3, liber$/);
  await app.walk('g1');
  assert.match((await app.key('Enter'))[0], /lăsat/);
  await app.walk('a1');
  assert.match((await app.key('Enter'))[0], /a1, turn alb.*Nu poate muta/);
  await app.walk('a4');
  assert.match((await app.key('Enter'))[0], /nu merge acolo/, 'an illegal move is not silent');
});

test('the whole position can be read with P, again and again', async () => {
  const app = start('#acasa');
  await app.click('day:0-0');
  // 3k4/7R/6R1/8/1p6/8/8/2K5, albul mută
  const first = (await app.key('p'))[0].trim();
  assert.equal(first, 'Alb: rege c1, turn h7, turn g6. Negru: rege d8, pion b4. Mută albul.');
  assert.equal((await app.key('P'))[0].trim(), first, 'a repeated request is read again');
});

test('both sides of a robot game are read', async () => {
  const app = start('#joaca');
  assert.equal(count(await app.play('e2', 'e4'), 'Pion alb de pe e2 pe e4.'), 1);
  const said = await app.reply(),
    G = new Chess();
  assert(G.load_pgn(app.game()));
  const m = G.history({ verbose: true }).pop();
  assert.equal(m.color, 'b');
  assert.equal(count(said, `de pe ${m.from} pe ${m.to}`), 1);
  assert.match((await app.click('undo'))[0], /poziție/, 'taking a move back is read');
  assert.deepEqual(await app.level('1'), [], 'nothing moved, nothing is read');
});

test('a move taken back is read with the move that is now the last', async () => {
  const app = start('#joaca');
  await app.play('e2', 'e4');
  const reply = (await app.reply()).find((t) => / de pe /.test(t));
  await app.play('a2', 'a3');
  await app.reply();
  assert.deepEqual(await app.click('undo'), ['Înapoi. Ultima mutare: ' + reply]);
});

test('captures, checks, castling and promotion are read', async () => {
  const app = start('#acasa');
  const said = async (fen, ...moves) => {
    await app.click('day:0-0');
    const el = app.node(),
      B = app.board(el, { can: () => true, move() {} }),
      G = new Chess(fen);
    B.set(G);
    assert(G.move(moves[0], { sloppy: true }), moves[0]);
    B.set(G);
    await null;
    return el.nextElementSibling.textContent;
  };
  assert.equal(
    await said('4k3/8/8/8/8/8/4r3/R3K3 w - - 0 1', 'e1e2'),
    'Rege alb de pe e1 pe e2. Ia turn negru.',
  );
  assert.equal(
    await said('4k3/8/8/8/8/8/8/Q3K3 w - - 0 1', 'a1a8'),
    'Damă albă de pe a1 pe a8. Șah.',
  );
  assert.equal(
    await said('4k3/8/8/8/8/8/8/4K2R w K - 0 1', 'O-O'),
    'Rege alb de pe e1 pe g1. Rocadă.',
  );
  assert.equal(
    await said('8/P7/8/8/7k/8/8/K7 w - - 0 1', 'a8=N'),
    'Pion alb de pe a7 pe a8. Devine cal.',
  );
});

test('a move that the message already names is not read twice', async () => {
  const app = start('#acasa');
  await app.click('day:0-0');
  // g6g4 nu dă mat: mesajul spune „Tg4 nu e mat.” sau „După Tg4 negrul joacă ...”.
  const said = [...(await app.play('g6', 'g4'))];
  assert.equal(count(said, 'g4'), 1, said.join(' | '));
  await app.click('retry');
  assert.deepEqual(
    await app.play('g6', 'g8'),
    ['Bravo! Șah mat.', 'Turn alb de pe g6 pe g8.'],
    'the mate itself is in the message',
  );
  // Problema 4 e mat în 2: mesajul numește răspunsul negrului.
  for (const [a, z] of [
    ['e7', 'a7'],
    ['f1', 'a1'],
  ]) {
    await app.click('next');
    await app.play(a, z);
  }
  await app.click('next');
  await app.play('e2', 'g2');
  const reply = await app.timer();
  assert.equal(reply.length, 1, reply.join(' | '));
  assert.match(reply[0], /^Negrul a jucat/);
});

test('lessons read the reply, the marked piece and nothing for a refused move', async () => {
  const app = start('#deschideri');
  await app.click('les:italiana');
  const wrong = await app.play('a2', 'a3');
  assert.equal(wrong.length, 1, wrong.join(' | '));
  assert.match(wrong[0], /^Nu încă/);
  await app.play('e2', 'e4');
  assert(count(await app.timer(), 'Pion negru de pe e7 pe e5.') === 1);
  assert.match((await app.click('mk'))[0], /g1, cal alb/);
  const black = start('#deschideri');
  await black.click('les:siciliana');
  assert.equal(count(await black.timer(), 'Pion alb de pe e2 pe e4.'), 1);
  assert.deepEqual(await black.walk('c7', true), ['c7, pion negru']);
});

test('the hint in a robot game names the marked piece once', async () => {
  const app = start('#joaca');
  await app.click('tip');
  for (;;) {
    const said = await app.timer();
    if (!said.length) continue;
    assert.equal(said.length, 1, said.join(' | '));
    assert.match(said[0], /^Vezi /);
    break;
  }
});

test('the cursor shows for keyboard focus and not after a tap', async () => {
  const app = start('#joaca'),
    plain = app.bd().innerHTML;
  await app.focus(false);
  assert.equal(app.bd().innerHTML, plain);
  assert.deepEqual(await app.focus(true), ['e2, pion alb']);
  assert.notEqual(app.bd().innerHTML, plain, 'the cursor is visible before any key');
  await app.tap('e5');
  assert.equal(app.bd().innerHTML, plain, 'a tap hides it');
  await app.focus(true);
  app.blur();
  assert.equal(app.bd().innerHTML, plain, 'leaving the board hides it');
});

// Contrast WCAG 2.
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = (c) =>
  c
    .map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const over = (top, under, opacity) => top.map((v, i) => v * opacity + under[i] * (1 - opacity));

test('marks reach 3:1 and letters 4.5:1 on every board colour', () => {
  for (const board of [0, 1, 2]) {
    const app = start('#acasa', { sahOpt: { board } });
    // Pe fiecare câmp: culoarea lui, semnele desenate deasupra și literele.
    const squares = (fen, state) => {
      const el = app.node();
      const S = app.board(el, { can: () => true });
      S.set(new Chess(fen));
      Object.assign(S, state);
      S.draw();
      const out = {};
      let ground, q;
      for (const [, tag, a] of el.innerHTML.matchAll(/<(rect|circle|path|text)([^>]*)>/g)) {
        const at = (k) => a.match(new RegExp(`(?:^| )${k}="([^"]*)"`))?.[1];
        const fill = at('fill');
        if (fill?.startsWith('var')) {
          ground = rgb(app.theme[fill.slice(4, -1)]);
          q = 'abcdefgh'[at('x') / 45] + (8 - at('y') / 45);
          out[q] = { ground, marks: [], letters: [] };
          continue;
        }
        const paint = (k) =>
          at(k)?.[0] === '#' &&
          over(rgb(at(k)), out[q].ground, +(at('opacity') ?? at(k + '-opacity') ?? 1));
        if (tag === 'text') out[q].letters.push(ratio(rgb(fill ?? '#2a2c30'), ground));
        else {
          out[q].marks.push(...['fill', 'stroke'].map(paint).filter(Boolean));
          if (tag === 'rect' && fill !== 'none') ground = paint('fill');
        }
      }
      return out;
    };
    const check = (name, fen, state, on) => {
      const all = squares(fen, state);
      for (const [q, { ground, marks, letters }] of Object.entries(all)) {
        const best = Math.max(0, ...marks.map((c) => ratio(c, ground)));
        if (on.includes(q))
          assert(best >= 3, `board ${board}, ${name} on ${q}: ${best.toFixed(2)}`);
        for (const r of letters)
          assert(r >= 4.5, `board ${board}, letter on ${q}: ${r.toFixed(2)}`);
      }
    };
    // Câte un câmp alb și unul negru pentru fiecare semn.
    const quiet = '4k3/8/8/8/8/8/8/4K3 w - - 0 1';
    check('last move', quiet, { hi: ['d4', 'd5'] }, ['d4', 'd5']);
    check('marked piece', quiet, { mark: 'd4' }, ['d4']);
    check('marked piece', quiet, { mark: 'd5' }, ['d5']);
    check('cursor', quiet, { kb: 1, cur: 'd4' }, ['d4']);
    check('cursor', quiet, { kb: 1, cur: 'd5' }, ['d5']);
    // Dama d4: mutări pe d5 și e5, capturi pe d6 și c5; piesa aleasă pe negru, apoi pe alb.
    check(
      'targets',
      '4k3/8/3p4/2p5/3Q4/8/8/4K3 w - - 0 1',
      { sel: 'd4' },
      'd4 d5 e5 d6 c5'.split(' '),
    );
    check('selection', '4k3/8/8/3Q4/8/8/8/4K3 w - - 0 1', { sel: 'd5' }, ['d5']);
    check('check', '4k3/8/8/8/8/8/8/r3K3 w - - 0 1', {}, ['e1']);
    check('check', '4k3/8/8/8/8/8/4K3/4r3 w - - 0 1', {}, ['e2']);
  }
});

test('"Pune pe tabla ta" is at least 40 px high', () => {
  assert(+read('styles.css').match(/(?:^|\n)summary\{[^}]*min-height:(\d+)px/)[1] >= 40);
});
