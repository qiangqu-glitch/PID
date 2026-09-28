// v1.6.0 regression suite (CODE_REVIEW_V1.4.0.md, phase D).
// D1 Multi-operating-point robust PID (max ki s.t. max(|S|,|T|) ≤ M at every model; derivative on the
//    PV filtered by Td/N): the constraint checked with complex arithmetic written here on a dense grid,
//    the result against AMIGO-PID (Åström & Hägglund 2004), the load response in an independent Euler
//    simulation (integrated error = 1/ki, settles), the series-form cap Td ≤ Ti/4, several models with
//    scan and PV filter, and the exact ki root against the bisection of the PI design at Td = 0.
// D2 Mixed MAN/AUTO routine identification: exact without disturbances, a tracking SP in MAN ignored,
//    95 % interval coverage on an independent closed-loop simulation (tests/lib/mixed-sim.js; the
//    full study is tests/studies/mixed-routine-coverage.js), honest (wide) intervals on MAN-only data,
//    no excitation refused, controller-mode text classified, identical results in the Web Worker.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { simMix, SCENARIOS } = require('./lib/mixed-sim.js');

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
const mmNames = ['processFreqResp', 'applyFilterLag', 'mmFreqGrid', 'mmPlantFR', 'mmPeak', 'mmMaxKi', 'mmRobustPI', 'mmFreqGridD', 'mmDerivFR',
  'mmFirstRoot', 'mmKpHiD', 'mmKiMaxD', 'mmPeakD', 'mmRobustPID', 'mmSpPeak', 'mmSpPeakD', 'mmSpWeight'];
const mm = new Function(`${mmNames.map(extractFunction).join('\n')}; return {${mmNames.join(',')}};`)();
const rtNames = ['levinsonDurbin', 'median', 'aiccScore', 'idSimulate', 'idSolveLin', 'idNssCols', 'idLinLS', 'nmMinimize', 'idFitModel', 'fitCI95', 'fitCI95Core',
  'rtResample', 'rtChol', 'rtCholSolve', 'rtArFit', 'rtStage1', 'rtXcorr', 'rtVerdict', 'rtQuietRaw', 'rtModeRuns', 'identifyRoutine', 'rtWorkerSource'];
const rt = new Function(`${rtNames.map(extractFunction).join('\n')}; return {identifyRoutine, rtWorkerSource};`)();
const modeLib = new Function(`${['rtModeCode', 'modeMatches'].map(extractFunction).join('\n')}; return {rtModeCode, modeMatches};`)();
let n = 0;

// ---- D1: independent max(|S|, |T|) for plants with pure delay θ, lags, optional integrator, and the
// PID C = kp·(1 + Td·s/(1 + Td·s/N)) + ki/s on a dense log grid
function peakIndep(p, c) {
  let worst = 0; const lo = 1e-4 / Math.max(p.T1 || 1, p.theta), hi = 2e3 / p.theta;
  for (let i = 0; i <= 40000; i++) {
    const w = lo * Math.pow(hi / lo, i / 40000);
    let gr = Math.cos(w * p.theta) * Math.abs(p.K), gi = -Math.sin(w * p.theta) * Math.abs(p.K);
    const lag = (T) => { if (!(T > 0)) return; const d = 1 + w * w * T * T, ar = 1 / d, ai = -w * T / d, r = gr * ar - gi * ai; gi = gr * ai + gi * ar; gr = r; };
    if (p.integ) { const r = gi / w; gi = -gr / w; gr = r; } else { lag(p.T1); lag(p.T2); }
    lag(p.tf);
    const tw = c.Td * w, den = 1 + (tw / c.N) ** 2, dr = c.Td > 0 ? tw * tw / c.N / den : 0, di = c.Td > 0 ? tw / den : 0;
    const cr = c.kp * (1 + dr), ci = c.kp * di - c.ki / w, lr = cr * gr - ci * gi, li = cr * gi + ci * gr, d2 = (1 + lr) ** 2 + li * li;
    worst = Math.max(worst, Math.max(1, lr * lr + li * li) / d2);
  }
  return Math.sqrt(worst);
}
const amigoPID = (K, T, th) => ({ kc: (0.2 + 0.45 * T / th) / K, ti: th * (0.4 * th + 0.8 * T) / (th + 0.1 * T), td: 0.5 * th * T / (0.3 * th + T) });
const loop0 = { scanTs: 0, pvTf: 0 };
{
  // single FOPDT over τ/T: the constraint is met and active, ki same order as AMIGO-PID, PID ≥ PI
  for (const r of [0.25, 1, 5, 20]) {
    const th = 10, T = r * th, m = { obj: 'fopdt', K: 1, T1: T, T2: 0, tau: th };
    const p = mm.mmRobustPID([m], loop0, 1.4, 10, false), pi = mm.mmRobustPI([m], loop0, 1.4), a = amigoPID(1, T, th);
    assert.ok(p.ok && p.td > 0, `PID found at T/θ = ${r}`);
    const pk = peakIndep({ K: 1, T1: T, theta: th }, { kp: p.kp, ki: p.ki, Td: p.td, N: 10 });
    assert.ok(pk <= 1.4 * 1.002 && pk >= 1.4 * 0.99, `T/θ = ${r}: independent max(|S|,|T|) ${pk.toFixed(4)} ≤ 1.4 and active`);
    const ratio = p.ki / (a.kc / a.ti);
    assert.ok(ratio > 0.9 && ratio < 1.6, `T/θ = ${r}: ki ${p.ki.toFixed(4)} vs AMIGO-PID ${(a.kc / a.ti).toFixed(4)} (×${ratio.toFixed(2)})`);
    assert.ok(p.ki >= pi.ki * 1.2, `T/θ = ${r}: the derivative buys integral gain (PID ${p.ki.toFixed(4)} vs PI ${pi.ki.toFixed(4)})`);
  }
  n++;
}
{
  // independent time-domain check: unit load step at the plant input, derivative on the PV through its
  // filter; stable, integrated error = 1/ki (the integral term must cancel the load)
  const th = 10, T = 50, p = mm.mmRobustPID([{ obj: 'fopdt', K: 1, T1: T, T2: 0, tau: th }], loop0, 1.4, 10, false);
  const dt = 0.005, nd = Math.round(th / dt), buf = new Array(nd).fill(0), Tf = p.td / 10;
  let x = 0, I = 0, dF = 0, ie = 0, tail = 0; const steps = Math.round(40 * (T + th) / dt);
  for (let k = 0; k < steps; k++) {
    const y = x, e = -y;
    dF += dt * (-y - dF) / Tf;                          // filtered −y
    const dTerm = p.kp * p.td * (-y - dF) / Tf;          // Td·s/(1 + Tf·s) acting on −y
    I += p.ki * e * dt; const u = p.kp * e + I + dTerm + 1;
    buf.push(u); x += dt * (-x + buf.shift()) / T; ie += e * dt;
    if (k > steps * 0.9) tail = Math.max(tail, Math.abs(x));
  }
  assert.ok(Math.abs(-ie * p.ki - 1) < 0.02, `integrated error ${(-ie).toFixed(3)} = 1/ki ${(1 / p.ki).toFixed(3)}`);
  assert.ok(tail < 1e-3, `load response settles (tail ${tail.toExponential(1)})`);
  n++;
}
{
  // series-form block: Td ≤ Ti/4 (real zeros) where the free optimum has complex zeros
  const m = { obj: 'fopdt', K: 1, T1: 10, T2: 0, tau: 10 };
  const free = mm.mmRobustPID([m], loop0, 1.4, 10, false), cap = mm.mmRobustPID([m], loop0, 1.4, 10, true);
  assert.ok(free.td / free.ti > 0.3, `free optimum has Td/Ti ${(free.td / free.ti).toFixed(3)} > 0.25`);
  assert.ok(cap.td / cap.ti <= 0.25 + 1e-9 && cap.ki <= free.ki, `capped Td/Ti ${(cap.td / cap.ti).toFixed(4)}, ki ${cap.ki.toFixed(4)} ≤ ${free.ki.toFixed(4)}`);
  assert.ok(peakIndep({ K: 1, T1: 10, theta: 10 }, { kp: cap.kp, ki: cap.ki, Td: cap.td, N: 10 }) <= 1.4 * 1.002, 'capped design meets the constraint');
  n++;
}
{
  // several operating points (three FOPDT and one SOPDT) with a 1 s scan (+Ts/2) and a 2 s PV filter:
  // every point within M, the worst one on it
  const lp = { scanTs: 1, pvTf: 2 }, pts = [{ obj: 'fopdt', K: 0.6, T1: 120, T2: 0, tau: 20 }, { obj: 'fopdt', K: 0.9, T1: 140, T2: 0, tau: 22 },
    { obj: 'fopdt', K: 1.2, T1: 180, T2: 0, tau: 25 }, { obj: 'sopdt', K: 1.0, T1: 100, T2: 30, tau: 15 }];
  const p = mm.mmRobustPID(pts, lp, 1.4, 10, false);
  const pk = pts.map((m) => peakIndep({ K: m.K, T1: m.T1, T2: m.T2, theta: m.tau + lp.scanTs / 2, tf: lp.pvTf }, { kp: p.kp, ki: p.ki, Td: p.td, N: 10 }));
  assert.ok(Math.max(...pk) <= 1.4 * 1.003 && Math.max(...pk) >= 1.4 * 0.99, `per-point peaks ${pk.map((v) => v.toFixed(3))}`);
  n++;
}
{
  // at Td = 0 the exact root of the quadratic constraints equals the bisection of the PI design
  const m = { obj: 'fopdt', K: 0.8, T1: 60, T2: 0, tau: 12 }, w = mm.mmFreqGrid([m], loop0), frs = [mm.mmPlantFR(m, loop0, w)], D = mm.mmDerivFR(w, 0, 10);
  for (const kp of [0.5, 1, 2]) { const a = mm.mmKiMaxD(frs, w, D, kp, 1.4), b = mm.mmMaxKi(frs, w, kp, 1.4, kp / 1e6); assert.ok(Math.abs(a - b) <= 1e-6 * b, `kp ${kp}: ${a} vs ${b}`); }
  n++;
}

// ---- D2: mixed MAN/AUTO routine identification
const idr = (rows, o) => rt.identifyRoutine(rows, Object.assign({ cols: rows.cols, window: null, opRange: 100, pvRange: 100 }, o || {}));
const S1 = SCENARIOS.S1;
{
  // no disturbance: the multi-experiment fit is exact (MAN steps + SP moves, switch terms free)
  const rows = simMix(Object.assign({}, S1.o, { dStd: 0, ramp: 0, noise: 0.02, seed: 5 }));
  const f = idr(rows).fit, c = f.candidates.find((q) => q.model === f.modelKey);
  assert.equal(f.modelKey, 'fopdt'); assert.ok(f.routine.mixed, 'mixed record recognised');
  assert.ok(Math.abs(c.K / 0.8 - 1) < 0.01 && Math.abs(c.T1 / 40 - 1) < 0.02 && Math.abs(c.tau - 5) < 0.3, `exact without load: ${c.K.toFixed(4)} / ${c.T1.toFixed(2)} / ${c.tau.toFixed(2)}`);
  assert.equal(f.routine.mixed.nMan, 2); assert.equal(f.routine.nMoves, 3);
  assert.ok(f.notes.some((q) => q[0] === 'rt_note_mixed'));
  n++;
}
{
  // SP tracking the PV in MAN: not counted as excitation (same moves, same estimate within a few %)
  const a = idr(simMix(Object.assign({}, S1.o, { seed: 1014 }))).fit, b = idr(simMix(Object.assign({}, SCENARIOS.S5.o, { seed: 1014 }))).fit;
  assert.equal(b.routine.nMoves, a.routine.nMoves, 'a tracking SP adds no SP moves');
  assert.ok(Math.abs(b.Kp / a.Kp - 1) < 0.05, `tracking SP ignored: Kp ${b.Kp.toFixed(4)} vs ${a.Kp.toFixed(4)}`);
  n++;
}
{
  // coverage on the independent closed-loop simulation (six seeds of AUTO→MAN→AUTO with a strong slow
  // load; the full 6-scenario × 16-seed study is tests/studies/mixed-routine-coverage.js)
  const cov = { K: 0, T: 0, tau: 0 };
  for (let s = 1; s <= 6; s++) {
    const f = idr(simMix(Object.assign({}, S1.o, { seed: 1000 + s * 7 }))).fit, c = f.candidates.find((q) => q.model === 'fopdt');
    assert.equal(f.modelKey, 'fopdt', `seed ${s}: model`);
    [[c.K, 0.8, 'K'], [c.T1, 40, 'T'], [c.tau, 5, 'tau']].forEach(([e, tv, k], i) => { if (Math.abs(e - tv) / tv * 100 <= f.ciPct[i]) cov[k]++; });
  }
  assert.ok(cov.K >= 5 && cov.T >= 5 && cov.tau >= 5, `95 % intervals cover the truth: ${JSON.stringify(cov)} of 6`);
  // integrating loop with MAN pulses
  const fi = idr(simMix(Object.assign({}, SCENARIOS.S3.o, { seed: 1007 }))).fit, ci = fi.candidates.find((q) => q.model === 'ipdt');
  assert.equal(fi.modelKey, 'ipdt'); assert.ok(Math.abs(ci.K / 0.01 - 1) * 100 <= fi.ciPct[0], `Ki ${ci.K.toFixed(5)} ±${fi.ciPct[0].toFixed(0)} %`);
  n++;
}
{
  // MAN-only records under a strong uncompensated load: honest intervals that cover the truth, mostly
  // too wide for one-click use (> ±60 %) — the load wander is measured model-free over quiet MAN
  // stretches, so a slow fitted T cannot hide it
  let covered = 0, blocked = 0;
  for (let s = 1; s <= 4; s++) {
    const f = idr(simMix(Object.assign({}, SCENARIOS.S6.o, { seed: 1000 + s * 7 }))).fit, c = f.candidates.find((q) => q.model === 'fopdt');
    assert.ok(f.routine.mixed && !f.routine.mixed.autoUse, 'MAN only');
    if (Math.abs(c.K / 0.8 - 1) * 100 <= f.ciPct[0]) covered++;
    if (!f.useAllowed) blocked++;
  }
  assert.ok(covered === 4 && blocked >= 3, `MAN-only: K covered ${covered}/4, blocked ${blocked}/4`);
  n++;
}
{
  // no excitation: MAN without OP moves and AUTO without SP moves → refused, with the mixed hint
  const r = idr(simMix({ modes: [[0, 'auto'], [1000, 'man'], [2000, 'auto']], N: 3000, seed: 3 }));
  assert.equal(r.err, 'rt_err_noexc'); assert.equal(r.detail.mixed, true);
  n++;
}
{
  // controller-mode text (DeltaV / Experion / CENTUM / Chinese) and the row filter built on it
  const cases = { AUTO: 1, Auto: 1, AUT: 1, CAS: 1, RCAS: 1, BCAS: 1, '自动': 1, '串级': 1, MAN: 0, Manual: 0, '手动': 0, M: 0,
    IMAN: -1, LO: -1, 'O/S': -1, OOS: -1, TRK: -1, ROUT: -1, '': -1, x: -1 };
  for (const [k, v] of Object.entries(cases)) assert.equal(modeLib.rtModeCode(k), v, `mode "${k}"`);
  assert.ok(modeLib.modeMatches('MAN', 'manual') && !modeLib.modeMatches('IMAN', 'manual') && modeLib.modeMatches('CAS', 'auto') && modeLib.modeMatches('xyz', 'all'));
  n++;
}
{
  // Web Worker source (empty global scope): the mixed path gives identical results
  const vm = require('node:vm'), ctx = { out: null }; ctx.postMessage = (m) => { ctx.out = m; };
  vm.createContext(ctx); vm.runInContext(rt.rtWorkerSource(), ctx);
  const rows = simMix(Object.assign({}, S1.o, { seed: 1021 })), o = { cols: rows.cols, window: null, opRange: 100, pvRange: 100 };
  ctx.onmessage({ data: { id: 3, data: rows, cols: rows.cols, o } });
  assert.ok(!ctx.out.err, `worker error: ${ctx.out.err}`);
  const w = ctx.out.res.fit, d = rt.identifyRoutine(rows, o).fit;
  ['Kp', 'T', 'tau', 'score', 'modelKey', 'useAllowed'].forEach((k) => assert.equal(w[k], d[k], `worker ${k}`));
  assert.deepEqual(Array.from(w.ciPct), Array.from(d.ciPct));
  n++;
}
console.log(`# v1.6.0 suite passed (${n} groups)`);
