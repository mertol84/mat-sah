{
  const D = WEEKS,
    LS = TACTICS;
  const $ = (s) => document.querySelector(s),
    ro = Pieces.san,
    // Cu majuscule „cxd4” (pion) și „Cxd4” (cal) ar arăta la fel, așa că notația rămâne cum e scrisă.
    nt = (s) => s.replace(/\b[RDTNC]?[a-h]?[1-8]?x?[a-h][1-8]\b/g, '<span class="nt">$&</span>');
  const day = (t = new Date()) =>
      `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`,
    ago = (n) => {
      const t = new Date();
      t.setDate(t.getDate() - n);
      return day(t);
    };
  const P = {};
  PRACTICE.bank.forEach((p) => (P[p.id] = p));
  const fen = (f) => f + ' w - - 0 1',
    mv = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || 'q' });
  LS.forEach((l, i) => {
    const g = new Chess(fen(l.f));
    l.s = l.l.map((u) => g.move(mv(u)).san);
    l.ex = PRACTICE.groups[i];
  });
  const line = (h) => h.map((x, i) => (i % 2 ? x : i / 2 + 1 + '. ' + x)).join(' ');
  [...OPENINGS, ...PAWNS].forEach((o) => {
    addMoves(o, o.f && fen(o.f));
    o.cap = o.f ? o.t : o.t.map((t, k) => `${ro(o.s[2 * k + (o.me == 'b')])}: ${t}`);
    o.end += ` Toate mutările: ${line(o.s.map(ro))}`;
  });
  D.forEach((w) => w.d.forEach((d) => d.p.forEach((p) => (P[p.id] = p))));
  const ids = Object.keys(P),
    pc = (n, c = 'w') =>
      `<svg viewBox="0 0 45 45" aria-hidden="true"><use href="#${c + n}"/></svg>`;
  const lessons = [...LS, ...PAWNS, ...ENDINGS, ...OPENINGS];
  const xp = () =>
    ids.reduce((a, i) => a + (state.results[i] ? Progress.points(state.results[i]) : 0), 0) +
    lessons.filter((x) => state.lessons[x.id]).length * Progress.LESSON_POINTS;
  const LEVELS = [
    ['p', 0],
    ['n', 150],
    ['b', 500],
    ['r', 1200],
    ['q', 2200],
    ['k', 3600],
  ].map(([piece, from]) => ({ piece, from, name: Pieces.title(piece) }));
  const level = () => {
    const points = xp(),
      next = LEVELS.find((l) => l.from > points);
    return {
      points,
      next,
      ...LEVELS[(next ? LEVELS.indexOf(next) : LEVELS.length) - 1],
      bar: `<i style="width:${next ? (points / next.from) * 100 : 100}%"></i>`,
    };
  };
  const streak = () => {
    let n = 0,
      k = state.activity[ago(0)] ? 0 : 1;
    while (state.activity[ago(k)]) {
      n++;
      k++;
    }
    return n;
  };
  // Din zilele notate, oricând au fost notate: ceasul se poate întoarce. `best` vine din salvări vechi.
  const threeDays = () =>
    state.activity.best >= 3 ||
    Object.keys(state.activity)
      .sort()
      .map((d) => Date.parse(d) / 864e5)
      .some((d, i, days) => days[i + 2] === d + 2);
  const todo = () => ids.filter((i) => Progress.pending(state.results[i])),
    // `ahead`: peste câte zile.
    reviewDates = (ahead = 0) => ({
      today: ago(-ahead),
      cutoff: ago(Progress.REVIEW_DAYS - ahead),
    }),
    due = (ahead) => {
      const { today, cutoff } = reviewDates(ahead);
      return ids.filter((i) => Progress.due(state.results[i], today, cutoff));
    },
    // Ziua în care revine prima greșeală, când nu e niciuna de refăcut azi.
    nextReview = () => {
      let n = 1;
      while (!due(n).length) n++;
      return ['mâine', 'poimâine'][n - 1] ?? 'peste ' + nr(n, 'zi', 'zile');
    };
  const cnt = (day) => day.p.filter((p) => state.results[p.id]).length,
    done = (day) => cnt(day) == day.p.length,
    contest = D[1].d.at(-1);
  // Prima zi neterminată.
  const next = () => {
    for (const [w, week] of D.entries()) {
      const d = week.d.findIndex((day) => !done(day));
      if (d >= 0) return { w, d };
    }
    return null;
  };
  const nr = (n, a, b) =>
    n == 1 ? '1 ' + a : n + (n == 0 || (n % 100 > 0 && n % 100 < 20) ? ' ' : ' de ') + b;
  // sunet
  let ac;
  const beep = (f, t, w = 'triangle', d = 0) => {
    if (!state.options.sound) return;
    try {
      ac = ac || new AudioContext();
      if (ac.state == 'suspended') ac.resume();
      const o = ac.createOscillator(),
        g = ac.createGain(),
        s = ac.currentTime + d;
      o.type = w;
      o.frequency.value = f;
      g.gain.setValueAtTime(0.16, s);
      g.gain.exponentialRampToValueAtTime(0.001, s + t);
      o.connect(g).connect(ac.destination);
      o.start(s);
      o.stop(s + t);
    } catch (e) {}
  };
  // Pregătirea sunetului ține pagina pe loc, așa că o facem înainte de prima atingere, cât pagina e
  // liberă. Până la atingere browserul ține sunetul oprit.
  if (state.options.sound)
    globalThis.requestIdleCallback?.(() => {
      try {
        ac = ac || new AudioContext();
      } catch (e) {}
    });
  const snd = {
    mv: (c) => (c ? (beep(190, 0.09), beep(130, 0.1, 'triangle', 0.03)) : beep(260, 0.07)),
    ok: () => [523, 659, 784].forEach((f, i) => beep(f, 0.18, 'sine', i * 0.09)),
    no: () => beep(150, 0.22, 'sine'),
  };
  // tabla
  const TH = [
    ['Gri', '#f4f5f6', '#b3bac1', '#3b4857'],
    ['Lemn', '#efd9b4', '#b58863', '#4b2e1c'],
    ['Turneu', '#efecd8', '#6f9468', '#24452f'],
  ];
  const theme = () => {
    if (!TH[state.options.board]) state.options.board = 0;
    const t = TH[state.options.board];
    document.documentElement.style.setProperty('--lt', t[1]);
    document.documentElement.style.setProperty('--dk', t[2]);
    document.documentElement.style.setProperty('--fr', t[3]);
  };
  theme();
  // ecrane
  const NAV = [
    ['acasa', 'Acasă', 'k'],
    ['lectii', 'Lecții', 'b'],
    ['deschideri', 'Deschideri', 'n'],
    ['joaca', 'Joacă', 'r'],
    ['progres', 'Progres', 'q'],
    ['parinte', 'Părinte', 'p'],
  ];
  // Tot ce arată un meniu vine din progres și din data de azi.
  const facts = () => ago(0) + JSON.stringify(state);
  let scr = '',
    run = 0,
    drawn = '',
    act = {};
  const setActions = (actions) => {
    act = actions;
  };
  const focus = (v) => $('#app').classList.toggle('focus', v);
  let cancelBot = () => {};
  const view = (id, html, f) => {
    cancelBot();
    cancelBot = () => {};
    run++;
    drawn = facts();
    scr = id;
    focus(!!f);
    act = {};
    $('#m').innerHTML = html;
    $('#nav').innerHTML =
      '<strong>Școala de șah</strong>' +
      NAV.map(
        (n) =>
          `<button data-go="${n[0]}" ${n[0] == id ? 'aria-current="page"' : ''}>${pc(n[2], n[0] == id ? 'b' : 'w')}${n[1]}</button>`,
      ).join('');
    scrollTo(0, 0);
    // Tell a screen reader which screen this is. The first one keeps the browser's own focus.
    const h = $('#m h1, #m h2');
    document.title = `${id == 'acasa' ? 'Acasă' : h.textContent || 'Exerciții'} – Antrenament de șah`;
    if (run == 1) return;
    h.tabIndex = -1;
    h.focus({ preventScroll: true });
  };
  const wait = (f, ms) => {
    const k = run;
    setTimeout(() => {
      if (k == run) f();
    }, ms);
  };
  const go = (id) => {
    if (!SC[id]) id = 'acasa';
    if (location.hash != '#' + id) history.replaceState(null, '', '#' + id);
    SC[id]();
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-go],[data-a]');
    if (!b || b.disabled) return;
    if (b.dataset.go) return go(b.dataset.go);
    const [k, v] = b.dataset.a.split(':');
    act[k] && act[k](v, b);
  });
  addEventListener('hashchange', () => go(location.hash.slice(1)));
  const openDay = (day) =>
    session(
      day.p.map((p) => p.id),
      { contest: day == contest },
    );
  const row = (action, icon, name, text, mark) =>
    `<button class="row" data-a="${action}">${icon}<span><b>${name}</b>${text}</span><em>${mark}</em></button>`;
  const lessonRow = (action, icon, lesson, text, learned = '✓ făcută') =>
    row(
      action,
      icon,
      lesson.n,
      text,
      state.lessons[lesson.id] ? learned : '+' + Progress.LESSON_POINTS,
    );
  const SC = {
    acasa() {
      const n = next(),
        l = level(),
        q = due(),
        st = streak(),
        today = n && D[n.w].d[n.d],
        c = n && cnt(today),
        x = LS.find((a) => !state.lessons[a.id]) || LS[0],
        topic = (d) => d.n || 'Mat, tactică și final';
      const step = (w, d, i) => {
        const now = d == today;
        return `<li class="${done(d) ? 'done' : now ? 'now' : ''}"><button data-a="day:${w}-${i}" ${now ? 'aria-current="step"' : ''}><i>${done(d) ? '✓' : now ? pc('n') : i + 1}</i><span><b>Ziua ${i + 1}</b>${topic(d)}</span><em>${cnt(d)} din ${d.p.length}</em></button></li>`;
      };
      view(
        'acasa',
        `<div class="me">${pc(l.piece)}<div><p><b>${l.name}</b><span>${l.next ? `${l.points} din ` : ''}${nr(l.next ? l.next.from : l.points, 'punct', 'puncte')}</span></p><div class="bar">${l.bar}</div></div><p class="days7"><b>${nr(st, 'zi', 'zile')} la rând</b><span aria-hidden="true">${[6, 5, 4, 3, 2, 1, 0].map((k) => `<i class="${state.activity[ago(k)] ? 'on' : ''}"></i>`).join('')}</span></p></div>
 <section class="hero"><div>${
   n
     ? `<p>${D[n.w].n}, ziua ${n.d + 1}</p><h1>${topic(today)}</h1><p>${c ? `Ai făcut ${c} din ${today.p.length}` : `${today.p.length} probleme`}</p><button class="go" data-a="start">${c ? 'Mai departe' : 'Începe'}</button>`
     : '<p>Bravo!</p><h1>Toate zilele sunt făcute!</h1><p>Fă o lecție sau joacă.</p><button class="go" data-go="joaca">Joacă o partidă</button>'
 }</div><svg id="mini"></svg></section>
 <div class="also">
 <button class="row" data-a="rev" ${todo().length ? '' : 'disabled'}>${pc('p')}<span><b>Refă greșelile</b>${todo().length ? (q.length ? nr(q.length, 'problemă', 'probleme') + ' de refăcut' : 'Mai bine ' + nextReview()) : 'Nimic de refăcut'}</span></button>
 <button class="row" data-a="les:${x.id}">${pc(x.pc)}<span><b>${x.n}</b>${state.lessons[x.id] ? 'Fă lecția iar' : 'Lecție nouă, +' + nr(Progress.LESSON_POINTS, 'punct', 'puncte')}</span></button>
 <button class="row" data-go="joaca">${pc('r')}<span><b>Joacă o partidă</b>${state.game && state.game.pgn && !state.game.over ? 'Ai una începută' : 'Cu robotul'}</span></button></div>
 <div class="weeks">${D.map((wn, w) => `<section><h2>${wn.n}</h2><ol class="path">${wn.d.map((d, i) => step(w, d, i)).join('')}</ol></section>`).join('')}</div>`,
      );
      const mini = $('#mini');
      Board(mini, { can: () => false }).set(
        new Chess(n ? fen(today.p.find((p) => !state.results[p.id]).f) : undefined),
      );
      mini.setAttribute('role', 'presentation');
      mini.setAttribute('aria-hidden', 'true');
      mini.setAttribute('tabindex', '-1');
      act = {
        day: (v) => {
          const [w, d] = v.split('-').map(Number);
          openDay(D[w].d[d]);
        },
        start: () => openDay(today),
        rev: () => session(q.length ? q : todo(), {}),
        les: lesson,
      };
    },
    lectii() {
      view(
        'lectii',
        `<h1>Lecții</h1><p class="dim">Alege o lecție. Apoi fă exerciții, câte ${SERIES}.</p><div class="rows">${LS.map((x) => lessonRow('les:' + x.id, pc(x.pc), x, `${x.sub}<br>${x.ex.filter((q) => state.results[q]?.s).length} din ${x.ex.length} făcute`)).join('')}</div>
 <h2 style="margin-top:26px">Rege și pion</h2><p class="dim">Pătratul și opoziția.</p><div class="rows">${PAWNS.map((x) => lessonRow('pion:' + x.id, pc(x.pc, x.me), x, x.sub)).join('')}</div>
 <h2 style="margin-top:26px">Mat regelui singur</h2><p class="dim">Joacă până dai mat.</p><div class="rows">${ENDINGS.map((x) => lessonRow('mat:' + x.id, pc(x.pc), x, x.sub, '✓ făcut')).join('')}</div>`,
      );
      act = { les: practiceSets, pion: lesson, mat: ending };
    },
    deschideri() {
      view(
        'deschideri',
        `<h1>Deschideri</h1><p class="dim" style="margin-bottom:22px">Fă mutările pe tablă. Află de ce sunt bune.</p>${[
          'Cu albul',
          'Cu negrul',
          'Mat rapid',
        ]
          .map(
            (g, k) =>
              `<h2>${g}</h2><div class="rows">${OPENINGS.filter((x) => x.g == k)
                .map((x) => lessonRow('les:' + x.id, pc('nrq'[k], x.me), x, nt(x.sub)))
                .join('')}</div>`,
          )
          .join('')}`,
      );
      act = { les: lesson };
    },
    joaca() {
      play();
    },
    progres() {
      const l = level(),
        R = state.results,
        K = [
          ['Mat în 1', 'm1'],
          ['Mat în 2', 'm2'],
          ['Mat în 3', 'm3'],
          ['Tactică', 't'],
          ['Final', 'e'],
        ],
        // Rezultatele din versiunea veche nu spun a câta încercare a fost.
        known = ids.filter((i) => R[i] && !R[i].o),
        f = (n) => known.filter((i) => Progress.first(R[i]) == n).length,
        days = Array.from({ length: 14 }, (_, i) => ago(i)).reverse(),
        B = [
          ['p', 'Prima problemă', ids.some((i) => R[i])],
          ['n', '10 din prima', ids.filter((i) => Progress.atFirst(R[i])).length >= 10],
          ['b', '3 zile la rând', threeDays()],
          ['r', 'Săptămâna 2 gata', D[1].d.every(done)],
          ['q', 'Toate lecțiile', lessons.every((x) => state.lessons[x.id])],
          ['k', 'Concurs fără greș', contest.p.every((p) => Progress.atFirst(R[p.id]))],
        ];
      view(
        'progres',
        `<h1>Nivel: ${l.name}</h1><p class="dim" style="margin:4px 0 10px">${nr(l.points, 'punct', 'puncte')}${l.next ? `. ${l.next.name} vine la ${l.next.from}.` : '. Cel mai sus!'}</p><div class="bar" style="margin-bottom:26px">${l.bar}</div>
 <div class="stats"><p><b>${f(2)}</b>din prima</p><p><b>${f(1)}</b>din a doua sau cu ajutor</p><p><b>${f(0)}</b>greșite</p></div>
 <div class="cols"><section><h2>Pe feluri</h2><p class="dim">Din prima, din câte ai făcut</p>${K.map(
   ([n, kind]) => {
     const a = known.filter((i) => P[i].k == kind),
       g = a.filter((i) => Progress.atFirst(R[i])).length;
     return `<p style="margin:12px 0 4px;display:flex;justify-content:space-between"><b>${n}</b><span>${a.length ? g + ' din ' + a.length : 'încă nimic'}</span></p><div class="bar"><i style="width:${a.length ? (g / a.length) * 100 : 0}%"></i></div>`;
   },
 ).join('')}</section>
 <section><h2>${nr(days.length, 'zi', 'zile')}</h2><div class="days">${days.map((d) => `<i class="${state.activity[d] ? 'on' : ''}" title="${d}: ${state.activity[d] || 0}"></i>`).join('')}</div><p class="dim">Azi: ${nr(state.activity[ago(0)] || 0, 'lucru făcut', 'lucruri făcute')}</p><h2 style="margin-top:24px">Insigne</h2><div class="badges">${B.map((b) => `<div class="${b[2] ? '' : 'no'}">${pc(b[0])}<b>${b[1]}</b><br>${b[2] ? 'O ai' : 'Încă nu'}</div>`).join('')}</div></section></div>`,
      );
    },
    parinte() {
      parentScreen();
    },
  };
  const log = () => {
    const t = ago(0);
    state.activity[t] = (state.activity[t] || 0) + 1;
    save('activity');
  };
  const where = (f) => {
    const g = new Chess(fen(f)),
      A = { w: [], b: [] };
    for (const t of 'kqrbnp')
      g.board().forEach((r, y) =>
        r.forEach((p, x) => {
          if (p && p.type == t)
            A[p.color].push((t == 'p' ? '' : ro(t.toUpperCase())) + 'abcdefgh'[x] + (8 - y));
        }),
      );
    return nt(`Alb: ${A.w.join(', ')}<br>Negru: ${A.b.join(', ')}`);
  };
  const shell = (right, cls = '') =>
    `<div class="top"><button data-a="quit" aria-label="Închide">✕</button><div class="bar"><i id="pg"></i></div><span id="pn"></span></div><div class="tr"><svg id="bd"></svg><div class="${cls}">${right}</div></div>`;
  const session = createTrainer({
    $,
    P,
    state,
    log,
    save,
    reviewDates,
    view,
    shell,
    where,
    fen,
    mv,
    ro,
    nt,
    line,
    nr,
    snd,
    wait,
    pc,
    go,
    practiceSets: (id) => practiceSets(id),
    setActions,
  });
  // lecții
  const { practiceSets, lesson, ending } = createLessons({
    $,
    state,
    save,
    ago,
    log,
    snd,
    fen,
    mv,
    nt,
    pc,
    row,
    shell,
    view,
    wait,
    go,
    session,
    setActions,
  });
  const parentScreen = createParent({
    $,
    state,
    save,
    nr,
    snd,
    TH,
    theme,
    view,
    wait,
    setActions,
    contest,
  });
  // partidă
  const engineUrl = document.currentScript?.src.replace(/app\.js(\?.*)?$/, 'ai.js$1') || 'src/ai.js';
  const play = createPlay({
    $,
    state,
    save,
    log,
    view,
    wait,
    snd,
    ro,
    nt,
    line,
    engineUrl,
    onLeave: (stop) => {
      cancelBot = stop;
    },
    setActions,
  });
  // RobotGame replaces a damaged save. It replays the game here once, because a long one takes time.
  const readGame = () => {
    if (!state.game || state.game.over) return;
    const game = new RobotGame(state.game);
    Object.assign(state.game, game.loaded ? { over: game.over } : game.save());
  };
  readGame();
  addEventListener('storage', ({ key }) => {
    readGame();
    theme();
    if (key === KEYS.game || key === null) play.sync();
    refresh();
  });
  addEventListener('pagehide', play.release);
  // Un meniu rămas deschis arată mereu ziua de azi și ce s-a lucrat în altă filă.
  const refresh = () => {
    if (!['acasa', 'lectii', 'deschideri', 'progres'].includes(scr) || drawn === facts()) return;
    const buttons = () => [...document.querySelectorAll('button')],
      active = document.activeElement,
      at = buttons().indexOf(active),
      y = scrollY,
      // Seriile unei lecții sunt tot în meniul „Lecții”.
      lesson = scr == 'lectii' && LS.find((l) => l.n == $('#m h1').textContent);
    if (lesson) practiceSets(lesson.id);
    else SC[scr]();
    // view() a pus focusul pe titlu și pagina sus.
    if (at >= 0) buttons()[at]?.focus({ preventScroll: true });
    else if (active == document.body) document.activeElement.blur();
    scrollTo(0, y);
  };
  document.addEventListener('visibilitychange', refresh);
  addEventListener('focus', refresh);
  addEventListener('load', () => setInterval(refresh, 3e4));
  go(location.hash.slice(1) || 'acasa');
}
