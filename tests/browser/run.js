#!/usr/bin/env node
// Browser regression suite: node tests/browser/run.js [--offline] [name-filter]
// Each tests/browser/*.spec.js exports async (helpers) => { ... } and throws on failure.
// Without Playwright the suite is skipped (exit 0) unless CI is set, where that is an error.
// --offline (or PID_PAGE=dist/index-offline.html) runs the same checks against the offline build.
const fs = require('node:fs');
const path = require('node:path');
const args = process.argv.slice(2);
if (args.includes('--offline')) process.env.PID_PAGE = 'dist/index-offline.html';
const h = require('./helper');

(async () => {
  if (!h.pw) {
    const msg = 'Playwright not found: browser suite skipped (npm i --no-save playwright && npx playwright install chromium)';
    if (process.env.CI) { console.error(msg); process.exit(1); }
    console.log('# ' + msg); return;
  }
  const filter = args.filter((a) => !a.startsWith('--'))[0] || '';
  const specs = fs.readdirSync(__dirname).filter((f) => /\.spec\.js$/.test(f) && f.includes(filter)).sort();
  let failed = 0; const t0 = Date.now();
  console.log(`# page: ${path.relative(process.cwd(), h.PAGE)}`);
  for (const f of specs) {
    const t1 = Date.now();
    try { await require(path.join(__dirname, f))(h); console.log(`ok - ${f} (${((Date.now() - t1) / 1000).toFixed(1)} s)`); }
    catch (e) { failed++; console.log(`not ok - ${f}\n  ${String(e && e.stack || e).split('\n').slice(0, 6).join('\n  ')}`); }
  }
  console.log(`# ${specs.length - failed}/${specs.length} browser specs passed in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  process.exit(failed ? 1 : 0);
})();
