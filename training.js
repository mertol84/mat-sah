function createTrainer({
  $,
  P,
  results,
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
  snd,
  wait,
  pc,
  go,
  practiceSets,
  setActions,
}) {
  // antrenor
  const TX = {
    m1: 'Albul dă mat într-o mutare',
    m2: 'Albul dă mat în 2 mutări',
    m3: 'Albul dă mat în 3 mutări',
    t: 'Albul câștigă material',
    e: 'Final: găsește mutarea care câștigă',
  };
  return function session(list, info) {
    const R = results();
    let k = list.findIndex((i) => !R[i]);
    if (k < 0 && info.lesson) k = list.findIndex((i) => !R[i].s);
    if (k < 0) k = 0;
    const x0 = xp(),
      t0 = Date.now(),
      res = {};
    let S, cur, G;
    const contest = () => info.w == 1 && info.d == 4;
    view(
      'antrenor',
      shell(
        '<h2 id="task"></h2><div class="pips" id="pips"></div><p class="msg" id="msg" aria-live="polite"></p><div class="r" id="act"></div><p class="line" id="line"></p><details class="pos"><summary>Poziția pentru tabla de acasă</summary><p id="pos"></p></details>',
      ),
      1,
    );
    const B = Board($('#bd'), {
      can: () => S && !S.end && !S.lock,
      move: (a, z, dr) => play1(a, z, dr),
      bad: () => {
        say('Piesa nu poate ajunge acolo. Nu se pune ca încercare.');
      },
    });
    const say = (t, c) => {
      S.msg = t;
      S.c = c || '';
      const m = $('#msg');
      m.textContent = t;
      m.className = 'msg ' + S.c;
    };
    const ui = () => {
      const n = list.length;
      $('#pg').style.width = ((k + (S.end ? 1 : 0)) / n) * 100 + '%';
      $('#pn').textContent = `${k + 1} din ${n}`;
      $('#task').textContent =
        contest() && !S.end ? 'Concurs: găsește cea mai bună mutare' : cur.task || TX[cur.k];
      $('#pips').innerHTML = S.end
        ? ''
        : `<i></i><i class="${S.left < 2 ? 'no' : ''}"></i> ${S.left == 2 ? '2 încercări' : 'ultima încercare'}`;
      say(S.msg, S.c);
      $('#act').innerHTML = S.end
        ? `<button class="go" data-a="next">${k < n - 1 ? 'Următoarea' : 'Gata'}</button><button data-a="prev" aria-label="O mutare înapoi">‹</button><button data-a="fwd" aria-label="O mutare înainte">›</button><button data-a="redo">Încă o dată</button>`
        : S.lock == 'wrong'
          ? '<button class="go" data-a="retry">Mai încerc</button>'
          : `<button data-a="hint">Indiciu</button><button data-a="give">Arată soluția</button>`;
      $('#line').textContent = S.end
        ? (cur.alt ? 'O soluție: ' : 'Soluția: ') +
          cur.s.map((x, i) => (i % 2 ? x : i / 2 + 1 + '. ' + x)).join(' ') +
          (cur.th ? ' (' + cur.th + ')' : '')
        : '';
    };
    const open = () => {
      cur = P[list[k]];
      G = new Chess(fen(cur.f));
      S = {
        path: [],
        st: 0,
        left: 2,
        hint: 0,
        lock: 0,
        end: 0,
        t: Date.now(),
        notes: unfinished[cur.id] || { errors: 0, hints: 0 },
        msg:
          k == 0
            ? 'Trage piesa sau atinge-o, apoi atinge câmpul. Gândește întâi toată soluția.'
            : 'Albul mută. Ce mutări bune vezi?',
        c: '',
      };
      $('#pos').innerHTML = where(cur.f);
      B.set(G);
      ui();
    };

    const remember = (type) => {
      S.notes[type]++;
      unfinished[cur.id] = S.notes;
      store('sahPending', unfinished);
    };
    const finish = (ok, msg, revealed = false) => {
      const old = R[cur.id];
      const updated = Progress.record(old, {
        ok,
        revealed,
        seconds: Math.min(900, Math.round((Date.now() - S.t) / 1000)),
        ...S.notes,
        today: ago(0),
        cutoff: ago(2),
      });
      R[cur.id] = updated;
      const s = old && !old.o ? (ok ? 1 : 0) : updated.first;
      delete unfinished[cur.id];
      store('sahT1', R);
      store('sahPending', unfinished);
      if (ok && cur.k !== 'e') {
        const replay = new Chess(fen(cur.f));
        cur = { ...cur, l: S.path, s: S.path.map((u) => ro(replay.move(mv(u)).san)) };
      } else if (ok) S.at = 1;
      if (res[cur.id] == null) res[cur.id] = s;
      log();
      S.end = 1;
      S.lock = 0;
      S.msg = msg;
      S.c = ok ? 'good' : 'bad';
      ok ? snd.ok() : snd.no();
    };
    const step = (n) => {
      G = new Chess(fen(cur.f));
      let hi = [];
      const old = S.at == null ? cur.l.length : S.at;
      cur.l.slice(0, n).forEach((u) => {
        G.move(mv(u));
        hi = [u.slice(0, 2), u.slice(2, 4)];
      });
      S.at = n;
      B.set(G, hi, n > old ? hi : null);
      if (n > old) snd.mv();
    };
    const fail = (t) => {
      remember('errors');
      S.left--;
      if (S.left <= 0) {
        finish(0, t + ' Vezi soluția cu săgeata ›. O refaci peste două zile.');
        step(0);
      } else {
        S.lock = 'wrong';
        S.msg = t + ' Mai ai o încercare.';
        S.c = 'bad';
        snd.no();
      }
    };
    const good = () =>
      finish(
        1,
        (!R[cur.id] && !S.notes.hints && !S.notes.errors ? 'Din prima! ' : 'Rezolvată! ') +
          (cur.k[0] == 'm'
            ? 'Șah mat.'
            : cur.k == 'e'
              ? 'Asta e singura mutare care câștigă.'
              : 'Material câștigat.'),
      );
    const play1 = (a, z, dr) => {
      const pre = G.fen(),
        m = G.move({ from: a, to: z, promotion: 'q' });
      if (!m) return false;
      const U = a + z + (m.promotion ? 'q' : ''),
        san = ro(m.san),
        mate = G.in_checkmate(),
        kk = cur.k,
        an = dr ? null : [a, z];
      let ok;
      snd.mv(m.captured);
      if (S.st == 0) ok = U == cur.m || !!cur.alt?.[U] || (kk == 'm1' && mate);
      else if (S.st == 1 && kk == 't') ok = mate || S.br[1].includes(U);
      else if (S.st == 1 && kk == 'm3') ok = mate || S.br[1].some((x) => x[0] == U);
      else ok = mate;
      B.set(G, [a, z], an);
      if (!ok) {
        S.back = pre;
        const x = S.st == 0 && cur.x[U];
        if (x && x[1] < 1 && x[0]) {
          S.lock = 'b';
          S.msg = san + '... negrul răspunde.';
          S.c = '';
          ui();
          wait(() => {
            const r = G.move(mv(x[0]));
            snd.mv(r.captured);
            B.set(G, [r.from, r.to], [r.from, r.to]);
            fail(
              kk == 'e'
                ? `După ${san} ${ro(r.san)} este remiză.`
                : `După ${san} negrul joacă ${ro(r.san)} și scapă.`,
            );
            ui();
          }, 600);
          return true;
        }
        fail(
          x && x[1] == 2
            ? `${san} duce la mat, dar mai încet.`
            : x && x[1] == 1
              ? `${san} e bună, dar există ceva mai tare.`
              : G.in_stalemate()
                ? `${san} este pat, adică remiză!`
                : `${san} nu e destul.`,
        );
        ui();
        return true;
      }
      S.path.push(U);
      if (mate || kk == 'e' || kk == 'm1' || (kk == 't' && S.st == 1)) {
        good();
        ui();
        return true;
      }
      let r;
      if (S.st == 0) {
        const replies = cur.alt?.[U] || cur.d;
        S.br = replies[Math.floor(Math.random() * replies.length)];
        r = S.br[0];
      } else r = S.br[1].find((x) => x[0] == U)[1];
      S.path.push(r);
      S.st++;
      S.msg = 'Bun! Negrul se gândește...';
      S.c = '';
      S.lock = 'b';
      ui();
      wait(() => {
        const q = G.move(mv(r));
        snd.mv(q.captured);
        S.lock = 0;
        S.msg = `Negrul a jucat ${ro(q.san)}. Continuă!`;
        B.set(G, [q.from, q.to], [q.from, q.to]);
        ui();
      }, 600);
      return true;
    };
    const end = () => {
      const v = Object.values(res),
        a = v.filter((x) => x == 2).length,
        g = xp() - x0,
        min = Math.max(1, Math.round((Date.now() - t0) / 60000));
      view(
        'antrenor',
        `<div class="end">${pc(a == v.length ? 'k' : a * 2 >= v.length ? 'q' : 'n')}<h1>${a == v.length ? 'Toate din prima!' : 'Sesiune încheiată'}</h1><div class="stats"><p><b>${a}/${v.length}</b>din prima</p><p><b>+${g}</b>puncte</p><p><b>${min}</b>${min == 1 ? 'minut' : 'minute'}</p></div><p class="dim">${Object.keys(res).some((id) => Progress.pending(R[id])) ? 'Mai ai exerciții de reluat la „Refă greșelile”.' : 'Acum o pauză. Mâine e o zi nouă.'}</p><div class="r">${info.lesson ? '<button class="go" data-a="sets">Înapoi la serii</button>' : '<button class="go" data-go="acasa">Acasă</button>'}<button data-go="progres">Vezi progresul</button></div></div>`,
        1,
      );
      if (info.lesson) setActions({ sets: () => practiceSets(info.lesson) });
      snd.ok();
    };
    setActions({
      quit: () => (info.lesson ? practiceSets(info.lesson) : go('acasa')),
      next: () => {
        if (k < list.length - 1) {
          k++;
          open();
        } else end();
      },
      redo: () => open(),
      hint: () => {
        if (S.lock) return;
        remember('hints');
        S.hint++;
        if (S.st)
          S.msg =
            cur.k === 't'
              ? 'Ce piesă poți lua pe ' + S.br[1][0].slice(2, 4) + '?'
              : 'Caută un șah care nu lasă nicio scăpare.';
        else {
          S.msg = cur.h;
          if (S.hint > 1) {
            B.mark = cur.m.slice(0, 2);
            S.msg += ' Începe piesa marcată.';
            B.draw();
          }
        }
        ui();
      },
      retry: () => {
        G = new Chess(S.back);
        S.lock = 0;
        S.c = '';
        S.msg = 'Caută altă mutare. Ce a oprit ideea ta?';
        B.set(G);
        ui();
      },
      give: () => {
        if (S.lock) return;
        finish(0, 'Vezi soluția cu săgeata ›. O refaci peste două zile.', true);
        step(0);
        ui();
      },
      prev: () => step(Math.max(0, (S.at == null ? cur.l.length : S.at) - 1)),
      fwd: () => step(Math.min(cur.l.length, (S.at == null ? cur.l.length : S.at) + 1)),
    });
    open();
  };
}
