// The findings of the 2026-09-25 first-principles review (CODE_REVIEW_V1.1.9_FIRST_PRINCIPLES.md,
// P0–P2) re-checked in the real page: identification of every example, dead-time budget kept after a
// fit, target-Ms design, IPDT presets and the SIMC fallback, as-found direction/units, averaging level
// with Ki < 0, OP limits, CSV column mapping, documentation facts, DCS block facts, recommendation
// independent of the plot tab, number formats, i18n, dead code, no native dialogs, DOM-XSS, no network.
module.exports = async ({ openPage, noErrors, assert }) => {
  const fails = [];
  const rec = (id, pass, detail) => { if (!pass) fails.push(id + ': ' + detail); };
  let { browser, page, logs, E } = await openPage();
  try {
    let v = await E(() => ({ out: document.querySelectorAll('body > .card').length }));
    rec('P1-8 nesting', v.out === 0, JSON.stringify(v));
    const truth = { flow: { T: 15, tau: 1 }, temp: { T: 120, tau: 20 }, deadtime: { T: 45, tau: 55 }, noisy: { T: 15, tau: 1 } };
    for (const ex of ['flow', 'temp', 'deadtime', 'noisy', 'level']) {
      v = await E((ex) => { document.getElementById('s_example').value = ex; loadExampleCSV(); return { m: FIT.modelKey, T: FIT.T, tau: FIT.tau, Ki: FIT.ipdtKi, itau: FIT.ipdtTau }; }, ex);
      if (ex === 'level') rec('P0-2 level → IPDT', v.m === 'ipdt' && Math.abs(v.Ki + 0.018) < 0.001 && Math.abs(v.itau - 8) <= 1, JSON.stringify(v));
      else {
        const t = truth[ex];
        rec('P0-1/P1-4 ' + ex, v.m === 'fopdt' && Math.abs(v.tau - t.tau) <= Math.max(0.1 * t.tau, 1) && Math.abs(v.T - t.T) <= (ex === 'noisy' ? 0.15 : 0.05) * t.T, JSON.stringify(v));
      }
    }
    v = await E(() => { document.getElementById('s_example').value = 'level'; loadExampleCSV(); runCSVFit({ forceModel: 'sopdt' }); return { m: FIT.modelKey, use: FIT.useAllowed }; });
    rec('P0-2 forced SOPDT on a ramp is blocked', v.m === 'sopdt' && v.use === false, JSON.stringify(v));
    v = await E(() => { document.getElementById('i_scan').value = 2; document.getElementById('s_example').value = 'temp'; loadExampleCSV(); useFit(); const o = { scan: document.getElementById('i_scan').value, tau: R.tau, tauProc: R.tauProc }; document.getElementById('i_scan').value = 1; return o; });
    rec('P1-6 Ts kept after a fit', v.scan === '2' && Math.abs(v.tau - (v.tauProc + 1)) < 1e-9, JSON.stringify(v));
    v = await E(() => { loadTpl(4); document.getElementById('i_target_ms').value = 1.45; solveTargetMs(); return { lm: document.getElementById('s_lm').value, Ms: R.lMs }; });
    rec('P0-3 target Ms', Math.abs(v.Ms - 1.45) < 0.01 && v.lm === 'custom', JSON.stringify(v));
    v = await E(() => { loadTpl(7); document.getElementById('s_profile').value = 'aggressive'; applyProfile(); calc(); const ms0 = R.lMs, lam0 = R.lam, tau = R.tau; const b = document.querySelector('#warnBox button[onclick^="applyRobustSuggestion"]'); if (b) b.click(); return { ms0, lam0, tau, clicked: !!b, ms1: R.lMs }; });
    rec('P0-7 IPDT aggressive preset', v.ms0 < 2.0 && Math.abs(v.lam0 - 2 * v.tau) < 1e-6 && (!v.clicked || v.ms1 <= 1.8 + 1e-6), JSON.stringify(v));
    v = await E(() => { loadTpl(7); document.getElementById('s_lm').value = 'custom'; lmChg(); document.getElementById('i_lam').value = R.tau.toFixed(3); calc(); return { lMs: R.lMs, sMs: R.sMs, rec: getRecommendation().key }; });
    rec('P0-7 SIMC fallback', v.lMs > 2 && v.rec === 'simc' && v.sMs <= 2, JSON.stringify(v));
    v = await E(() => { document.getElementById('s_obj').value = 'fopdt'; objChg(); document.getElementById('s_profile').value = 'conservative'; document.getElementById('s_lm').value = '3tau'; lmChg(); document.getElementById('i_dop').value = 10; document.getElementById('i_dpv').value = -6; setTimeField('i_T', 120); setTimeField('i_tau', 20); calc(); document.getElementById('s_dcs_profile').value = 'isa'; dcsProfileChg(); document.getElementById('s_asfound_act').value = 'auto'; document.getElementById('i_asfound_kc').value = Math.abs(R.lKc).toFixed(3); document.getElementById('i_asfound_ti').value = 120; document.getElementById('i_asfound_td').value = 0; compareAsFound(); const a = { sat: SD.old.satPct, iae: AS_FOUND.metrics.old.IAE, rec: AS_FOUND.metrics.newer.IAE }; document.getElementById('s_dcs_profile').value = 'hw_ni'; dcsProfileChg(); document.getElementById('i_asfound_ti').value = 2; compareAsFound(); a.minTi = AS_FOUND.isa.ti; document.getElementById('s_dcs_profile').value = 'isa'; dcsProfileChg(); return a; });
    rec('P0-4 as-found direction and units', v.sat < 1 && Math.abs(v.iae - v.rec) / v.rec < 0.02 && v.minTi === 120, JSON.stringify(v));
    v = await E(() => { document.getElementById('s_obj').value = 'avg'; objChg(); document.getElementById('i_avgki').value = -0.005; document.getElementById('i_avgdpv').value = 20; document.getElementById('i_avgdop').value = 50; calc(); return { ok: !!R && R.obj === 'avg', Kc: R && R.lKc }; });
    rec('P0-6 averaging level Ki < 0', v.ok && v.Kc < 0, JSON.stringify(v));
    v = await E(() => { loadTpl(4); return { opLo: SD.l.opLo }; });
    rec('P1-9 OP lower limit', v.opLo === 0, JSON.stringify(v));
    v = await E(() => { function mk(cols, n) { const rows = [cols.join(',')]; for (let i = 0; i < n; i++) rows.push(cols.map((c, j) => j === 0 ? i : (j === 1 ? 40 + (i > 20 ? 5 : 0) : (c === 'sp' ? 45 : 50 + (i > 10 ? 10 : 0)))).join(',')); return rows.join('\n'); } parseCSV(mk(['time', 'pv', 'op'], 120)); parseCSV(mk(['time', 'pv', 'op', 'sp'], 120)); return { sp: document.getElementById('s_csv_sp').value }; });
    rec('P1-5 mapping re-guessed for a new file', v.sp === '3', JSON.stringify(v));
    v = await E(() => ({ bad: /100\+|150\+|200\+|⭐⭐⭐/.test(document.body.innerText) }));
    rec('P1-11 template claims', !v.bad, JSON.stringify(v));
    v = await E(() => { const d = document.getElementById('docBox').innerText; return { ms159: /1\.59/.test(d), chien: /Chien/.test(d), sep: /T.?o.?\/\(λ\+τ\)/.test(d), vendorClaim: /主流 DCS 厂商广泛采用|默认均为 D-on-PV/.test(d) }; });
    rec('P1-1/P1-2/P2-7/P2-9 documentation', v.ms159 && v.chien && v.sep && !v.vendorClaim, JSON.stringify(v));
    v = await E(() => ({ ids: DCS_PROFILES.map((p) => p.id).join(','), pidconl: DCS_PROFILES.find((p) => p.id === 'pidconl').filtName }));
    rec('P1-7 DCS block facts', /hw_int/.test(v.ids) && /fox_int/.test(v.ids) && /pide_ind/.test(v.ids) && v.pidconl === 'DiffGain', JSON.stringify(v));
    v = await E(() => { loadTpl(4); const k = []; for (const m of ['sp', 'load', 'noise', 'combo']) { setTest(m); k.push(getRecommendation().key); } setTest('sp'); return { k }; });
    rec('P2-1 recommendation independent of the tab', new Set(v.k).size === 1, JSON.stringify(v));
    v = await E(() => { loadTpl(4); return { sTc: R.sTc, tau: R.tau, mode: document.getElementById('s_stc_mode').value }; });
    rec('P2-3 SIMC τc default', Math.abs(v.sTc - v.tau) < 1e-9 && v.mode === 'auto', JSON.stringify(v));
    v = await E(() => document.getElementById('kpiL').innerText.replace(/\s+/g, ' '));
    rec('P2-5 KPI number format', !/\d\.\d{4}\b/.test(v) && /%·s/.test(v), v);
    v = await E(() => { setStep('4'); return /PV filter/.test(document.getElementById('recCard').innerText); });
    rec('P2-6 Chinese download card', !v, 'contains "PV filter"');
    v = await E(() => ({ r: t('ratio_r'), w: t('ratio_wild') }));
    rec('P2-8 ratio terms', /从动量\/主动量/.test(v.r) && /主动量/.test(v.w), JSON.stringify(v));
    v = await E(() => ({ bump: typeof calcBumpless, unit: typeof updateUnitLabels, chlog: TX.zh.chlog === undefined }));
    rec('P2-10 dead code removed', v.bump === 'undefined' && v.unit === 'undefined' && v.chlog, JSON.stringify(v));
    v = await E(() => { const src = [...document.scripts].map((s) => s.textContent).join('\n').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"\\])\/\/.*$/gm, '$1'); return /[^.\w]alert\(|[^.\w]prompt\(|[^.\w]confirm\(/.test(src.replace(/uiAlert\(|uiConfirm\(|uiPrompt\(/g, '')); });
    rec('P2-12 no native dialogs', !v, 'native dialog call in the source');
    noErrors(logs, 'review checks');
  } finally { await browser.close(); }
  // P0-5: a shared-state hash carrying markup must not execute
  ({ browser, page, logs, E } = await openPage({ hash: '#%7B%22o%22%3A%22fopdt%22%2C%22n%22%3A%22%3Cimg%20src%3Dx%20onerror%3D%22window.__xss%3D1%22%3E%22%7D' }));
  try {
    await page.waitForTimeout(800);
    const x = await E(() => window.__xss === 1);
    rec('P0-5 DOM-XSS through the share link', !x && !logs.some((l) => l.startsWith('[dialog]')), 'executed');
    rec('P2-11 no network requests', !logs.some((l) => l.startsWith('[blocked]')), logs.filter((l) => l.startsWith('[blocked]')).join(' '));
  } finally { await browser.close(); }
  assert.deepEqual(fails, [], 'review re-check');
};
