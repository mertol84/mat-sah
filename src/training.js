// Ecranul de antrenament: o serie de exerciții.
const createTrainer = (app) => {
  let session;
  addEventListener('storage', () => session?.sync());
  return (list, info) => (session = new TrainingSession(app, list, info)).start();
};

class TrainingSession {
  // `info` spune de unde vine seria: concursul (contest) sau exercițiile unei lecții (lesson).
  constructor(app, list, info) {
    const { results } = app.state;
    this.app = app;
    this.list = list;
    this.info = info;
    this.index = list.findIndex((id) => !results[id]);
    // Punctajul primei încercări, pentru ecranul de la sfârșit.
    // O zi întreruptă continuă: la sfârșit se numără și ce e deja făcut.
    this.scores = {};
    if (this.index >= 0)
      for (const id of list) if (results[id]) this.scores[id] = Progress.first(results[id]);
    if (this.index < 0 && info.lesson) this.index = list.findIndex((id) => !results[id].s);
    if (this.index < 0) this.index = 0;
    const before = Object.keys(this.scores).map((id) => results[id]);
    this.points = before.reduce((sum, r) => sum + Progress.points(r), 0);
    this.startTime = Date.now() - 1000 * before.reduce((sum, r) => sum + (r.t || 0), 0);
  }

  start() {
    const { $, view, shell, setActions, practiceSets, go } = this.app,
      { lesson } = this.info;
    view(
      'antrenor',
      shell(
        '<h2 id="task"></h2><div class="pips" id="pips"></div><p class="msg" id="msg" aria-live="polite"></p><div class="r" id="act"></div><p class="line" id="line"></p><details class="pos"><summary>Pune pe tabla ta</summary><p id="pos"></p></details>',
      ),
      1,
    );
    this.board = Board($('#bd'), {
      can: () => this.S && !this.S.end && !this.S.lock,
      move: (from, to, dragged) => this.move(from, to, dragged),
      bad: () => {
        this.note('Piesa nu merge acolo. Mută iar.');
        this.showMessage();
      },
    });
    setActions({
      quit: () => (lesson ? practiceSets(lesson) : go('acasa')),
      next: () => {
        if (this.index === this.list.length - 1) return this.showEnd();
        this.index++;
        this.open();
      },
      redo: () => this.open(),
      hint: () => this.hint(),
      retry: () => this.retry(),
      give: () => this.give(),
      prev: () => this.show(Math.max(0, this.shown - 1)),
      fwd: () => this.show(Math.min(this.exercise.l.length, this.shown + 1)),
    });
    this.open();
  }

  // Începe exercițiul curent. S ține încercarea: mesajul, mutările jucate și notele.
  open() {
    const { $, P, state, fen, where } = this.app,
      exercise = (this.exercise = P[this.list[this.index]]);
    this.G = new Chess(fen(exercise.f));
    this.S = {
      path: [],
      st: 0,
      hint: 0,
      lock: 0,
      end: 0,
      t: Date.now(),
      notes: state.unfinished[exercise.id],
    };
    this.note(
      this.index == 0
        ? 'Trage piesa. Sau atinge piesa, apoi câmpul. Întâi gândește!'
        : 'Albul mută. Ce vezi?',
    );
    $('#pos').innerHTML = where(exercise.f);
    this.board.set(this.G);
    this.render();
  }

  // Desenul

  note(text, mood = '') {
    this.S.msg = text;
    this.S.c = mood;
  }

  // Din aceleași greșeli ca punctajul, și cele dinainte de o întrerupere. Una rămâne mereu.
  get left() {
    return Math.max(1, Progress.CHANCES - this.notes().errors);
  }

  get chances() {
    return this.left == 1 ? 'o șansă' : this.app.nr(this.left, 'șansă', 'șanse');
  }

  showMessage() {
    const { S } = this,
      el = this.app.$('#msg');
    el.innerHTML = this.app.nt(S.msg + (S.lock == 'wrong' ? ` Mai ai ${this.chances}.` : ''));
    el.className = 'msg ' + S.c;
  }

  showChances() {
    this.app.$('#pips').innerHTML = this.S.end
      ? ''
      : '<i></i>'.repeat(this.left) +
        '<i class="no"></i>'.repeat(Progress.CHANCES - this.left) +
        ` ${this.chances}`;
  }

  // Altă filă a greșit sau a terminat același exercițiu: se schimbă șansele de aici.
  sync() {
    const pips = this.app.$('#pips');
    if (!pips || this.S.end || pips.textContent.trim() == this.chances) return;
    this.showChances();
    this.showMessage();
  }

  render() {
    const { $, nt } = this.app,
      { S, exercise, index } = this,
      n = this.list.length;
    $('#pg').style.width = ((index + (S.end ? 1 : 0)) / n) * 100 + '%';
    $('#pn').textContent = `${index + 1} din ${n}`;
    $('#task').innerHTML = nt(
      this.info.contest && !S.end
        ? 'Concurs: cea mai bună mutare'
        : exercise.task || TrainingSession.TASKS[exercise.k],
    );
    this.showChances();
    this.showMessage();
    const focused = document.activeElement?.closest('#act [data-a]')?.dataset.a;
    $('#act').innerHTML = this.buttons();
    // Butoanele sunt înlocuite: focusul de la tastatură trece pe butonul nou sau pe tablă.
    if (focused) ($(`#act [data-a="${focused}"]`) || $('#act .go') || $('#bd')).focus();
    $('#line').innerHTML = S.end ? nt(this.answer()) : '';
  }

  buttons() {
    const { S } = this;
    if (S.end)
      return `<button class="go" data-a="next">${this.index < this.list.length - 1 ? 'Mai departe' : 'Gata'}</button><button data-a="prev" aria-label="O mutare înapoi">‹</button><button data-a="fwd" aria-label="O mutare înainte">›</button><button data-a="redo">Din nou</button>`;
    return S.lock == 'wrong'
      ? '<button class="go" data-a="retry">Mai încerc</button>'
      : '<button data-a="hint">Ajutor</button><button data-a="give">Arată-mi</button>';
  }

  answer() {
    const { alt, s, th } = this.exercise;
    return (alt ? 'Un răspuns: ' : 'Răspuns: ') + this.app.line(s) + (th ? ' (' + th + ')' : '');
  }

  // Mutarea elevului

  move(from, to, dragged) {
    const { G, S } = this,
      before = G.fen(),
      m = G.move({ from, to, promotion: 'q' });
    if (!m) return false;
    const key = from + to + (m.promotion ? 'q' : '');
    this.app.snd.mv(m.captured);
    this.board.set(G, [from, to], dragged ? null : [from, to]);
    if (this.isRight(key)) this.right(key);
    else {
      S.back = before;
      this.wrong(key, this.app.ro(m.san));
    }
    this.render();
    return true;
  }

  isRight(key) {
    const { S, exercise } = this,
      mate = this.G.in_checkmate();
    if (S.st == 0)
      return key == exercise.m || !!exercise.alt?.[key] || (exercise.k == 'm1' && mate);
    if (mate || S.st > 1) return mate;
    if (exercise.k == 't') return S.br[1].includes(key);
    return exercise.k == 'm3' && S.br[1].some((x) => x[0] == key);
  }

  right(key) {
    const { S, exercise } = this,
      { k } = exercise;
    S.path.push(key);
    if (this.G.in_checkmate() || k == 'e' || k == 'm1' || (k == 't' && S.st == 1))
      return this.solved();
    let reply;
    if (S.st == 0) {
      const replies = exercise.alt?.[key] || exercise.d;
      S.br = replies[Math.floor(Math.random() * replies.length)];
      reply = S.br[0];
    } else reply = S.br[1].find((x) => x[0] == key)[1];
    S.path.push(reply);
    S.st++;
    this.note('Bun! Negrul mută...');
    this.blackPlays(reply, (san) => {
      S.lock = 0;
      this.note(`Negrul a jucat ${san}. Mai mută!`);
    });
  }

  wrong(key, san) {
    // Pentru prima mutare greșită știm uneori răspunsul negrului.
    const reply = this.S.st == 0 && this.exercise.x[key];
    // Notată imediat: altfel greșeala se pierde dacă elevul pleacă înainte de răspunsul negrului.
    this.remember('errors');
    if (!reply) return this.fail(this.verdict(key, san));
    this.note(san + '... negrul mută.');
    this.blackPlays(reply, (answer) => this.fail(this.verdict(key, san, answer)));
  }

  // Spune ce lipsește din cerință, nu cât de bună e mutarea: doar asta se poate dovedi.
  // tests/verify-exercises.cjs verifică propoziția pentru fiecare mutare greșită.
  verdict(key, san, answer) {
    const { k, l, task = '' } = this.exercise,
      left = k[1] - this.S.st,
      prize = task.match(/dama|piesa (legată|de pe ..)/)?.[0] || 'o piesă';
    if (!answer && this.G.in_stalemate()) return `${san} e pat. E remiză!`;
    if (k == 'e') return `După ${san} ${answer} e remiză.`;
    if (k != 't')
      return (
        (left == 1 ? `${san} nu e mat.` : `${san} nu dă mat în ${left}.`) +
        (answer ? ` Negrul joacă ${answer}.` : '')
      );
    if (answer)
      return `După ${san} negrul joacă ${answer}. Nu câștigi ${prize} la mutarea următoare.`;
    if (this.S.st) return `${san} nu câștigă acum ${prize}.`;
    if (task.startsWith('Dă șah') && !san.endsWith('+')) return `${san} nu dă șah.`;
    if (prize == 'piesa legată') {
      const pinned = l[2].slice(2),
        beside = Math.abs(pinned.charCodeAt(0) - key.charCodeAt(2)) == 1;
      if (!/^[a-h]/.test(san) || !beside || pinned[1] - key[3] != 1)
        return `${san} nu atacă piesa legată cu un pion.`;
    }
    return `După ${san} nu câștigi sigur ${prize} la a doua mutare.`;
  }

  blackPlays(reply, then) {
    const { mv, ro, snd, wait } = this.app;
    this.S.lock = 'b';
    wait(() => {
      const m = this.G.move(mv(reply));
      snd.mv(m.captured);
      this.board.set(this.G, [m.from, m.to], [m.from, m.to]);
      then(ro(m.san));
      this.render();
    }, 600);
  }

  // Sfârșitul exercițiului

  // Greșelile și indiciile de până acum, și din altă filă.
  // Când altă filă termină exercițiul, ele trec în rezultat. Dacă lipsește și rezultatul, progresul
  // a fost șters: greșelile din S, făcute la încercarea de pe ecran, se numără.
  notes() {
    const { results, unfinished } = this.app.state,
      { id } = this.exercise;
    return { errors: 0, hints: 0, ...(unfinished[id] ?? (results[id] ? null : this.S.notes)) };
  }

  // Un exercițiu întrerupt păstrează greșelile și indiciile.
  remember(type) {
    const { state, save } = this.app,
      notes = this.notes();
    notes[type]++;
    state.unfinished[this.exercise.id] = this.S.notes = notes;
    save('unfinished');
  }

  fail(text) {
    if (this.notes().errors >= Progress.CHANCES) return this.lose(text + ' ');
    this.S.lock = 'wrong';
    this.note(text, 'bad');
    this.app.snd.no();
  }

  lose(text, revealed) {
    const days = this.app.nr(Progress.REVIEW_DAYS, 'zi', 'zile');
    this.finish(false, text + `Apasă › ca să vezi. O faci iar peste ${days}.`, revealed);
    this.show(0);
  }

  solved() {
    const { S, exercise } = this,
      { state, fen, mv, ro } = this.app,
      first = !state.results[exercise.id] && Progress.score(true, this.notes()) == 2;
    this.finish(
      true,
      (first ? 'Din prima! ' : 'Bravo! ') +
        (this.G.in_checkmate()
          ? 'Șah mat.'
          : exercise.k == 'e'
            ? 'Doar așa câștigi.'
            : 'Ai câștigat o piesă.'),
    );
    if (exercise.k == 'e') {
      S.at = 1;
      return;
    }
    const replay = new Chess(fen(exercise.f));
    // Tema descrie mutarea din lecție: altă primă mutare bună poate câștiga altfel.
    this.exercise = {
      ...exercise,
      l: S.path,
      s: S.path.map((u) => ro(replay.move(mv(u)).san)),
      th: S.path[0] === exercise.m && exercise.th,
    };
  }

  finish(ok, text, revealed = false) {
    const { state, save, reviewDates, log, snd } = this.app,
      { S, scores } = this,
      { id } = this.exercise,
      old = state.results[id];
    const result = Progress.record(old, {
      ok,
      revealed,
      seconds: Math.min(900, Math.round((Date.now() - S.t) / 1000)),
      ...this.notes(),
      ...reviewDates(),
    });
    state.results[id] = result;
    this.points += Progress.points(result) - (old ? Progress.points(old) : 0);
    delete state.unfinished[id];
    save('results');
    save('unfinished');
    if (scores[id] == null) scores[id] = old ? Number(ok) : result.first;
    log();
    S.end = 1;
    S.lock = 0;
    this.note(text, ok ? 'good' : 'bad');
    ok ? snd.ok() : snd.no();
  }

  // Câte mutări din soluție sunt pe tablă.
  get shown() {
    return this.S.at ?? this.exercise.l.length;
  }

  show(n) {
    const { fen, mv, snd } = this.app,
      forward = n > this.shown;
    this.G = new Chess(fen(this.exercise.f));
    let last = [];
    for (const u of this.exercise.l.slice(0, n)) {
      const m = this.G.move(mv(u));
      last = [m.from, m.to];
    }
    this.S.at = n;
    this.board.set(this.G, last, forward ? last : null);
    if (forward) snd.mv();
  }

  // Butoanele

  hint() {
    const { S, exercise, board } = this;
    if (S.lock) return;
    this.remember('hints');
    S.hint++;
    if (S.st) S.msg = this.laterHint();
    else {
      S.msg = exercise.h;
      if (S.hint > 1) {
        S.msg += ' Mută piesa marcată.';
        board.mark = exercise.m.slice(0, 2);
        board.draw();
      }
    }
    this.render();
  }

  // După prima mutare, fără răspuns notat, numai matul e bun.
  laterHint() {
    const { S, G } = this,
      tactic = this.exercise.k == 't',
      next = S.st == 1 && S.br[1]?.[0],
      m = next && G.move(this.app.mv(tactic ? next : next[0]));
    if (m) G.undo();
    return m && m.captured && (tactic || !m.san.includes('+'))
      ? `Ce piesă poți lua pe ${m.to}?`
      : 'Caută un șah. Regele să nu scape.';
  }

  retry() {
    this.G = new Chess(this.S.back);
    this.S.lock = 0;
    this.note('Caută altă mutare.');
    this.board.set(this.G);
    this.render();
  }

  give() {
    if (this.S.lock) return;
    this.lose('', true);
    this.render();
  }

  // Ecranul de la sfârșitul seriei
  showEnd() {
    const { state, nr, pc, view, snd, setActions, practiceSets } = this.app,
      { lesson } = this.info,
      scores = Object.values(this.scores),
      n = scores.length,
      clean = scores.filter((s) => s == 2).length,
      review = Object.keys(this.scores).some((id) => Progress.pending(state.results[id])),
      points = nr(this.points, 'punct', 'puncte'),
      minutes = Math.max(1, Math.round((Date.now() - this.startTime) / 60000)),
      stat = (text) => `<p><b>${text.replace(' ', '</b>')}</p>`;
    view(
      'antrenor',
      `<div class="end">${pc(clean == n ? 'k' : clean * 2 >= n ? 'q' : 'n')}<h1>${clean == n ? 'Toate din prima!' : 'Gata!'}</h1><div class="stats"><p><b>${clean}/${n}</b>din prima</p>${stat('+' + points)}${stat(nr(minutes, 'minut', 'minute'))}</div><p class="dim">${review ? 'Mai ai de făcut la „Refă greșelile”.' : 'Acum ia o pauză. Pe mâine!'}</p><div class="r">${lesson ? '<button class="go" data-a="sets">Înapoi</button>' : '<button class="go" data-go="acasa">Acasă</button>'}<button data-go="progres">Progres</button></div></div>`,
      1,
    );
    if (lesson) setActions({ sets: () => practiceSets(lesson) });
    snd.ok();
  }
}
TrainingSession.TASKS = {
  m1: 'Albul dă mat în 1',
  m2: 'Albul dă mat în 2',
  m3: 'Albul dă mat în 3',
  t: 'Albul câștigă o piesă',
  e: 'Final: cum câștigi?',
};
