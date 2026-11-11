// Regression assertions for batch 5 (P2-21, P2-22, P2-24) from CODE_REVIEW_V1.1.0_EXPERT.md.
// All three were prototyped numerically in Node before being wired into index.html, and verified
// end-to-end in a live headless browser run before this file was written.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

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

// ---------------------------------------------------------------------------
// P2-21: stiction diagnosis gains an OP/PV flatness-mismatch confirming signal
// (source-level pin, since diagnoseTrend() is too DOM-heavy to extract
// cleanly). The originally-proposed Horch OP/PV cross-correlation odd-vs-even
// symmetry test was prototyped and REJECTED before implementation: it
// false-fires (oddness=1.0, maximal "stiction-like") on a plain 90°-phase-
// lagged linear oscillation, which is an ordinary, common loop-oscillation
// signature with nothing to do with stiction. The flatness-mismatch
// alternative was tested against the same case (near-zero mismatch, correctly
// not flagged) and a synthetic stick-slip signal (large positive mismatch,
// correctly flagged) before being wired in.
// ---------------------------------------------------------------------------
{
  assert.match(html, /opFlatFrac=null;/, 'diagnoseTrend() must compute an OP flatness statistic');
  assert.match(
    html,
    /if\(flatMismatch>0\.2\)\{/,
    'diagnoseTrend() must surface a shape-match note when PV is markedly flatter than OP'
  );
  assert.match(html, /diag_stiction_shape_match/, 'diag_stiction_shape_match i18n key must be wired in');
  assert.match(html, /diag_stiction_shape_mismatch/, 'diag_stiction_shape_mismatch i18n key must be wired in');
}

// ---------------------------------------------------------------------------
// P2-22: period estimation gains (a) hysteresis on the zero-crossing detector
// itself, and (b) an independent ACF-based cross-check surfaced as an
// advisory note on disagreement — not folded into the existing confidence
// score, to avoid an unvalidated change to already-working classification
// logic.
// ---------------------------------------------------------------------------
{
  const src = extractFunction('acfPeriodEstimate');
  // Clean sine: ACF must recover the exact period.
  const helpers = new Function(`${src}; return {acfPeriodEstimate};`)();
  const n = 400, period = 20, w = (2 * Math.PI) / period, dt = 1;
  const clean = Array.from({ length: n }, (_, i) => Math.sin(w * i));
  assert.equal(helpers.acfPeriodEstimate(clean, dt, Math.floor(n / 2)), period);

  // Heavy noise: ACF must stay close to the true period (verified in prototyping to be exact;
  // assert a generous tolerance here since it's still a statistical estimate).
  let seed = 7;
  function rnd() {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff - 0.5;
  }
  const noisy = Array.from({ length: n }, (_, i) => 0.6 * Math.sin(w * i) + 0.5 * rnd() * 2);
  const acfNoisy = helpers.acfPeriodEstimate(noisy, dt, Math.floor(n / 2));
  assert.ok(Math.abs(acfNoisy - period) <= 2, `ACF period estimate under heavy noise should stay close to ${period}, got ${acfNoisy}`);

  assert.match(html, /var zcHyst=0\.25\*stdDev;/, 'zero-crossing detector must use hysteresis');
  assert.match(html, /var acfPeriodDisagrees=/, 'diagnoseTrend() must compute a zero-crossing/ACF disagreement flag');
  assert.match(html, /diag_period_disagree/, 'diag_period_disagree i18n key must be wired in as an advisory note');
}

// ---------------------------------------------------------------------------
// P2-24: robustness-constraint suggestions must be solved numerically against
// the real tuning formula and Ms/GM/PM frequency response (via
// suggestRobustDesignParam(), bisecting computeTuningCore()+computeMs_GM_PM())
// instead of the previous ungrounded linear estimate (ms-2.0)*lamRef. Verified
// monotonicity of Ms/GM/PM in the design parameter for both a dead-time-
// dominant FOPDT and an asymmetric-pole SOPDT case before relying on
// bisection (unlike the Kc-vs-noise relationship in P1-9's
// suggestQuietDesignParam, this wasn't guaranteed a priori for every model
// shape). Also floors the search at tau (not 0.1*tau), since calc() hard-
// enforces lambda>=tau and a suggestion below it would be inapplicable.
// ---------------------------------------------------------------------------
{
  const helperSource = [
    extractFunction('processFreqResp'),
    extractFunction('controllerFreqResp'),
    extractFunction('loopFreqModel'),
    extractFunction('sampledPlantModel'), extractFunction('sampledPlantResp'), extractFunction('sampledControllerResp'), extractFunction('loopResp'), extractFunction('loopNyquist'),
    extractFunction('applyFilterLag'),
    extractFunction('computeMs_GM_PM'),
    extractFunction('computeTuningCore'),
    extractFunction('suggestRobustDesignParam'),
  ].join('\n');
  const helpers = new Function(
    'ROBUSTNESS_CACHE_FOR', 'MS_CACHED', 'GM_CACHED', 'PM_CACHED',
    `var ROBUSTNESS_CACHE_FOR=null,MS_CACHED=null,GM_CACHED=null,PM_CACHED=null;
     ${helperSource}; return {suggestRobustDesignParam, computeTuningCore, computeMs_GM_PM};`
  )();

  const r = { obj: 'fopdt', Kp: 1, T: 100, tau: 80, T_raw: 100, tau_raw: 80, T2_raw: 0, dMode: 'pv', dN: 10, usePID: false };

  const cases = [
    ['Ms', 1.8],
    ['GM', 2.5],
    ['PM', 37.5],
  ];
  for (const [metric, target] of cases) {
    const sug = helpers.suggestRobustDesignParam(r, 'l', metric, target);
    assert.ok(sug >= r.tau - 1e-6, `P2-24 regressed: suggested design parameter for ${metric} must be >= tau (${r.tau}), got ${sug}`);
    const tuned = helpers.computeTuningCore({ ...r, lam: sug, sTc: sug });
    const achieved = helpers.computeMs_GM_PM(tuned.lKc, tuned.lTi, tuned.lTd, r)[metric];
    const meetsTarget = metric === 'Ms' ? achieved <= target + 0.01 : achieved >= target - 0.01;
    assert.ok(meetsTarget, `P2-24 regressed: suggested lambda for ${metric} should achieve the target, got ${achieved} vs target ${target}`);
  }
}

console.log('Batch 5 (2026-08-15 review) regression tests passed');
