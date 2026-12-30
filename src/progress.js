// Keep first-attempt scores immutable. The current solution and review
// status can change independently. Older saves only stored s, t and d.
const Progress = (() => {
  const first = (r) => r.first ?? r.s;
  const atFirst = (r) => !!r && first(r) === 2;
  const points = (r) => 5 * first(r);
  const pending = (r) => !!r && !r.o && (r.review ?? r.s < 2);
  // A date after today comes from a wrong clock: review it now, not in years.
  const due = (r, today, cutoff) => pending(r) && (!r.d || r.d <= cutoff || r.d > today);
  function record(previous, { ok, seconds, errors, hints, revealed, today, cutoff }) {
    const old = previous?.o ? undefined : previous;
    // Two chances. A third attempt, after an interruption, is only practice.
    const score = !ok || errors > 1 ? 0 : errors || hints ? 1 : 2;
    // A result from the mat2s1 save is a solved exercise worth 5 points.
    const start = previous?.o ? Math.max(score, 1) : score;
    const early = pending(old) && !due(old, today, cutoff);
    const review = score < 2 || early;
    seconds = Math.max(0, seconds);
    const solveCount = old?.solves ?? (old?.s && Number.isFinite(old.t) ? 1 : 0);
    return {
      first: old ? first(old) : start,
      s: Math.max(old?.s ?? start, Number(ok)),
      t: old?.t ?? seconds,
      review,
      d: score === 2 && early ? old.d : today,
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
  return { first, atFirst, points, pending, due, record, report };
})();
