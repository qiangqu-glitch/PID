const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const scriptMatch = html.match(/<script>([\s\S]*)<\/script>/);
assert.ok(scriptMatch, 'inline script not found');

new Function(scriptMatch[1]);

const windowStub = { addEventListener() {}, scrollTo() {} };
const storageStub = { getItem() { return null; }, setItem() {}, removeItem() {} };
new Function('window', 'localStorage', 'document', 'location', 'navigator', scriptMatch[1])(
  windowStub,
  storageStub,
  {},
  { search: '', hash: '', href: '' },
  {}
);

const languageSource = html.match(/function detectLanguage\(nav\)\{[\s\S]*?\}\s*var L=detectLanguage\(navigator\);/);
assert.ok(languageSource, 'browser language detection not found');
const initialLanguage = (navigator) => new Function('navigator', `${languageSource[0]}; return L;`)(navigator);
assert.equal(initialLanguage({ languages: ['zh-CN'] }), 'zh');
assert.equal(initialLanguage({ languages: ['zh-TW'] }), 'zh');
assert.equal(initialLanguage({ language: 'zh-Hans' }), 'zh');
assert.equal(initialLanguage({ languages: ['en-US'] }), 'en');
assert.equal(initialLanguage({ languages: ['fr-FR'] }), 'en');
assert.equal(initialLanguage({}), 'en');
assert.match(html, /document\.documentElement\.lang=L==='zh'\?'zh-CN':'en';/);

const txStart = html.indexOf('var TX=') + 7;
const txEnd = html.indexOf('\nfunction t(', txStart);
assert.ok(txStart >= 7 && txEnd > txStart, 'TX dictionary not found');
const tx = new Function(`return ${html.slice(txStart, txEnd).replace(/;\s*$/, '')}`)();
assert.deepEqual(Object.keys(tx.zh).sort(), Object.keys(tx.en).sort(), 'zh/en translation keys differ');

const staticHtml = html.slice(0, scriptMatch.index);
const ids = [...staticHtml.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
assert.deepEqual([...new Set(duplicates)], [], 'duplicate static element ids found');

assert.match(html, /<title>PID 参数整定 v1\.1\.6<\/title>/);
assert.match(html, /<h1 id="T_title">PID 参数整定 v1\.1\.6<\/h1>/);
assert.match(html, /<footer id="T_foot">PID 参数整定 v1\.1\.6（更新于 2026-08-15）/);
assert.doesNotMatch(html, /id="T_chlog_title"|id="chlogBox"/);

console.log('release smoke tests passed');
