const fs = require('fs'),
  vm = require('vm'),
  assert = require('assert/strict');
const { Chess } = require('./chess.js');
const OPENINGS = vm.runInNewContext(fs.readFileSync('openings.js', 'utf8') + ';OPENINGS');
const ids = new Set();
for (const o of OPENINGS) {
  assert(!ids.has(o.id), o.id + ' duplicate');
  ids.add(o.id);
  const g = new Chess(),
    s = o.m.split(' ');
  for (const x of s) assert.equal(g.move(x)?.san, x, `${o.id}: ${x}`);
  assert.equal(s.length % 2, o.me == 'w' ? 1 : 0, o.id + ' must end with the pupil move');
  assert.equal(o.t.length, Math.ceil(s.length / 2), o.id + ' captions');
  assert.equal(g.in_checkmate(), s.at(-1).endsWith('#'), o.id + ' mate');
}
console.log(OPENINGS.length + ' opening lines are legal');
