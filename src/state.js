const load = (k, d) => {
    try {
      return JSON.parse(localStorage.getItem(k)) || d;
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
