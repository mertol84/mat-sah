// Regulile progresului, din README.md, ecranul „Pentru părinte” și textele aplicației:
// 1. Puncte: 10 din prima, fără indiciu; 5 din a doua încercare sau cu indiciu; 0 dacă nu a reușit;
//    10 pentru fiecare lecție nouă. Reluările nu schimbă punctajul inițial.
// 2. Niveluri: Pion 0, Cal 150, Nebun 500, Turn 1200, Damă 2200, Rege 3600.
// 3. Zile la rând: zilele consecutive cu activitate, până azi sau până ieri. Insigna rămâne câștigată.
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
const boot = ({ storage = {}, clock = { now: at(2026, 5, 10, 12) }, localStorage } = {}) => {
  const elements = {},
    added = [],
    timers = [],
    listeners = {};
  const element = () => ({
    style: { setProperty() {} },
    classList: { toggle() {}, add() {} },
    attributes: {},
    setAttribute(k, v) {
      this.attributes[k] = v;
    },
    addEventListener() {},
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
    addEventListener: (type, f) => (listeners[type] = f),
    document: {
      querySelector: (s) => (elements[s] ??= element()),
      createElement: element,
      body: { prepend: (e) => added.push(e) },
      documentElement: element(),
      addEventListener() {},
    },
    history: { replaceState() {} },
    location: { hash: '#lectii' },
    localStorage: localStorage ?? {
      getItem: (k) => storage[k] ?? null,
      setItem: (k, v) => (storage[k] = v),
      removeItem: (k) => delete storage[k],
    },
    scrollTo() {},
    matchMedia: () => ({ matches: true }),
    setTimeout: (f) => timers.push(f),
    clearTimeout() {},
  });
  for (const script of scripts) script.runInContext(context);
  const app = {
    ...context.api,
    context,
    storage,
    clock,
    added,
    elements,
    flush: () => timers.splice(0).forEach((f) => f()),
    storageEvent: (key) => listeners.storage?.({ key }),
    saved: (k) => JSON.parse(storage[k]),
    do: (name, ...a) => context.api.actions()[name](...a),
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
  return app;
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
const m1 = Object.values(base.P).filter((p) => p.k === 'm1' && p.w != null);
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
    first: !a.ok ? 0 : a.errors || a.hints ? 1 : 2,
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
    ['3 zile la rând', Math.max(model.best, streak) >= 3],
  ])
    assert(progress.includes(`${badge}</b><br>${won ? 'O ai' : 'Încă nu'}`), `${where}: ${badge}`);
  assert(!/NaN|undefined|null|\[object/.test(home + progress), where);
};
const empty = () => ({ attempts: {}, open: {}, lessons: new Set(), days: new Set(), best: 0 });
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
    const log = () => {
      const today = serial(day(clock.now));
      model.days.add(today);
      model.best = Math.max(model.best, streakOf(model.days, today));
    };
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
        if (r() < 0.35) {
          app.play(wrongMove(p));
          open.errors++;
          app.do('retry');
        }
        // Exercițiul se poate termina după miezul nopții.
        clock.now += int(3) * 1000;
        if (finished) {
          if (ok) app.play(p.m);
          else app.do('give');
          delete model.open[p.id];
          const today = serial(day(clock.now));
          (model.attempts[p.id] ??= []).push({ ...open, ok, day: today });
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
      assert.deepEqual(app.saved('sahLog'), { [name]: 1, best: 1 });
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
