// Keep first-attempt scores immutable. The current solution and review
// status can change independently. Older saves only stored s, t and d.
const Progress = (() => {
  const LESSON_POINTS = 10,
    POINTS = [0, 5, 10], // by first-attempt score
    REVIEW_DAYS = 2,
    CHANCES = 2;
  const first = (r) => r.first ?? r.s;
  const atFirst = (r) => !!r && first(r) === 2;
  const points = (r) => POINTS[first(r)];
  // `o`: solved in the first version of the app (mat2s1). It counts as a second try and needs no review.
  const pending = (r) => !!r && (r.review ?? (!r.o && r.s < 2));
  // A date after today comes from a wrong clock: review it now, not in years.
  const due = (r, today, cutoff) => pending(r) && (!r.d || r.d <= cutoff || r.d > today);
  // After the last chance, an attempt after an interruption is only practice.
  const score = (ok, { errors, hints }) => (!ok || errors >= CHANCES ? 0 : errors || hints ? 1 : 2);
  function record(old, { ok, seconds, errors, hints, revealed, today, cutoff }) {
    const now = score(ok, { errors, hints });
    const early = pending(old) && !due(old, today, cutoff);
    const review = now < 2 || early;
    seconds = Math.max(0, seconds);
    const solveCount = old?.solves ?? (old?.s && Number.isFinite(old.t) ? 1 : 0);
    return {
      o: old?.o,
      first: old ? first(old) : now,
      s: Math.max(old?.s ?? now, Number(ok)),
      t: old?.t ?? seconds,
      review,
      d: now === 2 && early ? old.d : today,
      errors: (old?.errors || 0) + errors,
      hints: (old?.hints || 0) + hints,
      reveals: (old?.reveals || 0) + Number(revealed),
      solves: solveCount + Number(ok),
      seconds: (old?.seconds ?? (solveCount && old.t) ?? 0) + (ok ? seconds : 0),
      partial: !!old && (old.partial || old.errors == null),
    };
  }
  function report(lessons, results, unfinished = {}) {
    const lines = lessons.map((l) => {
      const rows = l.ex.map((id) => results[id]).filter(Boolean);
      const started = l.ex.map((id) => unfinished[id]).filter(Boolean);
      const solved = rows.filter((r) => r.s).length;
      const clean = rows.filter(atFirst).length;
      const sum = (field) => rows.reduce((n, r) => n + (r[field] || 0), 0);
      const rate = rows.length ? Math.round((100 * clean) / rows.length) + '%' : '—';
      const legacy = rows.filter((r) => r.solves == null && r.s && Number.isFinite(r.t));
      const count = sum('solves') + legacy.length;
      const time = sum('seconds') + legacy.reduce((n, r) => n + r.t, 0);
      const avg = count ? Math.round(time / count) + ' s' : '—';
      const partial = rows.some((r) => r.partial || r.errors == null);
      return [
        l.n + ' — ' + solved + '/' + l.ex.length + ' rezolvate',
        rows.length
          ? 'Din prima ' + clean + '/' + rows.length + ' (' + rate + ')'
          : started.length
            ? ''
            : 'Nicio încercare',
        'Greșeli ' +
          sum('errors') +
          ' · Indicii ' +
          sum('hints') +
          ' · Soluții cerute ' +
          sum('reveals'),
        'Timp mediu pe rezolvare ' + avg + ' · De reluat ' + rows.filter(pending).length,
        started.length
          ? 'Exerciții în curs ' +
            started.length +
            ' · Greșeli ' +
            started.reduce((n, u) => n + u.errors, 0) +
            ' · Indicii ' +
            started.reduce((n, u) => n + u.hints, 0)
          : '',
        partial ? 'Istoricul vechi nu include toate greșelile și indiciile.' : '',
      ]
        .filter(Boolean)
        .join('\n');
    });
    return 'Exerciții pe capitole\n' + lines.join('\n\n');
  }
  const rules = { LESSON_POINTS, POINTS, REVIEW_DAYS, CHANCES };
  return { ...rules, first, atFirst, points, pending, due, score, record, report };
})();
