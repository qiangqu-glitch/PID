// v1.5.0 regression suite (CODE_REVIEW_V1.4.0.md, phases A–C).
// (1) Measurement noise → OP: opNoiseChatter() against an independent sampled-loop simulation written
//     here (discrete PID with backward-Euler filtered derivative, PV filter, exact FOPDT step, uniform
//     noise once per scan): typical peak-to-peak within 0.7–1.5× of the simulated 99 % range.
// (2) simulate(): backward-Euler derivative filter (a unit difference gives Kc·Td/(Tf+h)), exact
//     zero-order-hold plant and exact dead time (open-loop step within 0.1 % of the analytic response).
// (3) Averaging level: avgLevelResponse() against an independent closed-loop simulation (1 %).
// (4) Step-identification CI with the PV offset as a free parameter: Kp covered ≥ 27/30 with only
//     10 pre-step samples.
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
const simNames = ['makeStictionValve', 'outputTravelMetrics', 'resampleSeries', 'simulate', 'processFreqResp', 'controllerFreqResp',
  'loopFreqModel', 'applyFilterLag', 'noiseExecStep', 'noiseOpGain', 'opNoiseChatter', 'avgLevelResponse', 'fmt', 'fmtCiPct'];
const lib = new Function(`function readSimConfig(){return {};}
${simNames.map(extractFunction).join('\n')}
return {simulate, opNoiseChatter, avgLevelResponse, fmt, fmtCiPct};`)();
const idNames = ['levinsonDurbin', 'median', 'arrMin', 'arrMax', 'detectSustainedStep', 'detectInverseResponse', 'aiccScore', 'linReg',
  'idSimulate', 'idPredict', 'idTwoPoint', 'idSolveLin', 'idNssCols', 'idLinLS', 'idFitModel', 'nmMinimize', 'fitCI95', 'identifyCore'];
const idLib = new Function(`${idNames.map(extractFunction).join('\n')}; return {identifyCore};`)();
function lcg(s) { return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff - 0.5; }; }
function gauss(r) { let s = 0; for (let i = 0; i < 12; i++) s += r(); return s; }
let n = 0;

// ---- (1) noise → OP. Heat-exchanger outlet temperature: Kp 0.6, T 120 s, τ 20 s, scan Ts.
function sampledLoop(o) {
  const h = o.Ts, rnd = lcg(o.seed || 99), a = Math.exp(-h / o.T), dly = Math.round(o.tau / h), phi = o.tf > 0 ? Math.exp(-h / o.tf) : 0;
  const Tf = o.Td > 0 ? o.Td / o.N : 0, hist = new Float64Array(dly + 1), ops = [];
  let x = 0, yf = 0, integ = 0, dF = 0, prev = 0, nz = 0;
  for (let k = 0; k < o.steps; k++) {
    const y = hist[k % (dly + 1)] + nz;                // plant output τ ago + noise sampled this scan
    yf = o.tf > 0 ? phi * yf + (1 - phi) * y : y;       // PV filter executed with the controller
    const e = -yf;
    integ += o.Kc * h / o.Ti * e;
    let d = 0;
    if (o.Td > 0) { dF = (Tf * dF + (-yf - prev)) / (Tf + h); prev = -yf; d = o.Kc * o.Td * dF; }
    const u = o.Kc * e + integ + d;
    if (k > o.steps / 5) ops.push(u);
    x = o.Kp * u + (x - o.Kp * u) * a;                  // exact zero-order-hold FOPDT step
    hist[k % (dly + 1)] = x;
    nz = o.B / 100 * rnd();                             // uniform, peak-to-peak B %
  }
  const s = ops.slice().sort((p, q) => p - q);
  return (s[Math.floor(0.995 * s.length)] - s[Math.floor(0.005 * s.length)]) * 100;
}
{
  const Kp = 0.6, T = 120, tauP = 20;
  const cases = [
    { name: 'PI', Kc: 2.439, Ti: 120, Td: 0, tf: 0, Ts: 1 },
    { name: 'PID N=10', Kc: 3.026, Ti: 130.25, Td: 9.44, tf: 0, Ts: 1 },
    { name: 'PID N=10, τf 2 s', Kc: 2.778, Ti: 130.75, Td: 10.29, tf: 2, Ts: 1 },
    { name: 'PID N=10, Ts 0.2 s', Kc: 3.081, Ti: 130.1, Td: 9.27, tf: 0, Ts: 0.2 },
    { name: 'PID N=10, τf 5 s', Kc: 2.479, Ti: 132.5, Td: 11.53, tf: 5, Ts: 1 },
  ];
  for (const c of cases) {
    const r = { obj: 'fopdt', Kp, T, tau: tauP + c.Ts / 2 + c.tf, tauProc: tauP, scanTs: c.Ts, pvTf: c.tf, dN: 10, pvNoisePct: 1 };
    const est = lib.opNoiseChatter(c.Kc, c.Ti, c.Td, r).pp;
    const sim = sampledLoop({ Kp, T, tau: tauP, Ts: c.Ts, Kc: c.Kc, Ti: c.Ti, Td: c.Td, N: 10, tf: c.tf, B: 1, steps: Math.round(40000 / c.Ts * c.Ts) });
    const ratio = est / sim;
    if (process.env.V150_VERBOSE) console.log(`${c.name}: estimate ${est.toFixed(2)} %, simulation ${sim.toFixed(2)} %, ratio ${ratio.toFixed(2)}`);
    assert.ok(ratio >= 0.7 && ratio <= 1.5, `${c.name}: estimate ${est.toFixed(2)} % vs independent simulation ${sim.toFixed(2)} % (ratio ${ratio.toFixed(2)})`);
    if (c.Td > 0 && c.tf === 0) assert.ok(est > 2 * Math.abs(c.Kc), `${c.name}: the derivative's noise gain is counted (P-only estimate ${c.Kc.toFixed(2)} %)`);
  }
  n++;
}

// ---- (2a) derivative filter: first execution after an SP step with derivative on error
{
  const R = { obj: 'fopdt', Kp: 1, T: 60, tau: 10, tau_raw: 10, T_raw: 60, T2_raw: 0, tauProc: 10, scanTs: 1, pvTf: 0, lam: 20, dN: 10, dMode: 'err', pvNoisePct: 0,
    simCfg: { stepPct: 10, opBias: 50, opLo: 0, opHi: 100, beta: 1 } };
  const Td = 2, s = lib.simulate(1, 0, Td, R, 'sp');
  const Tf = Td / 10, h = 1;
  assert.ok(Math.abs((s.op[0] - 50) - 10 * (1 + Td / (Tf + h))) < 1e-9, `backward Euler: OP jump = Kc·ΔSP·(1 + Td/(Tf+h)) (${s.op[0] - 50})`);
  n++;
}
// ---- (2b) plant discretisation and dead time: open loop (Kc ≈ 0), load step of 5 % at dStepT
{
  function open(obj, T, T2, tau) {
    const R = { obj, Kp: 1, T: obj === 'sopdt' ? T + T2 / 2 : T, tau, tau_raw: tau, T_raw: T, T2_raw: T2 || 0, lam: 2 * tau, dN: 10, dMode: 'pv', pvNoisePct: 0,
      simCfg: { stepPct: 10, opBias: 50, opLo: 0, opHi: 100, beta: 1 } };
    const s = lib.simulate(1e-9, 0, 0, R, 'load');
    let worst = 0;
    for (let i = 0; i < s.pv.length; i++) {
      const x = i * s.dt - s.dStepT - tau;
      let y = 0;
      if (x > 0) y = obj === 'fopdt' ? 0.05 * (1 - Math.exp(-x / T)) : obj === 'ipdt' ? 0.05 * x / T : 0.05 * (1 - (T * Math.exp(-x / T) - T2 * Math.exp(-x / T2)) / (T - T2));
      worst = Math.max(worst, Math.abs(s.pv[i] / 100 - y) / 0.05);
    }
    return worst;
  }
  for (const [obj, T, T2, tau] of [['fopdt', 60, 0, 10], ['fopdt', 60, 0, 7.3], ['sopdt', 40, 15, 8]]) {
    const w = open(obj, T, T2, tau);
    assert.ok(w < 1e-3, `${obj} T=${T} T2=${T2} τ=${tau}: open-loop step within 0.1 % of the analytic response (${(w * 100).toFixed(4)} %)`);
  }
  // integrator: Kp is a rate; with Kp = 1/60 the ramp reaches 5 % per 60 s
  {
    const R = { obj: 'ipdt', Kp: 1 / 60, T: 60, tau: 10, tau_raw: 10, T_raw: 60, T2_raw: 0, lam: 20, dN: 10, dMode: 'pv', pvNoisePct: 0,
      simCfg: { stepPct: 10, opBias: 50, opLo: 0, opHi: 100, beta: 1 } };
    const s = lib.simulate(1e-9, 0, 0, R, 'load');
    let worst = 0;
    for (let i = 0; i < s.pv.length; i++) { const x = Math.max(0, i * s.dt - s.dStepT - 10); worst = Math.max(worst, Math.abs(s.pv[i] / 100 - 0.05 * x / 60)); }
    assert.ok(worst < 5e-5, `IPDT: exact ramp and dead time (${worst})`);
  }
  n++;
}

// ---- (3) averaging level: analytic response vs an independent closed-loop simulation
{
  const Ki = -0.005, dpv = 20, dop = 50;
  const Kc = Math.sign(Ki) * dop / dpv, Ti = 4 * dpv / (Math.abs(Ki) * dop);
  function simulateTank(d) {
    const dt = 0.01; let L = 0, I = 0, lPeak = 0, uPeak = 0, rate0 = null, uPrev = 0;
    for (let k = 0; k < 200000; k++) {
      const e = -L;                            // SP = 0 (deviation variables)
      I += Kc / Ti * e * dt;
      const u = Kc * e + I;                    // outlet-valve change, % OP
      if (k === 1) rate0 = (u - uPrev) / dt;
      uPrev = u;
      L += dt * (Ki * u + Math.abs(Ki) * d);   // inflow d (OP-equivalent) raises the level
      lPeak = Math.max(lPeak, L); uPeak = Math.max(uPeak, u);
    }
    return { lPeak, uPeak, rate0 };
  }
  const ind = simulateTank(dop), an = lib.avgLevelResponse(Kc, Ki, Ti, dop, 0);
  const rel = (a, b) => Math.abs(a - b) / Math.abs(b);
  assert.ok(rel(an.lPeak, ind.lPeak) < 0.01, `level peak ${an.lPeak} vs ${ind.lPeak}`);
  assert.ok(rel(an.uPeak, ind.uPeak) < 0.01, `outflow peak ${an.uPeak} vs ${ind.uPeak}`);
  assert.ok(rel(an.rate, ind.rate0) < 0.01, `largest outflow rate ${an.rate} vs ${ind.rate0}`);
  assert.ok(Math.abs(an.lPeak / dpv - 2 / Math.E) < 1e-12 && Math.abs(an.uPeak / dop - 1 - Math.exp(-2)) < 1e-12, 'peak 0.736·ΔPV_max, overshoot 13.5 %');
  assert.ok(Math.abs(an.damp - 1) < 1e-12, 'critical damping Kc·|Ki|·Ti = 4');
  const twice = simulateTank(2 * dop);
  assert.ok(twice.lPeak / dpv > 1.46 && twice.lPeak / dpv < 1.48, `twice the design disturbance: level peak ${(twice.lPeak / dpv).toFixed(3)}·ΔPV_max`);
  n++;
}

// ---- (4) step identification CI: bias estimated jointly (short pre-step record)
{
  let cov = 0, runs = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const rnd = lcg(seed * 7919 + 13), rows = [];
    for (let t = 0; t <= 310; t++) { const x = t - 15; rows.push([t, 40 + (x > 0 ? 8 * (1 - Math.exp(-x / 40)) : 0) + gauss(rnd) * 0.15, t < 10 ? 50 : 60, NaN, NaN]); }
    rows.cols = { op: true, sp: false, valve: false };
    const r = idLib.identifyCore(rows, { cols: rows.cols, testMode: 'open', window: null, opRange: 100, pvRange: 100, nss: 'off' });
    assert.ok(r && r.fit && r.fit.modelKey === 'fopdt', 'FOPDT identified');
    const c = r.fit.candidates.find((m) => m.model === 'fopdt');
    runs++;
    if (Math.abs(c.K - 0.8) <= r.fit.ciPct[0] / 100 * Math.abs(c.K)) cov++;
  }
  assert.ok(cov >= 27, `Kp interval covers the truth in ${cov}/${runs} runs (was 13/30 with the offset held fixed)`);
  n++;
}

// ---- (5) number formats
{
  assert.equal(lib.fmt(0.9), '0.9000');
  assert.equal(lib.fmt(87.70574), '87.71');
  assert.equal(lib.fmt(1234.56), '1235');
  assert.equal(lib.fmtCiPct(0.32), '0.3%');
  assert.equal(lib.fmtCiPct(12.4), '12%');
  assert.equal(lib.fmtCiPct(0.034), '0.03%');
  n++;
}
console.log(`review-2026-09-27-v150: ${n} groups passed`);
