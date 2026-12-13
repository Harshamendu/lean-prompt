import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {prerender} from '../scripts/prerender.mjs';

test('index.html has the current prerendered example (run: npm run prerender)', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.equal(prerender(html), html);
});
