// English parts of the static pages (help.html #en sections, examples/index.html) contain no Chinese
// text or attributes; the Chinese-only guide pages are not linked from the English interface.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const CJK = /[　-〿㐀-鿿＀-￯]+/;
const VOID = new Set(['br', 'img', 'meta', 'link', 'input', 'hr', 'col', 'area', 'base', 'source', 'wbr']);
function englishHits(html) {
  const hits = []; const stack = [];
  const lang = () => { for (let i = stack.length - 1; i >= 0; i--) if (stack[i]) return stack[i]; return ''; };
  const re = /<!--[\s\S]*?-->|<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<(\/?)([a-zA-Z][a-zA-Z0-9]*)([^>]*)>|([^<]+)/g; let m;
  while ((m = re.exec(html))) {
    if (m[4] !== undefined) { if (lang().startsWith('en') && CJK.test(m[4])) hits.push(m[4].trim().slice(0, 80)); continue; }
    if (!m[2]) continue;
    const tag = m[2].toLowerCase(), attrs = m[3] || '';
    if (m[1]) { stack.pop(); continue; }
    const lg = (/\blang="([^"]*)"/.exec(attrs) || [])[1] || '';
    const cur = lg || lang();
    for (const a of ['title', 'placeholder', 'alt', 'aria-label']) { const am = new RegExp('\\b' + a + '="([^"]*)"').exec(attrs); if (am && cur.startsWith('en') && CJK.test(am[1])) hits.push(a + '=' + am[1]); }
    if (!VOID.has(tag) && !/\/\s*$/.test(attrs)) stack.push(lg);
  }
  return hits;
}
for (const f of ['help.html', 'examples/index.html']) {
  const html = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  assert.ok(/lang="en"/.test(html), f + ' has English sections');
  assert.deepEqual(englishHits(html), [], f + ': Chinese inside English sections');
}
// the checker itself finds a planted leak
assert.deepEqual(englishHits('<div lang="en"><p>ok</p><p title="x">汉</p></div><p>中文</p>'), ['汉']);
const idx = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
for (const g of ['level-control-tuning', 'temperature-pid-tuning', 'flow-loop-tuning', 'cascade-control-guide']) assert.ok(!idx.includes(g), g + ' (Chinese-only) must not be linked from the interface');
console.log('language purity ok');
