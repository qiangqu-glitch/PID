// Regression assertions for batch 4 (P1-10, P1-11, P1-13, P1-15, P1-16, P1-18) from
// CODE_REVIEW_V1.1.0_EXPERT.md. P1-14 was investigated and retracted during implementation —
// the original finding misread calcFF()'s if/else-if order as a bug; re-deriving from the
// physics (and cross-checking against the tool's own documented "τd > τp = fully feasible"
// criterion) showed the current ok-first-then-partial order is correct, so no fix was made and
// there is nothing to pin here. All fixed items were also verified end-to-end in a live headless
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

function makeDocStub(values) {
  const els = {};
  for (const [id, v] of Object.entries(values)) els[id] = { value: v, innerHTML: '', style: {} };
  return { getElementById: (id) => els[id] || (els[id] = { value: '', innerHTML: '', style: {} }), _els: els };
}

// ---------------------------------------------------------------------------
// P1-10: feedbackRelayToMain() must feed Tyreus-Luyben PI (rows[0]), not
// Ziegler-Nichols (rows[2] — 1/4 decay ratio, over-aggressive for process
// loops), into the as-found comparison fields.
// ---------------------------------------------------------------------------
{
  const src = extractFunction('feedbackRelayToMain');
  assert.match(src, /var tl=RELAY_RESULT\.rows\[0\];/, 'feedbackRelayToMain() must use rows[0] (Tyreus-Luyben PI)');
  assert.doesNotMatch(src, /RELAY_RESULT\.rows\[2\]/, 'feedbackRelayToMain() must not regress to feeding back ZN (rows[2])');
  assert.match(html, /relay_feedback:'(?:↩ )?回填 Tyreus-Luyben 整定/, 'button label must match what is actually fed back');
}

// ---------------------------------------------------------------------------
// P1-11: the relay amplitude label must disclose it's a half-amplitude (total
// valve travel = 2d), and renderRelayResult() must reject the physically
// impossible case where the oscillation half-amplitude is <= the hysteresis
// half-width instead of silently falling back to the no-hysteresis formula.
// ---------------------------------------------------------------------------
{
  assert.match(html, /relay_d:'继电幅值 d（±%OP，半幅值；总行程=2d）'/, 'relay_d label must disclose half-amplitude convention');
  const src = extractFunction('renderRelayResult');
  assert.match(src, /if\(eps>0&&a<=eps\)\{/, 'renderRelayResult() must guard against a<=eps before computing Ku');
  assert.match(src, /relay_eps_err/, 'renderRelayResult() must surface relay_eps_err for the physically inconsistent case');
}

// ---------------------------------------------------------------------------
// P1-13: the cascade outer process gain label must disclose that Kp_o is
// measured against the inner loop's SP, not its OP/valve position — stepping
// the inner OP instead folds the inner loop's own gain into Kp_o.
// ---------------------------------------------------------------------------
{
  assert.match(html, /co_Kp:'外环过程增益 Kp_o = Δ外环PV \/ Δ内环SP/, 'co_Kp label must disclose the inner-SP basis');
}

// ---------------------------------------------------------------------------
// P1-15: calcFF() must warn when the lead/lag ratio (Tp/Td) exceeds 10 — a
// large ratio amplifies high-frequency noise on the disturbance channel, the
// same concern as an unfiltered derivative term, just on the FF path.
// ---------------------------------------------------------------------------
{
  const helperSource = [extractFunction('pf'), extractFunction('fmt'), extractFunction('fmtSig'), extractFunction('ffSimulate'), extractFunction('ffDesign'), 'var FF_SIM_CACHE=null; function drawFFSim(){}', extractFunction('calcFF')].join('\n');
  let vals = { ff_Kp: '1', ff_Tp: '300', ff_taup: '5', ff_Kd: '1', ff_Td: '5', ff_taud: '20' };
  const docStub = makeDocStub(vals);
  const run = new Function('document', 't', 'L', `${helperSource}; calcFF();`);
  run(docStub, (k) => k, 'zh');
  const out = docStub._els.ffResult.innerHTML;
  assert.match(out, /ff_leadlag_ratio/, 'calcFF() must include the lead/lag ratio warning key for Tp=300/Td=5 (ratio=60)');

  // Sanity: a modest ratio must NOT warn.
  const docStub2 = makeDocStub({ ...vals, ff_Tp: '30', ff_Td: '10' }); // ratio=3
  const run2 = new Function('document', 't', 'L', `${helperSource}; calcFF();`);
  run2(docStub2, (k) => k, 'zh');
  assert.doesNotMatch(docStub2._els.ffResult.innerHTML, /ff_leadlag_ratio/, 'calcFF() must not warn for a modest lead/lag ratio');
}

// ---------------------------------------------------------------------------
// P1-16: calcSplitRange() must warn when the two valves' process gains
// (optional inputs) differ by more than 2x — a common cause of one-side-
// oscillates/one-side-sluggish behavior under a single PID. Must stay silent
// when the gain fields are left blank (not every user knows both valves' Cv).
// ---------------------------------------------------------------------------
{
  const helperSource = [extractFunction('pf'), extractFunction('calcSplitRange')].join('\n');
  const docStub = makeDocStub({
    i_split_bp: '50', s_split_a: 'lo', s_split_arev: 'no', s_split_brev: 'no',
    i_split_kpa: '1', i_split_kpb: '5',
  });
  const run = new Function('document', 't', `${helperSource}; calcSplitRange();`);
  run(docStub, (k) => k);
  assert.match(docStub._els.splitResult.innerHTML, /split_gain_jump/, 'calcSplitRange() must warn for a 5x gain ratio');

  const docStub2 = makeDocStub({
    i_split_bp: '50', s_split_a: 'lo', s_split_arev: 'no', s_split_brev: 'no',
    i_split_kpa: '', i_split_kpb: '',
  });
  const run2 = new Function('document', 't', `${helperSource}; calcSplitRange();`);
  run2(docStub2, (k) => k);
  assert.doesNotMatch(docStub2._els.splitResult.innerHTML, /split_gain_jump/, 'calcSplitRange() must not warn when gain fields are blank');
}

// ---------------------------------------------------------------------------
// P1-18: the level example CSV must not ramp the level to 100% of span by
// the end of the record — a real level test would be stopped by the operator
// or a high-level alarm well before that.
// ---------------------------------------------------------------------------
{
  const cfgMatch = html.match(/level:\{pv0:45,op0:55,dop:-8,kp:-0\.018,T:9999,tau:8,stepT:30,n:(\d+),noise:0\.04,integrating:true\}/);
  assert.ok(cfgMatch, 'level example config not found in expected shape');
  const n = parseInt(cfgMatch[1], 10);
  const pv0 = 45, dop = -8, kp = -0.018, tau = 8, stepT = 30;
  const x = n - stepT - tau;
  const pvFinal = pv0 + kp * dop * x;
  assert.ok(pvFinal < 90, `P1-18 regressed: level example final PV should stay well below 100%, got ${pvFinal.toFixed(1)}%`);
}

console.log('Batch 4 (2026-08-15 review) regression tests passed');
