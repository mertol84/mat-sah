// Ecranul Joacă. Regulile partidei sunt în game.js, iar robotul în robot.js.
const createPlay = ({ engineUrl, ...app }) => {
  const robot = new Robot(engineUrl);
  // Numele acestei file, scris în partida salvată.
  app.tab = Math.random();
  let screen;
  const play = () => (screen = new PlayScreen(app, robot)).open();
  play.sync = () => screen && !screen.left && screen.resume();
  play.release = () => screen && !screen.left && screen.release();
  return play;
};

class PlayScreen {
  constructor(app, robot) {
    this.app = app;
    this.robot = robot;
    this.left = false;
  }

  // Uită sfatul, promovarea începută și mesajele.
  clear() {
    this.hint = null;
    this.promotion = null;
    this.error = '';
    this.tip = '';
  }

  open() {
    const { $, view, onLeave, setActions } = this.app;
    view(
      'joaca',
      `<h1 style="margin-bottom:12px">Joacă o partidă</h1><div class="tr"><svg id="bd"></svg><div class="les"><p id="lvn">Cât de bun e robotul?</p><div class="seg" id="lv" role="group" aria-labelledby="lvn"></div><p class="msg" id="msg" aria-live="polite"></p><div id="act"><div id="promotion" class="r"></div><div class="r"><button id="hintBtn" data-a="tip">Sfat</button><button id="retryBot" data-a="retry" hidden>Mai încearcă</button><button data-a="undo">Înapoi</button></div></div><p class="moves" id="mv" tabindex="0"></p><div class="r"><button data-a="new:w">Joc nou: alb</button><button data-a="new:b">Joc nou: negru</button><button data-a="pgn">Copiază partida</button></div></div></div>`,
    );
    onLeave(() => {
      this.left = true;
      this.stop();
      this.release();
    });
    this.board = Board($('#bd'), {
      can: () => !this.promotion && !this.robot.thinking && this.game.studentTurn,
      move: (from, to, dragged) => this.move(from, to, dragged),
    });
    this.resume();
    setActions({
      lv: (level) => {
        this.game.level = +level;
        this.save();
        this.reply();
      },
      new: (color) => this.restart(color),
      undo: () => this.undo(),
      retry: () => this.retry(),
      promote: (piece) => this.promote(piece),
      tip: () => this.help(),
      pgn: () => this.copy(),
    });
  }

  // Pune pe tablă partida salvată. Robotul răspunde doar în fila care a salvat ultima.
  // Dacă ea nu mai răspunde (browserul s-a oprit), mută după un timp robotul de aici.
  resume() {
    this.stop();
    this.clear();
    this.game = new RobotGame(this.app.state.game);
    this.seen = this.stored;
    this.board.flip = this.game.me === 'b';
    this.board.set(this.game.G, this.game.last);
    if (this.game.robotTurn) {
      if (this.elsewhere) this.later(() => this.takeTurn(), 10000);
      else this.takeTurn();
    }
    this.update();
  }

  // Altă filă a salvat ultima.
  get elsewhere() {
    const { state, tab } = this.app;
    return !!state.game?.tab && state.game.tab !== tab;
  }

  get stored() {
    return JSON.stringify(load(KEYS.game, null));
  }

  // O filă adormită de browser se poate trezi înainte să afle ce a salvat alta între timp.
  // Atunci robotul de aici nu mută, iar partida se reia așa cum e salvată.
  overtaken() {
    if (this.stored === this.seen) return false;
    this.app.state.game = load(KEYS.game, null);
    this.resume();
    return true;
  }

  // Pauza lasă celorlalte file timp să afle.
  takeTurn() {
    if (this.overtaken()) return;
    this.save();
    this.later(() => this.reply(), 150);
  }

  // Elevul pleacă înainte de răspuns: poate muta robotul din altă filă.
  release() {
    const { state, save } = this.app;
    if (!this.game.robotTurn || this.elsewhere) return;
    state.game = { ...state.game, tab: undefined };
    save('game');
  }

  save() {
    const { state, save, log, tab } = this.app;
    const first = this.game.countOnce();
    state.game = { ...this.game.save(), tab };
    // Partida, apoi jurnalul: altă filă află de mat înainte să îl numere și ea.
    save('game');
    this.seen = this.stored;
    if (first) log();
  }

  later(f, ms) {
    const pause = (this.pause = {});
    this.app.wait(() => {
      if (this.pause === pause) f();
    }, ms);
  }

  stop() {
    this.pause = null;
    this.robot.stop();
  }

  // Desenul

  // Rendering can drop the focused button. Its new copy or the board takes the focus.
  update() {
    const { $ } = this.app,
      name = document.activeElement?.dataset?.a;
    this.render();
    if (name)
      ($(`[data-a="${name}"]:enabled:not([hidden])`) ?? $('#bd')).focus({ preventScroll: true });
  }

  render() {
    const { $, ro, nt, line } = this.app,
      { game } = this;
    $('#lv').innerHTML = RobotGame.LEVELS.map(
      (name, i) => `<button data-a="lv:${i}" aria-pressed="${i === game.level}">${name}</button>`,
    ).join('');
    $('#hintBtn').textContent = this.hint ? 'Arată mutarea' : 'Sfat';
    $('#hintBtn').disabled = !game.studentTurn || !!this.promotion;
    $('#retryBot').hidden = !this.error;
    const choice = (piece, name) => `<button data-a="promote:${piece}">${name}</button>`;
    $('#promotion').innerHTML = this.promotion
      ? [...'qrbn'].map((p) => choice(p, Pieces.title(p))).join('') + choice('cancel', 'Renunță')
      : '';
    $('#mv').innerHTML = nt(line(game.G.history().map(ro))) || 'Mutările apar aici.';
    $('#mv').scrollTop = 9999;
    this.renderMessage($('#msg'));
  }

  renderMessage(el) {
    const { game, tip } = this;
    el.className = 'msg';
    if (this.error || this.promotion)
      el.textContent = this.error || 'În ce piesă transformi pionul?';
    else if (game.over) {
      const { text, mood } = game.result();
      if (mood) el.className += ' ' + mood;
      el.textContent = tip ? `${text} ${tip}` : text;
    } else el.innerHTML = this.app.nt(tip || game.prompt(this.robot.thinking));
  }

  // Mutările

  reply() {
    const { game } = this;
    this.pause = null;
    if (game.robotTurn && !this.robot.thinking)
      this.ask(game.level, (move) => {
        if (this.overtaken()) return;
        const m = game.move(move);
        this.tip = '';
        this.moved(m, true);
        this.update();
      });
    this.update();
  }

  ask(level, done) {
    this.error = '';
    this.robot.ask(this.game, level, done, () => {
      this.error = 'Robotul nu a găsit o mutare. Mai încercăm?';
      this.update();
    });
  }

  moved(m, slide) {
    const { G, last } = this.game;
    this.app.snd.mv(m.captured);
    this.board.set(G, last, slide ? last : null);
    this.save();
  }

  move(from, to, dragged, promotion) {
    const { game } = this;
    if (this.robot.thinking || !game.studentTurn) return false;
    if (!promotion && game.needsPromotion(from, to)) {
      this.promotion = { from, to, dragged };
      this.update();
      return true;
    }
    const m = game.move({ from, to, promotion: promotion || 'q' });
    if (!m) return false;
    this.clear();
    this.moved(m, !dragged);
    if (!game.over) this.later(() => this.reply(), 150);
    else if (game.G.in_checkmate()) this.app.snd.ok();
    this.update();
    return true;
  }

  // Butoanele

  restart(color) {
    this.stop();
    this.clear();
    this.game.start(color);
    this.board.flip = color === 'b';
    this.board.set(this.game.G);
    this.save();
    this.reply();
  }

  undo() {
    this.stop();
    this.clear();
    if (this.game.undo()) {
      this.board.set(this.game.G);
      this.save();
    }
    this.reply();
  }

  retry() {
    if (!this.error || this.robot.thinking) return;
    this.error = '';
    if (this.game.studentTurn) this.help();
    else this.reply();
  }

  promote(piece) {
    if (!this.promotion) return;
    const { from, to, dragged } = this.promotion;
    this.promotion = null;
    if (piece === 'cancel') {
      this.board.set(this.game.G, this.game.last);
      this.update();
    } else this.move(from, to, dragged, piece);
  }

  // Întâi arată piesa, apoi mutarea.
  help() {
    const { game, board, hint } = this;
    if (this.robot.thinking || this.promotion || !game.studentTurn) return;
    if (hint) {
      this.tip = `${this.app.ro(hint.san)} · ${game.explain(hint)}`;
      board.set(game.G, [hint.from, hint.to]);
    } else
      this.ask(RobotGame.LEVELS.length - 1, (m) => {
        this.hint = m;
        this.tip = `Vezi ${Pieces.the[m.piece]} de pe ${m.from}. Unde poate merge?`;
        board.mark = m.from;
        board.draw();
        this.update();
      });
    this.update();
  }

  async copy() {
    const pgn = this.game.G.pgn();
    try {
      await navigator.clipboard.writeText(pgn);
      this.tip = 'Partida e copiată.';
    } catch (e) {
      this.tip = pgn;
    }
    if (!this.left) this.update();
  }
}
