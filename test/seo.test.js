// SEO basics for every page: unique title and description, canonical, Open Graph,
// valid structured data, and a sitemap that lists every page.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';

const root = new URL('../', import.meta.url);
const pages = [...readdirSync(root).filter(f => f.endsWith('.html')),
  ...readdirSync(new URL('guides/', root)).filter(f => f.endsWith('.html')).map(f => 'guides/' + f)];
const read = p => readFileSync(new URL(p, root), 'utf8');
const one = (html, re) => (html.match(re) || [])[1];

const seen = {title: new Map(), desc: new Map()};
for (const page of pages) {
  test(`SEO basics: ${page}`, () => {
    const html = read(page);
    const title = one(html, /<title>([^<]+)<\/title>/);
    const desc = (one(html, /<meta name="description" content="([^"]+)"/) || '').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
    const canonical = one(html, /<link rel="canonical" href="([^"]+)"/);
    assert.ok(title && title.length <= 70, `title: ${title}`);
    assert.ok(desc && desc.length >= 50 && desc.length <= 170, `description length ${desc?.length}`);
    assert.equal(canonical, 'https://leanprompt.org/' + (page === 'index.html' ? '' : page));
    for (const p of ['og:title', 'og:description', 'og:url', 'og:image']) assert.match(html, new RegExp(`property="${p}"`), p);
    assert.ok(!seen.title.has(title), `duplicate title with ${seen.title.get(title)}`);
    assert.ok(!seen.desc.has(desc), `duplicate description with ${seen.desc.get(desc)}`);
    seen.title.set(title, page); seen.desc.set(desc, page);
    for (const [, json] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) JSON.parse(json);
    assert.equal((html.match(/<h1[\s>]/g) || []).length, 1, 'exactly one h1');
  });
}

test('homepage has FAQ structured data matching the visible FAQ', () => {
  const html = read('index.html');
  const ld = JSON.parse(one(html, /<script type="application\/ld\+json">\s*(\{"@context": "https:\/\/schema.org", "@type": "FAQPage"[\s\S]*?)<\/script>/));
  const visible = [...html.matchAll(/<details><summary>(.*?)<\/summary>/g)].length;
  assert.equal(ld.mainEntity.length, visible);
});

test('sitemap lists every page, robots.txt points to it', () => {
  const sitemap = read('sitemap.xml');
  for (const page of pages) assert.match(sitemap, new RegExp(`<loc>https://leanprompt.org/${page === 'index.html' ? '' : page.replace('.', '\\.')}</loc>`), page);
  assert.match(read('robots.txt'), /Sitemap: https:\/\/leanprompt.org\/sitemap.xml/);
});

test('no page loads third-party scripts beyond AdSense and the opt-in analytics', () => {
  for (const page of pages) {
    for (const [, src] of read(page).matchAll(/<script[^>]*\ssrc="([^"]+)"/g))
      assert.ok(!/^https?:/.test(src) || /^https:\/\/pagead2\.googlesyndication\.com\//.test(src), `${page}: ${src}`);
  }
  assert.match(read('js/analytics.js'), /never sends prompt text/i);
});
