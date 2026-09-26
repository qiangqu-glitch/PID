// The committed offline build must be exactly what tools/build-offline.js produces from the current
// index.html (run `npm run build:offline` after every change), and must make no network requests.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { buildOffline, sha256, OFFLINE_CSP } = require('../tools/build-offline.js');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const expected = buildOffline(html);
const distFile = path.join(root, 'dist', 'index-offline.html');
assert.ok(fs.existsSync(distFile), 'dist/index-offline.html missing: run npm run build:offline');
const dist = fs.readFileSync(distFile, 'utf8');
assert.equal(dist, expected, 'dist/index-offline.html is stale: run npm run build:offline');
const sumLine = fs.readFileSync(path.join(root, 'dist', 'index-offline.html.sha256'), 'utf8');
assert.equal(sumLine.trim(), `${sha256(dist)}  index-offline.html`, 'checksum file does not match the offline build');
assert.ok(dist.includes(`content="${OFFLINE_CSP}"`), 'offline build must carry the strict CSP');
assert.match(OFFLINE_CSP, /connect-src 'none'/);
assert.doesNotMatch(dist, /ANALYTICS:BEGIN|plausible|cloudflareinsights/i, 'analytics must be stripped');
assert.doesNotMatch(dist, /<script[^>]+src=/i, 'no external scripts in the offline build');
// the public page keeps the analytics loader, gated to the production host only
assert.match(html, /\/\(\^\|\\\.\)chemcalc\\\.cn\$\/i\.test\(location\.hostname\)/, 'analytics must stay limited to chemcalc.cn');
console.log('offline build is in sync');
