let warned;
const load = (k, d) => {
    try {
      const v = JSON.parse(localStorage.getItem(k));
      return v && typeof v == 'object' && !Array.isArray(v) ? v : d;
    } catch (e) {
      return d;
    }
  },
  store = (k, v) => {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch (e) {
      if (warned) return;
      warned = document.createElement('p');
      warned.className = 'nosave';
      warned.setAttribute('role', 'status');
      document.body.prepend(warned);
      // A screen reader announces only text that changes in a region it already knows.
      setTimeout(() => (warned.textContent = 'Nu pot salva progresul, spune unui părinte.'), 200);
    }
  };
const state = {
  results: load('sahT1', {}),
  activity: load('sahLog', {}),
  lessons: load('sahLec', {}),
  options: { sound: 1, board: 0, ...load('sahOpt', {}) },
  game: load('sahJoc', null),
  unfinished: load('sahPending', {}),
};
// Drop each broken value alone, so the good part of a save still counts.
const count = (v) => (Number.isFinite(v) && v > 0 ? v : 0);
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
    for (const k of ['t', 'errors', 'hints', 'reveals', 'solves', 'seconds'])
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
clean();
// Another tab saved or deleted. Refill the same objects, because an open exercise holds them.
const KEYS = { sahT1: 'results', sahPending: 'unfinished', sahLog: 'activity', sahLec: 'lessons' };
addEventListener('storage', ({ key }) => {
  const own = state[KEYS[key]];
  if (!own) return;
  for (const k in own) delete own[k];
  Object.assign(own, load(key, {}));
  clean();
});
// Drop a saved game that the Play screen cannot continue.
if (state.game && !state.game.over) {
  const g = new Chess(),
    { pgn } = state.game;
  const loads = typeof pgn == 'string' && (g.load_pgn(pgn) || g.history().length);
  Object.assign(state.game, { pgn: loads ? pgn : '', over: g.game_over() });
}
