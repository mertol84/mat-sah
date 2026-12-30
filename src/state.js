const load = (k, d) => {
  try {
    const v = JSON.parse(localStorage.getItem(k));
    return v && typeof v == 'object' && !Array.isArray(v) ? v : d;
  } catch (e) {
    return d;
  }
};
const state = {};
// Drop each broken value alone, so the good part of a save still counts.
const number = (v) => (Number.isFinite(v) && v > 0 && v < 1e9 ? v : 0),
  count = (v) => (Number.isInteger(v) ? number(v) : 0);
const clean = () => {
  for (const id in state.results) {
    const r = state.results[id];
    if (![0, 1, 2].includes(r?.s)) {
      delete state.results[id];
      continue;
    }
    if (![0, 1, 2].includes(r.first)) delete r.first;
    if (typeof r.review != 'boolean') delete r.review;
    if (!/^\d{4}-\d\d-\d\d$/.test(r.d)) delete r.d;
    for (const k of ['t', 'seconds']) if (r[k] !== 0 && !number(r[k])) delete r[k];
    for (const k of ['errors', 'hints', 'reveals', 'solves'])
      if (r[k] !== 0 && !count(r[k])) delete r[k];
  }
  for (const id in state.unfinished) {
    const errors = count(state.unfinished[id]?.errors),
      hints = count(state.unfinished[id]?.hints);
    if (errors || hints) state.unfinished[id] = { errors, hints };
    else delete state.unfinished[id];
  }
  for (const k in state.activity) if (!count(state.activity[k])) delete state.activity[k];
};
// The key each part of the state is saved under. The parent screen deletes only RESULTS.
const RESULTS = {
    unfinished: 'sahPending',
    results: 'sahT1',
    activity: 'sahLog',
    lessons: 'sahLec',
  },
  KEYS = { ...RESULTS, options: 'sahOpt', game: 'sahJoc' };
const unsaved = new Set();
// Each part as this tab last read or saved it, as text. What differs from it is not saved yet.
const stored = {};
const remember = (name) => (stored[name] = JSON.stringify(state[name]));
let notice;
const showNotice = () => {
  const p = (notice = document.createElement('p'));
  p.className = 'nosave';
  p.setAttribute('role', 'status');
  document.body.prepend(p);
  // A screen reader announces only text that changes in a region it already knows.
  setTimeout(() => (p.textContent = 'Nu pot salva progresul, spune unui părinte.'), 200);
};
// Each save also tries again what failed before. The notice stays until everything is saved.
const save = (name) => {
  unsaved.add(name);
  for (const n of unsaved)
    try {
      localStorage.setItem(KEYS[n], JSON.stringify(state[n]));
      unsaved.delete(n);
      remember(n);
    } catch (e) {
      if (!notice) showNotice();
    }
  if (unsaved.size) return;
  notice?.remove();
  notice = null;
};
// Exercises solved in the first version of the app.
const OLD_RESULTS = 'mat2s1';
const readResults = () => {
  for (const name in RESULTS) state[name] = load(KEYS[name], {});
  clean();
  for (const id in load(OLD_RESULTS, {})) state.results[id] ??= { s: 1, o: 1 };
  for (const name in RESULTS) remember(name);
};
const readAll = () => {
  readResults();
  state.options = { sound: 1, board: 0, ...load(KEYS.options, {}) };
  // An array has more names than its places, such as 'length'. app.js checks that the place exists.
  if (!Number.isInteger(state.options.board)) state.options.board = 0;
  state.game = load(KEYS.game, null);
  remember('options');
  remember('game');
};
readAll();
// Another tab saved or deleted. Each save writes a whole object, so this tab must not keep an old one.
// What this tab could not save exists only here, so it goes back on top of what the other tab left.
addEventListener('storage', ({ key }) => {
  const mine = { ...state },
    before = { ...stored };
  readAll();
  for (const name of unsaved) {
    // A game is one whole: the last one saved wins.
    if (name == 'game') {
      if (key && key != KEYS.game) state.game = mine.game;
      continue;
    }
    const old = JSON.parse(before[name]);
    for (const id in { ...old, ...mine[name] }) {
      if (JSON.stringify(old[id]) == JSON.stringify(mine[name][id])) continue;
      if (id in mine[name]) state[name][id] = mine[name][id];
      else delete state[name][id];
    }
  }
});
