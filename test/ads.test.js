// AdSense readiness: ads.txt, the AdSense script on every page, where ad slots may go,
// footer links and privacy wording. Placement rules: below the tool / FAQ on the homepage,
// inside or below guide content; never in the tool, between input and output, or near
// Copy / Open ChatGPT / Open Claude.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';

const root = new URL('../', import.meta.url);
const read = p => readFileSync(new URL(p, root), 'utf8');
const pages = [...readdirSync(root).filter(f => f.endsWith('.html')),
  ...readdirSync(new URL('guides/', root)).filter(f => f.endsWith('.html')).map(f => 'guides/' + f)];
const PUB = 'pub-4366898205800899';
const slots = html => [...html.matchAll(/<div class="ad" id="([^"]+)">/g)].map(m => ({id: m[1], at: m.index}));

test('ads.txt is exactly the AdSense line, once', () => {
  const lines = read('ads.txt').split('\n').filter(l => l.trim() && !l.trim().startsWith('#'));
  assert.deepEqual(lines, [`google.com, ${PUB}, DIRECT, f08c47fec0942fa0`]);
});

for (const page of pages) {
  test(`AdSense script and footer links: ${page}`, () => {
    const html = read(page);
    assert.equal((html.match(new RegExp(`adsbygoogle\\.js\\?client=ca-${PUB}`, 'g')) || []).length, 1);
    assert.match(html, new RegExp(`<meta name="google-adsense-account" content="ca-${PUB}">`));
    const footer = html.slice(html.lastIndexOf('<footer'));
    for (const name of ['About', 'Privacy', 'Terms', 'Contact']) assert.match(footer, new RegExp(`>${name}</a>`), name);
  });
}

test('homepage ad slots sit below the tool and the FAQ, never in or next to it', () => {
  const html = read('index.html');
  const toolEnd = html.indexOf('id="exampleNote"');
  const how = html.indexOf('id="how"');
  const faqEnd = html.lastIndexOf('</details>');
  const found = slots(html);
  assert.ok(found.length >= 1);
  for (const {id, at} of found) {
    assert.ok(at > how && at > toolEnd, `${id} is in or right after the tool`);
  }
  assert.ok(found.some(s => s.at > faqEnd), 'one slot below the FAQ');
  // nothing ad-related inside the tool, the "next steps" row, or beside it
  const tool = html.slice(html.indexOf('<main id="tool">'), how);
  assert.doesNotMatch(tool, /class="(?:ad|rail)"|adsbygoogle/);
});

test('guide ad slots sit inside or below the guide content', () => {
  for (const page of pages.filter(p => p.startsWith('guides/'))) {
    const html = read(page);
    const firstExample = html.indexOf('<figure class="ex"');
    const cta = html.indexOf('Open the tool with this example');
    const found = slots(html);
    assert.equal(found.length, 2, page);
    for (const {id, at} of found) {
      assert.ok(at > firstExample, `${page}: ${id} above the content`);
      assert.ok(Math.abs(at - cta) > 300, `${page}: ${id} too close to the tool button`);
    }
  }
});

test('ad slots are empty until approval (no live units yet)', () => {
  for (const page of pages) for (const {id} of slots(read(page)))
    assert.match(read(page), new RegExp(`<div class="ad" id="${id}"></div>`), `${page}: ${id}`);
});

test('privacy wording does not promise ads that are not serving, and keeps the disclosures', () => {
  const p = read('privacy.html');
  assert.doesNotMatch(p, /shows ads/i);
  assert.match(p, /uses Google AdSense, which may display ads and use cookies/);
  for (const must of [/My Ad Center/, /partner-sites/, /GoatCounter/, /never sends your prompt text/i, /sets no cookies/, /local storage/, /Google for Chrome/, /Apple for Safari/])
    assert.match(p, must);
  assert.doesNotMatch(read('index.html'), /supported by ads/i);
});
