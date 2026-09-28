// Identification round-trip regression suite (S1-3 of CODE_REVIEW_V1.1.9_FIRST_PRINCIPLES.md).
// Truth -> synthetic record -> identifyCore() -> compare. The synthetic data are generated here with
// analytic step responses (open loop) or an independent fine-step Euler PI loop (closed loop) —
// never with the tool's own simulator — so a bias in the engine cannot cancel itself out.
// Tolerances: Kp ±5 %, T ±10 %, τ within max(10 %, one sample) unless stated otherwise.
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
  throw new Error(`unterminated function ${name}`);
}
const names = ['median', 'arrMin', 'arrMax', 'detectSustainedStep', 'detectInverseResponse', 'aiccScore', 'linReg',
  'idSimulate', 'idPredict', 'idTwoPoint', 'idSolveLin', 'idNssCols', 'idLinLS', 'idFitModel', 'nmMinimize', 'fitCI95', 'fitCI95Core', 'identifyCore'];
const lib = new Function(`${names.map(extractFunction).join('\n')}; return {identifyCore, detectSustainedStep};`)();

function lcg(seed) { let s = seed >>> 0; return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff - 0.5; }; }
// rows [t, pv, op, sp, valve]; units: % of span (range 100)
function openLoop({ model, K, T1 = 1, T2 = 0, tau, dOP = 10, stepT = 30, n = 300, dt = 1, noise = 0, pv0 = 40, op0 = 50, opFn = null, seed = 11 }) {
  const rnd = lcg(seed), rows = [];
  for (let i = 0; i <= n; i++) {
    const t = i * dt, x = t - stepT - tau;
    let y = 0;
    if (x > 0) {
      if (model === 'ipdt') y = K * dOP * x;
      else if (model === 'sopdt') y = K * dOP * (1 - (T1 * Math.exp(-x / T1) - T2 * Math.exp(-x / T2)) / (T1 - T2));
      else y = K * dOP * (1 - Math.exp(-x / T1));
    }
    const op = opFn ? opFn(t) : (t >= stepT ? op0 + dOP : op0);
    rows.push([t, pv0 + y + noise * 2 * rnd(), op, NaN, NaN]);
  }
  rows.cols = { op: true, sp: false, valve: false };
  return rows;
}
function closedLoop({ K, T, tau, Kc, Ti, spStep = 5, stepAt = 30, horizon = 400, samp = 1, noise = 0, seed = 7 }) {
  const dt = 0.01, dly = Math.round(tau / dt), buf = [], rows = [], rnd = lcg(seed);
  let x = 0, integ = 0;
  for (let i = 0; i <= Math.round(horizon / dt); i++) {
    const t = i * dt, sp = t >= stepAt ? 50 + spStep : 50;
    const pvm = (buf.length > dly ? buf[buf.length - 1 - dly] : 0) + 50;
    const e = sp - pvm; integ += Kc * e / Ti * dt;
    let op = Math.max(0, Math.min(100, 45 + Kc * e + integ));
    x += dt * (-x + K * (op - 45)) / T; buf.push(x);
    if (i % Math.round(samp / dt) === 0) rows.push([t, pvm + noise * 2 * rnd(), op, sp, NaN]);
  }
  rows.cols = { op: true, sp: true, valve: false };
  return rows;
}
function fit(rows, testMode = 'open', extra = {}) {
  const r = lib.identifyCore(rows, Object.assign({ cols: rows.cols, testMode, window: null, opRange: 100, pvRange: 100 }, extra));
  assert.ok(r && r.fit, `identifyCore failed: ${JSON.stringify(r && (r.err || r))}`);
  return r.fit;
}
function near(label, got, want, rel, abs = 0) {
  const tol = Math.max(Math.abs(want) * rel, abs);
  assert.ok(Math.abs(got - want) <= tol, `${label}: got ${got}, want ${want} ± ${tol}`);
}
let n = 0;
function fopdtCase(label, spec, tolT = 0.10) {
  const f = fit(openLoop(Object.assign({ model: 'fopdt' }, spec)));
  assert.equal(f.modelKey, 'fopdt', `${label}: expected FOPDT, got ${f.modelKey}`);
  near(`${label} Kp`, f.Kp, spec.K, 0.05);
  near(`${label} T`, f.T, spec.T1, tolT);
  near(`${label} tau`, f.tau, spec.tau, 0.10, spec.dt || 1);
  assert.equal(f.useAllowed, true, `${label}: a clean identification must be usable`);
  n++;
}
// 1-5: FOPDT, open loop — short τ vs sampling, slow loop, dead-time dominant, heavy noise, coarse sampling
fopdtCase('flow τ=1s@1s', { K: 0.8, T1: 15, tau: 1, stepT: 20, n: 180, noise: 0.03 });
fopdtCase('temperature', { K: 0.6, T1: 120, tau: 20, stepT: 60, n: 900, noise: 0.08 });
fopdtCase('dead-time dominant', { K: 0.5, T1: 45, tau: 55, stepT: 30, n: 360, noise: 0.03 });
fopdtCase('heavy noise 0.8% pp', { K: 0.8, T1: 15, tau: 1, stepT: 20, n: 180, noise: 0.4 }, 0.15);
fopdtCase('coarse 5 s sampling', { K: 1.3, T1: 100, tau: 12, stepT: 50, n: 120, dt: 5, noise: 0.05 });
// 6: SOPDT with a significant second lag
{
  const f = fit(openLoop({ model: 'sopdt', K: 1.0, T1: 60, T2: 20, tau: 8, stepT: 30, n: 600, noise: 0.02 }));
  assert.equal(f.modelKey, 'sopdt', `SOPDT: expected SOPDT, got ${f.modelKey}`);
  near('SOPDT Kp', f.sopdtKp, 1.0, 0.05);
  near('SOPDT T1', f.sopdtT1, 60, 0.15);
  near('SOPDT T2', f.sopdtT2, 20, 0.25);
  near('SOPDT tau', f.sopdtTau, 8, 0.25, 2);
  n++;
}
// 7-8: IPDT (negative Ki = outlet-valve level; positive Ki with 2 s sampling)
{
  const f = fit(openLoop({ model: 'ipdt', K: -0.018, tau: 8, dOP: -8, stepT: 30, n: 200, noise: 0.04, pv0: 45, op0: 55 }));
  assert.equal(f.modelKey, 'ipdt', `IPDT(-): expected IPDT, got ${f.modelKey} (the old rawTau<0 rule never fired on a ramp)`);
  near('IPDT(-) Ki', f.ipdtKi, -0.018, 0.05);
  near('IPDT(-) tau', f.ipdtTau, 8, 0.10, 1);
  assert.equal(f.useAllowed, true);
  n++;
}
{
  const f = fit(openLoop({ model: 'ipdt', K: 0.004, tau: 15, stepT: 40, n: 150, dt: 2, noise: 0.03 }));
  assert.equal(f.modelKey, 'ipdt', `IPDT(+): expected IPDT, got ${f.modelKey}`);
  near('IPDT(+) Ki', f.ipdtKi, 0.004, 0.05);
  near('IPDT(+) tau', f.ipdtTau, 15, 0.10, 2);
  n++;
}
// 9-10: closed loop (PI in auto, SP bump) — measured-OP-driven identification
function closedCase(label, spec) {
  const f = fit(closedLoop(spec), 'closed');
  assert.equal(f.testMode, 'closed');
  assert.equal(f.modelKey, 'fopdt', `${label}: expected FOPDT, got ${f.modelKey}`);
  near(`${label} Kp`, f.Kp, spec.K, 0.05);
  near(`${label} T`, f.T, spec.T, 0.10);
  near(`${label} tau`, f.tau, spec.tau, 0.10, spec.samp || 1);
  assert.ok(f.ciPct && f.ciPct.every(Number.isFinite), `${label}: closed-loop CI must be computable (it was always null before v1.2.0)`);
  n++;
}
closedCase('closed loop 1 s', { K: 1.2, T: 40, tau: 6, Kc: 0.8, Ti: 40, noise: 0.05 });
closedCase('closed loop 2 s', { K: 2.0, T: 90, tau: 15, Kc: 0.5, Ti: 90, horizon: 700, samp: 2, noise: 0.05 });
// 11: open loop with a non-ideal OP (a second move back part-way) — modelled with the measured OP
{
  const rows = openLoop({ model: 'fopdt', K: 0.9, T1: 50, tau: 5, stepT: 30, n: 400, opFn: (t) => (t < 30 ? 50 : (t < 150 ? 60 : 55)) });
  // re-generate PV exactly for the two-move input (superposition of two steps)
  for (const r of rows) {
    const t = r[0]; let y = 0;
    const x1 = t - 30 - 5, x2 = t - 150 - 5;
    if (x1 > 0) y += 0.9 * 10 * (1 - Math.exp(-x1 / 50));
    if (x2 > 0) y += 0.9 * -5 * (1 - Math.exp(-x2 / 50));
    r[1] = 40 + y;
  }
  const f = fit(rows);
  assert.ok(f.notes.some((nt) => nt[0] === 'fit_note_nonstep_input'), 'a non-step OP must be flagged');
  near('two-move Kp', f.Kp, 0.9, 0.05);
  near('two-move T', f.T, 50, 0.10);
  near('two-move tau', f.tau, 5, 0.10, 1);
  n++;
}
// 12: a short FOPDT record (~1.5 T observed, still curving) must NOT be called integrating
{
  const f = fit(openLoop({ model: 'fopdt', K: 1.0, T1: 100, tau: 10, stepT: 20, n: 170, noise: 0.03 }));
  assert.notEqual(f.modelKey, 'ipdt', 'a curving FOPDT record observed for ~1.5T must not be classified IPDT');
  n++;
}
// 13: forcing SOPDT onto a pure ramp gives unidentifiable parameters -> one-click use blocked
{
  const f = fit(openLoop({ model: 'ipdt', K: -0.018, tau: 8, dOP: -8, stepT: 30, n: 200, noise: 0.04, pv0: 45, op0: 55 }), 'open', { forceModel: 'sopdt' });
  assert.equal(f.modelKey, 'sopdt');
  assert.ok(f.ciTooWide === true && f.useAllowed === false, 'SOPDT forced on a ramp must be blocked by the ±100% CI gate');
  n++;
}
// 14: step location is exact (no w/2 early bias) across window sizes
{
  for (const w of [3, 5, 11, 27]) {
    const sig = []; for (let i = 0; i < 400; i++) sig.push(i < 200 ? 40 : 50);
    const ev = lib.detectSustainedStep(sig, w);
    assert.equal(ev.index, 200, `step index with window ${w}: got ${ev.index}, want 200`);
  }
  n++;
}
console.log(`# identification round-trip suite passed (${n} cases)`);
