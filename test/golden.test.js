import {test, describe} from 'node:test';
import assert from 'node:assert/strict';
import {compress} from '../js/engine.js';
import * as corpus from './corpus.js';

const LEVELS = [[1, 'Light'], [2, 'Balanced'], [3, 'Max']];
const groups = Object.entries(corpus).filter(([name]) => name !== 'ALL');

test('golden corpus has at least 100 cases', () => {
  assert.ok(corpus.ALL.length >= 100, `only ${corpus.ALL.length} cases`);
});

for (const [name, cases] of groups) {
  describe(`golden: ${name.toLowerCase()}`, () => {
    for (const [input, ...expected] of cases) {
      test(input, () => {
        for (const [lv, label] of LEVELS)
          assert.equal(compress(input, lv), expected[lv - 1], `${label} level`);
      });
    }
  });
}

test('every level is idempotent on its own output', () => {
  for (const [input] of corpus.ALL)
    for (const [lv, label] of LEVELS) {
      const once = compress(input, lv);
      assert.equal(compress(once, lv), once, `${label}: "${input}"`);
    }
});

test('higher levels never produce more words than lower levels', () => {
  const words = s => s.split(/\s+/).filter(Boolean).length;
  for (const [input] of corpus.ALL) {
    const [l, b, m] = LEVELS.map(([lv]) => words(compress(input, lv)));
    assert.ok(b <= l && m <= b, `"${input}": ${l} / ${b} / ${m}`);
  }
});
