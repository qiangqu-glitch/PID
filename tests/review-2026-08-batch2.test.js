// Regression assertions for batch 2 (P0-5, P0-6, P1-12, P1-19) from
// CODE_REVIEW_V1.1.0_EXPERT.md. All four were also verified end-to-end in a live headless
// browser run of index.html before this file was written; these pin the fixes at the source
// level so a future refactor can't silently reintroduce them.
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
// P0-5: the cascade time-scale separation ratio must compare the outer PROCESS's
// own time constant (coT) against the inner closed-loop response, not
// outerResp/oLam/oTauEff — those are derived from oTauEff = coTauX + innerResp,
// so any ratio built from them is structurally floored (>=4 for the default
// Lambda outer method) regardless of how poorly separated the loops actually
// are, and — worse — the verdict for an identical physical cascade changed
// depending on which outer tuning method was picked.
// ---------------------------------------------------------------------------
{
  const cascSrc = extractFunction('calcCasc');
  assert.match(cascSrc, /var ratio=\(coInt\?oLam:coT\)\/innerResp;/, 'P0-5 regressed: ratio must be coT/innerResp (an integrating outer process uses its own lambda)');
  assert.doesNotMatch(
    cascSrc,
    /var ratio=outerResp\/innerResp;/,
    'P0-5 regressed: ratio must not be rebuilt from outerResp (structurally >=4 for Lambda outer)'
  );
}

// ---------------------------------------------------------------------------
// P0-6: IPDT has no self-regulating time constant, so the lambda-proportional-
// to-T presets (1T/2T/3T) must not read the hidden FOPDT i_T field for it.
// lmChg() must fall back to the 3*tau preset for IPDT; objChg() must disable
// the three options in the dropdown and reset away from them when switching
// to IPDT.
// ---------------------------------------------------------------------------
{
  const objChgSrc = extractFunction('objChg');
  assert.match(
    objChgSrc,
    /lmSel\.value==='1T'\|\|lmSel\.value==='2T'\|\|lmSel\.value==='3T'/,
    'objChg() must reset s_lm away from a T-based preset when switching to IPDT'
  );
  assert.match(
    objChgSrc,
    /opt\.disabled=\(o==='ipdt'\)/,
    'objChg() must disable the 1T/2T/3T options for IPDT'
  );

  // lmChg() is DOM-light enough to extract and execute directly against a small element stub.
  const lmChgSrc = extractFunction('lmChg');
  const pfSrc = extractFunction('pf');
  function makeDocStub(values) {
    const els = {};
    for (const [id, v] of Object.entries(values)) els[id] = { value: v, readOnly: false };
    return { getElementById: (id) => els[id] || (els[id] = { value: '', readOnly: false }), _els: els };
  }

  // obj=ipdt, mode=2T, i_T poisoned with an unrelated FOPDT leftover value (9999), i_iptau=8.
  // Must behave exactly like 3tau (lam = 3*8 = 24), not derive anything from i_T=9999.
  const docStub = makeDocStub({
    s_lm: '2T', s_obj: 'ipdt', i_iptau: '8', i_tau: '', i_T: '9999', i_lam: '30',
  });
  // lmChg() writes λ through setTimeField() (unit-aware writer, v1.2.1); seconds mode here.
  const setTimeFieldSrc = extractFunction('setTimeField');
  const run = new Function('document', 'pf', `${setTimeFieldSrc}; ${lmChgSrc}; lmChg();`);
  run(docStub, new Function('document', `${pfSrc}; return pf;`)(docStub));
  const lamAfter = parseFloat(docStub._els.i_lam.value);
  assert.equal(lamAfter, 24, `P0-6 regressed: IPDT + 2T preset must fall back to 3*tau=24, got ${lamAfter}`);
  assert.equal(docStub._els.i_lam.readOnly, true, 'lambda field must stay read-only for the (redirected) preset');
}

// ---------------------------------------------------------------------------
// P1-12: Monte Carlo's worst-case recovery time must not silently drop
// non-converging (never-resettle) cases. buildMonteCarlo() must report
// worstRec=Infinity and a positive divergeCount when any sampled case
// never re-enters the settling band within the simulation horizon.
// ---------------------------------------------------------------------------
{
  const helperSource = [
    extractFunction('outputTravelMetrics'),
    extractFunction('resampleSeries'),
    extractFunction('arrMin'),
    extractFunction('arrMax'),
    extractFunction('makeStictionValve'),
    extractFunction('simulate'),
    extractFunction('computeTuningCore'),
    extractFunction('mcRand'),
    extractFunction('scenarioPlant'),
    extractFunction('buildMonteCarlo'),
  ].join('\n');
  const helpers = new Function(
    'readSimConfig', 'MC_SAMPLES', 'TEST_MODE',
    `${helperSource}; return {buildMonteCarlo, simulate};`
  )(() => ({ stepPct: 10, beta: 1, opBias: 50, opHi: 100, opLo: 0 }), 40, 'sp');

  // Deliberately aggressive/underdamped FOPDT tuning (lambda=tau) plus a wide (80%) MC
  // perturbation span, which the existing i_mc_pct UI allows up to — some sampled plants under
  // this span go unstable/never resettle within the horizon.
  const Kp = 1, T = 60, tau = 30, lam = tau;
  const tuned = { lKc: T / (Kp * (lam + tau)), lTi: T, lTd: 0 };
  const r = {
    obj: 'fopdt', Kp, T, tau, T_raw: T, tau_raw: tau, T2_raw: 0, lam, sTc: tau,
    dMode: 'pv', dN: 10, scanTs: 0, simCfg: { stepPct: 10, beta: 1, opBias: 50, opHi: 100, opLo: 0 },
  };
  global.MC_SPAN = 0.8;
  const baseDat = helpers.simulate(tuned.lKc, tuned.lTi, tuned.lTd, r, 'sp');
  const mc = helpers.buildMonteCarlo(tuned.lKc, tuned.lTi, tuned.lTd, r, baseDat, 24681357);

  assert.ok(mc.divergeCount > 0, 'test setup should produce at least one diverging MC case (adjust span/tuning if this starts failing)');
  assert.equal(mc.worstRec, Infinity, 'P1-12 regressed: worstRec must be Infinity when any MC case diverges, not silently ignored');
}

// ---------------------------------------------------------------------------
// P1-19: switchModel('ipdt') must accept a negative FIT.ipdtKi (a normal,
// common configuration — e.g. a level loop controlled via an outlet valve).
// calc()'s IPDT branch already accepts any nonzero Ki; requiring Ki>0 here
// silently discarded a valid identified value.
// ---------------------------------------------------------------------------
{
  const switchModelSrc = extractFunction('switchModel');
  assert.match(
    switchModelSrc,
    /isFinite\(FIT\.ipdtKi\)&&FIT\.ipdtKi!==0/,
    'switchModel() must accept any nonzero finite Ki, not just Ki>0'
  );
  assert.doesNotMatch(
    switchModelSrc,
    /FIT\.ipdtKi&&isFinite\(FIT\.ipdtKi\)&&FIT\.ipdtKi>0/,
    'switchModel() must not regress to rejecting negative Ki'
  );
}

console.log('Batch 2 (2026-08-15 review) regression tests passed');
