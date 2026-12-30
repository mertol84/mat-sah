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
