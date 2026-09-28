// v1.4.0 regression suite.
// (A) Set-point weight b for the multi-point robust PI: the largest b with max|G_yr| ≤ 1.01 over all
//     operating points, checked against an independent complex-arithmetic evaluation and an
//     independent Euler simulation (overshoot/rise time, and the P-on-error + SP lead-lag
//     equivalence quoted in the configuration advice).
// (B) Long routine records: SP-event segmentation at the fine step, the settled SP→OP gain from the
//     whole record, per-segment levels, and the result mapped back to the record's time axis —
//     against an independent closed-loop simulator (not the tool's own).
// (C) The Web Worker that runs routine identification is self-contained (only the listed function
//     sources, no page globals) and returns exactly what the synchronous call returns.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
function extractFunction(name) {
  let start = html.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `missing function ${name}`);
  if (html.slice(start - 6, start) === 'async ') start -= 6;
  let depth = 0, seen = false;
  for (let i = start; i < html.length; i++) {
    if (html[i] === '{') { depth++; seen = true; }
    else if (html[i] === '}') { depth--; if (seen && depth === 0) return html.slice(start, i + 1); }
  }
  throw new Error(`unterminated function ${name}`);
}
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b} (tol ${tol})`);
let n = 0;

// ---- (A) set-point weight
const mm = new Function(`${['processFreqResp', 'applyFilterLag', 'mmFreqGrid', 'mmPlantFR', 'mmPeak', 'mmMaxKi', 'mmRobustPI', 'mmSpPeak', 'mmSpWeight']
  .map(extractFunction).join('\n')}; return {mmRobustPI, mmSpWeight, mmSpPeak, mmFreqGrid};`)();
const loop = { scanTs: 0, pvTf: 0 };
// independent |G_yr(jω)| for FOPDT / IPDT / SOPDT with C = kp + ki/s and weight b
function gyr(m, kp, ki, b, w) {
  const cx = (re, im) => ({ re, im });
  const mul = (a, c) => cx(a.re * c.re - a.im * c.im, a.re * c.im + a.im * c.re);
  const div = (a, c) => { const d = c.re * c.re + c.im * c.im; return cx((a.re * c.re + a.im * c.im) / d, (a.im * c.re - a.re * c.im) / d); };
  let P = mul(cx(m.K * Math.cos(-w * m.tau), m.K * Math.sin(-w * m.tau)), cx(1, 0));
  if (m.obj === 'ipdt') P = div(P, cx(0, w));
  else { P = div(P, cx(1, w * m.T1)); if (m.obj === 'sopdt') P = div(P, cx(1, w * m.T2)); }
  const C = cx(kp, -ki / w), L = mul(P, C), T = div(L, cx(1 + L.re, L.im));
  const F = div(cx(ki, b * kp * w), cx(ki, kp * w));
  const G = mul(T, F);
  return Math.hypot(G.re, G.im);
}
function peakIndep(models, kp, ki, b) {
  let worst = 0;
  const w = mm.mmFreqGrid(models, loop);
  for (const m of models) for (const wi of w) worst = Math.max(worst, gyr(m, Math.abs(kp), ki, b, wi));
  return worst;
}
// Euler simulation of the weighted PI (or P-on-error PI with an SP lead-lag) on a unit SP step
function stepSim(m, kc, ti, b, leadLag) {
  const tMax = m.tau + (m.T1 || 0) + (m.T2 || 0), H = 12 * (ti + tMax), dt = Math.min(m.tau, m.T1 || m.tau, m.T2 || m.tau) / 200;
  const N = Math.ceil(H / dt), dl = Math.round(m.tau / dt), buf = new Float64Array(dl + 1);
  let x1 = 0, x2 = 0, I = 0, bi = 0, ymax = -1e9, t90 = NaN, rf = 0; const ys = [];
  for (let i = 0; i < N; i++) {
    const y = buf[(bi + 1) % (dl + 1)]; ys.push(y);
    if (y > ymax) ymax = y; if (!Number.isFinite(t90) && y >= 0.9) t90 = i * dt;
    let r = 1, bb = b;
    if (leadLag) { rf += dt * (1 - rf) / ti; r = b + (1 - b) * rf; bb = 1; } // (1 + b·Ti·s)/(1 + Ti·s) on a unit step
    I += kc / ti * (r - y) * dt;
    const u = kc * (bb * r - y) + I;
    if (m.obj === 'ipdt') x1 += dt * m.K * u;
    else if (m.obj === 'sopdt') { x2 += dt * (-x2 + m.K * u) / m.T1; x1 += dt * (-x1 + x2) / m.T2; }
    else x1 += dt * (-x1 + m.K * u) / m.T1;
    buf[bi] = x1; bi = (bi + 1) % (dl + 1);
  }
  return { os: Math.max(0, ymax - 1) * 100, t90, ys };
}
{
  const lag = [{ obj: 'fopdt', K: 1, T1: 40, T2: 0, tau: 10 }];
  const r = mm.mmRobustPI(lag, loop, 1.4), bw = mm.mmSpWeight(lag, loop, r.kp, r.ki);
  assert.ok(bw.b > 0.3 && bw.b < 0.8, `lag-dominant FOPDT: intermediate b (${bw.b})`);
  assert.ok(bw.msp <= 1.01 + 1e-9, 'Msp at b within the limit');
  near(bw.msp, peakIndep(lag, r.kp, r.ki, bw.b), 1e-6, 'Msp agrees with an independent evaluation');
  assert.ok(peakIndep(lag, r.kp, r.ki, bw.b + 0.02) > 1.01, 'b is the largest admissible weight (to 0.01)');
  near(bw.msp1, peakIndep(lag, r.kp, r.ki, 1), 1e-6, 'Msp at b = 1 (= Mt)');
  let prev = 0;
  for (let b = 0; b <= 1.0001; b += 0.1) { const p = peakIndep(lag, r.kp, r.ki, b); assert.ok(p >= prev - 1e-12, 'Msp non-decreasing in b'); prev = p; }
  const s0 = stepSim(lag[0], r.kc, r.ti, 0), sb = stepSim(lag[0], r.kc, r.ti, bw.b), s1 = stepSim(lag[0], r.kc, r.ti, 1);
  assert.ok(sb.os <= s0.os + 3, `overshoot at b close to b = 0 (${sb.os.toFixed(1)} vs ${s0.os.toFixed(1)} %)`);
  assert.ok(sb.t90 < 0.85 * s0.t90, `faster rise than b = 0 (${sb.t90.toFixed(0)} vs ${s0.t90.toFixed(0)} s)`);
  assert.ok(s1.os > 1.8 * sb.os, `b = 1 overshoots clearly more (${s1.os.toFixed(1)} vs ${sb.os.toFixed(1)} %)`);
  // configuration advice: P on error + SP lead-lag (lead b·Ti, lag Ti) = SP weight b
  const ll = stepSim(lag[0], r.kc, r.ti, bw.b, true);
  const dev = Math.max(...ll.ys.map((v, i) => Math.abs(v - sb.ys[i])));
  assert.ok(dev < 2e-3, `lead-lag equivalent to the weight (max |Δy| ${dev.toExponential(2)})`);
  n++;
}
{
  const ip = [{ obj: 'ipdt', K: 0.01, T1: 0, T2: 0, tau: 10 }];
  const r = mm.mmRobustPI(ip, loop, 1.4), bw = mm.mmSpWeight(ip, loop, r.kp, r.ki);
  assert.ok(bw.b > 0.2 && bw.b < 0.6, `integrating process: b ${bw.b}`);
  const sb = stepSim(ip[0], r.kc, r.ti, bw.b), s1 = stepSim(ip[0], r.kc, r.ti, 1);
  assert.ok(sb.os < 8 && s1.os > 20, `IPDT overshoot ${sb.os.toFixed(1)} % with b, ${s1.os.toFixed(1)} % with b = 1`);
  const dd = [{ obj: 'fopdt', K: 1, T1: 10, T2: 0, tau: 10 }];
  const r2 = mm.mmRobustPI(dd, loop, 1.4);
  assert.equal(mm.mmSpWeight(dd, loop, r2.kp, r2.ki).b, 1, 'balanced/delay-dominant: b = 1');
  // three operating points with a looser M: even b = 0 amplifies → b = 0 and the peak is reported
  const set = [{ obj: 'fopdt', K: 0.6, T1: 120, T2: 0, tau: 20 }, { obj: 'fopdt', K: 0.8, T1: 100, T2: 0, tau: 15 }, { obj: 'fopdt', K: 1.2, T1: 80, T2: 0, tau: 25 }];
  const r3 = mm.mmRobustPI(set, loop, 1.6), b3 = mm.mmSpWeight(set, loop, r3.kp, r3.ki);
  assert.equal(b3.b, 0); assert.ok(b3.msp0 > 1.01);
  near(b3.msp0, peakIndep(set, r3.kp, r3.ki, 0), 1e-6, 'reported b = 0 peak');
  // a negative-gain set gives the same weight as its mirror image
  const neg = set.map((m) => ({ ...m, K: -m.K })), rn = mm.mmRobustPI(neg, loop, 1.6);
  assert.equal(mm.mmSpWeight(neg, loop, rn.kp, rn.ki).b, b3.b);
  n++;
}

// ---- (B) long routine records
const rt = new Function(`${['levinsonDurbin', 'median', 'arrMin', 'arrMax', 'detectSustainedStep', 'detectInverseResponse', 'aiccScore', 'linReg',
  'idSimulate', 'idPredict', 'idTwoPoint', 'idSolveLin', 'idNssCols', 'idLinLS', 'idFitModel', 'nmMinimize', 'fitCI95', 'fitCI95Core', 'identifyCore',
  'rtResample', 'rtChol', 'rtCholSolve', 'rtArFit', 'rtStage1', 'rtXcorr', 'rtVerdict', 'rtQuietRaw', 'rtModeRuns', 'identifyRoutine'].map(extractFunction).join('\n')}
  return {identifyRoutine, rtStage1};`)();
function lcg(s) { return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff - 0.5; }; }
function gauss(r) { let s = 0; for (let i = 0; i < 12; i++) s += r(); return s; }
// plant with exact ZOH, velocity PI (P on error), 1 s scan, AR(1) load at the process input
function closedLoop(o) {
  const rnd = lcg(o.seed), buf = new Array(o.tau).fill(0), rows = [];
  const a = Math.exp(-1 / (o.T || 40)), phi = 0.995, inn = o.dStd * Math.sqrt(1 - phi * phi);
  let x = 0, u = 50, sp = 50, ePrev = NaN, d = 0;
  for (let k = 0; k <= o.len; k++) {
    for (const [tm, dv] of o.moves) if (k === tm) sp += dv;
    d = phi * d + inn * gauss(rnd);
    const pv = 50 + x + 0.05 * gauss(rnd), e = sp - pv; if (!Number.isFinite(ePrev)) ePrev = e;
    u += o.Kc * (e - ePrev) + o.Kc / o.Ti * e; ePrev = e; u = Math.max(0, Math.min(100, u));
    rows.push([k, pv, u, sp, NaN]);
    buf.push(u - 50 + d); const ud = buf.shift();
    if (o.Ki) x += o.Ki * ud; else x = a * x + (1 - a) * o.K * ud;
  }
  rows.cols = { op: true, sp: true, valve: false };
  return rows;
}
const idr = (rows, extra) => rt.identifyRoutine(rows, { cols: rows.cols, window: null, opRange: 100, pvRange: 100, ...extra });
{
  // 24 h of 1 s data, four SP moves hours apart: one uniform grid would need a 29 s step for ~3000 points
  const rows = closedLoop({ K: 0.8, T: 120, tau: 20, Kc: 2.0, Ti: 120, dStd: 1.0, len: 86400, seed: 101, moves: [[20000, 5], [41000, -3], [60000, 4], [77000, -6]] });
  const f = idr(rows).fit, c = f.candidates.find((q) => q.model === f.modelKey);
  assert.ok(f.routine.seg && f.routine.seg.n === 4, 'four SP-event segments');
  assert.ok(f.routine.h <= 6 && f.routine.seg.cover < 0.3, `fine step ${f.routine.h} s over ${(f.routine.seg.cover * 100).toFixed(0)} % of the record`);
  assert.equal(f.modelKey, 'fopdt');
  [[c.K, 0.8, 0.03], [c.T1, 120, 0.08], [c.tau, 20, 0.08]].forEach(([e, tr, tol], i) => {
    assert.ok(Math.abs(e - tr) <= tol * tr, `${f.ciNames[i]} ${e} vs ${tr}`);
    assert.ok(Math.abs(e - tr) / tr * 100 <= f.ciPct[i], `95 % CI covers the truth for ${f.ciNames[i]}`);
  });
  assert.ok(f.useAllowed, 'usable');
  // the same record on one uniform grid: the dead time cannot be resolved (CI floor = half a 29 s step)
  const u = idr(rows, { segment: false }).fit;
  assert.ok(!u.routine.seg && u.routine.h >= 25 && u.ciPct[2] > 60 && !u.useAllowed, 'uniform grid: τ unresolved, not usable');
  // results on the record's own time axis and levels: increasing times with gaps at the joins, the model
  // tracks the measured PV inside every segment (segment shifts removed), SP moves at their real times
  const d = f.data;
  for (let i = 1; i < d.length; i++) assert.ok(d[i][0] > d[i - 1][0], 'record times increase');
  const joins = []; for (let i = 1; i < d.length; i++) if (f.segBreak[i]) joins.push(i);
  assert.equal(joins.length, 3); joins.forEach((j) => assert.ok(d[j][0] - d[j - 1][0] > 3600, 'a gap of hours at each join'));
  const bounds = [0, ...joins, d.length];
  for (let sgi = 0; sgi < 4; sgi++) {
    let m = 0, cnt = 0; for (let i = bounds[sgi]; i < bounds[sgi + 1]; i++) { m += d[i][1] - f.fitPv[i]; cnt++; }
    assert.ok(Math.abs(m / cnt) < 0.3, `segment ${sgi}: model level matches the measured PV (${(m / cnt).toFixed(3)})`);
  }
  near(f.stepT, 20000, f.routine.h, 'first SP move at its record time');
  [20000, 41000, 60000, 77000].forEach((tm) => assert.ok(f.routine.perMove.some((m) => Math.abs(m.t - tm) <= f.routine.h), `per-move analysis at ${tm} s`));
  assert.ok(f.routine.nQuiet > 100, 'load wander measured over the quiet stretches of the raw record');
  n++;
}
{
  // integrating level loop, three moves in 24 h
  const rows = closedLoop({ Ki: 0.005, tau: 15, Kc: 4, Ti: 400, dStd: 0.6, len: 86400, seed: 102, moves: [[15000, 5], [45000, -4], [70000, 3]] });
  const f = idr(rows).fit, c = f.candidates.find((q) => q.model === f.modelKey);
  assert.ok(f.routine.seg, 'segmented'); assert.equal(f.modelKey, 'ipdt'); assert.equal(f.routine.selfReg, false);
  assert.ok(Math.abs(c.K - 0.005) <= 0.05 * 0.005 && Math.abs(c.tau - 15) <= 1.5, `Ki ${c.K}, τ ${c.tau}`);
  assert.ok(f.useAllowed);
  n++;
}
{
  // stage 1 with the steady coefficient held at the value it would be fitted to gives the same model
  const rows = closedLoop({ K: 0.8, T: 40, tau: 5, Kc: 2.5, Ti: 40, dStd: 0, len: 3600, seed: 7, moves: [[600, 5], [1400, -3], [2200, 4], [3000, -6]] });
  const r = new Float64Array(rows.length), u = new Float64Array(rows.length), w = new Float64Array(rows.length).fill(1);
  rows.forEach((q, i) => { r[i] = q[3]; u[i] = (q[2] - rows[0][2]) / 100; });
  const free = rt.rtStage1(r, u, w, 60), held = rt.rtStage1(r, u, w, 60, free.S[60]);
  const dev = Math.max(...Array.from(free.uh, (v, i) => Math.abs(v - held.uh[i])));
  assert.ok(dev < 0.02 * Math.max(...Array.from(free.uh, Math.abs)), `held tail reproduces the free fit (max |Δû| ${dev.toExponential(2)})`);
  assert.equal(held.S.length, free.S.length); near(held.S[60], free.S[60], 0, 'tail reported');
  n++;
}

{
  // gain consistency across SP moves: a weighted χ² test against the measured load wander. Three moves
  // that agree (noise only) must not widen the gain interval; a gain that doubles between operating
  // points must (Birge-ratio widening, note).
  const agree = closedLoop({ K: 0.8, T: 60, tau: 10, Kc: 2.0, Ti: 60, dStd: 1.0, len: 43200, seed: 103, moves: [[9000, 5], [21000, -4], [33000, 3]] });
  const fa = idr(agree).fit;
  assert.ok(!fa.notes.some((q) => q[0] === 'rt_note_moves_disagree') && fa.ciPct[0] < 25 && fa.useAllowed, `consistent moves: CI ${fa.ciPct[0].toFixed(0)} %`);
  const rows = [], rnd = lcg(501), buf = new Array(5).fill(0), a = Math.exp(-1 / 40), inn = Math.sqrt(1 - 0.995 * 0.995);
  let x = 0, u = 50, sp = 50, ePrev = NaN, dd = 0;
  for (let k = 0; k <= 3600; k++) {
    for (const [tm, dv] of [[600, 5], [1400, -3], [2200, 4], [3000, -6]]) if (k === tm) sp += dv;
    dd = 0.995 * dd + inn * gauss(rnd);
    const pv = 50 + x + 0.05 * gauss(rnd), e = sp - pv; if (!Number.isFinite(ePrev)) ePrev = e;
    u += 1.5 * (e - ePrev) + 1.5 / 40 * e; ePrev = e;
    rows.push([k, pv, u, sp, NaN]); buf.push(u - 50 + dd); const ud = buf.shift();
    x = a * x + (1 - a) * (k < 1800 ? 0.5 : 1.0) * ud;
  }
  rows.cols = { op: true, sp: true, valve: false };
  const fd = idr(rows).fit;
  assert.ok(fd.notes.some((q) => q[0] === 'rt_note_moves_disagree'), 'a gain that changes with the operating point is flagged');
  assert.ok(fd.routine.qMv > 11.345 && fd.ciPct[0] > 25, `widened gain interval (Q ${fd.routine.qMv.toFixed(1)}, CI ${fd.ciPct[0].toFixed(0)} %)`);
  n++;
}
// ---- (C) worker source
{
  const vm = require('node:vm');
  const names = ['levinsonDurbin', 'median', 'aiccScore', 'idSimulate', 'idSolveLin', 'idNssCols', 'idLinLS', 'nmMinimize', 'idFitModel', 'fitCI95', 'fitCI95Core',
    'rtResample', 'rtChol', 'rtCholSolve', 'rtArFit', 'rtStage1', 'rtXcorr', 'rtVerdict', 'rtQuietRaw', 'rtModeRuns', 'identifyRoutine', 'rtWorkerSource'];
  const lib = new Function(`${names.map(extractFunction).join('\n')}; return {rtWorkerSource, identifyRoutine};`)();
  const ctx = { out: null }; ctx.postMessage = (m) => { ctx.out = m; };
  vm.createContext(ctx); vm.runInContext(lib.rtWorkerSource(), ctx); // an empty global scope, like a worker
  const rows = closedLoop({ K: 0.8, T: 60, tau: 10, Kc: 2.0, Ti: 60, dStd: 1.0, len: 43200, seed: 103, moves: [[9000, 5], [21000, -4], [33000, 3]] });
  const o = { cols: rows.cols, window: null, opRange: 100, pvRange: 100 };
  ctx.onmessage({ data: { id: 7, data: rows, cols: rows.cols, o } });
  assert.equal(ctx.out.id, 7); assert.ok(!ctx.out.err, `worker error: ${ctx.out.err}`);
  const w = ctx.out.res.fit, d = lib.identifyRoutine(rows, o).fit;
  assert.ok(w.routine.seg, 'the segmented path ran inside the worker');
  ['Kp', 'T', 'tau', 'r2', 'score', 'modelKey', 'useAllowed'].forEach((k) => assert.equal(w[k], d[k], `worker result ${k} identical`));
  assert.deepEqual(Array.from(w.ciPct), Array.from(d.ciPct)); assert.deepEqual(Array.from(w.fitPv), Array.from(d.fitPv)); // (other realm: compare as plain arrays)
  // an error inside the worker is reported, not thrown
  ctx.onmessage({ data: { id: 8, data: null, cols: {}, o } });
  assert.equal(ctx.out.id, 8); assert.ok(ctx.out.err);
  n++;
}

console.log(`# v1.4.0 suite passed (${n} groups)`);
