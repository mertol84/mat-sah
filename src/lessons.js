function createLessons({
  $,
  state,
  store,
  ago,
  log,
  snd,
  fen,
  mv,
  nt,
  pc,
  shell,
  view,
  wait,
  go,
  session,
  setActions,
}) {
  const LS = TACTICS;
  const practiceSets = (id) => {
    const L = LS.find((x) => x.id === id),
      sets = [];
    for (let i = 0; i < L.ex.length; i += 5) sets.push(L.ex.slice(i, i + 5));
    view(
      'lectii',
      `<h1>${L.n}</h1><p class="dim">${nt(L.idea)}</p>
 <div class="r" style="margin-top:16px"><button class="go" data-a="demo">Vezi lecția</button><button data-go="lectii">Toate lecțiile</button></div>
 <div class="rows">${sets
   .map((list, i) => {
     const done = list.filter((q) => state.results[q]?.s).length;
     return `<button class="row" data-a="start:${i}">${pc(done === list.length ? 'k' : L.pc)}<span><b>Seria ${i + 1} · ${L.series[Math.floor(i / 2)]}</b>Nr. ${5 * i + 1}–${5 * i + list.length}</span><em>${done} din ${list.length}</em></button>`;
   })
   .join('')}</div>`,
    );
    setActions({ demo: () => lesson(id), start: (i) => session(sets[i], { rev: 1, lesson: id }) });
  };
  const learned = (id) => {
    if (!state.lessons[id]) {
      state.lessons[id] = ago(0);
      store('sahLec', state.lessons);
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
    setActions({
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
    });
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
    setActions({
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
    });
  };
  return { practiceSets, lesson, ending };
}
