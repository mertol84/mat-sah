const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const run = (tool, args, options) =>
  spawnSync(process.execPath, [path.join(ROOT, 'tools', tool), ...args], { encoding: 'utf8', ...options });

function tempFolder(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sah-tools-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('the generator still writes the exercises in data/practice.js', (t) => {
  const dir = tempFolder(t);
  for (const folder of ['data', 'src', 'vendor'])
    fs.cpSync(path.join(ROOT, folder), path.join(dir, folder), { recursive: true });
  const file = path.join(dir, 'data/practice.js');
  fs.rmSync(file);
  const { status, stderr } = run('generate.cjs', [], { cwd: dir });
  assert.equal(status, 0, stderr);
  const text = (f) => fs.readFileSync(f, 'utf8').replaceAll('\r\n', '\n');
  assert(text(file) === text(path.join(ROOT, 'data/practice.js')), 'run npm run generate');
});
