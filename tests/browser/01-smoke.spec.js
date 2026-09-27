// Every template × test type × workflow step × plot view × DCS block × tuning objective, the report,
// as-found comparison, PID option, the wizards, CSV examples, trend diagnosis, loop library and share
// link — in Chinese and English with time inputs in seconds, and in English with minutes (the unit
// layer is independent of the language): no exception anywhere.
module.exports = async ({ openPage, noErrors, assert }) => {
  const { browser, page, logs, E } = await openPage();
  try {
    for (const [unit, langs] of [['s', ['zh', 'en']], ['min', ['en']]]) {
      const res = await E(async ([unit, langs]) => {
        const out = { errors: [], checks: 0 }; setTimeUnit(unit);
        const ok = (label, fn) => { try { fn(); out.checks++; } catch (e) { out.errors.push(label + ': ' + e.message); } };
        for (const lang of langs) {
          if (L !== lang) toggleLang();
          for (let i = 0; i < TEMPLATES.length; i++) {
            ok('tpl' + i, () => loadTpl(i));
            if (!R) { out.errors.push('tpl' + i + ' no result'); continue; }
            for (const m of ['sp', 'load', 'noise', 'combo']) ok('tpl' + i + ' ' + m, () => setTest(m));
            setTest('sp');
            for (const st of ['1', '2', '3', '4', '5', 'tools', 'all']) ok('step' + st, () => setStep(st));
            for (const v of ['bode', 'nyq', 'rob']) ok('view ' + v, () => setBodeView(v));
            setBodeView('bode');
            for (const p of DCS_PROFILES) ok('dcs ' + p.id, () => { document.getElementById('s_dcs_profile').value = p.id; dcsProfileChg(); });
            document.getElementById('s_dcs_profile').value = 'isa'; dcsProfileChg();
            for (const o of ['balanced', 'servo', 'load', 'smooth']) ok('obj ' + o, () => { document.getElementById('s_objective').value = o; objectiveChg(); });
            document.getElementById('s_objective').value = 'balanced';
            ok('report', () => buildReport());
            if (R.obj !== 'avg') ok('asfound', () => { const s = selectedTuning(); document.getElementById('i_asfound_kc').value = Math.abs(s.kc) * 0.7; document.getElementById('i_asfound_ti').value = s.ti * 1.3; document.getElementById('i_asfound_td').value = 0; compareAsFound(); });
            ok('usepid', () => { document.getElementById('s_usepid').value = 'yes'; calc(); document.getElementById('s_usepid').value = 'no'; calc(); });
          }
          ok('casc', () => calcCasc()); ok('ff', () => calcFF()); ok('smith', () => calcSmith()); ok('ratio', () => calcRatio()); ok('split', () => calcSplitRange()); ok('override', () => calcOverride());
          ok('relay', () => runRelayTest());
          for (const ex of ['flow', 'temp', 'level', 'deadtime', 'noisy', 'drift']) ok('csv ' + ex, () => { document.getElementById('s_example').value = ex; loadExampleCSV(); if (FIT && FIT.useAllowed) (FIT.modelKey === 'fopdt' ? useFit() : applyRecommendedFitModel()); });
          ok('diag', () => { const pv = []; for (let i = 0; i < 400; i++) pv.push((50 + 3 * Math.sin(i / 8)).toFixed(3) + ',' + (40 + 5 * Math.sin(i / 8 - 1)).toFixed(3)); document.getElementById('i_diag_pv').value = pv.join('\n'); document.getElementById('i_diag_tau').value = 5; diagnoseTrend(); });
          ok('hist', () => { saveHist(); loadHist(0); });
          ok('share', () => { const st = encodeState(); location.hash = st; if (!decodeState()) throw new Error('decode failed'); });
          ok('robust', () => { setStep('5'); renderMultiModel(); runRobustDesign(); });
        }
        if (L !== 'zh') toggleLang();
        await new Promise((r) => setTimeout(r, 1500)); // Monte Carlo workers finish
        return out;
      }, [unit, langs]);
      assert.deepEqual(res.errors, [], `smoke (${unit})`);
      assert.ok(res.checks > 500 * langs.length, `smoke (${unit}) ran ${res.checks} actions`);
    }
    noErrors(logs, 'smoke');
  } finally { await browser.close(); }
};
