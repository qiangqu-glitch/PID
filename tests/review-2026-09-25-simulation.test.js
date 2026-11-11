// Phase 3 regression suite (S3-1..S3-5 of CODE_REVIEW_V1.1.9_FIRST_PRINCIPLES.md): stiction model,
// sampled PID + real PV filter, loop model shared by Ms/GM/PM, SP+load combo test, Monte Carlo
// scenario points. Functions are extracted from index.html; expected values are derived here.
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
const names = ['makeStictionValve', 'outputTravelMetrics', 'resampleSeries', 'simulate', 'computeTimeMetrics', 'mcRand',
  'scenarioPlant', 'buildMonteCarlo', 'processFreqResp', 'controllerFreqResp', 'loopFreqModel','sampledPlantModel','sampledPlantResp','sampledControllerResp','loopResp','loopNyquist', 'applyFilterLag', 'computeMs_GM_PM'];
const lib = new Function(`var MC_SPAN=0.2,MC_SAMPLES=20,TEST_MODE='sp',ROBUSTNESS_CACHE_FOR=null,MS_CACHED=null,GM_CACHED=null,PM_CACHED=null;
function readSimConfig(){return {};}
${names.map(extractFunction).join('\n')}
return {makeStictionValve, simulate, computeTimeMetrics, buildMonteCarlo, loopFreqModel, computeMs_GM_PM};`)();
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b} (tol ${tol})`);
let n = 0;

// 1) Stiction: S=0 is transparent; J=0 is pure backlash of width S; a slip after reversal jumps by J
{
  const v0 = lib.makeStictionValve(0, 0);
  for (const u of [0.1, 0.3, 0.2]) assert.equal(v0(u), u);
  const S = 0.04, J = 0.0, bl = lib.makeStictionValve(S, J);
  bl(0.5); let x;
  for (let u = 0.5; u <= 0.6 + 1e-12; u += 0.001) x = bl(u);
  near(x, 0.6 - S / 2, 1e-9, 'backlash: valve lags the rising input by S/2');
  const held = x;
  for (let u = 0.599; u >= 0.6 - S + 0.0005; u -= 0.001) assert.equal(bl(u), held, 'backlash: no movement within S after reversal');
  x = bl(0.6 - S - 0.002);
  near(x, 0.6 - S - 0.002 + S / 2, 1e-9, 'backlash: resumes lagging by S/2 once the input has travelled S');
  const S2 = 0.04, J2 = 0.02, st = lib.makeStictionValve(S2, J2);
  st(0.5); for (let u = 0.5; u <= 0.6 + 1e-12; u += 0.001) x = st(u);
  const before = x;
  let after = before, u = 0.6;
  while (after === before) { u -= 0.001; after = st(u); }
  near(Math.abs(after - before), J2 + 0.001 - ((0.6 - u) - S2) * 0 , 0.0021, 'stiction: slip jump ≈ J');
  n++;
}
// 2) Sampled PID: with the scan fast relative to the dead time, the discrete run matches the
//    continuous model with Ts/2 folded into the dead time (the design-time approximation)
{
  const base = { obj: 'fopdt', Kp: 1, T: 60, tau: 10.5, tau_raw: 10.5, T_raw: 60, T2_raw: 0, lam: 30, dN: 10, dMode: 'pv', pvNoisePct: 0,
    simCfg: { stepPct: 10, opBias: 50, opLo: 0, opHi: 100, beta: 1 } };
  const Kc = 60 / (1 * (30 + 10.5)), Ti = 60;
  const disc = lib.computeTimeMetrics(lib.simulate(Kc, Ti, 0, Object.assign({}, base, { tauProc: 10, scanTs: 1, pvTf: 0 }), 'sp'));
  const cont = lib.computeTimeMetrics(lib.simulate(Kc, Ti, 0, Object.assign({}, base, { tauProc: NaN }), 'sp'));
  near(disc.IAE, cont.IAE, 0.03 * cont.IAE, 'discrete vs budget IAE');
  const simDisc = lib.simulate(Kc, Ti, 0, Object.assign({}, base, { tauProc: 10, scanTs: 1, pvTf: 0 }), 'sp');
  // OP must be piecewise constant between scans (zero-order hold)
  const nSub = Math.round(1 / simDisc.dt);
  assert.ok(nSub >= 2, 'grid resolves the scan');
  for (let i = 1; i < 200; i++) if (i % nSub !== 0) assert.equal(simDisc.op[i], simDisc.op[i - 1], 'OP held between scans');
  n++;
}
// 3) PV filter: noise reaching the valve is attenuated; Ms includes the filter lag
{
  const r = { obj: 'fopdt', Kp: 0.8, T: 15, tau: 1.5, tau_raw: 1.5, T_raw: 15, T2_raw: 0, lam: 15, dN: 10, dMode: 'pv', pvNoisePct: 1,
    tauProc: 1, scanTs: 1, pvTf: 0, simCfg: { stepPct: 10, opBias: 50, opLo: 0, opHi: 100, beta: 1 } };
  const Kc = 15 / (0.8 * 16.5), Ti = 15;
  const a = lib.simulate(Kc, Ti, 0, r, 'noise').opTravel;
  const rf = Object.assign({}, r, { pvTf: 2, tau: 3.5, tau_raw: 3.5 });
  const b = lib.simulate(Kc, Ti, 0, rf, 'noise').opTravel;
  // v1.5.0: the noise is sampled once per scan (the DCS reads the PV once per execution), so a 2 s
  // filter at a 1 s scan is an AR(1) with φ = e^(−0.5): step-to-step spread × (1−φ)/√(1+φ) ≈ 0.31
  // in expectation (the old test's > 3× relied on noise re-drawn every fine grid step)
  assert.ok(b < a / 2, `a 2 s PV filter must cut noise-driven OP travel by >2x (got ${a} -> ${b})`);
  const fm = lib.loopFreqModel(rf);
  near(fm.tau, 1.5, 1e-12, 'frequency model delay = tau_proc + Ts/2');
  near(fm.tf, 2, 1e-12, 'frequency model keeps the filter as a lag');
  const legacy = lib.loopFreqModel(Object.assign({}, rf, { tauProc: NaN }));
  near(legacy.tau, 3.5, 1e-12, 'unknown process dead time falls back to the budgeted tau');
  const msLag = lib.computeMs_GM_PM(Kc, Ti, 0, rf).Ms, msDelay = lib.computeMs_GM_PM(Kc, Ti, 0, Object.assign({}, rf, { tauProc: NaN })).Ms;
  assert.ok(msLag > 1 && msLag <= msDelay + 1e-9, `a first-order lag costs no more phase than the equal pure delay (Ms ${msLag} vs ${msDelay})`);
  n++;
}
// 4) SP+load combo test and Monte Carlo scenario points
{
  const r = { obj: 'fopdt', Kp: 1, T: 60, tau: 10.5, tau_raw: 10.5, T_raw: 60, T2_raw: 0, lam: 30, dN: 10, dMode: 'pv', pvNoisePct: 0,
    tauProc: 10, scanTs: 1, pvTf: 0, simCfg: { stepPct: 10, opBias: 50, opLo: 0, opHi: 100, beta: 1 } };
  const Kc = 60 / 40.5, Ti = 60;
  const sim = lib.simulate(Kc, Ti, 0, r, 'combo');
  const tm = lib.computeTimeMetrics(sim);
  assert.equal(tm.mode, 'combo');
  assert.ok(tm.settling > 0 && tm.settling < sim.dStepT, 'servo settles before the load step');
  assert.ok(tm.peakDev > 0.5 && tm.recovery > 0, 'load response is scored after the step');
  const mc = lib.buildMonteCarlo(Kc, Ti, 0, r, sim, 12345);
  assert.equal(mc.pts.length, mc.n, 'one scenario point per Monte Carlo case');
  assert.ok(mc.pts.every((p) => p[0] >= 0.8 - 1e-9 && p[0] <= 1.2 + 1e-9 && p[1] >= 0.8 - 1e-9 && p[1] <= 1.2 + 1e-9), 'points span ±MC_SPAN');
  n++;
}
// 5) Stick-slip (J>0) sustains a limit cycle under PI once the output reverses, with an amplitude that
//    scales with J; pure deadband (J=0) on a self-regulating process does not (Choudhury et al. 2005)
{
  // tail window [H/2, H]; the deadband case creeps (stick, integrate, jump) for a while before it
  // settles, so it is judged over a later window
  function tail(S, J, H) {
    H = H || 3000;
    const r = { obj: 'fopdt', Kp: 1, T: 60, tau: 10.5, tau_raw: 10.5, T_raw: 60, T2_raw: 0, lam: 10.5, dN: 10, dMode: 'pv', pvNoisePct: 0,
      tauProc: 10, scanTs: 1, pvTf: 0, simCfg: { stepPct: 10, opBias: 50, opLo: 0, opHi: 100, beta: 1, valveS: S, valveJ: J } };
    const N = Math.round(H / 0.25), i0 = N / 2;
    const sim = lib.simulate(60 / 21, 60, 0, r, 'sp', { grid: { horizon: H, dt: 0.25, N, dStepT: 1e9 } });
    let mn = 1e9, mx = -1e9, cross = 0;
    for (let i = i0; i < sim.N; i++) { mn = Math.min(mn, sim.pv[i]); mx = Math.max(mx, sim.pv[i]); if (i > i0 && (sim.pv[i] - 10) * (sim.pv[i - 1] - 10) < 0) cross++; }
    return { pp: mx - mn, cross };
  }
  const a = tail(4, 2), b = tail(2, 1), c = tail(4, 0, 9000);
  assert.ok(a.pp > 0.5 && a.cross >= 4, `S=4/J=2 must sustain a limit cycle (pp ${a.pp}, crossings ${a.cross})`);
  assert.ok(b.pp > 0.25 && b.pp < a.pp, `limit-cycle amplitude scales with J (${b.pp} < ${a.pp})`);
  assert.ok(c.pp < 1e-3, `pure deadband on a self-regulating PI loop settles (pp ${c.pp})`);
  n++;
}
console.log(`# simulation realism suite passed (${n} groups)`);
