// The site must not promise more than the rules do: every example in index.html
// marked with data-in / data-out / data-level is checked against the engine.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {compress} from '../js/engine.js';

const root = new URL('../', import.meta.url);
const pages = ['index.html', ...readdirSync(new URL('guides/', root)).filter(f => f.endsWith('.html')).map(f => 'guides/' + f)];
const unescape = s => s.replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

for (const page of pages) {
  const html = readFileSync(new URL(page, root), 'utf8');
  const examples = [...html.matchAll(/data-level="(\d)" data-in="([^"]*)" data-out="([^"]*)"/g)]
    .map(([, lv, input, out]) => [Number(lv), unescape(input), unescape(out)]);
  test(`${page} has examples to check`, () => assert.ok(examples.length >= 2, `found ${examples.length}`));
  for (const [lv, input, out] of examples)
    test(`${page} example at level ${lv}: ${input}`, () => assert.equal(compress(input, lv), out));
}
