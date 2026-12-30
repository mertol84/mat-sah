function createParent({ $, state, store, snd, TH, theme, view, wait, setActions }) {
  const D = WEEKS,
    LS = TACTICS;
  return function parinte() {
    view(
      'parinte',
      `<div class="plain"><h1>Pentru părinte</h1><div class="r" style="margin:16px 0 8px"><button class="go" data-a="copy">Copiază raportul</button><button data-a="wipe">Șterge rezultatele</button></div><p id="rep" aria-live="polite" style="white-space:pre-wrap;margin-bottom:22px" class="dim">Raportul include rezultatele săptămânale și progresul în fiecare capitol.</p>
 <h2>Ce urmărești ca părinte</h2><div class="cols" style="margin:10px 0 26px"><div><h3>La probleme (Ivașcenko)</h3><ul><li>Rezolvă din privire, fără să mute piesele de probă?</li><li>Îți poate spune toată soluția, cu răspunsul adversarului, înainte să mute?</li><li>În Progres, uită-te la „din prima”. Dacă apar multe indicii sau ratări, rămâneți la probleme mai ușoare.</li></ul></div>
 <div><h3>După partidă (Botvinnik)</h3><ul><li>Copilul explică primul partida. Tu doar întrebi: „La ce te-ai gândit aici?”</li><li>Găsește mutarea la care s-a schimbat partida?</li><li>Analizați și partidele pierdute, nu doar victoriile.</li><li>Jucați acasă cu ceas. Se grăbește sau rămâne fără timp?</li></ul></div>
 <div><h3>Ce ar trebui să știe (școlile de șah)</h3><ul><li>Dă mat regelui singur cu dama, apoi cu turnul. Exersează în Lecții, la „Mat regelui singur”.</li><li>La rege și pion contra rege, știe când se câștigă și când e remiză. Îți explică opoziția și regula pătratului. Exersează în Lecții, la „Rege și pion”.</li><li>Își notează singur partida.</li><li>La concursul de probleme lucrează singur. Nu îl ajuta.</li></ul></div></div>
 <h2>Setări</h2><div class="seg" style="margin-top:10px"><button data-a="snd" aria-pressed="${!!state.options.sound}">Sunet ${state.options.sound ? 'pornit' : 'oprit'}</button>${TH.map((t, i) => `<button data-a="brd:${i}" aria-pressed="${state.options.board == i}"><i class="sw" style="background:${t[2]}"></i>${t[0]}</button>`).join('')}</div>
 <div class="cols"><div><h3>Înainte de fiecare mutare</h3><ol><li>Ce vrea adversarul?</li><li>Găsește 2 sau 3 mutări bune, nu doar una.</li><li>Calculează fiecare până la capăt, cu răspunsul negrului.</li><li>Spune soluția cu voce tare, apoi mută.</li></ol></div>
 <div><h3>Ritmul</h3><ul><li>Săptămâna 1: câte 7 probleme pe zi, mat în 1 și în 2.</li><li>Săptămâna 2, zilele 1-4: câte 6 probleme, cel mult 25 de minute.</li><li>Săptămâna 2, ziua 5: concurs. Aplicația nu mai spune ce să caute.</li><li>Weekend: o partidă lentă, notată, cu un om. O discutați întâi voi doi.</li><li>Greșelile revin după 2 zile.</li></ul></div>
 <div><h3>Ce am luat din școala rusă</h3><ul><li>Botvinnik: analizează-ți singur partidele și exersează cu ceasul.</li><li>Ivașcenko: probleme pe trepte, de la ușor la greu, rezolvate fără să muți piesele.</li><li>Programele școlilor de șah: finaluri de pioni și concursuri de rezolvat probleme.</li></ul></div>
 <div><h3>Puncte</h3><ul><li>10 pentru o problemă rezolvată din prima, fără indiciu.</li><li>5 din a doua încercare sau cu indiciu.</li><li>Reluările nu schimbă punctajul inițial.</li><li>10 pentru fiecare lecție nouă.</li></ul></div></div>
 <p class="dim" style="font-size:14px;margin-top:28px">Notație: R rege, D damă, T turn, N nebun, C cal; + șah, # mat. Rezultatele se păstrează doar pe acest dispozitiv. Piese desenate de Colin M.L. Burnett (CC BY-SA 3.0). Reguli de mutare: chess.js.</p></div>`,
    );
    let arm = 0;
    setActions({
      // Change the buttons in place: a new screen would lose the focus and the scroll position.
      snd: (v, b) => {
        state.options.sound = state.options.sound ? 0 : 1;
        store('sahOpt', state.options);
        b.setAttribute('aria-pressed', !!state.options.sound);
        b.textContent = 'Sunet ' + (state.options.sound ? 'pornit' : 'oprit');
        snd.ok();
      },
      brd: (i) => {
        state.options.board = +i;
        store('sahOpt', state.options);
        theme();
        TH.forEach((t, k) => $(`[data-a="brd:${k}"]`).setAttribute('aria-pressed', k == i));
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
                        const r = state.results[p.id],
                          u = state.unfinished[p.id];
                        return (
                          k +
                          1 +
                          ' ' +
                          (!r
                            ? 'nefăcută'
                            : r.o
                              ? 'rezolvată (versiunea veche)'
                              : ['ratată', 'a doua/indiciu', 'din prima'][Progress.first(r)] +
                                (r.t == null ? '' : ' ' + r.t + 's')) +
                          (u ? ` (în curs: greșeli ${u.errors} · indicii ${u.hints})` : '')
                        );
                      })
                      .join(', '),
                )
                .join('\n'),
          ).join('\n') +
          '\nLecții: ' +
          (LS.filter((x) => state.lessons[x.id])
            .map((x) => x.n)
            .join(', ') || 'niciuna') +
          '\nRege și pion: ' +
          (PAWNS.filter((x) => state.lessons[x.id])
            .map((x) => x.n)
            .join(', ') || 'niciuna') +
          '\nMat regelui singur: ' +
          (ENDINGS.filter((x) => state.lessons[x.id])
            .map((x) => x.n)
            .join(', ') || 'niciunul') +
          '\nDeschideri: ' +
          (OPENINGS.filter((x) => state.lessons[x.id])
            .map((x) => x.n)
            .join(', ') || 'niciuna') +
          '\n\n' +
          Progress.report(LS, state.results, state.unfinished);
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
        Object.assign(state, { unfinished: {}, results: {}, activity: {}, lessons: {} });
        store('sahPending', state.unfinished);
        store('sahT1', state.results);
        store('sahLog', state.activity);
        store('sahLec', state.lessons);
        try {
          localStorage.removeItem('mat2s1');
        } catch (e) {}
        arm = 0;
        b.textContent = 'Șterge rezultatele';
        $('#rep').textContent = 'Rezultatele au fost șterse.';
      },
    });
  };
}
