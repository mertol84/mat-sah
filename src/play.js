function createPlay({
  $,
  state,
  store,
  log,
  view,
  wait,
  snd,
  ro,
  nt,
  line,
  engineUrl,
  onLeave,
  setActions,
}) {
  // partidă
  let ai;
  return function play() {
    const LN = ['Ușor', 'Mediu', 'Greu'];
    let G = new Chess(),
      me = 'w',
      lv = 0,
      think = 0,
      hi = [],
      tip = '',
      logged = false;
    const saved = state.game;
    if (typeof saved?.pgn === 'string') {
      if (saved.me === 'b') me = 'b';
      if (LN[saved.lv]) lv = +saved.lv;
      // A damaged save starts a new game. An empty one is a game with all its moves taken back.
      if (G.load_pgn(saved.pgn) || G.history().length || !saved.pgn)
        logged = !!(saved.logged || saved.over);
      else G = new Chess();
      const h = G.history({ verbose: true }).pop();
      if (h) hi = [h.from, h.to];
    }
    view(
      'joaca',
      `<h1 style="margin-bottom:12px">Joacă o partidă</h1><div class="tr"><svg id="bd"></svg><div class="les"><div class="seg" id="lv" style="margin-bottom:8px"></div><p class="msg" id="msg" aria-live="polite"></p><div id="act"><div id="promotion" class="r"></div><div class="r"><button id="hintBtn" data-a="tip">Sfat</button><button id="retryBot" data-a="retry" hidden>Mai încearcă</button><button data-a="undo">Înapoi</button></div></div><p class="moves" id="mv" tabindex="0"></p><div class="r"><button data-a="new:w">Joc nou: alb</button><button data-a="new:b">Joc nou: negru</button><button data-a="pgn">Copiază partida</button></div></div></div>`,
    );
    const over = () => G.game_over();
    const save = () => {
      // O partidă intră o singură dată în jurnal, chiar dacă elevul dă înapoi și o termină iar.
      if (over() && !logged) {
        logged = true;
        log();
      }
      state.game = { pgn: G.pgn(), me, lv, over: over(), logged };
      store('sahJoc', state.game);
    };
    // Only the most recent request is allowed to change this game.
    let hint = null,
      promotion = null,
      error = '',
      serial = 0,
      pending = null;
    const stop = () => {
      serial++;
      if (pending) {
        clearTimeout(pending.timer);
        if (pending.worker) {
          pending.worker.terminate?.();
          ai = undefined;
        }
        pending = null;
      }
      think = 0;
    };
    let left = false;
    onLeave(() => {
      left = true;
      stop();
    });
    function repertoire() {
      const played = G.history();
      return OPENINGS.filter(
        (o) => o.g !== 2 && played.length < o.l.length && played.every((san, i) => o.s[i] === san),
      );
    }
    function ask(level, done) {
      if (think || over()) return;
      error = '';
      const id = ++serial;
      const lines = repertoire();
      const ply = G.history().length;
      const q = {
        id,
        level,
        fen: G.fen(),
        previous: G.searchPosition().previous(),
        book: [...new Set(lines.map((o) => o.l[ply]))],
      };
      const active = () => pending === job && serial === id;
      const job = { timer: null, worker: null };
      pending = job;
      think = 1;
      function accept(d) {
        if (!active() || !d || d.id !== id || G.fen() !== q.fen) return false;
        const move = G.moves({ verbose: true }).find(
          (m) =>
            m.from === d.from && m.to === d.to && (!m.promotion || m.promotion === d.promotion),
        );
        if (!move) return false;
        clearTimeout(job.timer);
        pending = null;
        think = 0;
        const opening = lines.find((o) => o.l[ply] === move.from + move.to && o.me === G.turn());
        done(move, opening?.t[ply >> 1]);
        return true;
      }
      function local() {
        if (!active() || job.local) return;
        job.local = true;
        clearTimeout(job.timer);
        if (job.worker) {
          job.worker.terminate?.();
          ai = undefined;
        }
        const engine = ChessEngine.search(q, true);
        const step = () => {
          if (!active()) return;
          try {
            const r = engine.next();
            if (!r.done) {
              job.timer = setTimeout(step, 0);
              return;
            }
            if (accept(r.value)) return;
          } catch (e) {
            if (!active()) throw e;
          }
          pending = null;
          think = 0;
          error = 'Robotul nu a găsit o mutare. Mai încercăm?';
          ui();
        };
        job.timer = setTimeout(step, 0);
      }
      try {
        if (ai === undefined) ai = new Worker(engineUrl);
        if (!ai) return local();
        const worker = (job.worker = ai);
        worker.onerror = worker.onmessageerror = local;
        worker.onmessage = ({ data }) => {
          if (!active() || job.local) return;
          if (Number.isInteger(data?.id) && data.id !== id) return;
          if (!accept(data)) local();
        };
        job.timer = setTimeout(() => {
          // Play on without this worker, but use it again if its late answer arrives.
          worker.onmessage = () => {
            ai = worker;
          };
          ai = job.worker = null;
          local();
        }, 3000);
        worker.postMessage(q);
      } catch (e) {
        if (!job.worker) ai = null;
        local();
      }
    }
    const pieceName = {
      p: 'pionul',
      n: 'calul',
      b: 'nebunul',
      r: 'turnul',
      q: 'dama',
      k: 'regele',
    };
    function explain(m, caption) {
      if (m.san.endsWith('#')) return 'Șah mat! Regele nu mai are nicio scăpare.';
      if (caption) return caption;
      if (m.flags.includes('k') || m.flags.includes('q'))
        return 'Fă rocada. Regele se adăpostește și turnul intră în joc.';
      if (m.promotion) return 'Pionul ajunge la capăt. Alege ' + pieceName[m.promotion] + '.';
      if (m.flags.includes('e')) return 'Ia pionul în trecere. Doar acum poți face asta.';
      if (m.captured)
        return 'Iei ' + pieceName[m.captured] + (m.san.endsWith('+') ? ' și dai șah.' : '.');
      if (G.in_check()) return 'Așa îți aperi regele de șah.';
      if (m.san.endsWith('+')) return 'Dai șah. Cum poate răspunde celălalt rege?';
      if (['e4', 'd4', 'e5', 'd5'].includes(m.to)) return 'Ocupă centrul tablei.';
      if ('bn'.includes(m.piece) && m.from[1] === (m.color === 'w' ? '1' : '8'))
        return 'Scoate o piesă în joc.';
      return 'Privește ce câmpuri controlează piesa de pe ' + m.to + '.';
    }
    const render = () => {
      $('#lv').innerHTML = LN.map(
        (x, i) => `<button data-a="lv:${i}" aria-pressed="${i == lv}">${x}</button>`,
      ).join('');

      $('#hintBtn').textContent = hint ? 'Arată mutarea' : 'Sfat';
      $('#hintBtn').disabled = over() || G.turn() !== me || !!promotion;
      $('#retryBot').hidden = !error;
      $('#promotion').innerHTML = promotion
        ? ['q', 'r', 'b', 'n', 'cancel']
            .map(
              (c) =>
                '<button data-a="promote:' +
                c +
                '">' +
                { q: 'Damă', r: 'Turn', b: 'Nebun', n: 'Cal', cancel: 'Renunță' }[c] +
                '</button>',
            )
            .join('')
        : '';
      const h = G.history().map(ro);
      $('#mv').innerHTML = nt(line(h)) || 'Mutările apar aici.';
      $('#mv').scrollTop = 9999;
      const m = $('#msg');
      m.className = 'msg';
      if (error || promotion) {
        m.textContent = error || 'În ce piesă transformi pionul?';
        return;
      }
      if (over()) {
        if (G.in_checkmate()) {
          const w = G.turn() != me;
          m.textContent = w
            ? 'Șah mat! Ai câștigat!'
            : 'Șah mat. Robotul a câștigat. Unde ai greșit?';
          m.className = 'msg ' + (w ? 'good' : 'bad');
        } else
          m.textContent =
            (G.in_stalemate()
              ? 'Pat.'
              : G.insufficient_material()
                ? 'Prea puține piese pentru mat.'
                : G.in_threefold_repetition()
                  ? 'Aceeași poziție de trei ori.'
                  : 'În 50 de mutări nu s-a luat nicio piesă și nu s-a mutat niciun pion.') +
            ' E remiză.';
        if (tip) m.textContent += ' ' + tip;
      } else
        m.innerHTML = nt(
          tip ||
            (think || G.turn() != me
              ? 'Robotul se gândește...'
              : G.in_check()
                ? 'Ești în șah! Apără regele.'
                : 'E rândul tău. Ce vrea robotul?'),
        );
    };
    const ui = () => {
      // Rendering can drop the focused button. Its new copy or the board takes the focus.
      const name = document.activeElement?.dataset?.a;
      render();
      if (name)
        ($(`[data-a="${name}"]:enabled:not([hidden])`) ?? $('#bd')).focus({ preventScroll: true });
    };
    const reply = () => {
      if (over() || G.turn() === me || think) return ui();
      ask(lv, (r) => {
        const m = G.move(r);
        tip = '';
        snd.mv(m.captured);
        hi = [m.from, m.to];
        B.set(G, hi, hi);
        save();
        ui();
      });
      ui();
    };
    const studentMove = (a, z, dr, choice) => {
      if (think || over() || G.turn() !== me) return false;
      if (
        !choice &&
        G.get(a)?.type === 'p' &&
        '18'.includes(z[1]) &&
        G.moves({ square: a, verbose: true }).some((m) => m.to === z && m.promotion)
      ) {
        promotion = { a, z, dr };
        ui();
        return true;
      }
      const m = G.move({ from: a, to: z, promotion: choice || 'q' });
      if (!m) return false;
      promotion = hint = null;
      tip = error = '';
      snd.mv(m.captured);
      hi = [a, z];
      B.set(G, hi, dr ? null : hi);
      save();
      if (over()) {
        if (G.in_checkmate()) snd.ok();
      } else {
        const token = ++serial;
        wait(() => {
          if (token === serial) reply();
        }, 150);
      }
      ui();
      return true;
    };
    const B = Board($('#bd'), {
      can: () => !promotion && !think && !over() && G.turn() === me,
      move: studentMove,
    });
    B.flip = me == 'b';
    B.set(G, hi);
    ui();
    if (G.turn() != me) reply();
    const actions = {
      lv: (i) => {
        lv = +i;
        save();
        ui();
      },
      new: (c) => {
        stop();
        promotion = hint = null;
        error = '';
        G = new Chess();
        logged = false;
        me = c;
        hi = [];
        tip = '';
        B.flip = c == 'b';
        B.set(G);
        save();
        reply();
      },
      undo: () => {
        stop();
        promotion = hint = null;
        error = '';
        tip = '';
        if (!G.history().length) return reply();
        G.undo();
        while (G.history().length && G.turn() != me) G.undo();
        hi = [];
        B.set(G);
        save();
        if (G.turn() != me) reply();
        else ui();
      },
      retry: () => {
        if (!error || think) return;
        error = '';
        if (G.turn() === me) actions.tip();
        else reply();
      },
      promote: (piece) => {
        if (!promotion) return;
        const { a, z, dr } = promotion;
        promotion = null;
        if (piece === 'cancel') {
          B.set(G, hi);
          ui();
          return;
        }
        studentMove(a, z, dr, piece);
      },
      tip: () => {
        if (think || promotion || over() || G.turn() != me) return;
        if (hint) {
          const { m, caption } = hint;
          tip = ro(m.san) + ' · ' + explain(m, caption);
          B.set(G, [m.from, m.to]);
          ui();
          return;
        }
        ask(2, (m, caption) => {
          hint = { m, caption };
          tip = 'Vezi ' + pieceName[m.piece] + ' de pe ' + m.from + '. Unde poate merge?';
          B.mark = m.from;
          B.draw();
          ui();
        });
        ui();
      },
      pgn: async () => {
        const t = G.pgn() || '';
        try {
          await navigator.clipboard.writeText(t);
          tip = 'Partida e copiată.';
        } catch (e) {
          tip = t;
        }
        if (!left) ui();
      },
    };
    setActions(actions);
  };
}
