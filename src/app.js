{
  const { weeks: D, lessons: LS } = SAH;
  const $ = (s) => document.querySelector(s),
    F = 'abcdefgh',
    RO = { K: 'R', Q: 'D', R: 'T', B: 'N', N: 'C' },
    ro = (s) => s.replace(/[KQRBN]/g, (c) => RO[c]),
    // Cu majuscule „cxd4” (pion) și „Cxd4” (cal) ar arăta la fel, așa că notația rămâne cum e scrisă.
    nt = (s) => s.replace(/\b[RDTNC]?[a-h]?[1-8]?x?[a-h][1-8]\b/g, '<span class="nt">$&</span>');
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
  const day = (t = new Date()) =>
      `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`,
    ago = (n) => {
      const t = new Date();
      t.setDate(t.getDate() - n);
      return day(t);
    };
  const P = {};
  PRACTICE.bank.forEach((p) => (P[p.id] = p));
  LS.forEach((l, i) => (l.ex = PRACTICE.groups[i]));
  const fen = (f) => f + ' w - - 0 1';
  const line = (h) => h.map((x, i) => (i % 2 ? x : i / 2 + 1 + '. ' + x)).join(' ');
  [...OPENINGS, ...PAWNS].forEach((o) => {
    const g = new Chess(o.f && fen(o.f));
    o.s = o.m.split(' ');
    o.l = o.s.map((x) => {
      const m = g.move(x);
      return m.from + m.to;
    });
    o.cap = o.f ? o.t : o.t.map((t, k) => `${ro(o.s[2 * k + (o.me == 'b')])}: ${t}`);
    o.end += ` Toate mutările: ${line(o.s.map(ro))}`;
  });
  D.forEach((w, i) =>
    w.d.forEach((d, j) =>
      d.p.forEach((p) => {
        P[p.id] = p;
        p.w = i;
        p.dy = j;
      }),
    ),
  );
  let R = load('sahT1', {}),
    LOG = load('sahLog', {}),
    LD = load('sahLec', {}),
    O = { sound: 1, board: 0, ...load('sahOpt', {}) },
    GM = load('sahJoc', null);
  {
    const o = load('mat2s1', {});
    for (const i in o) if (P[i] && !R[i]) R[i] = { s: 1, o: 1 };
  }
  const ids = Object.keys(P),
    pc = (n, c = 'w') =>
      `<svg viewBox="0 0 45 45" aria-hidden="true"><use href="#${c + n}"/></svg>`;
  const xp = () =>
    ids.reduce((a, i) => a + (R[i] ? [0, 5, 10][Progress.first(R[i])] : 0), 0) +
    Object.keys(LD).length * 10;
  const LV = [
    ['Pion', 'p', 0],
    ['Cal', 'n', 150],
    ['Nebun', 'b', 500],
    ['Turn', 'r', 1200],
    ['Damă', 'q', 2200],
    ['Rege', 'k', 3600],
  ];
  const level = () => {
    const x = xp();
    let i = LV.length - 1;
    while (LV[i][2] > x) i--;
    return { i, x, n: LV[i], next: LV[i + 1] };
  };
  const streak = () => {
    let n = 0,
      k = LOG[ago(0)] ? 0 : 1;
    while (LOG[ago(k)]) {
      n++;
      k++;
    }
    return n;
  };
  const todo = () => ids.filter((i) => Progress.pending(R[i])),
    due = () => todo().filter((i) => !R[i].d || R[i].d <= ago(2));
  const next = () => {
    for (const w of [0, 1])
      for (let d = 0; d < 5; d++) if (D[w].d[d].p.some((p) => !R[p.id])) return { w, d };
    return null;
  };
  const nr = (n, a, b) =>
    n == 1 ? '1 ' + a : n + (n == 0 || (n % 100 > 0 && n % 100 < 20) ? ' ' : ' de ') + b;
  // sunet
  let ac;
  const beep = (f, t = 0.08, w = 'triangle', d = 0, v = 0.16) => {
    if (!O.sound) return;
    try {
      ac = ac || new AudioContext();
      if (ac.state == 'suspended') ac.resume();
      const o = ac.createOscillator(),
        g = ac.createGain(),
        s = ac.currentTime + d;
      o.type = w;
      o.frequency.value = f;
      g.gain.setValueAtTime(v, s);
      g.gain.exponentialRampToValueAtTime(0.001, s + t);
      o.connect(g).connect(ac.destination);
      o.start(s);
      o.stop(s + t);
    } catch (e) {}
  };
  const snd = {
    mv: (c) => (c ? (beep(190, 0.09), beep(130, 0.1, 'triangle', 0.03)) : beep(260, 0.07)),
    ok: () => [523, 659, 784].forEach((f, i) => beep(f, 0.18, 'sine', i * 0.09)),
    no: () => beep(150, 0.22, 'sine'),
  };
  // tabla
  const TH = [
    ['Gri', '#f4f5f6', '#b3bac1'],
    ['Lemn', '#f0d9b5', '#b58863'],
    ['Turneu', '#eeeed2', '#769656'],
  ];
  const theme = () => {
    const t = TH[O.board] || TH[0];
    document.documentElement.style.setProperty('--lt', t[1]);
    document.documentElement.style.setProperty('--dk', t[2]);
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
  let scr = '',
    run = 0,
    act = {};
  const focus = (v) => $('#app').classList.toggle('focus', v);
  let cancelBot = () => {};
  const view = (id, html, f) => {
    cancelBot();
    cancelBot = () => {};
    run++;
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
  const cnt = (w, d) => D[w].d[d].p.filter((p) => R[p.id]).length;
  const SC = {
    acasa() {
      const n = next(),
        l = level(),
        q = due(),
        st = streak(),
        today = n && D[n.w].d[n.d],
        c = n && cnt(n.w, n.d),
        x = LS.find((a) => !LD[a.id]) || LS[0],
        topic = (d) => d.n || 'Mat, tactică și final';
      const step = (w, d, i) => {
        const k = cnt(w, i),
          t = d.p.length,
          now = n && n.w == w && n.d == i;
        return `<li class="${k == t ? 'done' : now ? 'now' : ''}"><button data-a="day:${w}-${i}" ${now ? 'aria-current="step"' : ''}><i>${k == t ? '✓' : now ? pc('n') : i + 1}</i><span><b>Ziua ${i + 1}</b>${topic(d)}</span><em>${k} din ${t}</em></button></li>`;
      };
      view(
        'acasa',
        `<div class="me">${pc(l.n[1])}<div><p><b>${l.n[0]}</b><span>${l.next ? `${l.x} din ${l.next[2]} puncte` : `${l.x} puncte`}</span></p><div class="bar"><i style="width:${l.next ? (l.x / l.next[2]) * 100 : 100}%"></i></div></div><p class="days7"><b>${st} ${st == 1 ? 'zi' : 'zile'} la rând</b><span aria-hidden="true">${[6, 5, 4, 3, 2, 1, 0].map((k) => `<i class="${LOG[ago(k)] ? 'on' : ''}"></i>`).join('')}</span></p></div>
 <section class="hero"><div>${
   n
     ? `<p>${D[n.w].n}, ziua ${n.d + 1}</p><h1>${topic(today)}</h1><p>${c ? `Ai făcut ${c} din ${today.p.length}` : `${today.p.length} probleme`}</p><button class="go" data-a="start">${c ? 'Mai departe' : 'Începe'}</button>`
     : '<p>Bravo!</p><h1>Toate zilele sunt făcute!</h1><p>Fă o lecție sau joacă.</p><button class="go" data-go="joaca">Joacă o partidă</button>'
 }</div><svg id="mini"></svg></section>
 <div class="also">
 <button class="row" data-a="rev" ${todo().length ? '' : 'disabled'}>${pc('p')}<span><b>Refă greșelile</b>${todo().length ? (q.length ? nr(q.length, 'problemă', 'probleme') + ' de refăcut' : 'Mai bine poimâine') : 'Nimic de refăcut'}</span></button>
 <button class="row" data-a="les:${x.id}">${pc(x.pc)}<span><b>${x.n}</b>${LD[x.id] ? 'Fă lecția iar' : 'Lecție nouă, +10 puncte'}</span></button>
 <button class="row" data-go="joaca">${pc('r')}<span><b>Joacă o partidă</b>${GM && GM.pgn && !GM.over ? 'Ai una începută' : 'Cu robotul'}</span></button></div>
 <div class="weeks">${D.map((wn, w) => `<section><h2>${wn.n}</h2><ol class="path">${wn.d.map((d, i) => step(w, d, i)).join('')}</ol></section>`).join('')}</div>`,
      );
      const mini = $('#mini');
      Board(mini, { can: () => false }).set(
        new Chess(n ? fen(today.p.find((p) => !R[p.id]).f) : undefined),
      );
      mini.setAttribute('role', 'presentation');
      mini.setAttribute('aria-hidden', 'true');
      mini.setAttribute('tabindex', '-1');
      act = {
        day: (v) => {
          const [w, d] = v.split('-').map(Number);
          session(
            D[w].d[d].p.map((p) => p.id),
            { w, d },
          );
        },
        start: () =>
          session(
            today.p.map((p) => p.id),
            n,
          ),
        rev: () => session(q.length ? q : todo(), { rev: 1 }),
        les: lesson,
      };
    },
    lectii() {
      view(
        'lectii',
        `<h1>Lecții</h1><p class="dim">Alege o lecție. Apoi fă exerciții, câte 5.</p><div class="rows">${LS.map((x) => `<button class="row" data-a="les:${x.id}">${pc(x.pc)}<span><b>${x.n}</b>${x.sub}<br>${x.ex.filter((q) => R[q]?.s).length} din ${x.ex.length} făcute</span><em>${LD[x.id] ? '✓ făcută' : '+10'}</em></button>`).join('')}</div>
 <h2 style="margin-top:26px">Rege și pion</h2><p class="dim">Pătratul și opoziția.</p><div class="rows">${PAWNS.map((x) => `<button class="row" data-a="pion:${x.id}">${pc(x.pc, x.me)}<span><b>${x.n}</b>${x.sub}</span><em>${LD[x.id] ? '✓ făcută' : '+10'}</em></button>`).join('')}</div>
 <h2 style="margin-top:26px">Mat regelui singur</h2><p class="dim">Joacă până dai mat.</p><div class="rows">${ENDINGS.map((x) => `<button class="row" data-a="mat:${x.id}">${pc(x.pc)}<span><b>${x.n}</b>${x.sub}</span><em>${LD[x.id] ? '✓ făcut' : '+10'}</em></button>`).join('')}</div>`,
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
                .map(
                  (x) =>
                    `<button class="row" data-a="les:${x.id}">${pc('nrq'[k], x.me)}<span><b>${x.n}</b>${nt(x.sub)}</span><em>${LD[x.id] ? '✓ făcută' : '+10'}</em></button>`,
                )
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
        K = [
          ['Mat în 1', (p) => p.k == 'm1'],
          ['Mat în 2', (p) => p.k == 'm2'],
          ['Mat în 3', (p) => p.k == 'm3'],
          ['Tactică', (p) => p.k == 't'],
          ['Final', (p) => p.k == 'e'],
        ],
        f = (n) => ids.filter((i) => R[i] && Progress.first(R[i]) == n && !R[i].o).length,
        done = (w, d) => D[w].d[d].p.every((p) => R[p.id]);
      const best = ids.filter((i) => R[i] && Progress.first(R[i]) == 2).length,
        B = [
          ['p', 'Prima problemă', ids.some((i) => R[i])],
          ['n', '10 din prima', best >= 10],
          ['b', '3 zile la rând', (LOG.best || 0) >= 3 || streak() >= 3],
          ['r', 'Săptămâna 2 gata', [0, 1, 2, 3, 4].every((d) => done(1, d))],
          [
            'q',
            'Toate lecțiile',
            [...LS, ...PAWNS, ...ENDINGS, ...OPENINGS].every((x) => LD[x.id]),
          ],
          [
            'k',
            'Concurs fără greș',
            D[1].d[4].p.every((p) => R[p.id] && Progress.first(R[p.id]) == 2),
          ],
        ];
      view(
        'progres',
        `<h1>Nivel: ${l.n[0]}</h1><p class="dim" style="margin:4px 0 10px">${l.x} puncte${l.next ? `. ${l.next[0]} vine la ${l.next[2]}.` : '. Cel mai sus!'}</p><div class="bar" style="margin-bottom:26px"><i style="width:${l.next ? (l.x / l.next[2]) * 100 : 100}%"></i></div>
 <div class="stats"><p><b>${f(2)}</b>din prima</p><p><b>${f(1)}</b>din a doua sau cu ajutor</p><p><b>${f(0)}</b>greșite</p></div>
 <div class="cols"><section><h2>Pe feluri</h2><p class="dim">Din prima, din câte ai făcut</p>${K.map(
   ([n, t]) => {
     const a = ids.filter((i) => t(P[i]) && R[i] && !R[i].o),
       g = a.filter((i) => Progress.first(R[i]) == 2).length;
     return `<p style="margin:12px 0 4px;display:flex;justify-content:space-between"><b>${n}</b><span>${a.length ? g + ' din ' + a.length : 'încă nimic'}</span></p><div class="bar"><i style="width:${a.length ? (g / a.length) * 100 : 0}%"></i></div>`;
   },
 ).join('')}</section>
 <section><h2>14 zile</h2><div class="days">${[...Array(14)].map((_, i) => `<i class="${LOG[ago(13 - i)] ? 'on' : ''}" title="${ago(13 - i)}: ${LOG[ago(13 - i)] || 0}"></i>`).join('')}</div><p class="dim">Azi: ${nr(LOG[ago(0)] || 0, 'lucru făcut', 'lucruri făcute')}</p><h2 style="margin-top:24px">Insigne</h2><div class="badges">${B.map((b) => `<div class="${b[2] ? '' : 'no'}">${pc(b[0])}<b>${b[1]}</b><br>${b[2] ? 'O ai' : 'Încă nu'}</div>`).join('')}</div></section></div>`,
      );
    },
    parinte() {
      view(
        'parinte',
        `<div class="plain"><h1>Pentru părinte</h1><div class="r" style="margin:16px 0 8px"><button class="go" data-a="copy">Copiază raportul</button><button data-a="wipe">Șterge rezultatele</button></div><p id="rep" style="white-space:pre-wrap;margin-bottom:22px" class="dim">Raportul include rezultatele săptămânale și progresul în fiecare capitol.</p>
 <h2>Ce urmărești ca părinte</h2><div class="cols" style="margin:10px 0 26px"><div><h3>La probleme (Ivașcenko)</h3><ul><li>Rezolvă din privire, fără să mute piesele de probă?</li><li>Îți poate spune toată soluția, cu răspunsul adversarului, înainte să mute?</li><li>În Progres, uită-te la „din prima”. Dacă apar multe indicii sau ratări, rămâneți la probleme mai ușoare.</li></ul></div>
 <div><h3>După partidă (Botvinnik)</h3><ul><li>Copilul explică primul partida. Tu doar întrebi: „La ce te-ai gândit aici?”</li><li>Găsește mutarea la care s-a schimbat partida?</li><li>Analizați și partidele pierdute, nu doar victoriile.</li><li>Jucați acasă cu ceas. Se grăbește sau rămâne fără timp?</li></ul></div>
 <div><h3>Ce ar trebui să știe (școlile de șah)</h3><ul><li>Dă mat regelui singur cu dama, apoi cu turnul. Exersează în Lecții, la „Mat regelui singur”.</li><li>La rege și pion contra rege, știe când se câștigă și când e remiză. Îți explică opoziția și regula pătratului. Exersează în Lecții, la „Rege și pion”.</li><li>Își notează singur partida.</li><li>La concursul de probleme lucrează singur. Nu îl ajuta.</li></ul></div></div>
 <h2>Setări</h2><div class="seg" style="margin-top:10px"><button data-a="snd" aria-pressed="${!!O.sound}">Sunet ${O.sound ? 'pornit' : 'oprit'}</button>${TH.map((t, i) => `<button data-a="brd:${i}" aria-pressed="${O.board == i}"><i class="sw" style="background:${t[2]}"></i>${t[0]}</button>`).join('')}</div>
 <div class="cols"><div><h3>Înainte de fiecare mutare</h3><ol><li>Ce vrea adversarul?</li><li>Găsește 2 sau 3 mutări bune, nu doar una.</li><li>Calculează fiecare până la capăt, cu răspunsul negrului.</li><li>Spune soluția cu voce tare, apoi mută.</li></ol></div>
 <div><h3>Ritmul</h3><ul><li>Săptămâna 1: câte 7 probleme pe zi, mat în 1 și în 2.</li><li>Săptămâna 2, zilele 1-4: câte 6 probleme, cel mult 25 de minute.</li><li>Săptămâna 2, ziua 5: concurs. Aplicația nu mai spune ce să caute.</li><li>Weekend: o partidă lentă, notată, cu un om. O discutați întâi voi doi.</li><li>Greșelile revin după 2 zile.</li></ul></div>
 <div><h3>Ce am luat din școala rusă</h3><ul><li>Botvinnik: analizează-ți singur partidele și exersează cu ceasul.</li><li>Ivașcenko: probleme pe trepte, de la ușor la greu, rezolvate fără să muți piesele.</li><li>Programele școlilor de șah: finaluri de pioni și concursuri de rezolvat probleme.</li></ul></div>
 <div><h3>Puncte</h3><ul><li>10 pentru o problemă rezolvată din prima, fără indiciu.</li><li>5 din a doua încercare sau cu indiciu.</li><li>Reluările nu schimbă punctajul inițial.</li><li>10 pentru fiecare lecție nouă.</li></ul></div></div>
 <p class="dim" style="font-size:14px;margin-top:28px">Notație: R rege, D damă, T turn, N nebun, C cal; + șah, # mat. Rezultatele se păstrează doar pe acest dispozitiv. Piese desenate de Colin M.L. Burnett (CC BY-SA 3.0). Reguli de mutare: chess.js.</p></div>`,
      );
      let arm = 0;
      act = {
        snd: () => {
          O.sound = O.sound ? 0 : 1;
          store('sahOpt', O);
          SC.parinte();
          snd.ok();
        },
        brd: (i) => {
          O.board = +i;
          store('sahOpt', O);
          theme();
          SC.parinte();
        },
        copy: async () => {
          const t =
            D.map(
              (w) =>
                w.n +
                '\n' +
                w.d
                  .map(
                    (d, i) =>
                      `Ziua ${i + 1}: ` +
                      d.p
                        .map((p, k) => {
                          const r = R[p.id];
                          return (
                            k +
                            1 +
                            ' ' +
                            (!r
                              ? 'nefăcută'
                              : r.o
                                ? 'rezolvată (versiunea veche)'
                                : ['ratată', 'a doua/indiciu', 'din prima'][Progress.first(r)] +
                                  ' ' +
                                  r.t +
                                  's')
                          );
                        })
                        .join(', '),
                  )
                  .join('\n'),
            ).join('\n') +
            '\nLecții: ' +
            (LS.filter((x) => LD[x.id])
              .map((x) => x.n)
              .join(', ') || 'niciuna') +
            '\nRege și pion: ' +
            (PAWNS.filter((x) => LD[x.id])
              .map((x) => x.n)
              .join(', ') || 'niciuna') +
            '\nMat regelui singur: ' +
            (ENDINGS.filter((x) => LD[x.id])
              .map((x) => x.n)
              .join(', ') || 'niciunul') +
            '\nDeschideri: ' +
            (OPENINGS.filter((x) => LD[x.id])
              .map((x) => x.n)
              .join(', ') || 'niciuna') +
            '\n\n' +
            Progress.report(LS, R);
          try {
            await navigator.clipboard.writeText(t);
            $('#rep').textContent = 'Raport copiat.';
          } catch (e) {
            $('#rep').textContent = t;
          }
        },
        wipe: (v, b) => {
          if (!arm) {
            arm = 1;
            b.textContent = 'Sigur? Apasă din nou';
            wait(() => {
              arm = 0;
              b.textContent = 'Șterge rezultatele';
            }, 4000);
            return;
          }
          for (const id of Object.keys(unfinished)) delete unfinished[id];
          store('sahPending', unfinished);
          R = {};
          LOG = {};
          LD = {};
          store('sahT1', R);
          store('sahLog', LOG);
          store('sahLec', LD);
          try {
            localStorage.removeItem('mat2s1');
          } catch (e) {}
          SC.parinte();
          $('#rep').textContent = 'Rezultatele au fost șterse.';
        },
      };
    },
  };
  const log = () => {
    const t = ago(0);
    LOG[t] = (LOG[t] || 0) + 1;
    LOG.best = Math.max(LOG.best || 0, streak());
    store('sahLog', LOG);
  };
  const mv = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] || 'q' });
  const where = (f) => {
    const g = new Chess(fen(f)),
      A = { w: [], b: [] };
    for (const t of 'kqrbnp')
      g.board().forEach((r, y) =>
        r.forEach((p, x) => {
          if (p && p.type == t)
            A[p.color].push((t == 'p' ? '' : RO[t.toUpperCase()]) + F[x] + (8 - y));
        }),
      );
    return nt(`Alb: ${A.w.join(', ')}<br>Negru: ${A.b.join(', ')}`);
  };
  const shell = (right, cls = '') =>
    `<div class="top"><button data-a="quit" aria-label="Închide">✕</button><div class="bar"><i id="pg"></i></div><span id="pn"></span></div><div class="tr"><svg id="bd"></svg><div class="${cls}">${right}</div></div>`;
  const unfinished = load('sahPending', {});
  const session = createTrainer({
    $,
    P,
    results: () => R,
    unfinished,
    xp,
    log,
    store,
    ago,
    view,
    shell,
    where,
    fen,
    mv,
    ro,
    nt,
    snd,
    wait,
    pc,
    go,
    practiceSets: (id) => practiceSets(id),
    setActions: (actions) => {
      act = actions;
    },
  });
  // lecții
  const practiceSets = (id) => {
    const L = LS.find((x) => x.id === id),
      sets = [];
    const stages = {
      furculita: [
        'Calul atacă două piese',
        'Șah cu calul',
        'Șah cu alte piese',
        'Alege piesa',
        'Atac dublu',
      ],
      legare: [
        'Calul legat',
        'Vezi linia',
        'Ce piesă e legată?',
        'Alege pionul',
        'Ia piesa legată',
      ],
      descoperit: [
        'Calul face loc',
        'Șah și atac',
        'Alte piese dau șah',
        'Cine face loc?',
        'Fă loc și atacă',
      ],
      frigare: [
        'Șah prin rege',
        'Ce e după rege?',
        'Linii și diagonale',
        'Alege linia',
        'Ia piesa din spate',
      ],
      aparator: [
        'Cine apără câmpul?',
        'Atrage calul',
        'Dai o piesă cu șah',
        'Caută și alte șahuri',
        'Scapă de paznic',
      ],
      ultima: ['Mat în 1', 'Două atacuri la rând', 'Turnul și dama', 'Iei cu șah', 'Mat în 2'],
      sufocat: [
        'Mat cu calul',
        'Dai dama',
        'Capcana de la margine',
        'Caută săritura',
        'Închide regele',
      ],
      opozitia: [
        'Pion pe linia 6',
        'Pion pe linia 5',
        'Pion pe linia 4',
        'Pion pe linia 3',
        'Pion pe linia 2',
      ],
    }[id];
    for (let i = 0; i < L.ex.length; i += 5) sets.push(L.ex.slice(i, i + 5));
    view(
      'lectii',
      `<h1>${L.n}</h1><p class="dim">${nt(L.idea)}</p>
 <div class="r" style="margin-top:16px"><button class="go" data-a="demo">Vezi lecția</button><button data-go="lectii">Toate lecțiile</button></div>
 <div class="rows">${sets
   .map((list, i) => {
     const done = list.filter((q) => R[q]?.s).length;
     return `<button class="row" data-a="start:${i}">${pc(done === list.length ? 'k' : L.pc)}<span><b>Seria ${i + 1} · ${stages[Math.floor(i / 2)]}</b>Nr. ${5 * i + 1}–${5 * i + list.length}</span><em>${done} din ${list.length}</em></button>`;
   })
   .join('')}</div>`,
    );
    act = { demo: () => lesson(id), start: (i) => session(sets[i], { rev: 1, lesson: id }) };
  };
  const learned = (id) => {
    if (!LD[id]) {
      LD[id] = ago(0);
      store('sahLec', LD);
    }
    log();
    snd.ok();
  };
  const lesson = (id) => {
    const A = [LS, PAWNS, OPENINGS].find((l) => l.some((x) => x.id == id)),
      back = A == OPENINGS ? 'deschideri' : 'lectii',
      L = A.find((x) => x.id == id);
    let G = new Chess(L.f && fen(L.f)),
      i = 0,
      lock = 0;
    view(
      'lectie',
      shell(
        `<h2>${L.n}</h2><p style="margin-top:6px">${nt(L.idea)}</p><p class="msg" id="msg" aria-live="polite"></p><div class="r" id="act"></div>`,
        'les',
      ),
      1,
    );
    const n = L.l.length,
      ex = L.ex || [];
    const say = (t, c = '') => {
      $('#msg').innerHTML = nt(t);
      $('#msg').className = 'msg ' + c;
      $('#pg').style.width = (i / n) * 100 + '%';
      $('#act').innerHTML =
        i >= n
          ? `<button class="go" data-a="nx">${A[A.indexOf(L) + 1] ? 'Mai departe' : 'Toate lecțiile'}</button>${ex.length ? `<button data-a="ex">Exerciții (${ex.length})</button>` : ''}<button data-a="re">Din nou</button>`
          : '<button data-a="mk">Arată piesa</button>';
    };
    const reply = () => {
      lock = 1;
      wait(() => {
        const q = G.move(mv(L.l[i]));
        i++;
        lock = 0;
        snd.mv(q.captured);
        B.set(G, [q.from, q.to], [q.from, q.to]);
        say(L.cap[i >> 1]);
      }, 700);
    };
    const B = Board($('#bd'), {
      can: () => !lock && i < n,
      move: (a, z, dr) => {
        const u = L.l[i],
          m = G.move({ from: a, to: z, promotion: 'q' });
        if (!m) return false;
        if (a + z != u.slice(0, 4) && !(i == n - 1 && L.s[i].endsWith('#') && G.in_checkmate())) {
          G.undo();
          snd.no();
          B.set(G);
          say('Nu încă. ' + L.cap[i >> 1], 'bad');
          return true;
        }
        snd.mv(m.captured);
        i++;
        B.set(G, [a, z], dr ? null : [a, z]);
        if (i >= n) {
          learned(id);
          say(L.end, 'good');
          return true;
        }
        say(`Bravo! ${L.me == 'b' ? 'Albul' : 'Negrul'} mută...`);
        reply();
        return true;
      },
    });
    B.flip = L.me == 'b';
    B.set(G);
    if (L.me == 'b') {
      say('Joci cu negrul. Albul începe...');
      reply();
    } else say(L.cap[0]);
    act = {
      quit: () => go(back),
      re: () => lesson(id),
      mk: () => {
        if (lock) return;
        B.mark = L.l[i].slice(0, 2);
        B.draw();
      },
      ex: () => practiceSets(id),
      nx: () => {
        const x = A[A.indexOf(L) + 1];
        x ? lesson(x.id) : go(back);
      },
    };
  };
  // mat regelui singur
  const ending = (id) => {
    const L = ENDINGS.find((x) => x.id == id),
      after = ENDINGS[ENDINGS.indexOf(L) + 1],
      G = new Chess(fen(L.f));
    let lock = 0;
    view(
      'lectie',
      shell(
        `<h2>${L.n}</h2><p style="margin-top:6px">${nt(L.idea)}</p><ol style="margin:10px 0 0;padding-left:26px">${L.st.map((x) => `<li>${x}</li>`).join('')}</ol><p class="msg" id="msg" aria-live="polite"></p><div class="r" id="act"></div>`,
        'les',
      ),
      1,
    );
    // chess.js pune și repetarea la remiză; aici elevul poate încerca din nou aceeași idee.
    const half = () => +G.fen().split(' ')[4],
      draw = () =>
        G.in_stalemate()
          ? 'Pat! Regele nu are unde muta. E remiză.'
          : G.insufficient_material()
            ? 'Regele ți-a luat piesa. Nu mai poți da mat. E remiză.'
            : half() >= 100
              ? '50 de mutări fără mat. E remiză.'
              : '';
    const ui = (t) => {
      const won = G.in_checkmate(),
        d = draw();
      lock = won || !!d;
      $('#msg').innerHTML = nt(won ? 'Șah mat! Bravo!' : d || t);
      $('#msg').className = 'msg ' + (won ? 'good' : d ? 'bad' : '');
      $('#pn').textContent = `${half() >> 1} din 50`;
      $('#pg').style.width = half() + '%';
      $('#act').innerHTML =
        (won
          ? `<button class="go" data-a="nx">${after ? 'Mai departe' : 'Toate lecțiile'}</button>`
          : '<button data-a="undo">Înapoi</button>') + '<button data-a="re">Din nou</button>';
    };
    const B = Board($('#bd'), {
      can: () => !lock,
      move: (a, z, dr) => {
        const m = G.move({ from: a, to: z });
        if (!m) return false;
        snd.mv();
        B.set(G, [a, z], dr ? null : [a, z]);
        ui('Regele negru mută...');
        if (G.in_checkmate()) learned(id);
        if (lock) return true;
        lock = 1;
        wait(() => {
          const q = G.move(defend(G));
          snd.mv(q.captured);
          B.set(G, [q.from, q.to], [q.from, q.to]);
          ui(q.captured ? 'Regele ți-a luat o piesă! Mai poți da mat?' : 'E rândul tău.');
        }, 500);
        return true;
      },
    });
    B.set(G);
    ui('Joci cu albul. Dă mat în 50 de mutări.');
    act = {
      quit: () => go('lectii'),
      re: () => ending(id),
      undo: () => {
        if (lock && !draw()) return;
        do G.undo();
        while (G.turn() != 'w');
        B.set(G);
        ui('E rândul tău.');
      },
      nx: () => (after ? ending(after.id) : go('lectii')),
    };
  };
  // partidă
  const engineUrl = document.currentScript?.src.replace(/app\.js(\?.*)?$/, 'ai.js$1') || 'src/ai.js';
  let ai;
  const play = () => {
    const LN = ['Ușor', 'Mediu', 'Greu'];
    let G = new Chess(),
      me = 'w',
      lv = 0,
      think = 0,
      hi = [],
      tip = '',
      logged = false;
    if (GM && GM.pgn != null) {
      if (GM.me === 'b') me = 'b';
      if (LN[GM.lv]) lv = +GM.lv;
      G.load_pgn(GM.pgn);
      logged = !!(GM.logged || GM.over);
      const h = G.history({ verbose: true }).pop();
      if (h) hi = [h.from, h.to];
    }
    view(
      'joaca',
      `<h1 style="margin-bottom:12px">Joacă o partidă</h1><div class="tr"><svg id="bd"></svg><div><div class="seg" id="lv" style="margin-bottom:8px"></div><p class="msg" id="msg" aria-live="polite"></p><div id="promotion" class="r"></div><div class="r"><button id="hintBtn" data-a="tip">Sfat</button><button id="retryBot" data-a="retry" hidden>Mai încearcă</button><button data-a="undo">Înapoi</button></div><p class="moves" id="mv" tabindex="0"></p><div class="r"><button data-a="new:w">Joc nou: alb</button><button data-a="new:b">Joc nou: negru</button><button data-a="pgn">Copiază partida</button></div></div></div>`,
    );
    const over = () => G.game_over();
    const save = () => {
      // O partidă intră o singură dată în jurnal, chiar dacă elevul dă înapoi și o termină iar.
      if (over() && !logged) {
        logged = true;
        log();
      }
      GM = { pgn: G.pgn(), me, lv, over: over(), logged };
      store('sahJoc', GM);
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
        pending.worker?.terminate?.();
        if (ai === pending.worker) ai = undefined;
        pending = null;
      }
      think = 0;
    };
    cancelBot = stop;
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
          ai = null;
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
        job.timer = setTimeout(local, 3000);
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
    const ui = () => {
      $('#lv').innerHTML = LN.map(
        (x, i) => `<button data-a="lv:${i}" aria-pressed="${i == lv}">${x}</button>`,
      ).join('');

      $('#hintBtn').textContent = hint ? 'Arată mutarea' : 'Sfat';
      $('#hintBtn').disabled = think || over() || G.turn() !== me || !!promotion;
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
        } else m.textContent = G.in_stalemate() ? 'Pat. E remiză.' : 'Remiză.';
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
    act = {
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
        if (G.turn() === me) act.tip();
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
        ui();
      },
    };
  };
  go(location.hash.slice(1) || 'acasa');
}
