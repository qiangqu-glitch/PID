// Phase 5 regression suite: (A) time inputs in seconds or minutes — pf()/setTimeField() convert at
// the field boundary so every calculation stays in seconds; (B) the identification window selected
// on the trend chart — the step is detected inside the window, the excluded interval removes a
// glitch, and blank sub-windows are filled from the detected step. Data come from analytic
// step responses generated here, not from the tool's own simulator.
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
function extractObjectVar(name) {
  const start = html.indexOf(`var ${name}={`);
  assert.notEqual(start, -1, `missing var ${name}`);
  let depth = 0;
  for (let i = start; i < html.length; i++) {
    if (html[i] === '{') depth++;
    else if (html[i] === '}') { depth--; if (depth === 0) return html.slice(start, i + 1) + ';'; }
  }
  throw new Error(`unterminated var ${name}`);
}
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b} (tol ${tol})`);
let n = 0;

// ---- (A) unit layer against a DOM stub
{
  const els = {};
  const document = { getElementById: (id) => els[id] || (els[id] = { value: '', dataset: {} }) };
  const unit = new Function('document', `var TIME_UNIT='s';${extractObjectVar('TIME_FIELDS')}
    ${extractFunction('pf')}\n${extractFunction('setTimeField')}
    return {pf, setTimeField, setUnit(u){TIME_UNIT=u;}};`)(document);
  unit.setTimeField('i_T', 120, 2);
  assert.equal(els.i_T.value, '120.00', 'seconds mode keeps the caller formatting');
  near(unit.pf('i_T'), 120, 1e-12, 'seconds read back');
  unit.setUnit('min');
  unit.setTimeField('i_T', 800);
  assert.equal(els.i_T.value, '13.3333', 'minutes shown with 6 significant digits');
  near(unit.pf('i_T'), 800, 1e-12, 'program-written minute value reads back exactly (not 799.998)');
  els.i_T.value = '2';
  near(unit.pf('i_T'), 120, 1e-12, 'a value typed in minutes is converted to seconds');
  unit.setTimeField('i_ki', 0.003, 6);
  assert.equal(els.i_ki.value, '0.18', 'Ki rate shown per minute');
  near(unit.pf('i_ki'), 0.003, 1e-15, 'Ki read back per second');
  els.i_scan = { value: '1', dataset: {} };
  near(unit.pf('i_scan'), 1, 0, 'the DCS scan period is not a converted field (always seconds)');
  n++;
}

// ---- (B) windowed identification
const names = ['median', 'arrMin', 'arrMax', 'detectSustainedStep', 'detectInverseResponse', 'aiccScore', 'linReg',
  'idSimulate', 'idPredict', 'idTwoPoint', 'idSolveLin', 'idNssCols', 'idLinLS', 'idFitModel', 'nmMinimize', 'fitCI95', 'fitCI95Core', 'identifyCore'];
const lib = new Function(`${names.map(extractFunction).join('\n')}; return {identifyCore};`)();
// K=0.8, T=40, tau=5; OP +10 at 50 s, -5 at 400 s; a +6 PV glitch 150-175 s
function record(glitch) {
  const rows = [];
  let s = 5; const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff - 0.5; };
  for (let t = 0; t <= 800; t++) {
    let y = 0; const x1 = t - 55, x2 = t - 405;
    if (x1 > 0) y += 8 * (1 - Math.exp(-x1 / 40));
    if (x2 > 0) y += -4 * (1 - Math.exp(-x2 / 40));
    let pv = 40 + y + 0.04 * rnd();
    if (glitch && t >= 150 && t <= 175) pv += 6;
    rows.push([t, pv, t < 50 ? 50 : (t < 400 ? 60 : 55), NaN, NaN]);
  }
  rows.cols = { op: true, sp: false, valve: false };
  return rows;
}
function fit(rows, win) {
  const r = lib.identifyCore(rows, { cols: rows.cols, testMode: 'open', window: win, opRange: 100, pvRange: 100 });
  assert.ok(r && r.fit, `identifyCore failed: ${JSON.stringify(r && (r.err || r))}`);
  return r.fit;
}
{
  // window dragged around the SECOND (smaller, negative) move: the step is found inside the window
  const f = fit(record(false), { preStart: 330, respEnd: 800, preEnd: NaN, finalStart: NaN, finalEnd: NaN, exStart: NaN, exEnd: NaN });
  assert.equal(f.stepT, 400, 'step detected inside the window, not the larger first move');
  near(f.dOP, -5, 1e-9, 'ΔOP of the windowed move');
  near(f.Kp, 0.8, 0.04, 'Kp'); near(f.T, 40, 4, 'T'); near(f.tau, 5, 1, 'tau');
  assert.equal(f.win.preEnd, 400, 'blank pre-step end filled from the detected step');
  near(f.win.finalStart, 800 - (800 - 400) * 0.12, 1e-9, 'blank final segment = last 12 % of the response');
  n++;
}
{
  // the glitch spoils the fit; the excluded interval restores it
  const bad = fit(record(true), { preStart: 0, respEnd: 390, preEnd: NaN, finalStart: NaN, finalEnd: NaN, exStart: NaN, exEnd: NaN });
  assert.ok(bad.r2 < 0.95, `glitch must degrade the fit (R² ${bad.r2})`);
  const good = fit(record(true), { preStart: 0, respEnd: 390, preEnd: NaN, finalStart: NaN, finalEnd: NaN, exStart: 145, exEnd: 180 });
  assert.equal(good.modelKey, 'fopdt');
  near(good.Kp, 0.8, 0.02, 'Kp with the glitch excluded'); near(good.T, 40, 2, 'T'); near(good.tau, 5, 1, 'tau');
  assert.ok(good.r2 > 0.999 && good.useAllowed, 'clean, usable fit once the glitch is excluded');
  n++;
}
{
  // no window = whole record: unchanged default behaviour (largest move, full-range sub-windows)
  const f = fit(record(false), null);
  assert.equal(f.stepT, 50);
  assert.equal(f.win.preStart, 0); assert.equal(f.win.respEnd, 800);
  n++;
}
console.log(`# phase 5 suite passed (${n} groups)`);
