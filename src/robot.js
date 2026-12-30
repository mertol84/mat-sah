// Robotul calculează într-un Worker. Dacă Worker-ul lipsește, dă greș sau tace, calculează în pagină.
class Robot {
  constructor(url) {
    this.url = url;
    // undefined: îl pornim la prima întrebare. null: nu avem Worker, deocamdată sau deloc.
    this.worker = undefined;
    // De câte ori la rând a întârziat Worker-ul.
    this.late = 0;
    this.serial = 0;
    // Întrebarea la care așteptăm răspuns. Un răspuns la altă întrebare nu contează.
    this.job = null;
  }

  get thinking() {
    return !!this.job;
  }

  // Cere o mutare pentru `game`. `done` primește mutarea, `fail` vine când nu există niciuna.
  ask(game, level, done, fail) {
    const question = { id: ++this.serial, ...game.question(level) };
    const job = (this.job = { game, question, done, fail, timer: null, worker: null });
    try {
      if (this.worker === undefined) this.worker = new Worker(this.url);
      if (!this.worker) return this.compute(job);
      this.post(job, this.worker);
    } catch (e) {
      if (!job.worker) this.worker = null;
      this.compute(job);
    }
  }

  stop() {
    if (!this.job) return;
    clearTimeout(this.job.timer);
    this.dismiss(this.job);
    this.job = null;
  }

  post(job, worker) {
    job.worker = worker;
    worker.onerror = worker.onmessageerror = () => this.compute(job);
    worker.onmessage = ({ data }) => {
      if (this.job !== job || job.local) return;
      if (Number.isInteger(data?.id) && data.id !== job.question.id) return;
      if (this.accept(job, data)) this.late = 0;
      else this.compute(job);
    };
    job.timer = setTimeout(() => {
      // Play on without this worker, but use it again if its late answer arrives.
      // The second time in a row it is given up: every move would wait for it.
      if (++this.late > 1) worker.terminate();
      else
        worker.onmessage = () => {
          this.worker = worker;
        };
      this.worker = job.worker = null;
      this.compute(job);
    }, 3000);
    worker.postMessage(job.question);
  }

  accept(job, answer) {
    if (answer?.id !== job.question.id) return false;
    const move = job.game.legal(answer);
    if (!move) return false;
    clearTimeout(job.timer);
    this.job = null;
    job.done(move);
    return true;
  }

  // Calculează în pagină, câte puțin, ca butoanele să răspundă.
  compute(job) {
    if (this.job !== job || job.local) return;
    job.local = true;
    clearTimeout(job.timer);
    this.dismiss(job);
    const engine = ChessEngine.search(job.question, true);
    const step = () => {
      if (this.job !== job) return;
      try {
        const r = engine.next();
        if (!r.done) {
          job.timer = setTimeout(step, 0);
          return;
        }
        if (this.accept(job, r.value)) return;
      } catch (e) {
        if (this.job !== job) throw e;
      }
      this.job = null;
      job.fail();
    };
    job.timer = setTimeout(step, 0);
  }

  // Un Worker ocupat nu se poate opri altfel. Următoarea întrebare pornește altul.
  dismiss(job) {
    if (!job.worker) return;
    job.worker.terminate();
    job.worker = null;
    this.worker = undefined;
  }
}
