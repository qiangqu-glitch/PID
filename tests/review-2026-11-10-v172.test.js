// v1.7.2 regression suite (CODE_REVIEW_V1.7.1.md ROI items 1-5, 7-13, 15).
// Truth processes are simulated here with an independent fine-step Euler integration, never with the
// tool's own simulator; margins of the true process come from an independent frequency sweep.
const test = require('node:test');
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
function load(names, ret) { return new Function(`${names.map(extractFunction).join('\n')}; return ${ret};`)(); }

// ---- independent complex arithmetic and frequency sweep -------------------------------------------
const C = (re, im = 0) => ({ re, im });
const add = (a, b) => C(a.re + b.re, a.im + b.im), mul = (a, b) => C(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
const div = (a, b) => { const d = b.re * b.re + b.im * b.im; return C((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d); };
const cabs = (a) => Math.hypot(a.re, a.im), expj = (x) => C(Math.cos(x), Math.sin(x));
function peakS(Lf, wlo, whi, n = 30000) {
  let Ms = 0;
  for (let i = 0; i < n; i++) { const w = Math.exp(Math.log(wlo) + (Math.log(whi) - Math.log(wlo)) * i / (n - 1)); Ms = Math.max(Ms, 1 / cabs(add(C(1), Lf(w)))); }
  return Ms;
}
const piCtrl = (c, w) => { const s = C(0, w); return mul(C(c.Kc), add(C(1), div(C(1), mul(C(c.Ti), s)))); };

// ---- items 1-2: inverse response ------------------------------------------------------------------
const idNames = ['median', 'arrMin', 'arrMax', 'detectSustainedStep', 'detectInverseResponse', 'aiccScore', 'linReg',
  'idSimulate', 'idPredict', 'idTwoPoint', 'idSolveLin', 'idNssCols', 'idLinLS', 'idFitModel', 'nmMinimize', 'fitCI95', 'fitCI95Core', 'identifyCore'];
const idLib = load(idNames, '{identifyCore}');
function lcg(seed) { let s = seed >>> 0; return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff - 0.5; }; }
function simTruth(kind, n, stepAt, amp, noise, seed, drift = 0) {
  const rnd = lcg(seed), rows = [], sub = 50, h = 1 / sub, x = [0, 0], buf = [];
  for (let k = 0; k < n; k++) {
    const t = k, u = t >= stepAt ? amp : 0; let y = 0;
    for (let j = 0; j < sub; j++) {
      buf.push(u); const ud = buf.length > kind.delay / h ? buf.shift() : 0;
      if (kind.type === 'inv') { x[0] += h * (kind.K * ud - x[0]) / kind.T1; const d2 = (x[0] - x[1]) / kind.T2; x[1] += h * d2; y = x[1] - kind.T0 * d2; }
      else if (kind.type === 'fo') { x[0] += h * (kind.K * ud - x[0]) / kind.T1; y = x[0]; }
      else { x[0] += h * kind.Ki * ud; x[1] += h * (kind.Ks * ud - x[1]) / kind.Ts; y = x[0] - x[1]; }
    }
    rows.push([t, 50 + y + drift * t + noise * rnd(), 50 + u, NaN, NaN]);
  }
  rows.cols = { op: true, sp: false, valve: false };
  return rows;
}
const fitOf = (rows, extra = {}) => idLib.identifyCore(rows, Object.assign({ cols: rows.cols, testMode: 'open', window: null, opRange: 100, pvRange: 100 }, extra)).fit;
const invKind = { type: 'inv', K: 1, T0: 20, T1: 60, T2: 15, delay: 5 };
const drumKind = { type: 'drum', Ki: 0.004, Ks: 0.4, Ts: 15, delay: 3 };
const trueInv = (w) => { const s = C(0, w); return mul(div(add(C(1), mul(C(-20), s)), mul(add(C(1), mul(C(60), s)), add(C(1), mul(C(15), s)))), expj(-5 * w)); };
const trueDrum = (w) => { const s = C(0, w); return mul(add(div(C(0.004), s), mul(C(-1), div(C(0.4), add(C(1), mul(C(15), s))))), expj(-3 * w)); };

test('inverse response is not absorbed by the NSS baseline and gets a usable equivalent model', () => {
  for (const [name, kind, n, tl] of [['inverse', invKind, 700, trueInv], ['drum', drumKind, 500, trueDrum]]) {
    for (const seed of [11, 23, 37]) {
      const f = fitOf(simTruth(kind, n, 60, 5, 0.05, seed));
      assert.ok(f.inverseResponse, `${name}/${seed}: inverse response must be reported`);
      assert.ok(f.invEq, `${name}/${seed}: an equivalent model must be built`);
      assert.equal(f.nss, null, `${name}/${seed}: no NSS baseline may replace the inverse segment`);
      assert.ok(f.useAllowed, `${name}/${seed}: the equivalent may be applied (with the warning)`);
      assert.ok(f.notes.some((x) => x[0] === 'fit_note_inverse_eq'));
      assert.ok(f.score < 100, 'the equivalent is flagged by a lower score');
      // PI at lambda = 3 tau of the equivalent must be robust on the TRUE process
      let c, Ms;
      if (f.modelKey === 'ipdt') {
        assert.ok(Math.abs(f.ipdtKi / kind.Ki - 1) < 0.05, `${name}: Ki ${f.ipdtKi}`);
        const tb = f.ipdtTau, lam = 3 * tb; c = { Kc: (2 * lam + tb) / (f.ipdtKi * (lam + tb) ** 2), Ti: 2 * lam + tb };
      } else {
        assert.ok(Math.abs(f.Kp / kind.K - 1) < 0.05, `${name}: Kp ${f.Kp}`);
        const lam = 3 * f.tau; c = { Kc: f.T / (f.Kp * (lam + f.tau)), Ti: f.T };
      }
      Ms = peakS((w) => mul(piCtrl(c, w), tl(w)), 1e-6, 10);
      assert.ok(Ms < 1.9, `${name}/${seed}: true Ms ${Ms.toFixed(2)} must stay below 1.9`);
    }
  }
});

test('a real pre-step drift is still modelled as drift, and a monotone lag is not called inverse', () => {
  for (const drift of [-0.004, 0.004]) {
    const f = fitOf(simTruth({ type: 'fo', K: 1, T1: 40, delay: 5 }, 700, 150, 5, 0.05, 11, drift));
    assert.ok(f.nss, `drift ${drift}: NSS must be kept`);
    assert.ok(!f.invEq && !f.inverseResponse, `drift ${drift}: no inverse flag`);
    assert.ok(Math.abs(f.Kp - 1) < 0.05, `Kp ${f.Kp}`);
  }
  const g = fitOf(simTruth({ type: 'fo', K: 1, T1: 40, delay: 5 }, 700, 150, 5, 0.05, 5));
  assert.ok(!g.invEq && !g.inverseResponse && g.useAllowed);
});

// ---- item 5: exact sampled-data margins -----------------------------------------------------------
const mg = new Function(`var ROBUSTNESS_CACHE_FOR=null,MS_CACHED=null,GM_CACHED=null,PM_CACHED=null;
  ${['processFreqResp', 'controllerFreqResp', 'loopFreqModel', 'sampledPlantModel', 'sampledPlantResp', 'sampledControllerResp', 'loopResp', 'loopNyquist', 'applyFilterLag', 'computeMs_GM_PM'].map(extractFunction).join('\n')}
  return {sampledPlantResp, computeMs_GM_PM, loopResp, loopNyquist};`)();
function plantS(m, s) {
  let g = m.obj === 'ipdt' ? div(C(m.K), s) : div(C(m.K), add(mul(C(m.T1), s), C(1)));
  if (m.obj === 'sopdt') g = div(g, add(mul(C(m.T2), s), C(1)));
  if (m.tf > 0) g = div(g, add(mul(C(m.tf), s), C(1)));
  return mul(g, C(Math.exp(-s.re * m.tau) * Math.cos(-s.im * m.tau), Math.exp(-s.re * m.tau) * Math.sin(-s.im * m.tau)));
}
// zero-order-hold pulse response by explicit alias summation (independent of the partial-fraction form)
function aliasGd(m, h, w, K = 3000) {
  let g = C(0);
  for (let k = -K; k <= K; k++) {
    const wk = w + 2 * Math.PI * k / h; if (Math.abs(wk) < 1e-14) continue;
    const s = C(0, wk), h0 = div(add(C(1), mul(C(-1), expj(-wk * h))), s);
    g = add(g, mul(plantS(m, s), h0));
  }
  return mul(g, C(1 / h));
}
function modelR(m, h, extra = {}) {
  const T = m.obj === 'ipdt' ? 0 : m.T1;
  return Object.assign({ obj: m.obj, Kp: m.K, T, T_raw: m.obj === 'sopdt' ? m.T1 : T, T2_raw: m.T2 || 0, tau: m.tau + h / 2, tau_raw: m.tau + h / 2, tauProc: m.tau, scanTs: h, pvTf: m.tf || 0, dN: 10, dMode: 'pv', lam: 1, sTc: 1 }, extra);
}
test('pulse transfer function of the held, delayed plant equals the alias-sum definition', () => {
  const cases = [
    { obj: 'fopdt', K: 1.3, T1: 40, tau: 12.5, tf: 0 }, { obj: 'fopdt', K: 0.6, T1: 120, tau: 20, tf: 3 },
    { obj: 'sopdt', K: 1, T1: 50, T2: 10, tau: 7, tf: 0 }, { obj: 'sopdt', K: -0.8, T1: 30, T2: 29.9, tau: 9, tf: 2 },
    { obj: 'ipdt', K: 0.01, tau: 8.4, tf: 0 }, { obj: 'ipdt', K: -0.02, tau: 3, tf: 1.5 },
  ];
  for (const m of cases) for (const h of [1, 2.5, 5]) {
    const r = modelR(m, h);
    for (const w of [0.002, 0.02, 0.1, 0.35 * Math.PI / h, 0.95 * Math.PI / h]) {
      const a = mg.sampledPlantResp(r, w), b = aliasGd(m, h, w);
      const err = Math.hypot(a[0] - b.re, a[1] - b.im) / Math.max(Math.hypot(b.re, b.im), 1e-9);
      assert.ok(err < 2e-3, `${m.obj} h=${h} w=${w.toFixed(4)}: relative error ${err.toExponential(2)}`);
    }
  }
});

test('Ms and gain margin of a PID at Ts = dead time match the exact sampled loop (brute-force stability limit)', () => {
  const K = 1, T = 10, tau = 10, h = 10, tb = tau + h / 2;
  const c = { Kc: (2 * T + tb) / (K * (2 * tb + tb)), Ti: T + tb / 2, Td: T * tb / (2 * T + tb), N: 10 };
  const r = modelR({ obj: 'fopdt', K, T1: T, tau, tf: 0 }, h, { lam: tb, sTc: tb });
  const tool = mg.computeMs_GM_PM(c.Kc, c.Ti, c.Td, r);
  // independent: Ms from the alias-summed pulse response, GM from time-domain instability of the discrete loop
  const Ms = peakS((w) => { const G = aliasGd({ obj: 'fopdt', K, T1: T, tau, tf: 0 }, h, w, 1500), x = expj(-w * h), Tf = c.Td / c.N;
    const Cd = add(C(1), add(div(C(h / c.Ti), add(C(1), mul(C(-1), x))), div(mul(C(c.Td), add(C(1), mul(C(-1), x))), add(C(Tf + h), mul(C(-Tf), x)))));
    return mul(mul(C(c.Kc), Cd), G); }, 1e-3, Math.PI / h, 500);
  assert.ok(Math.abs(tool.Ms / Ms - 1) < 0.01, `Ms ${tool.Ms.toFixed(3)} vs exact ${Ms.toFixed(3)}`);
  assert.ok(tool.Ms > 4, 'this combination is nearly unstable on the sampled loop (the old continuous model said 1.8)');
  const a = Math.exp(-h / T), d = Math.round(tau / h), Tf = c.Td / c.N;
  const stable = (g) => { let x = 0, integ = 0, dF = 0, prev = 0, mx = 0; const buf = new Array(d + 1).fill(0);
    for (let k = 0; k < 30000; k++) { const y = buf[0], e = 1 - y; integ += g * c.Kc * e / c.Ti * h; dF = (Tf * dF + (-y - prev)) / (Tf + h); prev = -y;
      const u = g * c.Kc * e + integ + g * c.Kc * c.Td * dF; x = K * u + (x - K * u) * a; buf.push(x); buf.shift(); if (!isFinite(x) || Math.abs(x) > 1e6) return false; if (k > 25000) mx = Math.max(mx, Math.abs(y - 1)); }
    return mx < 1e-3; };
  let lo = 1, hi = 8; for (let i = 0; i < 40; i++) { const m = Math.sqrt(lo * hi); if (stable(m)) lo = m; else hi = m; }
  assert.ok(Math.abs(tool.GM / lo - 1) < 0.01, `GM ${tool.GM.toFixed(3)} vs brute-force stability limit ${lo.toFixed(3)}`);
});

test('a PI loop keeps the familiar margins when Ts is small (no regression of the common case)', () => {
  const m = { obj: 'fopdt', K: 0.6, T1: 120, tau: 20, tf: 0 }, h = 1, tb = m.tau + h / 2, lam = 2 * tb;
  const r = modelR(m, h, { lam, sTc: tb });
  const tool = mg.computeMs_GM_PM(m.T1 / (m.K * (lam + tb)), m.T1, 0, r);
  assert.ok(Math.abs(tool.Ms - 1.35) < 0.03, `Lambda 2tau Ms ${tool.Ms.toFixed(3)} (documented 1.35)`);
});
