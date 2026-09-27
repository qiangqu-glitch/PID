// Regression assertions for the P0 batch fixed from CODE_REVIEW_V1.1.0_EXPERT.md (2026-08-15
// second-round review). Each block pins one finding so a future refactor can't silently
// reintroduce it.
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
// P0-1: SOPDT closed-loop simulation must not double-count T2/2 as dead time.
// T2's lag is already modeled as its own explicit stage, so the transport-delay
// buffer must be sized from tau_raw, not the half-rule tau_eff = tau_raw + T2/2.
// At lambda=3*tau (a conservative, non-oscillatory design) the correct plant
// produces ~0% overshoot; the double-counted plant produced a phantom ~8%.
// ---------------------------------------------------------------------------
{
  const helperSource = [
    extractFunction('outputTravelMetrics'),
    extractFunction('resampleSeries'),
    extractFunction('arrMin'),
    extractFunction('arrMax'),
    extractFunction('makeStictionValve'),
    extractFunction('simulate'),
    extractFunction('computeTimeMetrics'),
    extractFunction('computeTuningCore'),
  ].join('\n');
  const helpers = new Function(
    'readSimConfig',
    `${helperSource}; return {simulate, computeTimeMetrics, computeTuningCore};`
  )(() => ({ stepPct: 10, beta: 1, opBias: 50, opHi: 100, opLo: 0 }));

  const T1 = 100, T2 = 60, tau_raw = 5, Kp = 1;
  const T_eff = T1 + T2 / 2, tau_eff = tau_raw + T2 / 2;
  const lam = 3 * tau_eff;
  const tuned = helpers.computeTuningCore({
    obj: 'sopdt', Kp, T: T_eff, tau: tau_eff, lam, sTc: tau_eff,
    T_raw: T1, T2_raw: T2, tau_raw, usePID: false, dMode: 'pv',
  });
  const R_ = {
    obj: 'sopdt', Kp, T: T_eff, tau: tau_eff, T_raw: T1, T2_raw: T2, tau_raw, lam, sTc: tau_eff,
    dMode: 'pv', dN: 10, scanTs: 0,
    simCfg: { stepPct: 10, beta: 1, opBias: 50, opHi: 100, opLo: 0 },
  };
  const sim = helpers.simulate(tuned.lKc, tuned.lTi, tuned.lTd, R_, 'sp');
  const tm = helpers.computeTimeMetrics(sim);
  assert.ok(
    tm.overshoot < 1,
    `P0-1 regressed: SOPDT PI at lambda=3*tau should show ~0% overshoot, got ${tm.overshoot.toFixed(2)}% ` +
      '(simulate() may be using tau_eff instead of tau_raw for the delay buffer again)'
  );
}

// ---------------------------------------------------------------------------
// P0-2: the lambda-proportional-to-T presets (1T/2T/3T) must be recomputed
// inside calc(), not just written once by lmChg() into a field that then goes
// read-only. Source-level guard: calc()'s FOPDT/SOPDT lambda-selection block
// must branch on all three presets with the same Math.max(k*T, tau) guard
// lmChg() uses, and the T/tau/iptau inputs must trigger a recompute on change.
// ---------------------------------------------------------------------------
{
  const calcSrc = extractFunction('calc');
  assert.match(
    calcSrc,
    /lm==='1T'\)lam=Math\.max\(T,tau\);else if\(lm==='2T'\)lam=Math\.max\(2\*T,tau\);else if\(lm==='3T'\)lam=Math\.max\(3\*T,tau\)/,
    'calc() must recompute the lambda-proportional-to-T presets on every run'
  );
  for (const id of ['i_T', 'i_tau', 'i_iptau']) {
    assert.match(
      html,
      new RegExp(`id="${id}"[^>]*onchange="lmChg\\(\\)"`),
      `${id} must trigger lmChg() on change so a stale read-only lambda can't survive an edit`
    );
  }
}

// ---------------------------------------------------------------------------
// P0-3: the DCS vendor table intentionally always reports the ISA baseline
// (none of the listed platforms expose independent Parallel P/I/D gain
// fields), but must disclose that explicitly whenever the page's controller
// structure selector is not ISA, so it doesn't silently disagree with the
// download card on the same screen.
// ---------------------------------------------------------------------------
{
  const dcsSrc = extractFunction('showDCSTable');
  assert.match(
    dcsSrc,
    /selected\.str&&selected\.str!=='isa'/,
    'showDCSTable() must disclose the ISA-baseline assumption when structure != ISA'
  );
  assert.match(html, /dcs_struct_note:/, 'dcs_struct_note i18n key must exist');
}

// ---------------------------------------------------------------------------
// P0-4: fmtTd() must treat 'rpm' unit mode the same as 'min' (both imply a
// minute-based time convention for the block; only the I term additionally
// renders as a repeats/min rate). Kd (Parallel gain = Kc*Td) needs no separate
// numeric branch from Td — Kd_min = Kd_sec/60 exactly like Td_min = Td_sec/60,
// unlike Ki which is an inverse-time quantity and scales the opposite way.
// ---------------------------------------------------------------------------
{
  const helperSource = [extractFunction('unitMode'), extractFunction('fmt'), extractFunction('fmtTd')].join('\n');
  let unitModeValue = 'sec';
  const documentStub = { getElementById: () => ({ value: unitModeValue }) };
  const helpers = new Function('document', `${helperSource}; return {fmtTd};`)(documentStub);

  const td = 27.272727272727273; // seconds
  unitModeValue = 'sec';
  assert.equal(helpers.fmtTd(td), '27.27 s'); // fmt(): 4 significant digits (v1.5.0)
  unitModeValue = 'min';
  const minResult = helpers.fmtTd(td);
  assert.equal(minResult, '0.4545 min');
  unitModeValue = 'rpm';
  assert.equal(helpers.fmtTd(td), minResult, 'rpm mode must format Td the same as min mode');
  // str is accepted for signature parity with fmtTi but must not change the number for 'par' —
  // Kd (Kc*Td) is a gain-times-time quantity and scales like Td, not like Ki.
  assert.equal(helpers.fmtTd(td, 'par'), minResult, "fmtTd's str param must not alter the Kd value in min/rpm mode");
}

console.log('P0 batch (2026-08-15 review) regression tests passed');
