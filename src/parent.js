// Ecranul pentru părinte: sfaturi, setări, raportul copiat și ștergerea rezultatelor.
const createParent = (app) => () => new ParentScreen(app).start();

class ParentScreen {
  constructor(app) {
    this.app = app;
    this.sure = false;
  }

  start() {
    const { state, nr, TH, view, setActions, contest } = this.app,
      count = (day) => nr(day.p.length, 'problemă', 'probleme'),
      contestDay = WEEKS[1].d.indexOf(contest) + 1;
    view(
      'parinte',
      `<div class="plain"><h1>Pentru părinte</h1><div class="r" style="margin:16px 0 8px"><button class="go" data-a="copy">Copiază raportul</button><button data-a="wipe">Șterge rezultatele</button></div><p id="rep" aria-live="polite" style="white-space:pre-wrap;margin-bottom:22px" class="dim">Raportul include rezultatele săptămânale și progresul în fiecare capitol.</p>
 <h2>Ce urmărești ca părinte</h2><div class="cols" style="margin:10px 0 26px"><div><h3>La probleme (Ivașcenko)</h3><ul><li>Rezolvă din privire, fără să mute piesele de probă?</li><li>Îți poate spune toată soluția, cu răspunsul adversarului, înainte să mute?</li><li>În Progres, uită-te la „din prima”. Dacă apar multe indicii sau ratări, rămâneți la probleme mai ușoare.</li></ul></div>
 <div><h3>După partidă (Botvinnik)</h3><ul><li>Copilul explică primul partida. Tu doar întrebi: „La ce te-ai gândit aici?”</li><li>Găsește mutarea la care s-a schimbat partida?</li><li>Analizați și partidele pierdute, nu doar victoriile.</li><li>Jucați acasă cu ceas. Se grăbește sau rămâne fără timp?</li></ul></div>
 <div><h3>Ce ar trebui să știe (școlile de șah)</h3><ul><li>Dă mat regelui singur cu dama, apoi cu turnul. Exersează în Lecții, la „Mat regelui singur”.</li><li>La rege și pion contra rege, știe când se câștigă și când e remiză. Îți explică opoziția și regula pătratului. Exersează în Lecții, la „Rege și pion”.</li><li>Își notează singur partida.</li><li>La concursul de probleme lucrează singur. Nu îl ajuta.</li></ul></div></div>
 <h2>Setări</h2><div class="seg" style="margin-top:10px"><button data-a="snd" aria-pressed="${!!state.options.sound}">${this.soundLabel}</button>${TH.map((t, i) => `<button data-a="brd:${i}" aria-pressed="${state.options.board == i}"><i class="sw" style="background:${t[2]}"></i>${t[0]}</button>`).join('')}</div>
 <div class="cols"><div><h3>Înainte de fiecare mutare</h3><ol><li>Ce vrea adversarul?</li><li>Găsește 2 sau 3 mutări bune, nu doar una.</li><li>Calculează fiecare până la capăt, cu răspunsul negrului.</li><li>Spune soluția cu voce tare, apoi mută.</li></ol></div>
 <div><h3>Ritmul</h3><ul><li>Săptămâna 1: câte ${count(WEEKS[0].d[0])} pe zi, mat în 1 și în 2.</li><li>Săptămâna 2, zilele 1-${contestDay - 1}: câte ${count(WEEKS[1].d[0])}, cel mult 25 de minute.</li><li>Săptămâna 2, ziua ${contestDay}: concurs. Aplicația nu mai spune ce să caute.</li><li>Weekend: o partidă lentă, notată, cu un om. O discutați întâi voi doi.</li><li>Greșelile revin după ${nr(Progress.REVIEW_DAYS, 'zi', 'zile')}.</li></ul></div>
 <div><h3>Ce am luat din școala rusă</h3><ul><li>Botvinnik: analizează-ți singur partidele și exersează cu ceasul.</li><li>Ivașcenko: probleme pe trepte, de la ușor la greu, rezolvate fără să muți piesele.</li><li>Programele școlilor de șah: finaluri de pioni și concursuri de rezolvat probleme.</li></ul></div>
 <div><h3>Puncte</h3><ul><li>${Progress.POINTS[2]} pentru o problemă rezolvată din prima, fără indiciu.</li><li>${Progress.POINTS[1]} din a doua încercare sau cu indiciu.</li><li>Reluările nu schimbă punctajul inițial.</li><li>${Progress.LESSON_POINTS} pentru fiecare lecție nouă.</li></ul></div></div>
 <p class="dim" style="font-size:14px;margin-top:28px">Notație: R rege, D damă, T turn, N nebun, C cal; + șah, # mat. Rezultatele se păstrează doar pe acest dispozitiv. Piese desenate de Colin M.L. Burnett (CC BY-SA 3.0), cu alte culori. Reguli de mutare: chess.js.</p></div>`,
    );
    setActions({
      snd: (_, button) => this.toggleSound(button),
      brd: (i) => this.chooseBoard(+i),
      copy: () => this.copy(),
      wipe: (_, button) => this.wipe(button),
    });
  }

  get soundLabel() {
    return 'Sunet ' + (this.app.state.options.sound ? 'pornit' : 'oprit');
  }

  // Change the buttons in place: a new screen would lose the focus and the scroll position.
  toggleSound(button) {
    const { state, save, snd } = this.app;
    state.options.sound = state.options.sound ? 0 : 1;
    save('options');
    button.setAttribute('aria-pressed', !!state.options.sound);
    button.textContent = this.soundLabel;
    snd.ok();
  }

  chooseBoard(i) {
    const { $, state, save, TH, theme } = this.app;
    state.options.board = i;
    save('options');
    theme();
    TH.forEach((_, k) => $(`[data-a="brd:${k}"]`).setAttribute('aria-pressed', k == i));
  }

  async copy() {
    const rep = this.app.$('#rep'),
      report = this.report();
    try {
      await navigator.clipboard.writeText(report);
      rep.textContent = 'Raport copiat.';
    } catch (e) {
      rep.textContent = report;
    }
  }

  report() {
    const { state } = this.app;
    const learned = (title, list, none = 'niciuna') => {
      const names = list.filter((x) => state.lessons[x.id]).map((x) => x.n);
      return `${title}: ${names.join(', ') || none}`;
    };
    const day = (d, i) =>
      `Ziua ${i + 1}: ${d.p.map((p, k) => `${k + 1} ${this.exercise(p.id)}`).join(', ')}`;
    return [
      ...WEEKS.flatMap((w) => [w.n, ...w.d.map(day)]),
      learned('Lecții', TACTICS),
      learned('Rege și pion', PAWNS),
      learned('Mat regelui singur', ENDINGS, 'niciunul'),
      learned('Deschideri', OPENINGS),
      '',
      Progress.report(TACTICS, state.results, state.unfinished),
    ].join('\n');
  }

  exercise(id) {
    const { results, unfinished } = this.app.state,
      r = results[id],
      u = unfinished[id];
    const result = !r
      ? 'nefăcută'
      : r.o
        ? 'rezolvată (versiunea veche)'
        : ['ratată', 'a doua/indiciu', 'din prima'][Progress.first(r)] +
          (r.t == null ? '' : ` ${r.t}s`);
    return result + (u ? ` (în curs: greșeli ${u.errors} · indicii ${u.hints})` : '');
  }

  // Șterge abia la a doua apăsare, în cel mult 4 secunde.
  wipe(button) {
    const { $, state, save, wait } = this.app;
    const arm = (sure) => {
      this.sure = sure;
      button.textContent = sure ? 'Sigur? Apasă din nou' : 'Șterge rezultatele';
    };
    if (!this.sure) {
      arm(true);
      wait(() => arm(false), 4000);
      return;
    }
    for (const name in RESULTS) {
      state[name] = {};
      save(name);
    }
    try {
      localStorage.removeItem(OLD_RESULTS);
    } catch (e) {
      // Mesajul de mai jos spune ce a rămas.
    }
    readResults();
    arm(false);
    $('#rep').textContent = Object.keys(RESULTS).some((name) => Object.keys(state[name]).length)
      ? 'Nu am putut șterge toate rezultatele. Încearcă din nou.'
      : 'Rezultatele au fost șterse.';
  }
}
