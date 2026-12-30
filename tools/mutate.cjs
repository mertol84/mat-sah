// Changes the app's code in small ways, in temporary copies, and counts how many changes the tests notice.
// npm run mutate -- [seed] [sample size] [source files]
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path'),
  vm = require('node:vm'),
  { spawn } = require('node:child_process');
const [seed = '1', size = '220', ...only] = process.argv.slice(2);
if (!/^\d+$/.test(seed) || !/^[1-9]\d*$/.test(size)) throw Error('Give a seed and a sample size');
const ROOT = path.resolve(__dirname, '..');
const COPIES = 4;

const OPERATORS =
  /^(?:>>>=|\.\.\.|===|!==|\*\*=|<<=|>>=|>>>|&&=|\|\|=|\?\?=|=>|==|!=|<=|>=|&&|\|\||\?\?|\?\.|\+\+|--|\+=|-=|\*=|\/=|%=|&=|\|=|\^=|<<|>>|\*\*|[^\s\w])/;
// Splits JavaScript into code tokens. Text, comments and regular expressions give no mutants.
function tokenize(code) {
  const tokens = [],
    templates = [];
  let i = 0,
    depth = 0;
  const add = (type, text) => {
    tokens.push({ type, text, start: i, end: i + text.length });
    i += text.length;
  };
  const template = () => {
    while (code[i] !== '`' && !code.startsWith('${', i)) i += code[i] === '\\' ? 2 : 1;
    if (code[i] === '`') return add('text', '`');
    templates.push(depth++);
    add('open', '${');
  };
  while (i < code.length) {
    const rest = code.slice(i, i + 2000),
      last = tokens.at(-1);
    const operand =
      last &&
      (['number', 'text'].includes(last.type) ||
        (last.type === 'name' && !/^(return|typeof|case|yield|else|do|in|of)$/.test(last.text)) ||
        [')', ']', '}'].includes(last.text));
    const skip = rest.match(/^(?:[\s\uFEFF]+|\/\/.*|\/\*[^]*?\*\/)/)?.[0];
    if (skip) i += skip.length;
    else if (rest[0] === '`') {
      add('text', '`');
      template();
    } else if (/['"]/.test(rest[0])) add('text', rest.match(/^(['"])(?:\\.|(?!\1).)*\1/)[0]);
    else if (rest[0] === '/' && !operand)
      add('text', rest.match(/^\/(?:\\.|\[(?:\\.|[^\]])*\]|[^/\\])+\/\w*/)[0]);
    else if (/\d/.test(rest[0])) add('number', rest.match(/^(?:0x[\da-f]+|[\d.]+)/i)[0]);
    else if (/[\p{L}_$]/u.test(rest[0])) add('name', rest.match(/^[\p{L}\p{N}_$]+/u)[0]);
    else if ('([{'.includes(rest[0])) {
      depth++;
      add('open', rest[0]);
    } else if (')]}'.includes(rest[0])) {
      depth--;
      add('close', rest[0]);
      if (templates.at(-1) === depth && code[i - 1] === '}') {
        templates.pop();
        template();
      }
    } else add('operator', rest.match(OPERATORS)[0]);
  }
  return tokens;
}

const SWAPS = {
  '<': [['boundary', '<='], ['comparison', '>']],
  '>': [['boundary', '>='], ['comparison', '<']],
  '<=': [['boundary', '<'], ['comparison', '>=']],
  '>=': [['boundary', '>'], ['comparison', '<=']],
  '==': [['comparison', '!=']],
  '!=': [['comparison', '==']],
  '===': [['comparison', '!==']],
  '!==': [['comparison', '===']],
  '+': [['arithmetic', '-']],
  '-': [['arithmetic', '+']],
  '*': [['arithmetic', '/']],
  '/': [['arithmetic', '*']],
  '%': [['arithmetic', '*']],
  '++': [['arithmetic', '--']],
  '--': [['arithmetic', '++']],
  '+=': [['arithmetic', '-=']],
  '-=': [['arithmetic', '+=']],
  '&&': [['boolean', '||']],
  '||': [['boolean', '&&']],
  '!': [['boolean', '']],
  true: [['boolean', 'false']],
  false: [['boolean', 'true']],
};
const NO_EXPRESSION =
  /^(const|let|var|function|class|if|for|while|do|switch|case|default|try|catch|finally|else)$/;
function mutants(file, code) {
  const tokens = tokenize(code),
    found = [],
    openers = [];
  const add = (kind, start, end, text) => found.push({ file, kind, start, end, text });
  // The first token at the same bracket depth that passes the test, or the bracket that closes the depth.
  const find = (from, test) => {
    for (let i = from, depth = 0; i < tokens.length; i++) {
      if (!depth && test(tokens[i])) return i;
      if (tokens[i].type === 'open') depth++;
      if (tokens[i].type === 'close' && --depth < 0) return i;
    }
    return tokens.length - 1;
  };
  const ternaryEnd = (from, ends) => {
    let nested = 0;
    return find(from, ({ text }) =>
      text === '?' ? void nested++ : text === ':' && nested ? void nested-- : ends.includes(text),
    );
  };
  tokens.forEach(({ type, text, start, end }, i) => {
    const before = tokens[i - 1];
    if (type !== 'text')
      for (const [kind, swap] of Object.hasOwn(SWAPS, text) ? SWAPS[text] : []) add(kind, start, end, swap);
    if (type === 'number') add('constant', start, end, String(Number(text) + 1));
    if (text === '?') {
      const colon = ternaryEnd(i + 1, [':']),
        last = ternaryEnd(colon + 1, [',', ';', ':']);
      const yes = code.slice(end, tokens[colon].start),
        no = code.slice(tokens[colon].end, tokens[last].start);
      add('branch', start, tokens[last].start, `?(${no}):(${yes})`);
    }
    if (type === 'name' && text === 'if') {
      const close = find(i + 2, () => false);
      add('branch', tokens[i + 1].end, tokens[close].start, `!(${code.slice(tokens[i + 1].end, tokens[close].start)})`);
    }
    // A statement starts after ; { } else, or after the brackets of if, for and while.
    const block = openers.at(-1);
    if (
      before &&
      type === 'name' &&
      !NO_EXPRESSION.test(text) &&
      (!block || block.text === '{') &&
      ([';', '{', '}', 'else'].includes(before.text) ||
        (before.text === ')' && /^(if|for|while)$/.test(before.owner)))
    ) {
      const last = find(i, (t) => t.text === ';');
      if (tokens[last].text === ';') add('statement', start, tokens[last].end, ';');
    }
    if (type === 'open') openers.push({ text, owner: before?.text });
    if (type === 'close') tokens[i].owner = openers.pop().owner;
  });
  return found;
}

const random = (() => {
  let a = +seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
})();
function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
const apply = (m) => sources[m.file].slice(0, m.start) + m.text + sources[m.file].slice(m.end);
function parses(code) {
  try {
    new vm.Script(code);
    return true;
  } catch {
    return false;
  }
}

const names = fs.readdirSync(path.join(ROOT, 'src')).filter((f) => !only.length || only.includes(f));
const sources = Object.fromEntries(
  names.map((f) => [f, fs.readFileSync(path.join(ROOT, 'src', f), 'utf8')]),
);
const lines = (f) => sources[f].split('\n').length;
const allLines = names.reduce((n, f) => n + lines(f), 0);
const sample = names.flatMap((f) => {
  const quota = Math.ceil((size * lines(f)) / allLines),
    chosen = [];
  for (const m of shuffle(mutants(f, sources[f]))) {
    if (chosen.length === quota) break;
    if (parses(apply(m))) chosen.push(m);
  }
  return chosen.sort((a, b) => a.start - b.start);
});

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'sah-mat-mutate-'));
const copy = (n) => path.join(temp, String(n));
const tests = fs.readdirSync(path.join(ROOT, 'tests')).filter((f) => f.endsWith('.cjs'));
const times = {},
  noticed = {};
// A busy computer must not decide a result. So the robot gets a clock that moves with its work,
// and a test times out after a minute of processor time, not of waiting.
const STEADY = `data:text/javascript,${encodeURIComponent(`
  import { Worker } from 'node:worker_threads';
  let time = 0;
  Object.defineProperty(globalThis, 'performance', { value: { now: () => (time += 0.5) } });
  new Worker(\`setInterval(() => {
    const { user, system } = process.cpuUsage();
    if (user + system < 60e6) return;
    require('fs').writeSync(2, 'TIMEOUT');
    process.kill(process.pid, 'SIGKILL');
  }, 500)\`, { eval: true }).unref();`)}`;
const runTest = (cwd, test) =>
  new Promise((resolve) => {
    const args = ['--import', STEADY, path.join('tests', test)];
    const child = spawn(process.execPath, args, { cwd, stdio: ['ignore', 'ignore', 'pipe'] });
    let errors = '';
    child.stderr.on('data', (text) => (errors += text));
    child.on('close', (code, signal) =>
      resolve(errors.endsWith('TIMEOUT') ? 'timeout' : code || signal ? 'killed' : 'survived'),
    );
  });
async function judge(cwd, file, code) {
  const target = path.join(cwd, 'src', file);
  fs.writeFileSync(target, code);
  try {
    // The tests that noticed the most changes in this file, for their time, go first.
    const wins = (noticed[file] ??= {}),
      cost = (test) => times[test] / (1 + (wins[test] ?? 0));
    for (const test of [...tests].sort((a, b) => cost(a) - cost(b))) {
      const result = await runTest(cwd, test);
      if (result === 'survived') continue;
      wins[test] = (wins[test] ?? 0) + 1;
      return result;
    }
    return 'survived';
  } finally {
    fs.writeFileSync(target, sources[file]);
  }
}
async function inCopies(list, use) {
  const queue = [...list];
  await Promise.all(
    Array.from({ length: COPIES }, async (_, n) => {
      while (queue.length) await use(queue.shift(), copy(n));
    }),
  );
}
const where = ({ file, start, end, text }) => {
  const code = sources[file],
    short = (s) => s.replace(/\s+/g, ' ').slice(0, 70);
  const [left, right] = [code.slice(0, start).split('\n').at(-1), code.slice(end).split('\n')[0]];
  return `src/${file}:${code.slice(0, start).split('\n').length}  ${short(left.trimStart().slice(-35) + '[' + code.slice(start, end))}] -> [${short(text)}]${right.slice(0, 35)}`;
};

(async () => {
  try {
    for (let n = 0; n < COPIES; n++)
      fs.cpSync(ROOT, copy(n), {
        recursive: true,
        filter: (from) => !['.git', 'node_modules'].includes(path.basename(from)),
      });
    // The harness is proved on every run: the real code passes, and a broken copy of each file fails.
    for (const test of tests) {
      const start = Date.now();
      if ((await runTest(copy(0), test)) !== 'survived') throw Error(`${test} fails on the unchanged code`);
      times[test] = Date.now() - start;
    }
    await inCopies(names, async (f, cwd) => {
      if ((await judge(cwd, f, sources[f] + '\nthrow Error("mutant");')) !== 'killed')
        throw Error(`The tests do not notice a broken src/${f}`);
    });
    console.log(`Harness: unchanged code passes, ${names.length} broken files are noticed`);

    let done = 0;
    await inCopies(sample, async (m, cwd) => {
      m.result = await judge(cwd, m.file, apply(m));
      if (++done % 50 === 0) console.error(`${done}/${sample.length}`);
    });
    const row = (file, list) => {
      const count = (result) => list.filter((m) => m.result === result).length;
      return {
        file,
        total: list.length,
        killed: count('killed'),
        'timed out': count('timeout'),
        survived: count('survived'),
        rate: ((100 * (list.length - count('survived'))) / list.length).toFixed(1) + '%',
      };
    };
    console.log(`Seed ${seed}, ${sample.length} mutants. A timeout counts as killed.`);
    console.table([...names.map((f) => row(f, sample.filter((m) => m.file === f))), row('all', sample)]);
    for (const result of ['survived', 'timeout']) {
      console.log(`\n${result}:`);
      for (const m of sample.filter((m) => m.result === result))
        console.log(`${m.kind.padEnd(10)} ${where(m)}`);
    }
  } finally {
    fs.rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
})();
