// Regulile progresului, din README.md, ecranul „Pentru părinte” și textele aplicației:
// 1. Puncte: 10 din prima, fără indiciu; 5 din a doua încercare sau cu indiciu; 0 dacă nu a reușit;
//    10 pentru fiecare lecție nouă. Reluările nu schimbă punctajul inițial.
//    Un exercițiu are două șanse: a treia încercare, după o întrerupere, nu mai aduce puncte.
// 2. Niveluri: Pion 0, Cal 150, Nebun 500, Turn 1200, Damă 2200, Rege 3600.
// 3. Zile la rând: zilele consecutive cu activitate, până azi sau până ieri.
//    Insigna vine din zilele notate, în orice ordine, și rămâne câștigată.
// 4. O greșeală revine la 2 zile după ultima greșeală sau ultimul indiciu. O rezolvare curată
//    la termen scoate exercițiul din listă; înainte de termen îl lasă în listă, cu același termen.
// 5. Ziua este cea locală, la terminarea exercițiului.
// 6. Greșelile și indiciile dintr-un exercițiu întrerupt se adaugă la încercarea reluată.
// 7. „Șterge rezultatele” șterge exercițiile, lecțiile și zilele, dar nu setările și partida.
process.env.TZ = 'Europe/Bucharest';
const fs = require('fs'),
  vm = require('vm'),
  assert = require('assert/strict'),
  { test } = require('node:test');
const { Chess } = require('../vendor/chess.js');

const scripts = [...fs.readFileSync('index.html', 'utf8').matchAll(/<script src="([^"?]+)/g)].map(
  ([, file]) => {
    let code = fs.readFileSync(file, 'utf8');
    if (file === 'src/board.js')
      code = code.replace(/const Board\s*=[^{]+\{/, '$&globalThis.board=o;');
    if (file === 'src/app.js')
      code = code.replace(
        /}\s*$/,
        ';globalThis.api={go,session,P,state,Progress,actions:()=>act};}',
      );
    return new vm.Script(code, { filename: file });
  },
);
const at = (...date) => new Date(...date).getTime();
// O filă de browser cu ceas și localStorage controlate de test.
// Filele din `tabs` primesc evenimentul `storage` la fiecare salvare a altei file.
const boot = ({
  storage = {},
  clock = { now: at(2026, 5, 10, 12) },
  localStorage,
  tabs = [],
} = {}) => {
  const elements = {},
    added = [],
    timers = [],
    listeners = {},
    colours = {},
    body = { prepend: (e) => added.push(e), closest() {} };
  const addEventListener = (type, f) => (listeners[type] ??= []).push(f);
  const fire = (type, event = {}) => listeners[type].forEach((f) => f({ type, ...event }));
  // Butoanele de pe pagină, altele după fiecare desenare.
  let page, buttons;
  const element = () => ({
    style: { setProperty: (name, value) => (colours[name] = value) },
    classList: { toggle() {}, add() {} },
    attributes: {},
    setAttribute(k, v) {
      this.attributes[k] = v;
    },
    addEventListener() {},
    insertAdjacentHTML() {
      this.nextElementSibling = { nextElementSibling: {} };
    },
    focus(options) {
      if (!/^<button[^>]* disabled/.test(this.html)) context.document.focused = [this, options];
    },
    closest() {},
    remove() {
      added.splice(added.indexOf(this), 1);
    },
    blur() {
      context.document.focused = undefined;
    },
    innerHTML: '',
    get textContent() {
      return this.innerHTML.replace(/<[^>]+>/g, '');
    },
    set textContent(t) {
      this.innerHTML = String(t);
    },
  });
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
    addEventListener,
    document: {
      get activeElement() {
        return this.focused?.[0] ?? body;
      },
      querySelectorAll() {
        const html = elements['#nav'].innerHTML + elements['#m'].innerHTML;
        if (page !== html)
          buttons = html.match(/<button.*?<\/button>/gs).map((b) => ({ ...element(), html: b }));
        page = html;
        return buttons;
      },
      querySelector(s) {
        if (!s.startsWith('#m h1')) return (elements[s] ??= element());
        const [, html] = elements['#m'].innerHTML.match(/<h[12][^>]*>(.*?)<\/h[12]>/);
        return Object.assign(element(), { innerHTML: html });
      },
      createElement: element,
      body,
      documentElement: element(),
      addEventListener,
    },
    history: { replaceState() {} },
    location: { hash: '#lectii' },
    localStorage: localStorage ?? {
      getItem: (k) => storage[k] ?? null,
      setItem(k, v) {
        storage[k] = v;
        for (const tab of tabs) if (tab !== app) tab.storageEvent(k);
      },
      removeItem(k) {
        delete storage[k];
        for (const tab of tabs) if (tab !== app) tab.storageEvent(k);
      },
    },
    scrollY: 0,
    scrollTo: (x, y) => (context.scrollY = y),
    matchMedia: () => ({ matches: true }),
    queueMicrotask,
    setTimeout: (f, ms = 0) => timers.push({ f, ms }),
    setInterval: (f) => addEventListener('interval', f),
    clearTimeout() {},
  });
  const app = {
    context,
    storage,
    clock,
    added,
    elements,
    colours,
    fire,
    // Doar cele care vin în cel mult `ms`.
    flush(ms = Infinity) {
      const all = timers.splice(0);
      timers.push(...all.filter((t) => t.ms > ms));
      all.filter((t) => t.ms <= ms).forEach((t) => t.f());
    },
    storageEvent: (key) => fire('storage', { key }),
    saved: (k) => JSON.parse(storage[k]),
    do: (name, ...a) => context.api.actions()[name](...a),
    level: (value) => elements['#lv'].onchange({ target: { value } }),
    play(u) {
      assert(context.board.move(u.slice(0, 2), u.slice(2, 4)), u);
      app.flush();
    },
    screen(id) {
      app.go(id);
      return elements['#m'].innerHTML;
    },
    async report() {
      app.go('parinte');
      await app.do('copy');
      return elements['#rep'].textContent;
    },
    wipe() {
      app.go('parinte');
      app.do('wipe', '', {});
      app.do('wipe', '', {});
    },
  };
  for (const script of scripts) script.runInContext(context);
  tabs.push(app);
  return Object.assign(app, context.api);
};
const base = boot();
const lessonIds = vm.runInContext(
  '[...TACTICS, ...PAWNS, ...ENDINGS, ...OPENINGS].map((x) => x.id)',
  base.context,
);
const day = (ms) => {
  const t = new Date(ms);
  return [t.getFullYear(), t.getMonth() + 1, t.getDate()]
    .map((n) => String(n).padStart(2, '0'))
    .join('-');
};
// Numărul zilei din calendar, fără fus orar.
const serial = (date) => Date.parse(date + 'T00:00:00Z') / 864e5;
const random = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
};
const lessons = vm.runInContext("OPENINGS.filter((o) => o.me == 'w').slice(0, 4)", base.context);
const m1 = vm
  .runInContext('WEEKS.flatMap((w) => w.d.flatMap((d) => d.p))', base.context)
  .filter((p) => p.k === 'm1');
const wrongMove = (p) =>
  new Chess(p.f + ' w - - 0 1')
    .moves({ verbose: true })
    .filter((m) => !m.san.endsWith('#') && !m.promotion)
    .map((m) => m.from + m.to)[0];
const id = m1[0].id;

test('the test clock runs in Romania', () => {
  assert.equal(new Date(2026, 0, 1).getTimezoneOffset(), -120);
  assert.equal(new Date(2026, 6, 1).getTimezoneOffset(), -180);
});

// Modelul reține istoria încercărilor și recalculează totul din ea.
const expected = (attempts) => {
  let mistake = null;
  for (const a of attempts)
    if (!a.ok || a.errors || a.hints) mistake = a.day;
    else if (a.day >= mistake + 2 || a.day < mistake) mistake = null;
  const sum = (f) => attempts.reduce((n, a) => n + Number(f(a)), 0);
  const [a] = attempts;
  return {
    first: !a.ok || a.errors > 1 ? 0 : a.errors || a.hints ? 1 : 2,
    solved: attempts.some((x) => x.ok),
    mistake,
    errors: sum((x) => x.errors),
    hints: sum((x) => x.hints),
    reveals: sum((x) => x.revealed),
    solves: sum((x) => x.ok),
    seconds: sum((x) => (x.ok ? Math.max(0, x.seconds) : 0)),
  };
};
test('Progress.record follows the rules over random attempts', () => {
  const { Progress } = base;
  const name = (n) => new Date(n * 864e5).toISOString().slice(0, 10);
  for (let seed = 1; seed <= 3000; seed++) {
    const r = random(seed),
      int = (n) => Math.floor(r() * n);
    let today = serial('2026-01-01') + int(700),
      saved;
    const attempts = [];
    for (let n = 1 + int(12); n; n--) {
      today += r() < 0.12 ? -int(5) : int(4);
      const ok = r() < 0.7;
      const a = {
        ok,
        revealed: !ok && r() < 0.5,
        errors: r() < 0.6 ? 0 : int(4),
        hints: r() < 0.6 ? 0 : int(4),
        seconds: int(900) - (r() < 0.05 ? 4000 : 0),
      };
      attempts.push({ ...a, day: today });
      saved = Progress.record(saved, { ...a, today: name(today), cutoff: name(today - 2) });
      saved = JSON.parse(JSON.stringify(saved));
      const want = expected(attempts),
        where = `seed ${seed}, attempt ${attempts.length}`;
      for (const k of ['first', 'errors', 'hints', 'reveals', 'solves', 'seconds'])
        assert.equal(saved[k], want[k], `${where}: ${k}`);
      assert.equal(saved.s > 0, want.solved, where + ': solved');
      assert.equal(Progress.pending(saved), want.mistake !== null, where + ': in the review list');
      if (want.mistake !== null) assert.equal(saved.d, name(want.mistake), where + ': review date');
      assert(saved.t >= 0, where + ': time');
    }
  }
});

// Aplicația întreagă, cu reporniri, miezul nopții și schimbarea orei.
const LEVELS = [
  ['Pion', 0],
  ['Cal', 150],
  ['Nebun', 500],
  ['Turn', 1200],
  ['Damă', 2200],
  ['Rege', 3600],
];
const streakOf = (days, today) => {
  let n = days.has(today) ? today : today - 1,
    count = 0;
  while (days.has(n--)) count++;
  return count;
};
const threeInARow = (days) => [...days].some((d) => days.has(d + 1) && days.has(d + 2));
const check = (app, model, where) => {
  const today = serial(day(app.clock.now)),
    rows = Object.values(model.attempts).map(expected),
    count = (n) => rows.filter((r) => r.first === n).length,
    points = count(2) * 10 + count(1) * 5 + model.lessons.size * 10,
    streak = streakOf(model.days, today),
    level = LEVELS.findLast(([, from]) => points >= from)[0];
  const home = app.screen('acasa');
  assert(
    home.includes(`<b>${level}</b><span>${points} din `),
    `${where}: ${points} points, ${level}`,
  );
  assert(
    home.includes(`<b>${streak === 1 ? '1 zi' : streak + ' zile'} la rând</b>`),
    `${where}: streak ${streak}`,
  );
  const mistakes = rows.map((r) => r.mistake).filter((d) => d !== null),
    due = mistakes.filter((d) => today >= d + 2 || today < d).length;
  const review = !mistakes.length
    ? 'Nimic de refăcut'
    : due
      ? due === 1
        ? '1 problemă de refăcut'
        : due + ' probleme de refăcut'
      : 'Mai bine ' + (mistakes.includes(today - 1) ? 'mâine' : 'poimâine');
  assert(home.includes('Refă greșelile</b>' + review), `${where}: ${review}`);
  const progress = app.screen('progres');
  for (const [n, label] of [
    [2, 'din prima'],
    [1, 'din a doua sau cu ajutor'],
    [0, 'greșite'],
  ])
    assert(progress.includes(`<b>${count(n)}</b>${label}`), `${where}: ${label}`);
  for (const [badge, won] of [
    ['Prima problemă', rows.length > 0],
    ['10 din prima', count(2) >= 10],
    ['3 zile la rând', threeInARow(model.days)],
  ])
    assert(progress.includes(`${badge}</b><br>${won ? 'O ai' : 'Încă nu'}`), `${where}: ${badge}`);
  assert(!/NaN|undefined|null|\[object/.test(home + progress), where);
};
const empty = () => ({ attempts: {}, open: {}, lessons: new Set(), days: new Set() });
const HOURS = [
  [0, 0, 0],
  [0, 0, 1],
  [2, 59, 59],
  [3, 30, 0],
  [4, 0, 0],
  [12, 0, 0],
  [23, 59, 59],
];
test('the app follows the rules over random days, reloads and clock changes', () => {
  for (let seed = 1; seed <= 16; seed++) {
    const r = random(seed),
      int = (n) => Math.floor(r() * n),
      pick = (a) => a[int(a.length)];
    // Fiecare serie trece prin schimbarea orei de primăvară sau de toamnă.
    const start = seed % 2 ? [2026, 2, 26] : [2026, 9, 22];
    let offset = 0,
      app = boot({ clock: { now: at(...start, 12) } }),
      model = empty();
    const { clock, storage } = app;
    const log = () => model.days.add(serial(day(clock.now)));
    for (let n = 1; n <= 30; n++) {
      offset += r() < 0.1 ? -int(3) : r() < 0.2 ? 2 : int(2);
      clock.now = at(start[0], start[1], start[2] + offset, ...pick(HOURS));
      const action = r(),
        where = `seed ${seed}, step ${n}, ${new Date(clock.now)}`;
      if (action < 0.75) {
        const p = pick(m1.slice(0, 14)),
          open = model.open[p.id] ?? { errors: 0, hints: 0 };
        app.session([p.id], { rev: 1 });
        for (let k = r() < 0.6 ? 0 : 1 + int(2); k; k--) {
          app.do('hint');
          open.hints++;
        }
        const finished = r() < 0.75,
          ok = r() < 0.8;
        let lost = false;
        if (r() < 0.35) {
          app.play(wrongMove(p));
          open.errors++;
          // A doua greșeală încheie exercițiul, chiar dacă prima e dinainte de întrerupere.
          lost = open.errors > 1;
          if (!lost) app.do('retry');
        }
        // Exercițiul se poate termina după miezul nopții.
        if (!lost) clock.now += int(3) * 1000;
        if (finished || lost) {
          if (!lost) ok ? app.play(p.m) : app.do('give');
          delete model.open[p.id];
          const today = serial(day(clock.now));
          (model.attempts[p.id] ??= []).push({ ...open, ok: ok && !lost, day: today });
          log();
        } else {
          app.do('quit');
          model.open[p.id] = open;
        }
      } else if (action < 0.9) {
        const l = pick(lessons);
        app.go('deschideri');
        app.do('les', l.id);
        for (let k = 0; k < l.l.length; k += 2) app.play(l.l[k]);
        model.lessons.add(l.id);
        log();
      } else if (action < 0.98) app = boot({ clock, storage });
      else {
        app.wipe();
        model = empty();
      }
      check(app, model, where);
    }
  }
});

test('leaving before the answer to the second mistake does not buy a paid third attempt', () => {
  // Aici negrul răspunde după o pauză: atunci poate pleca elevul.
  const p = m1.find((q) => Object.keys(q.x).length),
    [u] = Object.keys(p.x);
  for (const leave of ['the close button', 'a reload']) {
    let app = boot();
    app.session([p.id], { rev: 1 });
    app.play(u);
    app.do('retry');
    // Fără flush: negrul încă nu a răspuns.
    assert(app.context.board.move(u.slice(0, 2), u.slice(2, 4)));
    if (leave === 'a reload') app = boot({ storage: app.storage });
    else app.do('quit');
    app.session([p.id], { rev: 1 });
    app.play(p.m);
    assert(app.elements['#msg'].textContent.startsWith('Bravo!'), leave);
    assert(app.screen('acasa').includes('>0 din 150 '), leave);
    assert(app.screen('acasa').includes('Mai bine poimâine'), leave);
    assert(app.screen('progres').includes('<b>1</b>greșite'), leave);
  }
});

test('each second around midnight and the clock changes belongs to its own day', () => {
  for (const [y, m, d] of [
    [2026, 2, 28],
    [2026, 2, 29],
    [2026, 9, 24],
    [2026, 9, 25],
    [2026, 11, 31],
  ])
    for (const after of [0, 1]) {
      const name = day(at(y, m, d + after, 12)),
        now = after ? at(y, m, d + 1) : at(y, m, d, 23, 59, 59),
        app = boot({ clock: { now } });
      app.session([id], { rev: 1 });
      app.do('give');
      assert.equal(app.saved('sahT1')[id].d, name);
      assert.deepEqual(app.saved('sahLog'), { [name]: 1 });
      app.clock.now = at(y, m, d + after + 1, 23, 59, 59);
      assert(app.screen('acasa').includes('Mai bine mâine'), name);
      app.clock.now += 1000;
      assert(app.screen('acasa').includes('1 problemă de refăcut'), name);
    }
});

test('a clock set backwards does not hide a mistake', () => {
  const app = boot({ clock: { now: at(2030, 0, 1, 12) } });
  app.session([id], { rev: 1 });
  app.do('give');
  app.clock.now = at(2026, 5, 10, 12);
  assert(app.screen('acasa').includes('1 problemă de refăcut'));
  app.session([id], { rev: 1 });
  app.play(m1[0].m);
  assert(app.screen('acasa').includes('Nimic de refăcut'));
});

test('a clock set backwards during an exercise does not save negative time', () => {
  const app = boot();
  app.session([id], { rev: 1 });
  app.clock.now -= 3600e3;
  app.play(m1[0].m);
  assert.equal(app.saved('sahT1')[id].t, 0);
  assert.equal(app.saved('sahT1')[id].seconds, 0);
});

test('old saves keep their points', () => {
  const sahT1 = {
    [m1[0].id]: { s: 2, t: 4, d: '2025-01-01' },
    [m1[1].id]: { s: 1, t: 30, d: '2025-01-01' },
  };
  const app = boot({
    storage: { sahT1: JSON.stringify(sahT1), mat2s1: JSON.stringify({ [m1[2].id]: 1, gone: 1 }) },
  });
  assert(app.screen('acasa').includes('>20 din 150 '));
  assert(app.screen('acasa').includes('1 problemă de refăcut'));
  // O reluare nu scade punctele, nici la un rezultat din mat2s1.
  for (const p of m1.slice(0, 3)) {
    app.session([p.id], { rev: 1 });
    app.do('give');
  }
  assert(app.screen('acasa').includes('>20 din 150 '));
  assert(boot({ storage: app.storage }).screen('acasa').includes('>20 din 150 '));
});

const BAD = [null, true, -1, 1.5, Infinity, 7, '', 'x', [], [1], {}, { a: 1 }];
// JSON nu are Infinity, dar 1e999 se citește așa.
const json = (v) => JSON.stringify(v, (k, x) => (x === Infinity ? '#' : x)).replaceAll('"#"', '1e999');
const healthy = async (storage) => {
  const where = JSON.stringify(storage),
    app = boot({ storage });
  const text = ['acasa', 'lectii', 'deschideri', 'progres', 'parinte', 'joaca'].map(app.screen);
  const shown = text.join() + (await app.report());
  assert(!/NaN|undefined|null|\[object|Infinity/.test(shown), where);
  for (const p of m1.slice(0, BAD.length)) {
    app.session([p.id], { rev: 1 });
    app.do('hint');
    app.play(p.m);
    const r = app.saved('sahT1')[p.id];
    for (const k of ['t', 'errors', 'hints', 'reveals', 'solves', 'seconds'])
      assert(Number.isFinite(r[k]) && r[k] >= 0, `${where}: saved ${p.id} ${k} ${r[k]}`);
    assert([0, 1, 2].includes(r.first) && [1, 2].includes(r.s), where);
  }
  const log = app.saved('sahLog');
  for (const k in log) assert(log[k] > 0, `${where}: saved ${k} ${log[k]}`);
};
test('corrupt values under every key do not break points, dates or saving', async (t) => {
  const today = day(at(2026, 5, 10, 12));
  const result = {
    s: 1,
    first: 1,
    t: 5,
    d: today,
    review: true,
    errors: 1,
    hints: 0,
    reveals: 0,
    solves: 1,
    seconds: 5,
    partial: false,
    o: 0,
  };
  const game = { pgn: '1. e4', me: 'w', lv: 0, over: false, logged: false };
  // Pornirea aplicației e lentă, așa că fiecare valoare stricată stă la alt exercițiu.
  const each = (keys, f = (v) => v) => Object.fromEntries(BAD.map((v, i) => [keys[i], f(v)]));
  const exercises = m1.map((p) => p.id),
    days = BAD.map((_, i) => day(at(2026, 5, 10 - i, 12)));
  const saves = {
    sahT1: Object.keys(result).map((f) => each(exercises, (v) => ({ ...result, [f]: v }))),
    sahPending: ['errors', 'hints'].map((f) =>
      each(exercises, (v) => ({ errors: 1, hints: 1, [f]: v })),
    ),
    sahLog: [each(days), ...BAD.map((best) => ({ best }))],
    sahLec: [each(lessonIds)],
    sahOpt: BAD.map((v) => ({ sound: v, board: v })),
    sahJoc: BAD.flatMap((v) => [
      { ...game, pgn: v },
      { pgn: game.pgn, me: v, lv: v, over: v, logged: v },
      { pgn: game.pgn, level: v },
    ]),
    mat2s1: [each(exercises)],
  };
  for (const key in saves)
    await t.test(key, async () => {
      for (const save of saves[key]) await healthy({ [key]: json(save) });
    });
  await t.test('whole values', async () => {
    for (const raw of ['', '{', 'undefined', ...BAD.map(json)])
      await healthy(Object.fromEntries(Object.keys(saves).map((key) => [key, raw])));
  });
  await t.test('several fields of one result', () =>
    healthy({ sahT1: json({ [id]: { ...result, t: 'x', seconds: 'x', solves: 2 } }) }),
  );
  await t.test('numbers too large to add up', async () => {
    const big = { errors: 1e308, hints: 1e308, reveals: 1e308, solves: 1, seconds: 1e308 },
      ex = vm.runInContext('TACTICS[0].ex', base.context);
    await healthy({
      sahT1: json(Object.fromEntries(ex.map((x) => [x, { ...result, ...big }]))),
      sahPending: json(Object.fromEntries(ex.map((x) => [x, big]))),
      sahLog: json({ [today]: 1e308 }),
    });
  });
});

test('a mistake with a corrupt date still comes back', () => {
  for (const d of ['x', 5, null, {}]) {
    const app = boot({ storage: { sahT1: JSON.stringify({ [id]: { s: 0, d } }) } });
    assert(app.screen('acasa').includes('1 problemă de refăcut'), JSON.stringify(d));
  }
});

test('a saved count that is not a whole number is dropped, and a time may have a fraction', async () => {
  const today = day(at(2026, 5, 10, 12)),
    [ex] = vm.runInContext('TACTICS[0].ex', base.context),
    broken = { errors: 1.5, hints: 1.5, reveals: 1.5, solves: 1.5 },
    app = boot({
      storage: {
        sahT1: json({ [ex]: { s: 2, d: today, t: 2.5, seconds: 2.5, ...broken } }),
        sahPending: json({ [id]: { errors: 0.5, hints: 1 } }),
        sahLog: json({ [today]: 1.5 }),
      },
    });
  app.session([id], { rev: 1 });
  assert(app.elements['#pips'].textContent.endsWith(' 2 șanse'), app.elements['#pips'].textContent);
  assert(app.screen('progres').includes('Azi: 0 lucruri făcute'));
  const report = await app.report();
  assert(report.includes('Greșeli 0 · Indicii 0 · Soluții cerute 0\nTimp mediu pe rezolvare 3 s'));
  assert(report.includes('(în curs: greșeli 0 · indicii 1)'));
});

test('unknown ids give no points and stay saved', () => {
  const app = boot({
    storage: {
      sahT1: '{"gone":{"s":2,"t":1,"d":"2026-01-01"}}',
      sahLec: '{"gone":"2026-01-01"}',
      sahPending: '{"gone":{"errors":1,"hints":0}}',
    },
  });
  assert(app.screen('acasa').includes('>0 din 150 '));
  assert(app.screen('acasa').includes('Nimic de refăcut'));
  app.session([id], { rev: 1 });
  app.play(m1[0].m);
  assert.equal(app.saved('sahT1').gone.s, 2);
});

test('a broken board colour falls back to the first one', () => {
  for (const board of [7, -1, 1.5, 'x', 'length', '__proto__', [1], null]) {
    const app = boot({ storage: { sahOpt: json({ board }) } }),
      where = json(board);
    assert(app.screen('parinte').includes('data-a="brd:0" aria-pressed="true"'), where);
    assert.equal(app.colours['--lt'], '#f4f5f6', where);
    assert.equal(app.colours['--dk'], '#b3bac1', where);
  }
});

test('the home screen offers only a game that can continue', () => {
  const shown = (pgn) =>
    boot({ storage: { sahJoc: JSON.stringify({ pgn, me: 'w', lv: 0 }) } })
      .screen('acasa')
      .includes('Ai una începută');
  assert(shown('1. e4 e5'));
  for (const pgn of [5, {}, [1], '', 'x', '1. e5', '1. f3 e5 2. g4 Qh4#'])
    assert(!shown(pgn), JSON.stringify(pgn));
});

test('deleting results during an open exercise', () => {
  const app = boot();
  app.session([m1[1].id], { rev: 1 });
  app.play(m1[1].m);
  app.session([id], { rev: 1 });
  app.do('hint');
  app.wipe();
  app.flush();
  assert(app.screen('acasa').includes('>0 din 150 '));
  for (const k of ['sahT1', 'sahPending', 'sahLog', 'sahLec']) assert.deepEqual(app.saved(k), {}, k);
});

test('deleting results tells the truth when the browser refuses', () => {
  const storage = { sahT1: json({ [id]: { s: 2, t: 1, d: '2026-06-09' } }) };
  const refuse = () => {
    throw new Error('SecurityError');
  };
  const localStorage = { getItem: (k) => storage[k] ?? null, setItem: refuse, removeItem: refuse };
  const app = boot({ localStorage });
  app.wipe();
  assert.equal(
    app.elements['#rep'].textContent,
    'Nu am putut șterge toate rezultatele. Încearcă din nou.',
  );
  assert(app.screen('acasa').includes('>10 din 150 '), 'the results are still there');
  localStorage.setItem = (k, v) => (storage[k] = v);
  localStorage.removeItem = (k) => delete storage[k];
  app.wipe();
  assert.equal(app.elements['#rep'].textContent, 'Rezultatele au fost șterse.');
  assert(boot({ localStorage }).screen('acasa').includes('>0 din 150 '));
});

test('deleting results in another tab does not bring them back', () => {
  const storage = {},
    tabs = [],
    first = boot({ storage, tabs });
  first.session([m1[1].id], { rev: 1 });
  first.play(m1[1].m);
  first.session([id], { rev: 1 });
  boot({ storage, tabs }).wipe();
  first.play(m1[0].m);
  assert.deepEqual(Object.keys(first.saved('sahT1')), [id]);
  assert(boot({ storage }).screen('acasa').includes('>10 din 150 '));
});

test('the end screen counts the points gained in this series', () => {
  const storage = {},
    tabs = [],
    [a, b, c] = m1;
  const [app, other] = [boot({ storage, tabs }), boot({ storage, tabs })],
    end = () => {
      app.do('next');
      return app.elements['#m'].textContent;
    };
  app.session([a.id, b.id, c.id], {});
  app.play(a.m);
  app.do('quit');
  // O zi reluată numără și ce era deja făcut în serie.
  app.session([a.id, b.id, c.id], {});
  app.play(b.m);
  app.do('next');
  app.do('hint');
  app.play(c.m);
  assert.match(end(), /3din prima.*\+25de puncte/);
  // Reluarea nu aduce puncte. Ștergerea din altă filă nu le scade.
  app.session([a.id, b.id], { rev: 1 });
  app.play(a.m);
  other.wipe();
  app.do('next');
  app.play(b.m);
  assert.match(end(), /\+10puncte/);
  assert(app.screen('acasa').includes('>10 din 150 '));
});

test('two open tabs keep the results of both', () => {
  const storage = {},
    tabs = [];
  for (const _ of 'ab') boot({ storage, tabs });
  tabs.forEach((tab, i) => tab.session([m1[i].id], { rev: 1 }));
  tabs.forEach((tab, i) => tab.play(m1[i].m));
  assert(boot({ storage }).screen('acasa').includes('>20 din 150 '));
});

test('two open tabs keep the settings of both', () => {
  const storage = {},
    tabs = [];
  for (const _ of 'ab') boot({ storage, tabs }).go('parinte');
  tabs[0].do('snd', undefined, tabs[0].context.document.createElement('button'));
  tabs[1].do('brd', '1');
  for (const tab of [...tabs, boot({ storage })]) {
    const screen = tab.screen('parinte');
    assert(screen.includes('Sunet oprit'));
    assert(screen.includes('data-a="brd:1" aria-pressed="true"'));
    assert.equal(tab.colours['--dk'], '#b58863');
  }
});

test('two open tabs continue the same robot game', () => {
  const storage = { sahJoc: JSON.stringify({ pgn: '1. e4 e5', me: 'w', lv: 0 }) },
    tabs = [];
  for (const _ of 'ab') boot({ storage, tabs }).go('joaca');
  const [first, second] = tabs;
  // Fără flush: robotul încă nu a răspuns.
  assert(first.context.board.move('g1', 'f3'));
  assert.match(second.elements['#mv'].textContent, /Cf3/, 'the other tab shows the move');
  assert(!second.context.board.move('d2', 'd4'), 'the robot is to move there too');
  second.level('1');
  const { pgn, level } = first.saved('sahJoc');
  assert.match(pgn, /1\. e4 e5 2\. Nf3$/);
  assert.equal(level, 1);
  second.go('acasa');
  first.do('new', 'b');
  assert.equal(second.context.document.title, 'Acasă – Antrenament de șah');
  // Robotul albului mută doar în fila în care partida e deschisă.
  for (let i = 0; i < 300; i++) second.flush();
  assert.equal(first.saved('sahJoc').pgn, '');
  second.go('joaca');
  second.level('2');
  assert.deepEqual([second.saved('sahJoc').me, second.saved('sahJoc').pgn], ['b', '']);
});

test('two open tabs count the chances of an exercise together', () => {
  for (const [action, points] of [
    [(tab) => tab.play(wrongMove(m1[0])), 5],
    [(tab) => tab.do('hint'), 5],
  ]) {
    const storage = {},
      tabs = [];
    for (const _ of 'ab') boot({ storage, tabs }).session([id], { rev: 1 });
    action(tabs[1]);
    tabs[0].play(m1[0].m);
    assert(tabs[0].elements['#msg'].textContent.startsWith('Bravo!'));
    assert(tabs[0].screen('acasa').includes(`>${points} din 150 `));
    assert.deepEqual(tabs[0].saved('sahPending'), {});
  }
});

test('two tabs with the same exercise count each mistake, hint and result once', () => {
  // Aici negrul răspunde după o pauză: atunci poate lucra elevul în cealaltă filă.
  const list = m1.filter((p) => Object.keys(p.x).length).slice(0, 3),
    storage = {},
    tabs = [],
    clock = { now: at(2026, 5, 10, 12) },
    today = serial(day(clock.now));
  for (const _ of 'ab') boot({ storage, tabs, clock });
  for (let seed = 1; seed <= 60; seed++) {
    const r = random(seed),
      p = list[seed % list.length],
      [u] = Object.keys(p.x),
      attempts = [],
      done = new Set();
    let open = { errors: 0, hints: 0 };
    tabs[0].wipe();
    for (const tab of tabs) tab.session([p.id], { rev: 1 });
    const finish = (tab, ok, revealed) => {
      attempts.push({ ...open, ok, revealed, seconds: 0, day: today });
      open = { errors: 0, hints: 0 };
      done.add(tab);
    };
    // Greșeala se notează la mutare, iar șansele se numără după răspunsul negrului.
    const reply = (tab) => {
      tab.waiting = false;
      tab.flush();
      if (open.errors > 1) finish(tab, false, false);
      else tab.wrong = true;
    };
    for (let n = 1; n <= 25; n++) {
      const tab = tabs[Math.floor(r() * 2)],
        action = r();
      if (tab.waiting) reply(tab);
      else if (done.has(tab) || action < 0.1) {
        tab.do('quit');
        tab.session([p.id], { rev: 1 });
        done.delete(tab);
        tab.wrong = false;
      } else if (tab.wrong) {
        tab.do('retry');
        tab.wrong = false;
      } else if (action < 0.35) {
        tab.do('hint');
        open.hints++;
      } else if (action < 0.75) {
        assert(tab.context.board.move(u.slice(0, 2), u.slice(2, 4)));
        open.errors++;
        tab.waiting = true;
        if (r() < 0.5) reply(tab);
      } else if (action < 0.9) {
        tab.play(p.m);
        finish(tab, true, false);
      } else {
        tab.do('give');
        finish(tab, false, true);
      }
      const where = `seed ${seed}, step ${n}`,
        chances = open.errors ? 'o șansă' : '2 șanse';
      assert.deepEqual(
        tab.saved('sahPending'),
        open.errors || open.hints ? { [p.id]: open } : {},
        where,
      );
      for (const [i, { elements }] of tabs.entries()) {
        const message = elements['#msg'].textContent;
        if (!done.has(tabs[i])) assert(elements['#pips'].textContent.endsWith(chances), where);
        assert.equal(message.includes(`Mai ai ${chances}.`), !!tabs[i].wrong, where + message);
      }
      if (!attempts.length) continue;
      const got = tab.saved('sahT1')[p.id],
        want = expected(attempts);
      for (const k of ['first', 'errors', 'hints', 'reveals', 'solves'])
        assert.equal(got[k], want[k], `${where}: ${k}`);
      assert.deepEqual(tab.saved('sahLog'), { [day(clock.now)]: attempts.length }, where);
    }
    for (const tab of tabs) {
      tab.flush();
      tab.waiting = tab.wrong = false;
    }
  }
});

test('work in another tab on another exercise does not announce the message again', () => {
  for (const action of ['hint', 'give']) {
    const app = boot();
    app.session([id], { rev: 1 });
    app.do(action);
    app.elements['#msg'].innerHTML = 'same message';
    app.storage.sahPending = json({ ...app.saved('sahPending'), gone: { errors: 1, hints: 0 } });
    app.storageEvent('sahPending');
    assert.equal(app.elements['#msg'].innerHTML, 'same message', action);
  }
});

test('a mistake made before the results are deleted in another tab still counts', () => {
  for (const repeated of [false, true]) {
    const storage = {},
      tabs = [],
      app = boot({ storage, tabs });
    app.session([id], { rev: 1 });
    if (repeated) {
      app.play(m1[0].m);
      app.do('redo');
    }
    app.play(wrongMove(m1[0]));
    boot({ storage, tabs }).wipe();
    assert(app.elements['#pips'].textContent.endsWith('o șansă'));
    app.do('retry');
    app.play(m1[0].m);
    assert(app.screen('acasa').includes('>5 din 150 '));
  }
});

test('storage cleared in another tab clears this one', () => {
  const app = boot();
  app.session([id], { rev: 1 });
  app.play(m1[0].m);
  for (const k in app.storage) delete app.storage[k];
  app.storageEvent(null);
  assert(app.screen('acasa').includes('>0 din 150 '));
  app.storage.sahJoc = json({ pgn: '1. e4 e5', me: 'w', lv: 0 });
  app.storageEvent('sahJoc');
  app.go('joaca');
  assert.match(app.elements['#mv'].textContent, /e4/);
  delete app.storage.sahJoc;
  app.storageEvent(null);
  assert.doesNotMatch(app.elements['#mv'].textContent, /e4/);
});

test('a failed save is announced once and does not stop play', () => {
  const full = () => {
    throw new Error('QuotaExceededError');
  };
  for (const getItem of [() => null, full]) {
    const app = boot({ localStorage: { getItem, setItem: full, removeItem: full } });
    assert.equal(app.added.length, 0);
    app.session([id], { rev: 1 });
    app.do('hint');
    assert.equal(app.added.length, 1);
    const [notice] = app.added;
    assert.equal(notice.attributes.role, 'status');
    assert.equal(notice.textContent, '', 'the live region exists before its text');
    app.flush();
    assert.equal(notice.textContent, 'Nu pot salva progresul, spune unui părinte.');
    app.play(m1[0].m);
    assert(app.elements['#msg'].textContent.startsWith('Bravo!'));
    assert.equal(app.added.length, 1);
    assert(app.screen('acasa').includes('>5 din 150 '));
  }
  const app = boot();
  app.session([id], { rev: 1 });
  app.play(m1[0].m);
  assert.equal(app.added.length, 0);
});

test('the notice of a failed save goes away only when everything is saved', () => {
  const storage = {};
  let refused = ['sahT1'];
  const localStorage = {
    getItem: (k) => storage[k] ?? null,
    setItem(k, v) {
      if (refused.includes(k)) throw new Error('QuotaExceededError');
      storage[k] = v;
    },
    removeItem: (k) => delete storage[k],
  };
  const app = boot({ localStorage }),
    notices = () => (app.flush(), app.added.map((notice) => notice.textContent)),
    shown = ['Nu pot salva progresul, spune unui părinte.'];
  app.session([id], { rev: 1 });
  app.play(m1[0].m);
  assert(storage.sahLog, 'a smaller value is saved');
  assert.deepEqual(notices(), shown, 'the result is not saved yet');
  // Orice salvare o încearcă iar și pe cea care nu a mers.
  refused = [];
  app.session([m1[1].id], { rev: 1 });
  app.do('hint');
  assert.deepEqual(notices(), []);
  assert(boot({ localStorage }).screen('acasa').includes('>10 din 150 '));
  refused = ['sahPending'];
  app.do('hint');
  assert.deepEqual(notices(), shown, 'a later failure shows it again');
  refused = [];
  app.wipe();
  assert.deepEqual(notices(), [], 'after deleting there is nothing left to save');
  assert(boot({ localStorage }).screen('acasa').includes('>0 din 150 '));
});

test('progress that could not be saved survives a save in another tab', () => {
  const old = m1[2].id;
  for (const wiped of [false, true]) {
    const storage = { sahT1: json({ [old]: { s: 1, first: 2, d: TODAY } }) },
      tabs = [];
    let full = true;
    const tab = (refuses) =>
      boot({
        tabs,
        localStorage: {
          getItem: (k) => storage[k] ?? null,
          setItem(k, v) {
            if (refuses && full) throw new Error('QuotaExceededError');
            storage[k] = v;
            for (const other of tabs) if (other !== tabs[+!refuses]) other.storageEvent(k);
          },
          removeItem: (k) => delete storage[k],
        },
      });
    const first = tab(true),
      second = tab(false),
      solve = (app, { id, m }) => (app.session([id], { rev: 1 }), app.play(m));
    solve(first, m1[0]);
    if (wiped) second.wipe();
    solve(second, m1[1]);
    assert.equal(first.added.length, 1, 'the notice stays while something is not saved');
    full = false;
    first.session([m1[3].id], { rev: 1 });
    first.do('hint');
    assert.equal(first.added.length, 0);
    // Ce a șters cealaltă filă rămâne șters.
    const all = [m1[0].id, m1[1].id, ...(wiped ? [] : [old])].sort();
    assert.deepEqual(Object.keys(JSON.parse(storage.sahT1)).sort(), all);
    assert.deepEqual(Object.keys(second.context.api.state.results).sort(), all);
  }
});

test('a game that could not be saved survives a save of something else in another tab', () => {
  const full = () => {
    throw new Error('QuotaExceededError');
  };
  const app = boot({ localStorage: { getItem: () => null, setItem: full, removeItem: full } });
  app.go('joaca');
  assert(app.context.board.move('e2', 'e4'));
  app.storageEvent('sahLog');
  app.go('acasa');
  app.go('joaca');
  assert.match(app.elements['#mv'].textContent, /e4/);
});

// Anunțul e lipit de sus cât ține body. Cu body cât ecranul, el dispare pe un ecran lung derulat.
test('the notice of a failed save stays on screen in a long page', () => {
  const css = fs.readFileSync('styles.css', 'utf8');
  assert.match(css, /\.nosave\{position:sticky;top:0;/);
  for (const [, selector, rules] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g))
    if (/(^|[\s,])(html|body)(?=[\s,]|$)/.test(selector)) assert.doesNotMatch(rules, /(^|;)height:/);
});

test('the parent screen announces its messages and keeps the pressed button', async () => {
  const app = boot();
  assert.match(app.screen('parinte'), /<p id="rep"[^>]* aria-live="polite"/);
  app.elements['#m'].innerHTML = 'same screen';
  const button = app.context.document.createElement('button');
  app.do('snd', undefined, button);
  assert.equal(button.textContent, 'Sunet oprit');
  assert.equal(button.attributes['aria-pressed'], false);
  assert.equal(app.saved('sahOpt').sound, 0);
  app.do('brd', '1');
  assert.deepEqual(
    [0, 1, 2].map((i) => app.elements[`[data-a="brd:${i}"]`].attributes['aria-pressed']),
    [false, true, false],
  );
  assert.equal(app.saved('sahOpt').board, 1);
  app.do('wipe', '', button);
  app.do('wipe', '', button);
  assert.equal(button.textContent, 'Șterge rezultatele');
  assert.equal(app.elements['#rep'].textContent, 'Rezultatele au fost șterse.');
  assert.equal(app.elements['#m'].innerHTML, 'same screen');
  app.do('wipe', '', button);
  assert.equal(button.textContent, 'Sigur? Apasă din nou');
});

test('a new screen gets the focus on its heading and its own title', () => {
  const app = boot(),
    { document } = app.context;
  assert.equal(document.title, 'Lecții – Antrenament de șah');
  assert.equal(document.focused, undefined, 'the page does not take the focus when it opens');
  const titles = new Set();
  const check = (heading, title = heading) => {
    const [h, options] = document.focused;
    assert.equal(h.textContent, heading);
    assert.equal(h.tabIndex, -1);
    assert.equal(options.preventScroll, true);
    assert.equal(document.title, title + ' – Antrenament de șah');
    titles.add(title);
  };
  app.go('acasa');
  check('Scara', 'Acasă');
  for (const [name, heading] of [
    ['deschideri', 'Deschideri'],
    ['joaca', 'Joacă o partidă'],
    ['progres', 'Nivel: Pion'],
    ['parinte', 'Pentru părinte'],
    ['lectii', 'Lecții'],
  ]) {
    app.go(name);
    check(heading);
  }
  app.do('les', 'furculita');
  check('Furculița');
  app.session([id], { rev: 1 });
  check('', 'Exerciții');
  assert.equal(titles.size, 8);
});

test('points take "de" when the last two digits are 00 or 20 to 99', () => {
  const screen = (n, name) => {
    const sahLec = Object.fromEntries(lessonIds.slice(0, n).map((x) => [x, '2026-06-01']));
    return boot({ storage: { sahLec: JSON.stringify(sahLec) } }).screen(name);
  };
  assert(screen(0, 'acasa').includes('>0 din 150 de puncte<'));
  for (const [n, points] of [
    [0, '0 puncte'],
    [1, '10 puncte'],
    [2, '20 de puncte'],
    [10, '100 de puncte'],
    [11, '110 puncte'],
    [12, '120 de puncte'],
  ])
    assert(screen(n, 'progres').includes(`>${points}. `), points);
});

test('the report copied after leaving the parent screen raises no error', async () => {
  const app = boot();
  let copied;
  app.context.navigator = {
    clipboard: { writeText: () => new Promise((done) => (copied = done)) },
  };
  app.go('parinte');
  const copy = app.do('copy');
  app.go('acasa');
  const { document } = app.context,
    find = document.querySelector;
  document.querySelector = (s) => (s === '#rep' ? null : find(s));
  copied();
  await copy;
});

// Ce văd copilul și părintele din rezultatele salvate.
const { TACTICS, OPENINGS, WEEKS } = vm.runInContext('({ TACTICS, OPENINGS, WEEKS })', base.context);
const TODAY = '2026-06-10';
const saved = (first, more) => ({
  first,
  s: first,
  t: 10,
  d: TODAY,
  review: first < 2,
  errors: 0,
  hints: 0,
  reveals: 0,
  solves: 1,
  seconds: 10,
  partial: false,
  ...more,
});
const all = (ids, result) => Object.fromEntries(ids.map((x) => [x, result]));
const open = (storage) =>
  boot({ storage: Object.fromEntries(Object.entries(storage).map(([k, v]) => [k, json(v)])) });
const text = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('each level starts at its own number of points', () => {
  const ids = Object.keys(base.P);
  LEVELS.slice(1).forEach(([name, from], i) => {
    const level = (n) => open({ sahT1: all(ids.slice(0, n), saved(2)) }).screen('progres');
    assert(level(from / 10).includes(`Nivel: ${name}<`), name);
    assert(level(from / 10 - 1).includes(`Nivel: ${LEVELS[i][0]}<`), 'before ' + name);
  });
});

test('each badge comes with its own condition', () => {
  const contest = WEEKS[1].d[4].p.map((p) => p.id),
    week = (w) => WEEKS[w].d.flatMap((d) => d.p.map((p) => p.id)),
    ten = m1.slice(0, 10).map((p) => p.id),
    won = (sahT1, name) => open({ sahT1 }).screen('progres').includes(`${name}</b><br>O ai`);
  assert(won(all(ten, saved(2)), '10 din prima'));
  assert(!won(all(ten.slice(1), saved(2)), '10 din prima'));
  assert(!won({ ...all(ten, saved(2)), [ten[0]]: saved(1) }, '10 din prima'));
  // Săptămâna e gata și cu greșeli. Concursul fără greș, nu.
  assert(won(all(week(1), saved(0)), 'Săptămâna 2 gata'));
  assert(!won(all(week(0), saved(2)), 'Săptămâna 2 gata'));
  assert(!won(all(week(1).slice(1), saved(2)), 'Săptămâna 2 gata'));
  assert(won(all(contest, saved(2)), 'Concurs fără greș'));
  assert(!won({ ...all(contest, saved(2)), [contest[0]]: saved(1) }, 'Concurs fără greș'));
  // Toate înseamnă și pionii, și maturile, și deschiderile.
  const learned = (ids) => text(open({ sahLec: all(ids, TODAY) }).screen('progres'));
  assert.match(learned(lessonIds), /Toate lecțiile O ai/);
  for (const x of lessonIds)
    assert.match(learned(lessonIds.filter((y) => y !== x)), /Toate lecțiile Încă nu/, x);
});

test('a result that is not a number brings no points', () => {
  assert(open({ sahT1: { [id]: saved(2, { s: '2' }) } }).screen('acasa').includes('>0 din 150 '));
});

test('results of the first version of the app stay out of the statistics', () => {
  const screen = text(open({ mat2s1: { [id]: 1 } }).screen('progres'));
  assert.match(screen, /5 puncte.* 0 din prima 0 din a doua sau cu ajutor 0 greșite/);
  assert.match(screen, /Mat în 1 încă nimic/);
});

test('the report keeps the time of the first solution', async () => {
  const app = boot(),
    [p] = WEEKS[0].d[0].p;
  for (const seconds of [10, 40, 5]) {
    app.session([p.id], { rev: 1 });
    app.clock.now += seconds * 1000;
    app.play(p.m);
    assert((await app.report()).includes('Ziua 1: 1 din prima 10s, 2 nefăcută'));
  }
});

test('the report does not count a failed exercise as solved', async () => {
  const [lesson] = TACTICS,
    [a, b] = lesson.ex;
  const report = await open({ sahT1: { [a]: saved(2), [b]: saved(0) } }).report();
  assert(report.includes(`${lesson.n} — 1/${lesson.ex.length} rezolvate\nDin prima 1/2 (50%)`));
});

test('the report and a new solution read a damaged save in the same way', async () => {
  const a = TACTICS.flatMap((l) => l.ex).find((x) => base.P[x].k === 'm1');
  // The first solution took 50 seconds. The broken field is lost.
  for (const damage of [{ seconds: 'x' }, { solves: 'x' }]) {
    const app = open({ sahT1: { [a]: { ...saved(2), t: 50, solves: 1, seconds: 50, ...damage } } });
    assert((await app.report()).includes('Timp mediu pe rezolvare 50 s'), JSON.stringify(damage));
    app.session([a], { rev: 1 });
    app.clock.now += 10e3;
    app.play(base.P[a].m);
    assert((await app.report()).includes('Timp mediu pe rezolvare 30 s'), JSON.stringify(damage));
  }
});

test('a finished game counts once in its day', () => {
  const before = '1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6',
    today = (app) => text(app.screen('progres')).match(/Azi: (.*? făcute?)/)[1];
  const mate = (app) => {
    app.go('joaca');
    assert(app.context.board.move('h5', 'f7'));
    assert.match(app.elements['#msg'].textContent, /Ai câștigat/);
  };
  const app = open({ sahJoc: { pgn: before, me: 'w', lv: 0 } });
  mate(app);
  assert.equal(today(app), '1 lucru făcut');
  app.go('joaca');
  app.level('1');
  app.do('undo');
  mate(app);
  assert.equal(today(app), '1 lucru făcut');
  // O salvare veche spune doar că partida e gata, deci a fost deja numărată.
  const old = open({ sahJoc: { pgn: before + ' 4. Qxf7#', me: 'w', lv: 0, over: true } });
  old.go('joaca');
  old.do('undo');
  mate(old);
  assert.equal(today(old), '0 lucruri făcute');
});

test('the badge for 3 days stays, whatever the clock did', () => {
  const won = (app) => app.screen('progres').includes('3 zile la rând</b><br>O ai'),
    app = boot();
  // Ziua 19 se notează ultima, cu ceasul dat înapoi.
  for (const [date, want] of [
    [20, false],
    [21, false],
    [19, true],
  ]) {
    app.clock.now = at(2026, 5, date, 12);
    app.session([id], { rev: 1 });
    app.do('give');
    assert.equal(won(app), want, 'day ' + date);
  }
  app.clock.now = at(2026, 5, 25, 12);
  assert(won(app), 'a few days later');
  for (const [names, best, want] of [
    // Peste schimbarea orei și peste capătul anului.
    [['2026-03-28', '2026-03-29', '2026-03-30'], undefined, true],
    [['2026-01-02', '2025-12-31', '2026-01-01'], undefined, true],
    [['2026-01-01', '2026-01-02', '2026-01-04'], undefined, false],
    // O salvare veche poate avea numai seria cea mai lungă.
    [['2026-01-01'], 3, true],
    [['2026-01-01'], 2, false],
  ])
    assert.equal(won(open({ sahLog: { ...all(names, 1), best } })), want, `${names} ${best}`);
});

test('the progress screen counts by kind and shows the last 14 days', () => {
  const [a, b, c] = m1.map((p) => p.id),
    tactic = Object.values(base.P).find((p) => p.k === 't').id;
  const app = open({
    sahT1: { [a]: saved(2), [b]: saved(2), [c]: saved(1), [tactic]: saved(0) },
    // 28 mai e a 14-a zi înapoi, cu tot cu azi. 27 mai nu mai apare.
    sahLog: { [TODAY]: 3, '2026-06-08': 1, '2026-05-28': 2, '2026-05-27': 5 },
  });
  const screen = app.screen('progres');
  const kinds = 'Mat în 1 2 din 3 Mat în 2 încă nimic Mat în 3 încă nimic Tactică 0 din 1';
  assert(text(screen).includes(kinds));
  const days = [...screen.matchAll(/<i class="(on|)" title="(\S+): (\d+)">/g)].map((m) => m.slice(1));
  assert.equal(days.length, 14);
  assert.deepEqual(days[0], ['on', '2026-05-28', '2']);
  assert.deepEqual(days[13], ['on', TODAY, '3']);
  assert.deepEqual(
    days.filter(([on]) => on).map(([, name]) => name),
    ['2026-05-28', '2026-06-08', TODAY],
  );
  assert(screen.includes('Azi: 3 lucruri făcute'));
  // Acasă, ultimul punct din șapte e azi.
  const [, dots] = app.screen('acasa').match(/la rând<\/b><span aria-hidden="true">(.*?)<\/span>/);
  assert.equal(dots, ['', '', '', '', 'on', '', 'on'].map((c) => `<i class="${c}"></i>`).join(''));
});

test('a missed exercise counts as done in its day, but not in its lesson', () => {
  const [first] = WEEKS[0].d,
    lesson = TACTICS[0];
  const app = open({
    sahT1: { [first.p[0].id]: saved(0), [lesson.ex[0]]: saved(0), [lesson.ex[1]]: saved(1) },
  });
  const home = text(app.screen('acasa'));
  assert(home.includes('Ai făcut 1 din 7'));
  assert(home.includes(`Ziua 1 ${first.n} 1 din 7`));
  assert(text(app.screen('lectii')).includes(`1 din ${lesson.ex.length} făcute`));
});

test('a finished lesson opens again at its first unsolved exercise', () => {
  const { id: lesson, ex } = TACTICS[0],
    sahT1 = { ...all(ex, saved(1)), [ex[2]]: saved(0) },
    app = open({ sahT1 });
  app.session(ex, { lesson });
  assert.equal(app.elements['#pn'].textContent, `3 din ${ex.length}`);
});

test('the review opens only the exercises that are due', () => {
  const [a, b] = m1,
    app = open({ sahT1: { [a.id]: saved(0), [b.id]: saved(0, { d: '2026-06-08' }) } });
  assert(app.screen('acasa').includes('1 problemă de refăcut'));
  app.do('rev');
  assert.equal(app.elements['#pn'].textContent, '1 din 1');
  app.play(b.m);
  assert(app.elements['#msg'].textContent.startsWith('Bravo!'));
});

test('the end screen tells a first try from a repeated one', () => {
  const [a, b] = m1,
    app = boot(),
    series = (give) => {
      app.session([a.id, b.id], { rev: 1 });
      give ? app.do('give') : app.play(a.m);
      app.do('next');
      app.play(b.m);
      app.do('next');
      return text(app.elements['#m'].innerHTML);
    };
  assert.match(series(true), /1\/2 din prima \+10 puncte .*Mai ai de făcut la „Refă greșelile”\./);
  app.clock.now = at(2026, 5, 12, 12);
  assert.match(series(false), /0\/2 din prima \+0 puncte .*Acum ia o pauză\. Pe mâine!/);
});

test('an exercise left open for an hour counts 15 minutes', async () => {
  const app = boot();
  app.session([id], { rev: 1 });
  app.clock.now += 3600e3;
  app.play(m1[0].m);
  assert((await app.report()).includes('1 din prima 900s'));
});

test('the copied report matches the saved results', async () => {
  const lesson = TACTICS[0],
    [w1, w2, w3, w4, w5] = WEEKS[0].d[0].p.map((p) => p.id),
    [e1, e2, e3, e4] = lesson.ex;
  const app = open({
    sahT1: {
      [w1]: saved(2),
      [w2]: saved(1, { t: 20 }),
      // Ratată prima dată, apoi rezolvată.
      [w3]: saved(0, { s: 1, t: 30 }),
      [e1]: saved(2),
      // Salvare veche, fără numărul de rezolvări.
      [e2]: { s: 2, t: 50, d: '2026-06-01' },
      [e3]: saved(0, { s: 1, errors: 2, hints: 1, reveals: 1, seconds: 30 }),
    },
    mat2s1: { [w4]: 1, [w1]: 1 },
    sahPending: { [w5]: { errors: 1, hints: 2 }, [e4]: { errors: 1, hints: 3 } },
    sahLec: { [lesson.id]: TODAY, [OPENINGS[0].id]: TODAY },
  });
  const report = await app.report();
  for (const part of [
    'Ziua 1: 1 din prima 10s, 2 a doua/indiciu 20s, 3 ratată 30s, 4 rezolvată (versiunea veche), ' +
      '5 nefăcută (în curs: greșeli 1 · indicii 2), 6 nefăcută',
    `\nLecții: ${lesson.n}\nRege și pion: niciuna\nMat regelui singur: niciunul\nDeschideri: ${OPENINGS[0].n}\n`,
    [
      `${lesson.n} — 3/${lesson.ex.length} rezolvate`,
      'Din prima 2/3 (67%)',
      'Greșeli 2 · Indicii 1 · Soluții cerute 1',
      'Timp mediu pe rezolvare 30 s · De reluat 1',
      'Exerciții în curs 1 · Greșeli 1 · Indicii 3',
      'Istoricul vechi nu include toate greșelile și indiciile.',
    ].join('\n'),
  ])
    assert(report.includes(part), `${part}\n---\n${report}`);
});

test('the first version of the app keeps its points until the results are deleted', () => {
  const [a, b] = m1.map((p) => p.id),
    app = open({ sahT1: { [a]: saved(2) }, mat2s1: { [a]: 1, [b]: 1 } });
  assert(app.screen('acasa').includes('>15 din 150 '));
  app.storageEvent('sahOpt');
  assert(app.screen('acasa').includes('>15 din 150 '), 'after another tab saved');
  app.wipe();
  assert(boot({ storage: app.storage }).screen('acasa').includes('>0 din 150 '));
});

test('a repeated exercise from the first version of the app keeps its 5 points', async () => {
  const p = WEEKS[0].d[0].p[0];
  for (const [ok, review] of [
    [true, 'Nimic de refăcut'],
    [false, 'Mai bine poimâine'],
  ]) {
    const app = open({ mat2s1: { [p.id]: 1 } });
    app.session([p.id], { rev: 1 });
    ok ? app.play(p.m) : app.do('give');
    app.do('next');
    assert(text(app.elements['#m'].innerHTML).includes('0/1 din prima +0 puncte'), ok);
    for (const tab of [app, boot({ storage: app.storage })]) {
      const home = tab.screen('acasa');
      assert(home.includes('>5 din 150 '), ok);
      assert(home.includes(review), review);
      // Nu știm a câta încercare a fost în versiunea veche.
      assert(text(tab.screen('progres')).includes('0 din prima 0 din a doua sau cu ajutor 0 greșite'));
      assert((await tab.report()).includes('Ziua 1: 1 rezolvată (versiunea veche), 2 nefăcută'));
    }
    // Peste 2 zile, greșeala refăcută iese din listă, tot cu 5 puncte.
    app.clock.now = at(2026, 5, 12, 12);
    app.session([p.id], { rev: 1 });
    app.play(p.m);
    assert(app.screen('acasa').includes('Nimic de refăcut'));
    assert(app.screen('acasa').includes('>5 din 150 '));
  }
});

test('a broken value from another tab or an old save does not stay', () => {
  const app = open({ sahT1: { [id]: saved(2, { review: 'x' }) } });
  assert(app.screen('acasa').includes('Nimic de refăcut'));
  app.storage.sahT1 = json({ [id]: null, [m1[1].id]: saved(2) });
  app.storageEvent('sahT1');
  assert(app.screen('acasa').includes('>10 din 150 '));
});

test('the second press deletes only within 4 seconds', () => {
  const app = open({ sahT1: { [id]: saved(2) } }),
    button = {};
  app.go('parinte');
  app.do('wipe', '', button);
  app.flush(3900);
  assert.equal(button.textContent, 'Sigur? Apasă din nou');
  app.flush(4000);
  assert.equal(button.textContent, 'Șterge rezultatele');
  app.do('wipe', '', button);
  assert(app.screen('acasa').includes('>10 din 150 '));
});

test('the parent screen explains the points and the review as they are', () => {
  const screen = text(boot().screen('parinte'));
  for (const rule of [
    '10 pentru o problemă rezolvată din prima, fără indiciu.',
    '5 din a doua încercare sau cu indiciu.',
    'Reluările nu schimbă punctajul inițial.',
    '10 pentru fiecare lecție nouă.',
    'Greșelile revin după 2 zile.',
    'Săptămâna 1: câte 7 probleme pe zi, mat în 1 și în 2.',
    'Săptămâna 2, zilele 1-4: câte 6 probleme, cel mult 25 de minute.',
    'Săptămâna 2, ziua 5: concurs.',
  ])
    assert(screen.includes(rule), rule);
});

test('the parent screen takes the days and the number of exercises from the weeks', () => {
  const app = boot();
  vm.runInContext('WEEKS[0].d[0].p.pop(); WEEKS[1].d.shift(); WEEKS[1].d[0].p.pop()', app.context);
  const screen = text(app.screen('parinte'));
  for (const rule of [
    'Săptămâna 1: câte 6 probleme pe zi',
    'Săptămâna 2, zilele 1-3: câte 5 probleme',
    'Săptămâna 2, ziua 4: concurs.',
  ])
    assert(screen.includes(rule), rule);
});

test('the titles of a lesson cover equal parts of its series', () => {
  const app = boot(),
    lesson = vm.runInContext('TACTICS[0]', app.context);
  const titles = () => {
    app.go('lectii');
    app.do('les', lesson.id);
    return [...app.elements['#m'].innerHTML.matchAll(/Seria \d+ · ([^<]*)/g)].map((m) => m[1]);
  };
  const all = [...lesson.series];
  assert.deepEqual(titles(), all.flatMap((title) => [title, title]));
  lesson.series.length = 2;
  assert.deepEqual(titles(), [...Array(5).fill(all[0]), ...Array(5).fill(all[1])]);
});

test('the home screen left open shows the new day', () => {
  for (const event of ['visibilitychange', 'focus', 'interval']) {
    const app = open({ sahT1: { [id]: saved(0) }, sahLog: { [TODAY]: 1 } }),
      html = () => text(app.elements['#m'].innerHTML);
    app.go('acasa');
    app.fire('load');
    app.clock.now = at(2026, 5, 12, 0, 1);
    assert.match(html(), /1 zi la rând .*Mai bine poimâine/);
    app.fire(event);
    assert.match(html(), /0 zile la rând .*1 problemă de refăcut/, event);
  }
});

test('a menu left open shows the work of another tab and keeps the focus and the scroll', () => {
  const exercise = vm.runInContext("TACTICS.find((l) => l.id === 'furculita').ex[0]", base.context);
  const sets = (app) => {
    app.go('lectii');
    app.do('les', 'furculita');
  };
  for (const show of ['acasa', 'lectii', 'deschideri', 'progres', sets].map((s) =>
    typeof s === 'string' ? (app) => app.go(s) : s,
  )) {
    const storage = {},
      app = boot({ storage }),
      { document } = app.context,
      html = () => app.elements['#m'].innerHTML;
    show(app);
    const old = html(),
      at = document.querySelectorAll('button').findIndex((b) => /data-go="progres"/.test(b.html));
    document.querySelectorAll('button')[at].focus();
    app.context.scrollY = 300;
    Object.assign(storage, {
      sahT1: json({ [exercise]: saved(2) }),
      sahLog: json({ [TODAY]: 1 }),
      sahLec: json(all(lessonIds, TODAY)),
    });
    app.storageEvent('sahT1');
    const fresh = boot({ storage });
    show(fresh);
    assert.notEqual(html(), old);
    assert.equal(html(), fresh.elements['#m'].innerHTML);
    assert.match(document.activeElement.html, /data-go="progres"/);
    assert.equal(app.context.scrollY, 300);
    // Nimic nou: ecranul rămâne neatins.
    app.elements['#m'].innerHTML = 'same screen';
    app.fire('focus');
    assert.equal(html(), 'same screen');
  }
  const app = open({ sahT1: { [id]: saved(0) } }),
    { document } = app.context;
  app.go('acasa');
  document.activeElement.blur();
  app.storage.sahLog = json({ [TODAY]: 1 });
  app.storageEvent('sahLog');
  assert.equal(document.activeElement, document.body, 'the focus stays where it was: nowhere');
  // Butonul „Refă greșelile” avea focusul și nu mai are ce arăta: rămâne titlul.
  document
    .querySelectorAll('button')
    .find((b) => /data-a="rev"/.test(b.html))
    .focus();
  app.storage.sahT1 = json({});
  app.storageEvent('sahT1');
  assert.equal(document.activeElement.textContent, 'Scara');
  // Primul buton din pagină își păstrează focusul ca oricare altul.
  document.querySelectorAll('button')[0].focus();
  app.storage.sahLog = json({ [TODAY]: 2 });
  app.storageEvent('sahLog');
  assert.match(document.activeElement.html ?? '', /data-go="acasa"/, 'the first button keeps the focus');
});

test('an open exercise, lesson, game or parent page is not drawn again', () => {
  for (const show of [
    (app) => app.session([id], { rev: 1 }),
    (app) => (app.go('deschideri'), app.do('les', lessons[0].id)),
    (app) => app.go('joaca'),
    (app) => app.go('parinte'),
  ]) {
    const app = boot();
    show(app);
    app.elements['#m'].innerHTML = 'same screen';
    app.storage.sahLog = json({ [TODAY]: 5 });
    app.storageEvent('sahLog');
    app.clock.now = at(2026, 5, 12, 12);
    for (const event of ['visibilitychange', 'focus']) app.fire(event);
    assert.equal(app.elements['#m'].innerHTML, 'same screen');
  }
});

// Robotul dă mat după 1. f3 e5 2. g4. O filă care nu face `answer` stă pe loc.
test('with the game open in two tabs only one robot answers', async (t) => {
  const GAME = { pgn: '1. f3 e5', me: 'w', lv: 2 };
  const answer = (tab) => {
    for (let i = 0; i < 300; i++) tab.flush(200);
    return tab.saved('sahJoc').over;
  };
  const start = (game = GAME) => {
    const storage = { sahJoc: json(game) },
      tabs = [];
    for (const _ of 'ab') boot({ storage, tabs });
    tabs[0].go('joaca');
    return tabs;
  };
  const moved = () => {
    const tabs = start();
    tabs[1].go('joaca');
    assert(tabs[0].context.board.move('g2', 'g4'));
    return tabs;
  };
  const once = (...tabs) => {
    for (const tab of tabs) {
      assert.match(tab.elements['#msg'].textContent, /Robotul a câștigat/);
      assert.deepEqual(tab.saved('sahLog'), { [TODAY]: 1 });
    }
  };
  await t.test('the tab that moved', () => {
    const [first, second] = moved();
    assert(!answer(second));
    assert.equal(second.elements['#msg'].textContent, 'Robotul se gândește...');
    assert(answer(first));
    once(first, second);
  });
  await t.test('the other one, if the first tab leaves the game or closes', () => {
    for (const leave of [(tab) => tab.go('acasa'), (tab) => tab.fire('pagehide')]) {
      const [first, second] = moved();
      leave(first);
      assert(answer(second));
      once(second);
    }
  });
  await t.test('the other one after a while, if the first tab stops without a word', () => {
    const [first, second] = moved();
    second.flush(9000);
    assert(!answer(second));
    second.flush(10000);
    assert(answer(second));
    once(first, second);
  });
  await t.test('a tab that slept takes the game as the other one played it', () => {
    // Adoarme fila care a mutat, înainte sau după ce și-a întrebat robotul, ori cealaltă, care așteaptă.
    for (const [asleep, asked] of [
      [0, false],
      [0, true],
      [1, false],
    ]) {
      const tabs = start({ pgn: '1. e4 e5', me: 'w', lv: 0 }),
        sleeper = tabs[asleep],
        awake = tabs[1 - asleep];
      tabs[1].go('joaca');
      assert(tabs[0].context.board.move('g1', 'f3'));
      if (asked) sleeper.flush(200);
      tabs.splice(asleep, 1);
      awake.flush(10000);
      answer(awake);
      assert(awake.context.board.move('a2', 'a3'));
      answer(awake);
      const played = awake.storage.sahJoc;
      assert.match(played, /3\. a3 \S+"/);
      // Ceasul ei pornește din nou înainte să afle ce s-a salvat.
      sleeper.flush(10000);
      answer(sleeper);
      assert.equal(sleeper.storage.sahJoc, played);
      const moves = (tab) => tab.elements['#mv'].textContent;
      assert.equal(moves(sleeper), moves(awake));
      assert(sleeper.context.board.move('h2', 'h3'), 'the game goes on here too');
    }
  });
  await t.test('a tab that slept does not count the finished game again', () => {
    const tabs = moved(),
      [first, second] = tabs;
    first.flush(200);
    tabs.shift();
    second.flush(10000);
    assert(answer(second));
    assert(answer(first));
    once(first, second);
  });
  await t.test('the robot answers when the game of another tab cannot be saved over', () => {
    const old = json({ ...GAME, tab: 5 }),
      app = boot({
        localStorage: {
          getItem: (k) => (k === 'sahJoc' ? old : null),
          setItem() {
            throw new Error('QuotaExceededError');
          },
        },
      });
    app.go('joaca');
    assert(app.context.board.move('g2', 'g4'));
    for (let i = 0; i < 300; i++) app.flush(200);
    assert.match(app.elements['#msg'].textContent, /Robotul a câștigat/);
  });
  await t.test('the tab that changes the level', () => {
    const [first, second] = moved();
    second.level('1');
    assert(!answer(first));
    assert(answer(second));
    once(first, second);
  });
  await t.test('not a tab opened while the robot thinks', () => {
    const [first, second] = start();
    assert(first.context.board.move('g2', 'g4'));
    second.go('joaca');
    assert(!answer(second));
    assert(answer(first));
    once(first, second);
  });
  await t.test('a tab that leaves changes nothing in the game of the other one', () => {
    // Matul e salvat, dar a doua filă încă nu a aflat.
    const [, second] = moved(),
      mate = json({ ...GAME, pgn: '1. f3 e5 2. g4 Qh4#', over: true, logged: true, tab: 1 });
    second.storage.sahJoc = mate;
    second.go('acasa');
    assert.equal(second.storage.sahJoc, mate);
    // La mutarea elevului, promovarea începută în cealaltă filă rămâne.
    const [first, other] = start({ pgn: '1. h4 g5 2. hxg5 h6 3. gxh6 a6 4. h7 a5', me: 'w', lv: 0 });
    other.go('joaca');
    assert(other.context.board.move('h7', 'g8'));
    first.go('acasa');
    assert.match(other.elements['#msg'].textContent, /În ce piesă/);
  });
  await t.test('a saved game goes on where it is opened', () => {
    const [first, second] = start({ ...GAME, pgn: '1. f3 e5 2. g4' });
    second.go('joaca');
    assert(!answer(second));
    assert(answer(first));
    once(first, second);
  });
});