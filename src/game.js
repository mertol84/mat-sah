// Câte jumătăți de mutare au trecut fără captură și fără mutare de pion.
const quietMoves = (G) => +G.fen().split(' ')[4];
// De ce este remiză. Fiecare ecran are textele lui; fără `repetition`, repetarea nu oprește jocul.
const drawText = (G, texts) =>
  G.in_stalemate()
    ? texts.stalemate
    : G.insufficient_material()
      ? texts.material
      : texts.repetition && G.in_threefold_repetition()
        ? texts.repetition
        : quietMoves(G) >= 100
          ? texts.fifty
          : '';

// Mutările unei lecții: `s` cum se scriu, `l` din ce câmp în ce câmp.
function addMoves(o, start) {
  const g = new Chess(start);
  o.s = o.m.split(' ');
  o.l = o.s.map((san) => {
    const m = g.move(san);
    return m.from + m.to;
  });
}

// Partida cu robotul, fără pagină: a cui e mutarea, finalul, promovarea, Înapoi și salvarea.
class RobotGame {
  constructor(saved) {
    this.start('w');
    this.level = 0;
    if (saved?.me === 'b') this.me = 'b';
    // Old saves have `lv`: one of three levels.
    const level = +(saved?.level ?? [0, 7, 9][+saved?.lv]);
    if (RobotGame.LEVELS[level]) this.level = level;
    if (typeof saved?.pgn !== 'string') return;
    // A damaged save starts a new game. An empty one is a game with all its moves taken back.
    this.loaded = !!(this.G.load_pgn(saved.pgn) || this.G.history().length || !saved.pgn);
    if (this.loaded) this.logged = !!(saved.logged || saved.over);
    else this.G = new Chess();
    const last = this.G.history({ verbose: true }).pop();
    if (last) this.last = [last.from, last.to];
  }

  start(color) {
    this.G = new Chess();
    this.me = color;
    // Câmpurile ultimei mutări, arătate pe tablă.
    this.last = [];
    this.logged = false;
  }

  get over() {
    return this.G.game_over();
  }

  get studentTurn() {
    return !this.over && this.G.turn() === this.me;
  }

  get robotTurn() {
    return !this.over && this.G.turn() !== this.me;
  }

  needsPromotion(from, to) {
    return (
      this.G.get(from)?.type === 'p' &&
      '18'.includes(to[1]) &&
      this.G.moves({ square: from, verbose: true }).some((m) => m.to === to && m.promotion)
    );
  }

  move(move) {
    const m = this.G.move(move);
    if (m) this.last = [m.from, m.to];
    return m;
  }

  // Dă înapoi până când elevul e la mutare. Întoarce false dacă nu are ce da înapoi.
  undo() {
    if (!this.G.history().length) return false;
    do this.G.undo();
    while (this.G.history().length && this.G.turn() !== this.me);
    this.last = [];
    return true;
  }

  // O partidă intră o singură dată în jurnal, chiar dacă elevul dă înapoi și o termină iar.
  countOnce() {
    if (!this.over || this.logged) return false;
    this.logged = true;
    return true;
  }

  save() {
    const { me, level, over, logged } = this;
    return { pgn: this.G.pgn(), me, level, over, logged };
  }

  // Ce scrie la sfârșit și dacă e de bine sau de rău pentru elev.
  result() {
    if (!this.G.in_checkmate()) return { text: drawText(this.G, RobotGame.DRAWS), mood: '' };
    return this.G.turn() !== this.me
      ? { text: 'Șah mat! Ai câștigat!', mood: 'good' }
      : { text: 'Șah mat. Robotul a câștigat. Unde ai greșit?', mood: 'bad' };
  }

  // Robotul se gândește și când caută un sfat pentru elev.
  prompt(thinking) {
    if (thinking || this.robotTurn) return 'Robotul se gândește...';
    return this.G.in_check()
      ? 'Ești în șah! Apără regele.'
      : 'E rândul tău. Ce vrea robotul?';
  }

  // Lecțiile de deschideri care încep cu mutările din partidă. Capcanele nu intră.
  lines() {
    const played = this.G.history();
    return OPENINGS.filter(
      (o) => o.g !== 2 && played.length < o.l.length && played.every((san, i) => o.s[i] === san),
    );
  }

  question(level) {
    const ply = this.G.history().length;
    return {
      level,
      fen: this.G.fen(),
      previous: this.G.searchPosition().previous(),
      book: [...new Set(this.lines().map((o) => o.l[ply]))],
    };
  }

  // Mutarea din răspunsul robotului, dacă este legală.
  legal({ from, to, promotion }) {
    return this.G.moves({ verbose: true }).find(
      (m) => m.from === from && m.to === to && (!m.promotion || m.promotion === promotion),
    );
  }

  // De ce e bună mutarea, dacă o știm din lecții sau o vedem pe tablă.
  explain(m) {
    const ply = this.G.history().length;
    const opening = this.lines().find((o) => o.l[ply] === m.from + m.to && o.me === this.me);
    if (m.san.endsWith('#')) return 'Șah mat! Regele nu mai are nicio scăpare.';
    if (opening) return opening.t[ply >> 1];
    if (m.flags.includes('k') || m.flags.includes('q'))
      return 'Fă rocada. Regele se adăpostește și turnul intră în joc.';
    if (m.promotion) return `Pionul ajunge la capăt. Alege ${Pieces.the[m.promotion]}.`;
    if (m.flags.includes('e')) return 'Ia pionul în trecere. Doar acum poți face asta.';
    if (m.captured)
      return `Iei ${Pieces.the[m.captured]}${m.san.endsWith('+') ? ' și dai șah.' : '.'}`;
    if (this.G.in_check()) return 'Așa îți aperi regele de șah.';
    if (m.san.endsWith('+')) return 'Dai șah. Cum poate răspunde celălalt rege?';
    if (['e4', 'd4', 'e5', 'd5'].includes(m.to)) return 'Ocupă centrul tablei.';
    if ('bn'.includes(m.piece) && m.from[1] === (m.color === 'w' ? '1' : '8'))
      return 'Scoate o piesă în joc.';
    return `Privește ce câmpuri controlează piesa de pe ${m.to}.`;
  }
}
RobotGame.LEVELS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Mare maestru'];
RobotGame.DRAWS = {
  stalemate: 'Pat. E remiză.',
  material: 'Prea puține piese pentru mat. E remiză.',
  repetition: 'Aceeași poziție de trei ori. E remiză.',
  fifty: 'În 50 de mutări nu s-a luat nicio piesă și nu s-a mutat niciun pion. E remiză.',
};
