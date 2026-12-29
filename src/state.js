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
    } catch (e) {}
  };
const state = {
  results: load('sahT1', {}),
  activity: load('sahLog', {}),
  lessons: load('sahLec', {}),
  options: { sound: 1, board: 0, ...load('sahOpt', {}) },
  game: load('sahJoc', null),
  unfinished: load('sahPending', {}),
};
for (const id in state.results)
  if (![0, 1, 2].includes(state.results[id]?.s)) delete state.results[id];
for (const id in state.unfinished) {
  const errors = +state.unfinished[id]?.errors || 0,
    hints = +state.unfinished[id]?.hints || 0;
  if (errors || hints) state.unfinished[id] = { errors, hints };
  else delete state.unfinished[id];
}
