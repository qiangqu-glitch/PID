// Regression assertions for batch 6 (P2-23, P2-25, P2-26, P2-27, P2-28) from
// CODE_REVIEW_V1.1.0_EXPERT.md — the final batch, closing out all 28 findings (27 fixed, 1
// retracted as a false positive in batch 4). All five were verified end-to-end in a live
// headless browser run of index.html before this file was written.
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
  return { getElementById: (id) => els[id] || (els[id] = { value: '', innerHTML: '', style: {} }) };
}

// ---------------------------------------------------------------------------
// P2-25: SOPDT pole ratio T1>>T2 (weak second-order character, process close
// to FOPDT) is informational, not a warning — the half-rule is typically MORE
// accurate at this ratio, not less, so it must render 'nb' (blue), while the
// genuinely cautionary moderate-asymmetry case stays 'wb' (yellow).
// ---------------------------------------------------------------------------
{
  const src = extractFunction('checkSopdtPoles');
  const helpers = new Function('t', `${src}; return {checkSopdtPoles};`)((k) => k);
  const extreme = helpers.checkSopdtPoles({ obj: 'sopdt', T_raw: 300, T2_raw: 20 }); // ratio 15
  assert.equal(extreme.cls, 'nb', 'P2-25 regressed: extreme pole ratio must render as informational (nb), not a warning');
  const moderate = helpers.checkSopdtPoles({ obj: 'sopdt', T_raw: 250, T2_raw: 100 }); // ratio 2.5
  assert.equal(moderate.cls, 'wb', 'moderate pole ratio must stay a warning (wb)');
}

// ---------------------------------------------------------------------------
// P2-26: the ISA/Series/Parallel structure conversion table must follow the
// page's unit selector (s_unit_mode) the same way the main results table
// already does, via fmtTi/fmtTd — previously used plain fmt(), always seconds
// regardless of the selector.
// ---------------------------------------------------------------------------
{
  const src = extractFunction('showRes');
  assert.match(src, /fmtTi\(ti,strKey\)/, 'srow() must format Ti via fmtTi (unit-selector-aware), not fmt()');
  assert.match(src, /fmtTd\(td,strKey\)/, 'srow() must format Td via fmtTd (unit-selector-aware), not fmt()');
  assert.match(src, /srow\('ISA',baseKc,baseTi,baseTd,t\('srow_isa'\),'isa'\)/, "the ISA row must pass its own structure key 'isa'");
  assert.match(src, /srow\('Parallel',baseKc,baseKc\/baseTi,baseKc\*baseTd,t\('srow_par'\)/, 'Parallel row must still pass Ki (baseKc/baseTi), not a raw ISA Ti');
}

// ---------------------------------------------------------------------------
// P2-27: the noise-filter suggestion (in both getRiskRows() and
// updateNoiseFilter()) must account for a PV filter already entered
// (R.pvTf / i_pvfilt) instead of re-suggesting the full 0.1*tau on top of it.
// ---------------------------------------------------------------------------
{
  const riskSrc = extractFunction('getRiskRows');
  assert.match(riskSrc, /var pvTfNow=R\.pvTf\|\|0;/, 'getRiskRows() must read the already-applied PV filter');
  assert.match(riskSrc, /var extraNeeded=Math\.max\(0,0\.1\*R\.tau-pvTfNow\);/, 'getRiskRows() must net out the already-applied filter');

  const nfSrc = extractFunction('updateNoiseFilter');
  assert.match(nfSrc, /var pvTfNow=R\.pvTf\|\|0;/, 'updateNoiseFilter() must read the already-applied PV filter');
  assert.match(nfSrc, /var extraNeeded=Math\.max\(0,0\.1\*tau-pvTfNow\);/, 'updateNoiseFilter() must net out the already-applied filter');
}

// ---------------------------------------------------------------------------
// P2-28: the download-card redline check must catch a Kc that would eat more
// than half the configured OP span for the configured SP step (reusing
// showWarnings()'s already-validated w_agg criterion), not just the
// almost-unreachable |Kc|>100 absolute threshold.
// ---------------------------------------------------------------------------
{
  const src = extractFunction('getRedlineRows');
  assert.match(
    src,
    /Math\.abs\(vals\.p\)>100\|\|Math\.abs\(vals\.p\)\*aggStepPct>0\.5\*aggOpSpan/,
    'getRedlineRows() must add the relative Kc*stepPct>0.5*opSpan criterion alongside the absolute one'
  );

  // Numeric check: Kc=6.8, 10% SP step, 0-100% OP span -> 6.8*10=68 > 50 -> must redline despite
  // being nowhere near the old |Kc|>100 threshold.
  const helperSrc = [extractFunction('convertController'), extractFunction('seriesPidFeasible')].join('\n');
  const stub = makeDocStub({});
  const run = new Function(
    'document', 'R', 'SD', 'currentStructure', 'selectedTuning', 'fmt', 'readSimConfig', 't',
    `${helperSrc}; ${extractFunction('getRedlineRows')}; return getRedlineRows;`
  );
  const R = { obj: 'fopdt', lKc: 6.8, lTi: 15, lTd: 0, tau: 1, simCfg: { stepPct: 10, opHi: 100, opLo: 0 } };
  const getRedlineRows = run(
    stub,
    R,
    null,
    () => 'isa',
    () => ({ ti: R.lTi, td: R.lTd, key: 'lambda' }),
    (v) => String(v),
    () => R.simCfg,
    (k) => k
  );
  const vals = { p: 6.8, i: R.lKc / R.lTi, d: 0 };
  const rows = getRedlineRows(vals);
  assert.ok(rows.some((r) => /Kc\/P/.test(r)), 'P2-28 regressed: a Kc*ΔSP > 0.5*OP-span case must redline even with |Kc|<100');
}

// ---------------------------------------------------------------------------
// P2-23: validation-evidence OP travel must be normalized to a rate (per
// hour), not a raw cumulative sum — otherwise a longer "after" record (more
// rows) inflates opTravel purely from record length, with nothing to do with
// whether the loop actually got calmer.
// ---------------------------------------------------------------------------
{
  // v1.5.0: parseEvidenceSeries() reads pasted Excel ranges and files through the CSV parser
  const helperSrc = [
    ...['cleanCSVData', 'detectCSVDelimiter', 'parseCSVLine', 'parseCSVRows', 'parseCSVNumber', 'parseTimeValue', 'median'].map(extractFunction),
    extractFunction('parseEvidenceSeries'),
    extractFunction('outputTravelMetrics'),
    extractFunction('arrMin'),
    extractFunction('arrMax'),
    extractFunction('evidenceStats'),
  ].join('\n');
  const helpers = new Function(`${helperSrc}; return {evidenceStats};`)();

  function genSeries(n, opAmp) {
    const lines = [];
    for (let i = 0; i < n; i++) lines.push((50 + Math.sin(i * 0.3) * 5).toFixed(2) + ',' + (50 + Math.sin(i * 0.3) * opAmp).toFixed(2));
    return lines.join('\n');
  }
  const shortRec = helpers.evidenceStats(genSeries(200, 10), 1);
  const longRec = helpers.evidenceStats(genSeries(600, 10), 1); // 3x longer, same underlying behavior
  const pctDiff = Math.abs(shortRec.opTravel - longRec.opTravel) / shortRec.opTravel;
  assert.ok(
    pctDiff < 0.05,
    `P2-23 regressed: OP-travel-per-hour should be nearly identical for the same underlying behavior at different record lengths, got ${(pctDiff * 100).toFixed(1)}% difference`
  );
}

console.log('Batch 6 (2026-08-15 review) regression tests passed — all 28 findings from the review now closed (27 fixed, 1 retracted)');
