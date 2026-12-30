const Board = (el, o) => {
  const F = 'abcdefgh';
  const S = { G: null, sel: null, hi: [], flip: false, mark: null, cur: 'e2' };
  const PC = { p: 'pion', n: 'cal', b: 'nebun', r: 'turn', q: 'damă', k: 'rege' };
  let drag = null,
    live = null,
    list = null,
    fen = '',
    ply = 0;
  const xy = (q) => {
      const x = F.indexOf(q[0]),
        y = 8 - q[1];
      return S.flip ? [7 - x, 7 - y] : [x, y];
    },
    sq = (x, y) => (S.flip ? F[7 - x] + (y + 1) : F[x] + (8 - y));
  const at = (e) => {
    const r = el.getBoundingClientRect(),
      x = Math.floor(((e.clientX - r.left) / r.width) * 8),
      y = Math.floor(((e.clientY - r.top) / r.height) * 8);
    return x < 0 || y < 0 || x > 7 || y > 7 ? null : sq(x, y);
  };
  const mine = (q) => {
    const p = S.G.get(q);
    return p && p.color == S.G.turn() && o.can();
  };
  const targets = () => [...new Set(S.G.moves({ square: S.sel, verbose: true }).map((m) => m.to))];
  const named = (type, color) =>
    PC[type] +
    (type == 'q' ? (color == 'w' ? ' albă' : ' neagră') : color == 'w' ? ' alb' : ' negru');
  const name = (q) => {
    const p = S.G.get(q);
    return `${q}, ${p ? named(p.type, p.color) : 'liber'}`;
  };
  // Spațiul de la sfârșit face ca un text repetat să fie citit din nou.
  const say = (t) => {
    if (live) live.textContent = live.textContent == t ? t + '\u00a0' : t;
  };
  // Ecranul scrie în #msg imediat după tablă. Așteptăm textul lui, ca să nu spunem același lucru.
  const sayAfter = (text) => {
    if (!live) return;
    const msg = document.querySelector('#msg'),
      old = msg.textContent;
    queueMicrotask(() => {
      const t = text(msg.textContent == old ? '' : msg.textContent);
      if (t) say(t);
    });
  };
  const sayMove = (m) =>
    `${named(m.piece, m.color)} de pe ${m.from} pe ${m.to}.`.replace(/^./, (c) => c.toUpperCase()) +
    (m.captured ? ` Ia ${named(m.captured, m.color == 'w' ? 'b' : 'w')}.` : '') +
    (/[kq]/.test(m.flags) ? ' Rocadă.' : '') +
    (m.promotion ? ` Devine ${PC[m.promotion]}.` : '');
  const saySet = () => {
    const G = S.G,
      was = fen;
    if (!live || G.fen() == was) return;
    fen = G.fen();
    const all = (c) =>
      [...'kqrbnp']
        .flatMap((t) =>
          G.SQUARES.filter((q) => G.get(q)?.type == t && G.get(q).color == c).map(
            (q) => PC[t] + ' ' + q,
          ),
        )
        .join(', ');
    list.textContent = `Alb: ${all('w')}. Negru: ${all('b')}.${G.game_over() ? '' : G.turn() == 'w' ? ' Mută albul.' : ' Mută negrul.'}`;
    const h = G.history({ verbose: true }),
      m = h[h.length - 1],
      back = h.length <= ply;
    ply = h.length;
    if (!was) return;
    sayAfter((msg) => {
      if (!m) return 'Altă poziție pe tablă.';
      if (back) return 'Înapoi. Ultima mutare: ' + sayMove(m);
      const san = m.san
        .replace(/[+#]/, '')
        .replace(/[KQRBN]/g, (c) => PC[c.toLowerCase()][0].toUpperCase());
      if (new RegExp(`(^|După (\\S+ )?|jucat |joacă )${san}(?![\\w:])`).test(msg)) return '';
      const check = !G.in_check() || /șah|\bmat\b/i.test(msg) ? '' : ' Șah';
      return sayMove(m) + check + (check && (G.in_checkmate() ? ' mat.' : '.'));
    });
  };
  const draw = (an) => {
    const G = S.G,
      L = S.sel ? targets() : [],
      ck = G.in_check() ? G.turn() : 0;
    let s = '',
      t = '';
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x++) {
        const q = sq(x, y),
          X = x * 45,
          Y = y * 45,
          p = G.get(q),
          d = (x + y) % 2,
          lit = q == S.sel || S.hi.includes(q) || q == S.mark;
        s += `<rect x="${X}" y="${Y}" width="45" height="45" fill="var(--${d ? 'dk' : 'lt'})"/>`;
        if (lit)
          s +=
            `<rect x="${X}" y="${Y}" width="45" height="45" fill="#f0dc94" opacity="${q == S.sel || q == S.mark ? 0.95 : 0.6}"/>` +
            `<path d="M${X + 1} ${Y + 11}v-10h10m23 0h10v10m0 23v10h-10m-23 0h-10v-10" fill="none" stroke="#2a2c30" stroke-width="2"/>`;
        if (ck && p && p.type == 'k' && p.color == ck)
          s += `<circle cx="${X + 22.5}" cy="${Y + 22.5}" r="21" fill="#e0877f" fill-opacity=".65" stroke="#7a1010" stroke-width="2"/>`;
        if (x == 0) s += `<text x="${X + 2.5}" y="${Y + 11}" fill="#1c1d20">${q[1]}</text>`;
        if (y == 7)
          s += `<text x="${X + 42.5}" y="${Y + 42.5}" text-anchor="end" fill="#1c1d20">${q[0]}</text>`;
        if (L.includes(q))
          s += p
            ? `<circle cx="${X + 22.5}" cy="${Y + 22.5}" r="20" fill="none" stroke="#2a2c30" stroke-opacity=".8" stroke-width="4"/>`
            : `<circle cx="${X + 22.5}" cy="${Y + 22.5}" r="7" fill="#2a2c30" opacity=".8"/>`;
        if (S.kb && q == S.cur)
          s += `<rect x="${X + 2}" y="${Y + 2}" width="41" height="41" fill="none" stroke="#2a2c30" stroke-width="3"/>`;
        if (p)
          t += `<use data-p="${q}" href="#${p.color + p.type}" x="${X}" y="${Y}" width="45" height="45"/>`;
      }
    el.innerHTML = s + t;
    if (an && !matchMedia('(prefers-reduced-motion:reduce)').matches) {
      const a = xy(an[0]),
        z = xy(an[1]),
        e = el.querySelector(`[data-p=${an[1]}]`);
      if (e && e.animate)
        e.animate(
          [
            { transform: `translate(${(a[0] - z[0]) * 45}px,${(a[1] - z[1]) * 45}px)` },
            { transform: 'none' },
          ],
          { duration: 220, easing: 'ease-out' },
        );
    }
  };
  const pick = (q) => {
    if (mine(q)) {
      S.sel = S.sel == q ? null : q;
      S.mark = null;
      draw();
    } else if (S.sel && o.can()) {
      const a = S.sel;
      S.sel = null;
      if (!o.move(a, q)) {
        draw();
        o.bad ? o.bad() : say('Piesa nu merge acolo.');
      }
    }
  };
  el.setAttribute('viewBox', '0 0 360 360');
  el.setAttribute('font-size', '10');
  el.setAttribute('font-weight', '700');
  el.setAttribute('fill', '#2a2c30');
  el.setAttribute('tabindex', '0');
  el.setAttribute('role', 'application');
  el.setAttribute(
    'aria-label',
    'Tabla de șah. Săgețile mută cursorul, Enter alege, P citește piesele.',
  );
  el.classList.add('bd');
  // Tabla de pe prima pagină e doar desen. Paginile simulate din teste nu au insertAdjacentHTML.
  if (o.move && el.insertAdjacentHTML) {
    el.insertAdjacentHTML('afterend', '<p class="sr" role="status"></p><p class="sr"></p>');
    live = el.nextElementSibling;
    list = live.nextElementSibling;
  }
  el.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    if (S.kb) {
      S.kb = 0;
      draw();
    }
    const q = at(e);
    if (!q) return;
    if (mine(q)) {
      const was = S.sel == q;
      S.sel = q;
      S.mark = null;
      draw();
      drag = { q, was, x: e.clientX, y: e.clientY, on: false };
      try {
        el.setPointerCapture(e.pointerId);
      } catch (x) {}
    } else pick(q);
  });
  el.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (!drag.on && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 7) return;
    drag.on = true;
    const r = el.getBoundingClientRect(),
      u = el.querySelector(`[data-p=${drag.q}]`);
    if (!u) return;
    if (u.nextSibling) el.appendChild(u);
    u.setAttribute('x', ((e.clientX - r.left) / r.width) * 360 - 22.5);
    u.setAttribute(
      'y',
      ((e.clientY - r.top) / r.height) * 360 - 22.5 - (e.pointerType == 'touch' ? 16 : 0),
    );
  });
  el.addEventListener('pointerup', (e) => {
    if (!drag) return;
    const d = drag;
    drag = null;
    const q = at(e);
    if (!d.on) {
      if (d.was) {
        S.sel = null;
        draw();
      }
      return;
    }
    if (!q || q == d.q) return draw();
    S.sel = null;
    if (!o.move(d.q, q, true)) {
      draw();
      o.bad && o.bad();
    }
  });
  el.addEventListener('pointercancel', () => {
    drag = null;
    draw();
  });
  el.addEventListener('focus', () => {
    if (!el.matches(':focus-visible')) return;
    S.kb = 1;
    draw();
    say(name(S.cur));
  });
  el.addEventListener('blur', () => {
    if (!S.kb) return;
    S.kb = 0;
    draw();
  });
  el.addEventListener('keydown', (e) => {
    const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[
      e.key
    ];
    if (k) {
      const [x, y] = xy(S.cur);
      S.cur = sq(Math.max(0, Math.min(7, x + k[0])), Math.max(0, Math.min(7, y + k[1])));
      S.kb = 1;
      draw();
      say(
        name(S.cur) +
          (S.sel == S.cur
            ? ', piesa aleasă'
            : S.sel && targets().includes(S.cur)
              ? ', poți muta aici'
              : ''),
      );
      e.preventDefault();
    } else if (e.key == 'Enter' || e.key == ' ') {
      const old = S.sel;
      S.kb = 1;
      pick(S.cur);
      if (S.sel)
        say(
          `Ai ales: ${name(S.sel)}. ${targets().length ? 'Poate merge pe ' + targets().join(', ') : 'Nu poate muta'}.`,
        );
      else if (old == S.cur) say('Ai lăsat piesa.');
      e.preventDefault();
    } else if (/^p$/i.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) say(list.textContent);
  });
  S.draw = () => {
    draw();
    if (S.mark)
      sayAfter((msg) => (msg.includes('de pe ' + S.mark) ? '' : `Piesa marcată: ${name(S.mark)}.`));
  };
  S.set = (G, hi, an) => {
    S.G = G;
    S.sel = null;
    S.mark = null;
    S.hi = hi || [];
    draw(an);
    saySet();
  };
  return S;
};
