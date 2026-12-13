// Builds the default example into index.html so the first paint already shows the
// finished tool (no layout shift while the script loads). Run: npm run prerender
// test/prerender.test.js fails if index.html is out of date with the engine.
import {readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {compress} from '../js/engine.js';
import {EXAMPLE} from '../js/examples.js';
import {stats, diffHTML, esc} from '../js/view.js';

export function prerender(html) {
  const lean = compress(EXAMPLE, 2);
  const s = stats(EXAMPLE, lean);
  const set = (re, value) => {
    if (!re.test(html)) throw new Error('prerender target not found: ' + re);
    html = html.replace(re, (m, open, close) => open + value + close);
  };
  set(/(<textarea id="raw"[^>]*>)[\s\S]*?(<\/textarea>)/, esc(EXAMPLE));
  set(/(<textarea id="lean"[^>]*>)[\s\S]*?(<\/textarea>)/, esc(lean));
  set(/(<div class="diff" id="diff"[^>]*>)[\s\S]*?(<\/div>)/, diffHTML(EXAMPLE, lean));
  set(/(<b id="tRaw">)[^<]*(<\/b>)/, String(s.tr));
  set(/(<b id="tLean">)[^<]*(<\/b>)/, String(s.tl));
  set(/(<b id="tSave">)[^<]*(<\/b>)/, s.saved + '%');
  set(/(<i id="barLean" style="width:)[^"]*(">)/, s.kept + '%');
  set(/(<i id="barCut" style="width:)[^"]*(">)/, (100 - s.kept) + '%');
  return html;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = new URL('../index.html', import.meta.url);
  writeFileSync(file, prerender(readFileSync(file, 'utf8')));
  console.log('index.html prerendered');
}
