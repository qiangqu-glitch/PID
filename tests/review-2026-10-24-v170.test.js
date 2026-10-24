// v1.7.0: range/unit consistency checks (60x, 100x, EU vs % mistakes), valve small-step test
// (dead band from reversal losses, resolution from unresponsive same-direction steps) checked on an
// independent backlash valve model, and the new i18n keys present in both languages.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
function extractFunction(name) {
  const start = html.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `missing function ${name}`);
  let depth = 0, seen = false;
  for (let i = start; i < html.length; i++) {
    if (html[i] === '{') { depth++; seen = true; }
    else if (html[i] === '}') { depth--; if (seen && depth === 0) return html.slice(start, i + 1); }
  }
  throw new Error(`unterminated ${name}`);
}
const lib = new Function(`var t=function(k){return k};${['fmtSig', 'sanityChecks', 'valveTestAnalyze', 'parseValveRows'].map(extractFunction).join('\n')}; return {sanityChecks, valveTestAnalyze, parseValveRows};`)();
const keys = (c) => lib.sanityChecks(c).filter((x) => x.lvl !== 'nb').map((x) => x.k);
const prof = (gain, iu) => ({ gain, iu });

// ---- sanity checks ----
const base = { obj: 'fopdt', dOP: 10, OPR: 100, dPV: 6, PVR: 100, T: 120, tau: 20, Ts: 1, Kc: 1.2, Ti: 120, prof: prof('k', 'sec') };
assert.deepEqual(keys(base), [], 'a normal temperature loop raises nothing');
// dPV entered in engineering units (degC) while the range is in %: 6 degC of a 0-200 degC span typed as 60
assert.ok(keys(Object.assign({}, base, { dOP: 5, dPV: 60, Kc: 0.1 })).includes('sc_kp_hi'), 'EU vs % inflates Kp');
assert.ok(keys(Object.assign({}, base, { dPV: 150 })).includes('sc_dpv_range'), 'dPV beyond PV range');
assert.ok(keys(Object.assign({}, base, { dPV: 0.06, Kc: 120 })).includes('sc_kp_lo'), 'fraction typed as % (100x)');
assert.ok(keys(Object.assign({}, base, { dPV: 0.06, Kc: 120 })).includes('sc_kc_hi'), 'consequent huge Kc flagged');
assert.ok(keys(Object.assign({}, base, { T: 120 * 60 * 5 })).includes('sc_t_long'), 'minutes/seconds confusion on a long T');
assert.ok(keys(Object.assign({}, base, { Ts: 30 })).includes('sc_ts_slow'), 'scan slower than T/5');
assert.ok(keys(Object.assign({}, base, { Ts: 50 })).includes('sc_ts_tau'), 'scan hides the dead time');
const lvl = { obj: 'ipdt', Ki: 0.002, tau: 10, Ts: 1, Kc: 5, Ti: 70, prof: prof('k', 'sec') };
assert.deepEqual(keys(lvl), [], 'a normal level loop raises nothing');
assert.ok(keys(Object.assign({}, lvl, { Ki: 0.12 })).includes('sc_ki_hi'), '%/min value typed as %/s (60x)');
assert.ok(keys(Object.assign({}, lvl, { Ki: 2e-6 })).includes('sc_ki_lo'), 'tiny Ki flagged');
// download notes follow the block's own conventions and carry the converted numbers
const dl = (p) => lib.sanityChecks(Object.assign({}, base, { prof: p })).filter((x) => x.lvl === 'nb');
let n = dl(prof('pb', 'min'));
assert.equal(n[0].k, 'sc_dl_pb'); assert.equal(+n[0].v.b, 83.3);
assert.equal(n[1].k, 'sc_dl_min'); assert.equal(+n[1].v.b, 2);
n = dl(prof('k', 'rpm'));
assert.equal(n[1].k, 'sc_dl_rpm'); assert.equal(+n[1].v.c, 0.5);
assert.equal(n[2].k, 'sc_dl_act');

// ---- valve test on an independent backlash + stick-band valve: x moves only when |u − x| > b/2
function valveRun(steps, deadband, kp) {
  let u = 50, x = 50; const rows = [];
  for (const d of steps) {
    u += d; const x0 = x;
    if (u - x > deadband / 2) x = u - deadband / 2; else if (x - u > deadband / 2) x = u + deadband / 2;
    rows.push({ dop: d, dpv: kp * (x - x0) });
  }
  return rows;
}
const seq = [0.5, 0.5, -0.5, -0.5, 1, 1, -1, -1, 2, 2, -2, -2];
for (const [db, kp] of [[0, 0.8], [0.3, 0.8], [0.8, -1.5], [1.6, 0.6]]) {
  const r = lib.valveTestAnalyze(valveRun(seq, db, kp), kp);
  assert.ok(Math.abs(r.db - db) < 0.05 + 0.05 * db, `dead band ${db}: estimated ${r.db}`);
  assert.equal(r.lvl, db > 1 ? 'eb' : db > 0.5 ? 'wb' : 'sb', `verdict for ${db}`);
}
assert.equal(lib.valveTestAnalyze(valveRun(seq, 0, 1), 0).err, 'vt_err_kp');
assert.equal(lib.valveTestAnalyze(valveRun([1, 1, 1], 0, 1), 1).err, 'vt_err_rows');
assert.equal(lib.valveTestAnalyze(valveRun([1, 1, 1, 1, -1], 0, 1), 1).err, 'vt_err_rev');
// a valve that ignores same-direction steps below 1 % (resolution) is flagged
const resRows = [{ dop: 1, dpv: 1 }, { dop: 0.5, dpv: 0 }, { dop: 1.5, dpv: 1.5 }, { dop: -1, dpv: -1 }, { dop: -1, dpv: -1 }, { dop: 1, dpv: 1 }];
const rr = lib.valveTestAnalyze(resRows, 1);
assert.equal(rr.res, 0.5); assert.equal(rr.db, 0);
assert.equal(lib.parseValveRows('0.5 0.4\n-1,-0.9').length, 2);

// ---- i18n: every new key in both languages, English without Chinese
const zh = html.slice(html.indexOf('zh:{title:'), html.indexOf('en:{title:'));
const en = html.slice(html.indexOf('en:{title:'), html.indexOf('en:{title:') + 400000);
for (const k of ['qk_title', 'qk_need', 'sc_title', 'sc_kp_hi', 'sc_ki_hi', 'sc_dl_rpm', 'vt_title', 'vt_v_fix', 'vt_err_rev', 'rep_moc', 'rep_s_moc', 'rep_rollback_none', 'rep_doc']) {
  const re = new RegExp(`[,{\\n]${k}:'([^']*)'`);
  assert.ok(re.test(zh), `zh ${k}`); const m = en.match(re); assert.ok(m, `en ${k}`);
  assert.ok(!/[一-鿿]/.test(m[1]), `en ${k} has no Chinese`);
}
console.log('v1.7.0 tests passed');
