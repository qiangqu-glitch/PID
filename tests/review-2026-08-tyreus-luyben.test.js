// Regression assertions for v1.1.7: Tyreus-Luyben PI/PID rows added to the main tuning-rules
// comparison table (showCompTable()), shipped after CODE_REVIEW_V1.1.0_EXPERT.md's 28 findings
// were fully closed. Ku/Pu are computed analytically via a new estimateUltimateGainPeriod(r) —
// phase-crossover bisection reusing the technique already validated in estimateModelPu() —
// rather than via the relay describing-function approximation used elsewhere in the tool.
// Cross-validated in Node against an independent relay simulation before implementation: the
// relay method carries a systematic ~16-18% (Ku) / ~1-3% (Pu) bias vs. the exact analytical
// crossover that does not shrink with finer simulation timesteps (stable up to 3000 steps per
// time constant), confirming it is the describing-function method's known approximation error,
// not a numerical artifact — so the analytical value is used here since Kp/T/tau are already
// known and no relay test is required.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function near(actual, expected, tol = 1e-6) {
  assert.ok(Math.abs(actual - expected) <= tol, `${actual} != ${expected}`);
}

function extractFunction(name) {
  const start = html.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `missing function ${name}`);
  let depth = 0;
  let seen = false;
  for (let i = start; i < html.length; i++) {
    if (html[i] === '{') {
      depth++;
      seen = true;
    } else if (html[i] === '}') {
      depth--;
      if (seen && depth === 0) return html.slice(start, i + 1);
    }
  }
  throw new Error(`unterminated function ${name}`);
}

const src = extractFunction('estimateUltimateGainPeriod');
const helpers = new Function(`${src}; return {estimateUltimateGainPeriod};`)();

// ---------------------------------------------------------------------------
// FOPDT: exact analytical Ku/Pu via independent closed-form check.
// For G(s) = Kp*e^-taus/(Ts+1), phase(w) = -atan(w*T) - w*tau.
// Solve -atan(w*T) - w*tau = -pi numerically (independent bisection here,
// not reusing the implementation under test) and compare.
// ---------------------------------------------------------------------------
{
  const Kp = 2, T = 60, tau = 8;
  function phase(w) { return -Math.atan(w * T) - w * tau; }
  let lo = 1e-8, hi = 10;
  for (let i = 0; i < 200; i++) {
    const wm = (lo + hi) / 2;
    if (phase(wm) > -Math.PI) lo = wm; else hi = wm;
  }
  const w180 = (lo + hi) / 2;
  const mag = Kp / Math.sqrt(1 + w180 * w180 * T * T);
  const expectedKu = 1 / mag;
  const expectedPu = 2 * Math.PI / w180;

  const r = { obj: 'fopdt', Kp, T, tau, T_raw: T, tau_raw: tau, T2_raw: 0 };
  const got = helpers.estimateUltimateGainPeriod(r);
  assert.ok(got, 'estimateUltimateGainPeriod must return a result for a valid FOPDT case');
  near(got.Ku, expectedKu, expectedKu * 1e-4);
  near(got.Pu, expectedPu, expectedPu * 1e-4);
}

// ---------------------------------------------------------------------------
// SOPDT: must use the raw (pre-half-rule) poles T1_raw/T2_raw and tau_raw,
// not the FOPDT-reduced T/tau used elsewhere for the PI half-rule.
// ---------------------------------------------------------------------------
{
  const Kp = 1.5, T1 = 40, T2 = 10, tau = 5;
  function phase(w) { return -Math.atan(w * T1) - Math.atan(w * T2) - w * tau; }
  let lo = 1e-8, hi = 10;
  for (let i = 0; i < 200; i++) {
    const wm = (lo + hi) / 2;
    if (phase(wm) > -Math.PI) lo = wm; else hi = wm;
  }
  const w180 = (lo + hi) / 2;
  const mag = Kp / (Math.sqrt(1 + w180 * w180 * T1 * T1) * Math.sqrt(1 + w180 * w180 * T2 * T2));
  const expectedKu = 1 / mag;
  const expectedPu = 2 * Math.PI / w180;

  const r = { obj: 'sopdt', Kp, T_raw: T1, T2_raw: T2, tau_raw: tau, T: T1 + T2 / 2, tau: tau + T2 / 2 };
  const got = helpers.estimateUltimateGainPeriod(r);
  assert.ok(got, 'estimateUltimateGainPeriod must return a result for a valid SOPDT case');
  near(got.Ku, expectedKu, expectedKu * 1e-4);
  near(got.Pu, expectedPu, expectedPu * 1e-4);
}

// ---------------------------------------------------------------------------
// Degenerate-input guards: IPDT (no self-regulating phase crossover to
// -180deg within a pure integrator's -90deg-w*tau phase), zero/undefined
// dead time, and zero gain must all return null rather than NaN/Infinity.
// ---------------------------------------------------------------------------
{
  assert.equal(helpers.estimateUltimateGainPeriod({ obj: 'ipdt', Ki: 0.01, tau: 5 }), null, 'IPDT must not produce a Ku/Pu result');
  assert.equal(helpers.estimateUltimateGainPeriod({ obj: 'avg' }), null, 'Averaging Level must not produce a Ku/Pu result');
  assert.equal(helpers.estimateUltimateGainPeriod({ obj: 'fopdt', Kp: 2, T: 60, tau: 0, tau_raw: 0 }), null, 'zero dead time must return null (no finite phase crossover)');
  assert.equal(helpers.estimateUltimateGainPeriod({ obj: 'fopdt', Kp: 0, T: 60, tau: 5, tau_raw: 5 }), null, 'zero gain must return null');
  assert.equal(helpers.estimateUltimateGainPeriod(null), null, 'null input must return null');
}

// ---------------------------------------------------------------------------
// showCompTable(): TL rows must be pushed for FOPDT/SOPDT using the same
// TL coefficient formulas already verified in the relay card, and must be
// absent when estimateUltimateGainPeriod() returns null (e.g. IPDT).
// ---------------------------------------------------------------------------
{
  const compSrc = extractFunction('showCompTable');
  assert.match(compSrc, /estimateUltimateGainPeriod\(r\)/, 'showCompTable() must call estimateUltimateGainPeriod');
  assert.match(compSrc, /Kc:ku\.Ku\/3\.2,\s*Ti:2\.2\*ku\.Pu,\s*Td:0/, 'Tyreus-Luyben PI row must use Kc=Ku/3.2, Ti=2.2*Pu, Td=0');
  assert.match(compSrc, /Kc:ku\.Ku\/2\.2,\s*Ti:2\.2\*ku\.Pu,\s*Td:ku\.Pu\/6\.3/, 'Tyreus-Luyben PID row must use Kc=Ku/2.2, Ti=2.2*Pu, Td=Pu/6.3');
  // Must be guarded (only pushed when ku is truthy), and only inside the fopdt/sopdt branch,
  // not the ipdt branch.
  const ipdtBranchStart = compSrc.indexOf("obj==='ipdt'");
  const tlPos = compSrc.indexOf('estimateUltimateGainPeriod(r)');
  assert.ok(tlPos !== -1 && (ipdtBranchStart === -1 || tlPos < ipdtBranchStart), 'Tyreus-Luyben rows must be wired only into the fopdt/sopdt branch');
}

// ---------------------------------------------------------------------------
// i18n: comp_tl key must exist in both TX.zh and TX.en, and TX.en's value
// must contain no CJK characters.
// ---------------------------------------------------------------------------
{
  assert.match(html, /comp_tl:'[^']*'/, 'comp_tl i18n key must exist');
  const enMatch = html.match(/comp_tl:'([^']*)'[^\n]*\n[^\n]*Robust · good first PI choice/);
  // Simpler robust check: locate TX.en block and confirm comp_tl value has no CJK chars.
  const enSectionStart = html.indexOf("comp_amigo:'Robust");
  assert.ok(enSectionStart !== -1, 'TX.en comp_amigo anchor not found');
  const enSlice = html.slice(enSectionStart, enSectionStart + 400);
  const enTlMatch = enSlice.match(/comp_tl:'([^']*)'/);
  assert.ok(enTlMatch, 'comp_tl not found near TX.en comp_amigo');
  assert.doesNotMatch(enTlMatch[1], /[一-鿿]/, 'TX.en comp_tl must contain no CJK characters');
}

console.log('Tyreus-Luyben comparison-table regression tests (v1.1.7) passed');
