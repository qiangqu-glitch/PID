// v1.3.0 regression suite.
// (A) Non-steady-state (NSS) baseline in step identification: a linear drift and an initial transient
//     (the free response of the process lag from moves made before the record) are recovered jointly
//     with Kp/T/tau; coloured noise without drift does not trigger NSS; an integrator with a
//     pre-existing ramp is identified correctly.
// (B) Routine closed-loop identification (two-stage SP→OP projection + prewhitened output error):
//     the built-in example is recovered with a confidence interval that covers the truth; a period
//     without SP moves is refused; an integrating loop is recognised from the absence of steady OP
//     shifts; the direct method is biased towards the inverse controller as theory predicts.
// Data come from generators written here (analytic step responses and an independent closed-loop
// simulator), not from the tool's own simulator.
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
const names = ['levinsonDurbin', 'median', 'arrMin', 'arrMax', 'detectSustainedStep', 'detectInverseResponse', 'aiccScore', 'linReg',
  'idSimulate', 'idPredict', 'idTwoPoint', 'idSolveLin', 'idNssCols', 'idLinLS', 'idFitModel', 'nmMinimize', 'fitCI95', 'identifyCore',
  'rtResample', 'rtChol', 'rtCholSolve', 'rtArFit', 'rtStage1', 'rtXcorr', 'rtVerdict', 'identifyRoutine', 'routineExampleCSV'];
const lib = new Function(`${names.map(extractFunction).join('\n')}; return {identifyCore, identifyRoutine, routineExampleCSV};`)();
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b} (tol ${tol})`);
const rel = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol * Math.abs(b), `${msg}: ${a} vs ${b} (rel tol ${tol})`);
function lcg(s) { return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff - 0.5; }; }
function gauss(r) { let s = 0; for (let i = 0; i < 12; i++) s += r(); return s; }
let n = 0;

// ---- (A) NSS in step identification. FOPDT K=0.8, T=40 s, tau=5 s; OP 50→60 at 100 s.
function stepRecord(o) {
  const rnd = lcg(o.seed || 7), rows = []; let e = 0;
  for (let t = 0; t <= (o.tEnd || 600); t++) {
    let y = 0; const x = t - 100 - (o.tau || 5);
    if (o.ipdt) { if (x > 0) y += 0.02 * 10 * x; } else if (x > 0) y += 8 * (1 - Math.exp(-x / 40));
    if (o.drift) y += o.drift * t;
    if (o.ic) y += o.ic * Math.exp(-t / 40);
    e = (o.phi || 0) * e + gauss(rnd) * (o.sig || 0.03) * Math.sqrt(1 - (o.phi || 0) ** 2);
    rows.push([t, 40 + y + e, t < 100 ? 50 : 60, NaN, NaN]);
  }
  rows.cols = { op: true, sp: false, valve: false };
  return rows;
}
function stepFit(o, nss) {
  const rows = stepRecord(o);
  const r = lib.identifyCore(rows, { cols: rows.cols, testMode: 'open', window: null, opRange: 100, pvRange: 100, nss: nss || 'auto' });
  assert.ok(r && r.fit, `identifyCore failed: ${JSON.stringify(r && (r.err || r))}`);
  const f = r.fit, c = f.candidates.find((c) => c.model === f.modelKey);
  return { f, c };
}
{
  const { f, c } = stepFit({ drift: 0.01 });
  assert.equal(f.modelKey, 'fopdt'); assert.ok(f.nss && f.nss.kind === 'drift', `drift must be detected (${f.nss && f.nss.kind})`);
  near(c.K, 0.8, 0.02, 'Kp with drift'); near(c.T1, 40, 2, 'T with drift'); near(c.tau, 5, 0.6, 'tau with drift');
  near(f.nss.driftRate, 0.01, 0.001, 'drift rate (PV units per second)');
  assert.ok(f.useAllowed, 'a well-identified NSS fit is usable');
  const off = stepFit({ drift: 0.01 }, 'off').c;
  assert.ok(Math.abs(off.K - 0.8) > 0.2, `without NSS the drift biases Kp (${off.K})`);
  n++;
}
{
  const { f, c } = stepFit({ ic: -3 });
  assert.ok(f.nss && f.nss.kind === 'ic', `initial transient must be detected (${f.nss && f.nss.kind})`);
  near(c.K, 0.8, 0.02, 'Kp with initial transient'); near(c.tau, 5, 0.6, 'tau with initial transient');
  near(f.nss.ic, -3, 0.2, 'initial-transient amplitude');
  n++;
}
{
  // Coloured noise without a baseline change: the autocorrelation-corrected test rarely fires, and
  // when a slow noise excursion does sit in the pre-step segment (seed 37: pre-step mean +0.22, peak
  // +0.42 ≈ 4σ) the NSS term describes that record better — the parameters stay accurate either way.
  let fired = 0;
  for (const seed of [11, 23, 37, 51, 97, 194, 291]) {
    const { f, c } = stepFit({ seed, phi: 0.95, sig: 0.1 });
    const off = stepFit({ seed, phi: 0.95, sig: 0.1 }, 'off').c;
    if (f.nss) { fired++; assert.ok(f.nss.ampPct < 10, `a noise-driven NSS term stays small (${f.nss.ampPct}%)`); }
    // NSS does no harm: never less accurate than the steady-baseline fit on the same record
    assert.ok(Math.abs(c.K - 0.8) <= Math.abs(off.K - 0.8) + 0.01, `Kp not worse with NSS (seed ${seed}: ${c.K} vs off ${off.K})`);
    assert.ok(Math.abs(c.tau - 5) <= Math.abs(off.tau - 5) + 0.3, `tau not worse with NSS (seed ${seed}: ${c.tau} vs off ${off.tau})`);
    near(c.K, 0.8, 0.03, `Kp on coloured noise (seed ${seed})`);
  }
  assert.ok(fired <= 1, `NSS on AR(0.95) noise in ${fired}/7 records`);
  n++;
}
{
  // level falling at 0.05 %/s before an inflow step that adds 0.2 %/s: Ki = 0.02 %/s per %OP
  const rows = stepRecord({ ipdt: true, drift: -0.05, tEnd: 400, sig: 0.05, tau: 5 });
  const f = lib.identifyCore(rows, { cols: rows.cols, testMode: 'open', window: null, opRange: 100, pvRange: 100 }).fit;
  const c = f.candidates.find((c) => c.model === f.modelKey);
  assert.equal(f.modelKey, 'ipdt'); rel(c.K, 0.02, 0.03, 'Ki with a pre-existing ramp'); near(c.tau, 5, 0.6, 'tau');
  n++;
}

// ---- (B) routine closed-loop identification
function csvRows(text) {
  const rows = text.split('\n').slice(1).map((l) => l.split(',').map(Number)).map((r) => [r[0], r[1], r[2], r[3], NaN]);
  rows.cols = { op: true, sp: true, valve: false };
  return rows;
}
{
  const rows = csvRows(lib.routineExampleCSV());
  const r = lib.identifyRoutine(rows, { cols: rows.cols, window: null, opRange: 100, pvRange: 100 });
  assert.ok(r.fit, `routine identification failed: ${r.err}`);
  const f = r.fit, c = f.candidates.find((c) => c.model === f.modelKey);
  assert.equal(f.modelKey, 'fopdt'); assert.equal(f.testMode, 'routine');
  rel(c.K, 0.6, 0.1, 'Kp from routine data'); rel(c.T1, 120, 0.15, 'T from routine data'); rel(c.tau, 20, 0.15, 'tau from routine data');
  [[c.K, 0.6], [c.T1, 120], [c.tau, 20]].forEach(([est, truth], i) =>
    assert.ok(Math.abs(est - truth) / truth * 100 <= f.ciPct[i], `95% CI covers the truth for ${f.ciNames[i]}: ${est} vs ${truth} ±${f.ciPct[i]}%`));
  assert.ok(f.useAllowed, 'the example is usable');
  assert.equal(f.routine.xcPos, 'ok'); assert.equal(f.routine.xcNeg, 'ok');
  assert.equal(f.routine.selfReg, true, 'steady OP shifts prove self-regulation');
  assert.ok(f.routine.dirK < c.K, `direct method biased low in closed loop (${f.routine.dirK} vs ${c.K})`);
  near(f.dPV / f.dOP, c.K, 1e-9, 'equivalent ΔPV/ΔOP carries the identified gain');
  // a window without SP moves: no external excitation → refused
  const q = lib.identifyRoutine(rows, { cols: rows.cols, window: { preStart: 0, respEnd: 1700 }, opRange: 100, pvRange: 100 });
  assert.equal(q.err, 'rt_err_noexc');
  n++;
}
// independent closed-loop simulator: plant with exact ZOH, velocity PI (P on error), 1 s scan
function closedLoop(o) {
  const rnd = lcg(o.seed || 11), nd = o.tau, buf = new Array(nd).fill(0), rows = [];
  const a = Math.exp(-1 / (o.T || 40)), phi = 0.995, inn = (o.dStd || 0) * Math.sqrt(1 - phi * phi);
  let x = 0, u = 50, sp = 50, ePrev = NaN, d = 0;
  for (let k = 0; k <= 3600; k++) {
    for (const [tm, dv] of o.moves) if (k === tm) sp += dv;
    d = phi * d + inn * gauss(rnd);
    const pv = 50 + x + 0.05 * gauss(rnd), e = sp - pv; if (!isFinite(ePrev)) ePrev = e;
    u += o.Kc * (e - ePrev) + o.Kc / o.Ti * e; ePrev = e; u = Math.max(0, Math.min(100, u));
    rows.push([k, pv, u, sp, NaN]);
    buf.push(u - 50 + d); const ud = buf.shift();
    if (o.Ki) x += o.Ki * ud; else x = a * x + (1 - a) * o.K * ud;
  }
  rows.cols = { op: true, sp: true, valve: false };
  return rows;
}
{
  // no disturbance: the two-stage estimate is exact
  const rows = closedLoop({ K: 0.8, T: 40, tau: 5, Kc: 2.5, Ti: 40, moves: [[600, 5], [1400, -3], [2200, 4], [3000, -6]] });
  const f = lib.identifyRoutine(rows, { cols: rows.cols, window: null, opRange: 100, pvRange: 100 }).fit;
  const c = f.candidates.find((c) => c.model === f.modelKey);
  assert.equal(f.modelKey, 'fopdt'); rel(c.K, 0.8, 0.01, 'Kp (no disturbance)'); rel(c.T1, 40, 0.02, 'T (no disturbance)'); near(c.tau, 5, 0.3, 'tau (no disturbance)');
  n++;
}
{
  // integrating level loop in AUTO: the OP returns to its balance value after every SP change
  const rows = closedLoop({ Ki: 0.01, tau: 8, Kc: 3, Ti: 200, dStd: 1, moves: [[600, 5], [1600, -5], [2600, 4]] });
  const f = lib.identifyRoutine(rows, { cols: rows.cols, window: null, opRange: 100, pvRange: 100 }).fit;
  const c = f.candidates.find((c) => c.model === f.modelKey);
  assert.equal(f.modelKey, 'ipdt', 'integrating loop recognised'); assert.equal(f.routine.selfReg, false);
  rel(c.K, 0.01, 0.2, 'Ki from routine data'); near(c.tau, 8, 1.5, 'tau');
  n++;
}
console.log(`# v1.3.0 suite passed (${n} groups)`);
