// Lecțiile pas cu pas, seriile de exerciții și exersarea matului.
const SERIES = 5; // exerciții într-o serie
function createLessons(app) {
  const { state } = app;
  const screens = {
    practiceSets(id) {
      const { nt, pc, row, view, setActions, session } = app,
        L = TACTICS.find((x) => x.id === id),
        sets = [];
      for (let i = 0; i < L.ex.length; i += SERIES) sets.push(L.ex.slice(i, i + SERIES));
      const rows = sets.map((list, i) => {
        const done = list.filter((q) => state.results[q]?.s).length;
        return row(
          'start:' + i,
          pc(done === list.length ? 'k' : L.pc),
          `Seria ${i + 1} · ${L.series[Math.floor((i * L.series.length) / sets.length)]}`,
          `Nr. ${SERIES * i + 1}–${SERIES * i + list.length}`,
          `${done} din ${list.length}`,
        );
      });
      view(
        'lectii',
        `<h1>${L.n}</h1><p class="dim">${nt(L.idea)}</p>
 <div class="r" style="margin-top:16px"><button class="go" data-a="demo">Vezi lecția</button><button data-go="lectii">Toate lecțiile</button></div>
 <div class="rows">${rows.join('')}</div>`,
      );
      setActions({
        demo: () => screens.lesson(id),
        start: (i) => session(sets[i], { lesson: id }),
      });
    },
    lesson: (id) => new LessonScreen(app, screens, id).start(),
    ending: (id) => new EndingScreen(app, screens, id).start(),
    learned(id) {
      if (!state.lessons[id]) {
        state.lessons[id] = app.ago(0);
        app.save('lessons');
      }
      app.log();
      app.snd.ok();
    },
  };
  return screens;
}

// O lecție: elevul face mutările din L.l, iar adversarul răspunde singur.
class LessonScreen {
  constructor(app, screens, id) {
    const list = [TACTICS, PAWNS, OPENINGS].find((l) => l.some((x) => x.id == id)),
      at = list.findIndex((x) => x.id == id);
    this.app = app;
    this.screens = screens;
    this.L = list[at];
    this.after = list[at + 1];
    this.back = list == OPENINGS ? 'deschideri' : 'lectii';
    this.G = new Chess(this.L.f && app.fen(this.L.f));
    this.i = 0;
    this.lock = false;
  }

  get done() {
    return this.i >= this.L.l.length;
  }

  start() {
    const { $, nt, view, shell, go, setActions } = this.app,
      { L, G, screens } = this;
    view(
      'lectie',
      shell(
        `<h2>${L.n}</h2><p style="margin-top:6px">${nt(L.idea)}</p><p class="msg" id="msg" aria-live="polite"></p><div class="r" id="act"></div>`,
        'les',
      ),
      1,
    );
    this.board = Board($('#bd'), {
      can: () => !this.lock && !this.done,
      move: (from, to, dragged) => this.move(from, to, dragged),
    });
    this.board.flip = L.me == 'b';
    this.board.set(G);
    if (L.me == 'b') {
      this.say('Joci cu negrul. Albul începe...');
      this.reply();
    } else this.say(L.cap[0]);
    setActions({
      quit: () => go(this.back),
      re: () => screens.lesson(L.id),
      mk: () => {
        if (this.lock) return;
        this.board.mark = L.l[this.i].slice(0, 2);
        this.board.draw();
      },
      ex: () => screens.practiceSets(L.id),
      nx: () => (this.after ? screens.lesson(this.after.id) : go(this.back)),
    });
  }

  say(text, mood = '') {
    const { $, nt } = this.app,
      { L } = this;
    $('#msg').innerHTML = nt(text);
    $('#msg').className = 'msg ' + mood;
    $('#pg').style.width = (this.i / L.l.length) * 100 + '%';
    $('#act').innerHTML = this.done
      ? `<button class="go" data-a="nx">${this.after ? 'Mai departe' : 'Toate lecțiile'}</button>${L.ex ? `<button data-a="ex">Exerciții (${L.ex.length})</button>` : ''}<button data-a="re">Din nou</button>`
      : '<button data-a="mk">Arată piesa</button>';
  }

  move(from, to, dragged) {
    const { L, G, i, board } = this,
      { snd } = this.app,
      m = G.move({ from, to, promotion: 'q' });
    if (!m) return false;
    const mate = i == L.l.length - 1 && L.s[i].endsWith('#') && G.in_checkmate();
    if (from + to != L.l[i].slice(0, 4) && !mate) {
      G.undo();
      snd.no();
      board.set(G);
      this.say('Nu încă. ' + L.cap[i >> 1], 'bad');
      return true;
    }
    snd.mv(m.captured);
    this.i++;
    board.set(G, [from, to], dragged ? null : [from, to]);
    if (this.done) {
      this.screens.learned(L.id);
      this.say(L.end, 'good');
    } else {
      this.say(`Bravo! ${L.me == 'b' ? 'Albul' : 'Negrul'} mută...`);
      this.reply();
    }
    return true;
  }

  reply() {
    const { L, G } = this,
      { mv, snd, wait } = this.app;
    this.lock = true;
    wait(() => {
      const m = G.move(mv(L.l[this.i]));
      this.i++;
      this.lock = false;
      snd.mv(m.captured);
      this.board.set(G, [m.from, m.to], [m.from, m.to]);
      this.say(L.cap[this.i >> 1]);
    }, 700);
  }
}

// Mat regelui singur: elevul joacă până dă mat, cu cel mult 50 de mutări.
class EndingScreen {
  constructor(app, screens, id) {
    const at = ENDINGS.findIndex((x) => x.id == id);
    this.app = app;
    this.screens = screens;
    this.L = ENDINGS[at];
    this.after = ENDINGS[at + 1];
    this.G = new Chess(app.fen(this.L.f));
    this.lock = false;
  }

  start() {
    const { $, nt, view, shell, go, setActions } = this.app,
      { L, G, after, screens } = this;
    view(
      'lectie',
      shell(
        `<h2>${L.n}</h2><p style="margin-top:6px">${nt(L.idea)}</p><ol style="margin:10px 0 0;padding-left:26px">${L.st.map((x) => `<li>${nt(x)}</li>`).join('')}</ol><p class="msg" id="msg" aria-live="polite"></p><div class="r" id="act"></div>`,
        'les',
      ),
      1,
    );
    this.board = Board($('#bd'), {
      can: () => !this.lock,
      move: (from, to, dragged) => this.move(from, to, dragged),
    });
    this.board.set(G);
    this.render('Joci cu albul. Dă mat în 50 de mutări.');
    setActions({
      quit: () => go('lectii'),
      re: () => screens.ending(L.id),
      undo: () => this.undo(),
      nx: () => (after ? screens.ending(after.id) : go('lectii')),
    });
  }

  // chess.js pune și repetarea la remiză; aici elevul poate încerca din nou aceeași idee.
  get draw() {
    return drawText(this.G, EndingScreen.DRAWS);
  }

  render(text) {
    const { $, nt } = this.app,
      won = this.G.in_checkmate(),
      { draw } = this,
      quiet = quietMoves(this.G);
    this.lock = won || !!draw;
    $('#msg').innerHTML = nt(won ? 'Șah mat! Bravo!' : draw || text);
    $('#msg').className = 'msg ' + (won ? 'good' : draw ? 'bad' : '');
    $('#pn').textContent = `${quiet >> 1} din 50`;
    $('#pg').style.width = quiet + '%';
    $('#act').innerHTML =
      (won
        ? `<button class="go" data-a="nx">${this.after ? 'Mai departe' : 'Toate lecțiile'}</button>`
        : '<button data-a="undo">Înapoi</button>') + '<button data-a="re">Din nou</button>';
  }

  move(from, to, dragged) {
    const { G } = this,
      { snd, wait } = this.app;
    if (!G.move({ from, to })) return false;
    snd.mv();
    this.board.set(G, [from, to], dragged ? null : [from, to]);
    this.render('Regele negru mută...');
    if (G.in_checkmate()) this.screens.learned(this.L.id);
    if (this.lock) return true;
    this.lock = true;
    wait(() => {
      const m = G.move(defend(G));
      snd.mv(m.captured);
      this.board.set(G, [m.from, m.to], [m.from, m.to]);
      this.render(m.captured ? 'Regele ți-a luat o piesă! Mai poți da mat?' : 'E rândul tău.');
    }, 500);
    return true;
  }

  undo() {
    if (this.lock && !this.draw) return;
    do this.G.undo();
    while (this.G.turn() != 'w');
    this.board.set(this.G);
    this.render('E rândul tău.');
  }
}
EndingScreen.DRAWS = {
  stalemate: 'Pat! Regele nu are unde muta. E remiză.',
  material: 'Regele ți-a luat piesa. Nu mai poți da mat. E remiză.',
  fifty: '50 de mutări fără mat. E remiză.',
};
