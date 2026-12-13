// The site must not promise more than the rules do: every example in index.html
// marked with data-in / data-out / data-level is checked against the engine.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compress} from '../js/engine.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const unescape = s => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const examples = [...html.matchAll(/data-level="(\d)" data-in="([^"]*)" data-out="([^"]*)"/g)]
  .map(([, lv, input, out]) => [Number(lv), unescape(input), unescape(out)]);

test('site copy has examples to check', () => assert.ok(examples.length >= 8, `found ${examples.length}`));

for (const [lv, input, out] of examples) {
  test(`site example at level ${lv}: ${input}`, () => assert.equal(compress(input, lv), out));
}
