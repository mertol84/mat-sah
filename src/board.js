// Piesele în română: numele, numele cu articol și litera din notație.
const Pieces = {
  name: { p: 'pion', n: 'cal', b: 'nebun', r: 'turn', q: 'damă', k: 'rege' },
  the: { p: 'pionul', n: 'calul', b: 'nebunul', r: 'turnul', q: 'dama', k: 'regele' },
  title: (type) => Pieces.name[type].replace(/^./, (c) => c.toUpperCase()),
  san: (san) => san.replace(/[KQRBN]/g, (c) => Pieces.title(c.toLowerCase())[0]),
};

// `o.can()` spune dacă elevul poate muta, `o.move(a, z)` face mutarea și întoarce dacă e bună,
// `o.bad()` răspunde la o mutare greșită. Ecranele schimbă `flip`, `mark` și cheamă `set` și `draw`.
const Board = (el, o) => {
  const S = new BoardView(el, o);
  return S;
};

class BoardView {
  constructor(el, o) {
    this.el = el;
    this.o = o;
    this.G = null;
    this.sel = null;
    this.hi = [];
    this.flip = false;
    this.mark = null;
    // Câmpul de sub cursorul tastaturii; `kb` spune dacă îl arătăm.
    this.cur = 'e2';
    this.kb = false;
    // Piesa trasă cu degetul.
    this.drag = null;
    // Ce a citit ultima oară cititorul de ecran.
    this.live = null;
    this.list = null;
    this.fen = '';
    this.ply = 0;
    this.prepare();
    this.listen();
  }

  prepare() {
    const attributes = {
      viewBox: '0 0 360 360',
      'font-size': '8.5',
      'font-weight': '700',
      fill: '#2a2c30',
      tabindex: '0',
      role: 'application',
      'aria-label': 'Tabla de șah. Săgețile mută cursorul, Enter alege, P citește piesele.',
    };
    for (const name in attributes) this.el.setAttribute(name, attributes[name]);
    this.el.classList.add('bd');
    // Tabla de pe prima pagină e doar desen.
    if (!this.o.move) return;
    this.el.insertAdjacentHTML('afterend', '<p class="sr" role="status"></p><p class="sr"></p>');
    this.live = this.el.nextElementSibling;
    this.list = this.live.nextElementSibling;
  }

  listen() {
    const on = (event, act) => this.el.addEventListener(event, act);
    on('pointerdown', (e) => this.press(e));
    on('pointermove', (e) => this.drag && this.pull(e));
    on('pointerup', (e) => this.drag && this.drop(e));
    on('pointercancel', () => {
      this.drag = null;
      this.paint();
    });
    on('focus', () => {
      if (!this.el.matches(':focus-visible')) return;
      this.kb = true;
      this.paint();
      this.say(this.describe(this.cur));
    });
    on('blur', () => this.hideCursor());
    on('keydown', (e) => this.key(e));
  }

  set(G, hi, an) {
    this.G = G;
    this.sel = null;
    this.mark = null;
    this.hi = hi || [];
    this.paint();
    if (an) this.slide(an);
    this.sayPosition();
  }

  draw() {
    this.paint();
    if (this.mark)
      this.sayAfter((msg) =>
        msg.includes('de pe ' + this.mark) ? '' : `Piesa marcată: ${this.describe(this.mark)}.`,
      );
  }

  // Câmpuri

  xy(q) {
    const x = 'abcdefgh'.indexOf(q[0]),
      y = 8 - q[1];
    return this.flip ? [7 - x, 7 - y] : [x, y];
  }

  square(x, y) {
    return this.flip ? 'abcdefgh'[7 - x] + (y + 1) : 'abcdefgh'[x] + (8 - y);
  }

  // Locul degetului pe tablă, de la 0 la 1.
  point(e) {
    const r = this.el.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
  }

  at(e) {
    const [x, y] = this.point(e).map((v) => Math.floor(v * 8));
    return x < 0 || y < 0 || x > 7 || y > 7 ? null : this.square(x, y);
  }

  mine(q) {
    const p = this.G.get(q);
    return p && p.color == this.G.turn() && this.o.can();
  }

  targets() {
    return [...new Set(this.G.moves({ square: this.sel, verbose: true }).map((m) => m.to))];
  }

  // Desenul

  paint() {
    const targets = this.sel ? this.targets() : [],
      check = this.G.in_check() ? this.G.turn() : null;
    let squares = '',
      pieces = '';
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x++) {
        const q = this.square(x, y),
          p = this.G.get(q);
        squares += this.squareSvg(q, x, y, p, targets.includes(q), check);
        if (p)
          pieces += `<use data-p="${q}" href="#${p.color + p.type}" x="${x * 45}" y="${y * 45}" width="45" height="45"/>`;
      }
    this.el.innerHTML = squares + '<rect width="360" height="360" fill="url(#light)"/>' + pieces;
  }

  squareSvg(q, x, y, p, target, check) {
    const X = x * 45,
      Y = y * 45,
      strong = q == this.sel || q == this.mark;
    let s = `<rect x="${X}" y="${Y}" width="45" height="45" fill="var(--${(x + y) % 2 ? 'dk' : 'lt'})"/>`;
    if (strong || this.hi.includes(q))
      s +=
        `<rect x="${X}" y="${Y}" width="45" height="45" fill="#ffcf4a" opacity="${strong ? 0.95 : 0.6}"/>` +
        `<path d="M${X + 1.25} ${Y + 8.25}v-7h7m28.5 0h7v7m0 28.5v7h-7m-28.5 0h-7v-7" fill="none" stroke="#4a2d05" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`;
    if (p && p.type == 'k' && p.color == check)
      s += `<circle cx="${X + 22.5}" cy="${Y + 22.5}" r="21" fill="#e2574c" fill-opacity=".6" stroke="#7a1010" stroke-width="1.5"/>`;
    if (x == 0) s += `<text x="${X + 3}" y="${Y + 9.5}" fill="#1c1d20">${q[1]}</text>`;
    if (y == 7)
      s += `<text x="${X + 44.4}" y="${Y + 43.2}" text-anchor="end" fill="#1c1d20">${q[0]}</text>`;
    if (target)
      s += p
        ? `<circle cx="${X + 22.5}" cy="${Y + 22.5}" r="20" fill="none" stroke="#2a2c30" stroke-opacity=".8" stroke-width="3"/>`
        : `<circle cx="${X + 22.5}" cy="${Y + 22.5}" r="7" fill="#2a2c30" opacity=".8"/>`;
    if (this.kb && q == this.cur)
      s += `<rect x="${X + 2}" y="${Y + 2}" width="41" height="41" rx="3" fill="none" stroke="#2a2c30" stroke-width="3"/>`;
    return s;
  }

  slide([from, to]) {
    if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
    const a = this.xy(from),
      z = this.xy(to),
      piece = this.el.querySelector(`[data-p=${to}]`);
    if (piece && piece.animate)
      piece.animate(
        [
          { transform: `translate(${(a[0] - z[0]) * 45}px,${(a[1] - z[1]) * 45}px)` },
          { transform: 'none' },
        ],
        { duration: 220, easing: 'ease-out' },
      );
  }

  hideCursor() {
    if (!this.kb) return;
    this.kb = false;
    this.paint();
  }

  // Degetul, mouse-ul și tastatura

  press(e) {
    if (e.button) return;
    this.hideCursor();
    const q = this.at(e);
    if (!q) return;
    if (!this.mine(q)) return this.pick(q);
    const was = this.sel == q;
    this.sel = q;
    this.mark = null;
    this.paint();
    this.drag = { q, was, x: e.clientX, y: e.clientY, on: false };
    try {
      this.el.setPointerCapture(e.pointerId);
    } catch (x) {}
  }

  pull(e) {
    const d = this.drag;
    if (!d.on && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 7) return;
    d.on = true;
    const piece = this.el.querySelector(`[data-p=${d.q}]`);
    if (!piece) return;
    if (piece.nextSibling) this.el.appendChild(piece);
    const [x, y] = this.point(e);
    piece.setAttribute('x', x * 360 - 22.5);
    piece.setAttribute('y', y * 360 - 22.5 - (e.pointerType == 'touch' ? 16 : 0));
  }

  drop(e) {
    const d = this.drag,
      q = this.at(e);
    this.drag = null;
    if (!d.on) {
      if (d.was) {
        this.sel = null;
        this.paint();
      }
      return;
    }
    if (!q || q == d.q) return this.paint();
    this.sel = null;
    if (this.o.move(d.q, q, true)) return;
    this.paint();
    if (this.o.bad) this.o.bad();
  }

  pick(q) {
    if (this.mine(q)) {
      this.sel = this.sel == q ? null : q;
      this.mark = null;
      this.paint();
    } else if (this.sel && this.o.can()) {
      const from = this.sel;
      this.sel = null;
      if (this.o.move(from, q)) return;
      this.paint();
      if (this.o.bad) this.o.bad();
      else this.say('Piesa nu merge acolo.');
    }
  }

  key(e) {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[
      e.key
    ];
    if (step) this.moveCursor(step);
    else if (e.key == 'Enter' || e.key == ' ') this.choose();
    else {
      if (/^p$/i.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey)
        this.say(this.list.textContent);
      return;
    }
    e.preventDefault();
  }

  moveCursor(step) {
    const [x, y] = this.xy(this.cur).map((v, i) => Math.max(0, Math.min(7, v + step[i])));
    this.cur = this.square(x, y);
    this.kb = true;
    this.paint();
    const hint =
      this.sel == this.cur
        ? ', piesa aleasă'
        : this.sel && this.targets().includes(this.cur)
          ? ', poți muta aici'
          : '';
    this.say(this.describe(this.cur) + hint);
  }

  choose() {
    const old = this.sel;
    this.kb = true;
    this.pick(this.cur);
    if (this.sel) {
      const to = this.targets();
      this.say(
        `Ai ales: ${this.describe(this.sel)}. ${to.length ? 'Poate merge pe ' + to.join(', ') : 'Nu poate muta'}.`,
      );
    } else if (old == this.cur) this.say('Ai lăsat piesa.');
  }

  // Cititorul de ecran

  // Spațiul de la sfârșit face ca un text repetat să fie citit din nou.
  say(t) {
    if (this.live) this.live.textContent = this.live.textContent == t ? t + '\u00a0' : t;
  }

  // Ecranul scrie în #msg imediat după tablă. Așteptăm textul lui, ca să nu spunem același lucru.
  sayAfter(text) {
    if (!this.live) return;
    const msg = document.querySelector('#msg'),
      old = msg.textContent;
    queueMicrotask(() => {
      const t = text(msg.textContent == old ? '' : msg.textContent);
      if (t) this.say(t);
    });
  }

  named(type, color) {
    const [white, black] = type == 'q' ? ['albă', 'neagră'] : ['alb', 'negru'];
    return `${Pieces.name[type]} ${color == 'w' ? white : black}`;
  }

  describe(q) {
    const p = this.G.get(q);
    return `${q}, ${p ? this.named(p.type, p.color) : 'liber'}`;
  }

  describeMove(m) {
    return (
      `${this.named(m.piece, m.color)} de pe ${m.from} pe ${m.to}.`.replace(/^./, (c) =>
        c.toUpperCase(),
      ) +
      (m.captured ? ` Ia ${this.named(m.captured, m.color == 'w' ? 'b' : 'w')}.` : '') +
      (/[kq]/.test(m.flags) ? ' Rocadă.' : '') +
      (m.promotion ? ` Devine ${Pieces.name[m.promotion]}.` : '')
    );
  }

  pieces(color) {
    return [...'kqrbnp']
      .flatMap((t) =>
        this.G.SQUARES.filter((q) => this.G.get(q)?.type == t && this.G.get(q).color == color).map(
          (q) => Pieces.name[t] + ' ' + q,
        ),
      )
      .join(', ');
  }

  sayPosition() {
    const G = this.G,
      was = this.fen;
    if (!this.live || G.fen() == was) return;
    this.fen = G.fen();
    this.list.textContent = `Alb: ${this.pieces('w')}. Negru: ${this.pieces('b')}.${G.game_over() ? '' : G.turn() == 'w' ? ' Mută albul.' : ' Mută negrul.'}`;
    const played = G.history({ verbose: true }),
      last = played[played.length - 1],
      back = played.length <= this.ply;
    this.ply = played.length;
    if (!was) return;
    this.sayAfter((msg) => {
      if (!last) return 'Altă poziție pe tablă.';
      if (back) return 'Înapoi. Ultima mutare: ' + this.describeMove(last);
      const san = Pieces.san(last.san.replace(/[+#]/, ''));
      if (new RegExp(`(^|După (\\S+ )?|jucat |joacă )${san}(?![\\w:])`).test(msg)) return '';
      const check = !G.in_check() || /șah|\bmat\b/i.test(msg) ? '' : ' Șah';
      return this.describeMove(last) + check + (check && (G.in_checkmate() ? ' mat.' : '.'));
    });
  }
}
