// Shared helpers for the browser regression suite (tests/browser/*.spec.js, run by run.js).
// Playwright is not a dependency of the project: it is taken from a local install, the global
// node_modules, or skipped with a message (CI installs it explicitly). The page is opened from the
// file system with every non-file request blocked, so the checks also prove the tool works offline.
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');

function loadPlaywright() {
  const names = ['playwright', 'playwright-core', '@playwright/test'];
  for (const n of names) { try { return require(n); } catch (_) { /* next */ } }
  const roots = [];
  try { roots.push(require('node:child_process').execSync('npm root -g', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()); } catch (_) { /* no npm */ }
  roots.push('/opt/node22/lib/node_modules', '/usr/local/lib/node_modules', '/usr/lib/node_modules');
  for (const r of roots) for (const n of names) { try { return require(path.join(r, n)); } catch (_) { /* next */ } }
  return null;
}
const pw = loadPlaywright();

// Browser executable: Playwright's own download first; then PW_CHROMIUM or a pre-installed Chromium.
function chromiumCandidates() {
  const out = [];
  if (process.env.PW_CHROMIUM) out.push(process.env.PW_CHROMIUM);
  for (const base of [process.env.PLAYWRIGHT_BROWSERS_PATH, '/opt/pw-browsers'].filter(Boolean)) {
    try { for (const d of fs.readdirSync(base)) if (/^chromium-\d+$/.test(d)) out.push(path.join(base, d, 'chrome-linux', 'chrome')); } catch (_) { /* none */ }
  }
  return out.filter((p) => { try { return fs.statSync(p).isFile(); } catch (_) { return false; } });
}
async function launch() {
  try { return await pw.chromium.launch(); } catch (e) {
    for (const exe of chromiumCandidates()) { try { return await pw.chromium.launch({ executablePath: exe }); } catch (_) { /* next */ } }
    throw e;
  }
}

const PAGE = path.resolve(__dirname, '..', '..', process.env.PID_PAGE || 'index.html');
const FILE_URL = process.env.PID_BASE_URL || 'file://' + PAGE;

async function openPage(opts = {}) {
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: opts.viewport || { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: opts.locale || 'zh-CN', acceptDownloads: true });
  const page = await ctx.newPage();
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error') logs.push('[console.error] ' + m.text()); });
  page.on('pageerror', (e) => logs.push('[pageerror] ' + e.message));
  page.on('dialog', async (d) => { logs.push('[dialog] ' + d.message()); await d.accept(); });
  await page.route('**/*', (r) => { const u = r.request().url(); if ((process.env.PID_BASE_URL && u.startsWith(new URL(FILE_URL).origin + '/')) || u.startsWith('file://') || u.startsWith('blob:') || u.startsWith('data:')) return r.continue(); logs.push('[blocked] ' + u); return r.abort(); });
  await page.goto(FILE_URL + (opts.hash || ''), { waitUntil: 'load' });
  const E = (fn, arg) => page.evaluate(fn, arg);
  return { browser, page, logs, E };
}
// No uncaught errors, console errors or native dialogs (the tool uses in-page modals only).
function noErrors(logs, label) {
  const bad = logs.filter((l) => /^\[(pageerror|console\.error|dialog)\]/.test(l));
  assert.deepEqual(bad, [], `${label}: page errors`);
}
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b} (tol ${tol})`);
// Wait until fn() is truthy inside the page (e.g. an asynchronous routine identification).
async function until(page, fn, arg, timeout = 60000) { await page.waitForFunction(fn, arg, { timeout, polling: 50 }); }
// CJK characters left on screen in English mode, minus the allowed ones (user data, the language button).
const CJK = /[一-鿿]+/g;

module.exports = { pw, openPage, noErrors, near, until, assert, CJK, PAGE };
