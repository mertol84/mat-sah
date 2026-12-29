const Board = (el, o) => {
  const F = 'abcdefgh';
  const S = { G: null, sel: null, hi: [], flip: false, mark: null, cur: 'e2' };
  let drag = null;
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
  const draw = (an) => {
    const G = S.G,
      L = S.sel ? G.moves({ square: S.sel, verbose: true }).map((m) => m.to) : [],
      ck = G.in_check() ? G.turn() : 0;
    let s = '',
      t = '';
    for (let y = 0; y < 8; y++)
      for (let x = 0; x < 8; x++) {
        const q = sq(x, y),
          X = x * 45,
          Y = y * 45,
          p = G.get(q),
          d = (x + y) % 2;
        s += `<rect x="${X}" y="${Y}" width="45" height="45" fill="var(--${d ? 'dk' : 'lt'})"/>`;
        if (q == S.sel || S.hi.includes(q) || q == S.mark)
          s += `<rect x="${X}" y="${Y}" width="45" height="45" fill="#ffc933" opacity="${q == S.sel || q == S.mark ? 0.95 : 0.6}"/>`;
        if (ck && p && p.type == 'k' && p.color == ck)
          s += `<circle cx="${X + 22.5}" cy="${Y + 22.5}" r="21" fill="#e5484d" opacity=".65"/>`;
        if (x == 0) s += `<text x="${X + 2.5}" y="${Y + 11}">${q[1]}</text>`;
        if (y == 7) s += `<text x="${X + 42.5}" y="${Y + 42.5}" text-anchor="end">${q[0]}</text>`;
        if (L.includes(q))
          s += p
            ? `<circle cx="${X + 22.5}" cy="${Y + 22.5}" r="20" fill="none" stroke="#14224a" stroke-opacity=".45" stroke-width="4"/>`
            : `<circle cx="${X + 22.5}" cy="${Y + 22.5}" r="7" fill="#14224a" opacity=".4"/>`;
        if (S.kb && q == S.cur)
          s += `<rect x="${X + 2}" y="${Y + 2}" width="41" height="41" fill="none" stroke="#14224a" stroke-width="3"/>`;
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
        o.bad && o.bad();
      }
    }
  };
  el.setAttribute('viewBox', '0 0 360 360');
  el.setAttribute('font-size', '10');
  el.setAttribute('font-weight', '700');
  el.setAttribute('fill', '#14224a');
  el.setAttribute('tabindex', '0');
  el.setAttribute('role', 'application');
  el.setAttribute('aria-label', 'Tabla de șah. Săgețile mută cursorul, Enter alege.');
  el.classList.add('bd');
  el.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    S.kb = 0;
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
  el.addEventListener('keydown', (e) => {
    const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[
      e.key
    ];
    if (k) {
      const [x, y] = xy(S.cur);
      S.cur = sq(Math.max(0, Math.min(7, x + k[0])), Math.max(0, Math.min(7, y + k[1])));
      S.kb = 1;
      draw();
      e.preventDefault();
    } else if (e.key == 'Enter' || e.key == ' ') {
      S.kb = 1;
      pick(S.cur);
      e.preventDefault();
    }
  });
  S.draw = draw;
  S.set = (G, hi, an) => {
    S.G = G;
    S.sel = null;
    S.mark = null;
    S.hi = hi || [];
    draw(an);
  };
  return S;
};
