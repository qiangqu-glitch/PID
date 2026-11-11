// Regression assertions for batch 3 (P1-7, P1-8, P1-9, P1-17, P1-20) from
// CODE_REVIEW_V1.1.0_EXPERT.md. All five were also verified end-to-end in a live headless
// browser run of index.html before this file was written.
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

function extractArray(varName) {
  const start = html.indexOf(`var ${varName}=[`);
  assert.notEqual(start, -1, `missing var ${varName}`);
  const bracketStart = html.indexOf('[', start);
  let depth = 0, seen = false;
  for (let i = bracketStart; i < html.length; i++) {
    if (html[i] === '[') { depth++; seen = true; }
    else if (html[i] === ']') { depth--; if (seen && depth === 0) return html.slice(bracketStart, i + 1); }
  }
  throw new Error(`unterminated array ${varName}`);
}

// ---------------------------------------------------------------------------
// P1-7: simulate()'s 'noise' test scenario must use the user-supplied PV noise
// band (i_pvnoise, a peak-to-peak % of span, same convention as showWarnings()'
// opNoisePP=Kc*pvNoisePct chatter estimate) instead of a flat 0.2% regardless
// of what was entered.
// ---------------------------------------------------------------------------
{
  const simSrc = extractFunction('simulate');
  assert.match(
    simSrc,
    /noiseAmp=\(testMode==='noise'\)\?\(\(R_\.pvNoisePct>0\)\?R_\.pvNoisePct\/100:0\.002\):0;/,
    'simulate() must derive noiseAmp from R_.pvNoisePct/100 (peak-to-peak, no extra factor), falling back to 0.002 only when no band is entered'
  );

  const helperSource = [
    extractFunction('outputTravelMetrics'),
    extractFunction('resampleSeries'),
    extractFunction('arrMin'),
    extractFunction('arrMax'),
    extractFunction('makeStictionValve'),
    extractFunction('simulate'),
  ].join('\n');
  const helpers = new Function('readSimConfig', `${helperSource}; return {simulate};`)(
    () => ({ stepPct: 10, beta: 1, opBias: 50, opHi: 100, opLo: 0 })
  );
  const r = {
    obj: 'fopdt', Kp: 0.8, T: 60, tau: 10, T_raw: 60, tau_raw: 10, T2_raw: 0, lam: 30, sTc: 10,
    dMode: 'pv', dN: 10, scanTs: 0, pvNoisePct: 5,
    simCfg: { stepPct: 10, beta: 1, opBias: 50, opHi: 100, opLo: 0 },
  };
  const sim = helpers.simulate(0.5, 60, 0, r, 'noise');
  const tail = sim.pv.slice(Math.floor(sim.pv.length * 0.7));
  const ppObserved = Math.max(...tail) - Math.min(...tail);
  assert.ok(
    ppObserved > 2,
    `P1-7 regressed: with a 5% PV noise band, observed steady-state PV peak-to-peak should be several percent, got ${ppObserved.toFixed(2)}% (flat-0.2% default would give <1%)`
  );
}

// ---------------------------------------------------------------------------
// P1-8: methodScore() (nested inside getRecommendation()) must penalize a
// method whose Kc, combined with the measured PV noise band, would chatter
// the valve — using the same |Kc|*pvNoisePct estimate as the warning banner —
// so the recommendation doesn't win purely on Ms/GM/PM merit while ignoring
// an input the tool went out of its way to collect.
// ---------------------------------------------------------------------------
{
  const recSrc = extractFunction('getRecommendation');
  assert.match(
    recSrc,
    /R\.obj!=='avg'&&R\.pvNoisePct>0/,
    'methodScore() must gate a noise-chatter penalty on R.pvNoisePct'
  );
  assert.match(
    recSrc,
    /opNoiseChatter\(R\[prefix\+'Kc'\],R\[prefix\+'Ti'\],R\[prefix\+'Td'\],R\)\.pp/,
    'methodScore() must use the same chatter estimate (opNoiseChatter) as the warning banner'
  );
}

// ---------------------------------------------------------------------------
// P1-9: the noise-chatter warning must give a concrete design-parameter
// suggestion via suggestQuietDesignParam(), which bisects computeTuningCore()
// rather than a hand-derived closed form (IPDT's Lambda Kc isn't simply
// proportional to 1/(λ+τ) the way FOPDT/SOPDT/SIMC are).
// ---------------------------------------------------------------------------
{
  // v1.5.0: the chatter is the discrete-loop estimate opNoiseChatter() (noise → OP through C·F·S),
  // no longer |Kc|·band
  const helperSource = ['computeTuningCore', 'suggestQuietDesignParam', 'noiseExecStep', 'noiseOpGain', 'opNoiseChatter', 'loopFreqModel','sampledPlantModel','sampledPlantResp','sampledControllerResp','loopResp','loopNyquist',
    'processFreqResp', 'controllerFreqResp', 'applyFilterLag'].map(extractFunction).join('\n');
  const helpers = new Function(`${helperSource}; return {suggestQuietDesignParam, computeTuningCore, opNoiseChatter};`)();
  const chat = (r, out) => helpers.opNoiseChatter(out.lKc, out.lTi, out.lTd, r).pp;

  // FOPDT flow-loop-like case: at lambda=tau the chatter estimate is 12.5% (>5% target).
  const r = {
    obj: 'fopdt', Kp: 0.8, T: 15, tau: 1.5, T_raw: 15, tau_raw: 1.5, T2_raw: 0, lam: 1.5, sTc: 1.5,
    usePID: false, dMode: 'pv', pvNoisePct: 2,
  };
  assert.ok(chat(r, helpers.computeTuningCore(r)) > 5, 'the case starts above the 5 % target');
  const lamSug = helpers.suggestQuietDesignParam(r, 'l', 5);
  const atSug = chat(r, helpers.computeTuningCore({ ...r, lam: lamSug }));
  assert.ok(atSug <= 5.01, `P1-9 regressed: chatter at the suggested lambda should be <=5%, got ${atSug.toFixed(2)}%`);
  assert.ok(
    chat(r, helpers.computeTuningCore({ ...r, lam: lamSug * 0.9 })) > 5,
    'suggestQuietDesignParam should return close to the minimum lambda meeting the target, not an overly conservative one'
  );

  // IPDT case: Lambda Kc=(2λ+τ)/(Kp(λ+τ)²) is NOT proportional to 1/(λ+τ) — a hand-derived
  // closed form copied from the FOPDT shape would silently be wrong here. Confirm the bisection
  // still converges to a value that actually satisfies the target on the real IPDT formula.
  const rI = { obj: 'ipdt', Kp: 0.003, tau: 8, T: 0, T_raw: 0, tau_raw: 8, T2_raw: 0, usePID: false, dMode: 'pv', pvNoisePct: 3 };
  const lamSugI = helpers.suggestQuietDesignParam(rI, 'l', 5);
  assert.ok(chat(rI, helpers.computeTuningCore({ ...rI, lam: lamSugI })) <= 5.01, 'IPDT bisection must also converge to a value satisfying the chatter target');
}

// ---------------------------------------------------------------------------
// P1-17: the four fast, τ≪T templates (flow x2, pipeline pressure, pump dP)
// must use the λ∝T preset (added in v1.1.0) instead of λ=τ, which produced a
// Kc aggressive enough to trip the tool's own noise-chatter warning with the
// pre-filled noise band. Compressor anti-surge deliberately keeps λ=τ (a
// safety loop that must be fast) and is not part of this assertion.
// ---------------------------------------------------------------------------
{
  const templatesSrc = extractArray('TEMPLATES');
  const helperSource = extractFunction('computeTuningCore');
  const TEMPLATES = new Function(`return ${templatesSrc};`)();
  const noiseSrc = ['noiseExecStep', 'noiseOpGain', 'opNoiseChatter', 'loopFreqModel','sampledPlantModel','sampledPlantResp','sampledControllerResp','loopResp','loopNyquist', 'processFreqResp', 'controllerFreqResp', 'applyFilterLag'].map(extractFunction).join('\n');
  const helpers = new Function(`${helperSource}\n${noiseSrc}; return {computeTuningCore, opNoiseChatter};`)();

  const fastFlowNames = ['液体流量', '气体流量', '管道压力', '泵差压控制'];
  const scanTs = 1; // page default for i_scan
  fastFlowNames.forEach((nz) => {
    const tp = TEMPLATES.find((t) => t.nz === nz);
    assert.ok(tp, `template ${nz} not found`);
    assert.equal(tp.lm, '1T', `P1-17 regressed: template "${nz}" must use the λ=T preset, not λ=τ`);

    const Kp = (tp.dPV / tp.PVR) / (tp.dOP / tp.OPR);
    const tau = tp.tau + scanTs / 2;
    const lam = Math.max(tp.T, tau);
    const out = helpers.computeTuningCore({
      obj: 'fopdt', Kp, T: tp.T, tau, lam, sTc: tau, T_raw: tp.T, T2_raw: 0, tau_raw: tau, usePID: false, dMode: 'pv',
    });
    const chatter = helpers.opNoiseChatter(out.lKc, out.lTi, out.lTd, { obj: 'fopdt', Kp, T: tp.T, tau, tauProc: tp.tau, scanTs, pvTf: 0, dN: 10, pvNoisePct: tp.noise }).pp;
    assert.ok(
      chatter <= 5,
      `P1-17 regressed: template "${nz}" at λ=T should not trip the noise-chatter warning (>5%), got ${chatter.toFixed(2)}%`
    );
  });
}

// ---------------------------------------------------------------------------
// P1-20: loadTpl() must reset the dead-time budget fields (i_scan, i_pvfilt)
// to known values instead of carrying over whatever a previous template or
// CSV fit left behind, so a template's τ (documented as "pure process dead
// time") doesn't silently pick up a stale scan/filter addition.
// ---------------------------------------------------------------------------
{
  const loadTplSrc = extractFunction('loadTpl');
  assert.match(
    loadTplSrc,
    /document\.getElementById\('i_scan'\)\.value=(1|isFinite\(r\.ts\)\?r\.ts:1);/,
    "loadTpl() must reset i_scan to the field's documented default (1s)"
  );
  assert.match(
    loadTplSrc,
    /document\.getElementById\('i_pvfilt'\)\.value=0;/,
    'loadTpl() must reset i_pvfilt to 0'
  );
}

console.log('Batch 3 (2026-08-15 review) regression tests passed');
