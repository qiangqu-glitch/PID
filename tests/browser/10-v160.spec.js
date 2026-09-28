// v1.6.0 (CODE_REVIEW_V1.4.0.md phase D) in the real page: routine data with a controller-mode column
// (text AUTO/MAN) identified as a mixed record — the MAN rows kept, MAN OP steps and AUTO SP changes
// both used, the two separate estimates and their combination shown, the 95 % interval covering the
// truth of the independent simulation, MAN stretches marked on the trend, English without Chinese;
// a closed-loop SP-step test with the same column keeps AUTO rows only.
const { simMix, SCENARIOS } = require('../lib/mixed-sim.js');
module.exports = async ({ openPage, noErrors, assert, until }) => {
  const { browser, page, logs, E } = await openPage({ viewport: { width: 1280, height: 900 } });
  try {
    const rows = simMix(Object.assign({}, SCENARIOS.S1.o, { seed: 1014 }));
    const csv = ['time,pv,op,sp,mode'].concat(rows.map((r) => [r[0], r[1].toFixed(4), r[2].toFixed(3), r[3].toFixed(3), r[5] === 1 ? 'AUTO' : 'MAN'].join(','))).join('\n');
    let v = await E((csv) => { setStep('1'); parseCSV(csv); const s = (id) => document.getElementById(id);
      s('s_csv_test').value = 'routine'; csvTestModeChanged(); FIT = null; runCSVFit();
      return { mode: +s('s_csv_mode').value, filter: s('s_csv_modefilter').value }; }, csv);
    assert.ok(v.mode >= 0 && v.filter === 'all', `mode column mapped, all rows kept for routine data: ${JSON.stringify(v)}`);
    await until(page, () => typeof FIT !== 'undefined' && FIT && FIT.testMode === 'routine', null, 60000);
    v = await E(() => { const f = FIT, c = f.candidates.find((q) => q.model === f.modelKey);
      return { mixed: !!f.routine.mixed, parts: !!(f.routine.mixed && f.routine.mixed.parts), model: f.modelKey, K: c.K, T: c.T1, tau: c.tau, ci: Array.from(f.ciPct), notes: f.notes.map((q) => q[0]),
        msg: document.getElementById('fitMsg').innerText, legend: document.getElementById('csvTrendInfo').textContent }; });
    assert.ok(v.mixed && v.parts && v.model === 'fopdt', `mixed identification with separate parts: ${v.model}`);
    [[v.K, 0.8], [v.T, 40], [v.tau, 5]].forEach(([e, tv], i) => assert.ok(Math.abs(e - tv) / tv * 100 <= v.ci[i], `parameter ${i}: ${e.toFixed(3)} vs truth ${tv}, ±${v.ci[i].toFixed(0)} %`));
    assert.ok(v.notes.includes('rt_note_mixed') && /手动\/自动混合辨识/.test(v.msg) && /手动段（开环）/.test(v.msg) && /手动段/.test(v.legend), 'mixed note, parts table and trend legend');
    assert.ok(!/建议改用 SOPDT/.test(v.msg), 'no step-test residual advice for routine data');
    // English
    const cjk = await E(() => { if (L !== 'en') toggleLang(); const txt = document.getElementById('identCard').innerText; toggleLang(); return [...new Set(txt.match(/[一-鿿]+/g) || [])]; });
    assert.deepEqual(cjk, [], `English mode: no Chinese in the identification card (${cjk.join(' ')})`);
    // closed-loop SP-step test with the same column: AUTO rows only
    v = await E(() => { const s = (id) => document.getElementById(id); s('s_csv_test').value = 'closed'; csvTestModeChanged(); const f = s('s_csv_modefilter').value; s('s_csv_test').value = 'routine'; csvTestModeChanged(); return f; });
    assert.equal(v, 'auto', 'closed-loop step test keeps AUTO rows only');
    noErrors(logs, 'v1.6.0 features');
  } finally { await browser.close(); }
};
