// The shape of the code: no long function in src/, and a README map that matches the files.
const fs = require('node:fs'),
  vm = require('node:vm'),
  { Session } = require('node:inspector'),
  test = require('node:test'),
  assert = require('node:assert/strict');
const LIMIT = 80;

// V8 reports where each function starts and ends. The scripts compile here, but nothing in them runs.
// V8 leaves out a function inside a function that never ran. The outer one is reported, and it is longer.
function functions(sources) {
  const session = new Session(),
    found = [];
  const post = (method, params) => {
    let answer;
    session.post(method, params, (error, result) => {
      if (error) throw error;
      answer = result;
    });
    return answer;
  };
  session.connect();
  post('Profiler.enable');
  post('Profiler.startPreciseCoverage', { callCount: true, detailed: false });
  for (const [file, source] of sources) {
    const code = 'if (globalThis.never) {' + source + '}';
    new vm.Script(code, { filename: 'measure:' + file }).runInNewContext();
    const { result } = post('Profiler.takePreciseCoverage');
    for (const { functionName, ranges } of result.find((r) => r.url === 'measure:' + file).functions) {
      const { startOffset, endOffset } = ranges[0],
        line = (offset) => code.slice(0, offset).split('\n').length;
      if (startOffset)
        found.push({
          at: `${file}:${line(startOffset)} ${functionName || '(no name)'}`,
          lines: line(endOffset) - line(startOffset) + 1,
        });
    }
  }
  session.disconnect();
  return found;
}

test('the measurement sees every kind of function', () => {
  const body = '\n'.repeat(9);
  const kinds = {
    declaration: `function f() {${body}}`,
    arrow: `const f = () => {${body}};`,
    generator: `function* f() {${body}}`,
    method: `class A { x = 1; f() {${body}} }`,
    constructor: `class A { constructor() {${body}} }`,
    getter: `const a = { get f() {${body}} };`,
    wrapper: `const M = (() => {${body}return {}; })();`,
    'function in a function': `function f() { return () => {${body}}; }`,
  };
  for (const [kind, source] of Object.entries(kinds))
    assert.equal(Math.max(...functions([[kind, source]]).map((f) => f.lines)), 10, kind);
});

test(`no function in src/ has more than ${LIMIT} lines`, () => {
  const all = functions(
    fs.readdirSync('src').map((file) => ['src/' + file, fs.readFileSync('src/' + file, 'utf8')]),
  );
  assert(all.length > 50, `only ${all.length} functions found`);
  const long = all.filter((f) => f.lines > LIMIT).map((f) => `${f.at}: ${f.lines} lines`);
  assert.deepEqual(long, []);
});

test('the README map names every file, and only files that exist', () => {
  const [, map] = /## Unde se află codul([^]*?)\n## /.exec(fs.readFileSync('README.md', 'utf8'));
  const mapped = [...map.matchAll(/^\| `([^`]+)` \|/gm)].map((m) => m[1]);
  const files = ['src', 'data', 'vendor', 'tools'].flatMap((folder) =>
    fs.readdirSync(folder).map((file) => folder + '/' + file),
  );
  const unmapped = files.filter((file) => !mapped.includes(file));
  assert.deepEqual(unmapped, [], 'Add a row to "Unde se află codul" in README.md for: ' + unmapped);
  const gone = mapped.filter((file) => !fs.existsSync(file));
  assert.deepEqual(gone, [], 'README.md maps files that do not exist: ' + gone);
});
