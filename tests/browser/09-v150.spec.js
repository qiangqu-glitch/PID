// v1.5.0 features in the real page (CODE_REVIEW_V1.4.0.md phases A–C): fast ↔ robust slider (keyboard,
// latency), |S|/|T| view against Ms, averaging-level check card, single-loop set-point weight and iSIMC
// rows, noise warning with derivative, test-design helper, model cross-validation, before/after data
// imported from an .xlsx file, and English mode free of Chinese on the new cards.
const path = require('node:path');
module.exports = async ({ openPage, noErrors, assert, CJK }) => {
  const { browser, page, logs, E } = await openPage();
  try {
    // slider: arrow keys re-solve λ for the target Ms
    await E(() => { loadTpl(4); setStep('2'); });
    await page.focus('#r_ms');
    for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(300);
    let v = await E(() => { const simc = getRecommendation().key === 'simc'; return { target: parseFloat(document.getElementById('i_target_ms').value), ms: R[simc ? 'sMs' : 'lMs'], mode: document.getElementById(simc ? 's_stc_mode' : 's_lm').value }; });
    assert.ok(Math.abs(v.ms - v.target) < 0.01 && v.mode === 'custom', `slider target reached: ${JSON.stringify(v)}`);
    const lat = await E(() => new Promise((res) => {
      const el = document.getElementById('r_ms'), t0 = performance.now(), before = R.lam;
      el.value = 1.45; el.dispatchEvent(new Event('input'));
      const poll = () => { if (R.lam !== before) { el.dispatchEvent(new Event('change')); res(performance.now() - t0); } else requestAnimationFrame(poll); };
      requestAnimationFrame(poll);
    }));
    assert.ok(lat < 400, `slider update latency ${lat.toFixed(0)} ms`);
    console.log(`  slider update latency ${lat.toFixed(0)} ms`);
    // unreachable target: the slider returns to the reachable Ms after release
    v = await E(() => new Promise((res) => { const el = document.getElementById('r_ms'); el.value = 1.95; el.dispatchEvent(new Event('input')); el.dispatchEvent(new Event('change')); setTimeout(() => res({ slider: parseFloat(el.value), ms: R[getRecommendation().key === 'simc' ? 'sMs' : 'lMs'], txt: document.getElementById('msSliderVal').textContent }), 250); }));
    assert.ok(Math.abs(v.slider - v.ms) < 0.011 && v.ms < 1.6, `unreachable target snaps back: ${JSON.stringify(v)}`);
    // |S| / |T| view: peak = Ms
    v = await E(() => { setStep('3'); setBodeView('sens'); return { s: SENS_LAST, lMs: R.lMs, sMs: R.sMs }; });
    assert.ok(Math.abs(v.s.l.ms / v.lMs - 1) < 0.005 && Math.abs(v.s.s.ms / v.sMs - 1) < 0.005, `sensitivity peaks match Ms: ${JSON.stringify(v)}`);
    await E(() => setBodeView('bode'));
    // set-point weight and iSIMC rows
    v = await E(() => { loadTpl(4); document.getElementById('s_stc_mode').value = 'auto'; document.getElementById('i_T').value = 120; document.getElementById('i_tau').value = 5; document.getElementById('i_scan').value = 0.5; document.getElementById('s_objective').value = 'load'; calc(); setStep('2'); // Ts 0.5 s: SIMC's sampled GM stays clearly above 3
      return { spw: document.getElementById('spwBox').innerText, rows: [...document.querySelectorAll('#compBody tr')].map((r) => r.cells[0].innerText) }; });
    assert.ok(/b = 0\.\d\d/.test(v.spw), `set-point weight shown: ${v.spw.slice(0, 80)}`);
    assert.ok(v.rows.some((r) => /iSIMC PI/.test(r)) && v.rows.some((r) => /iSIMC PID/.test(r)), 'iSIMC rows in the comparison');
    // noise: the derivative's noise gain is counted (Lambda IMC-PID on the heat exchanger), and the
    // recommendation moves to the method that does not chatter
    v = await E(() => { loadTpl(4); document.getElementById('s_objective').value = 'balanced'; document.getElementById('s_usepid').value = 'yes'; document.getElementById('i_pvnoise').value = 1; calc();
      const w = [...document.querySelectorAll('#warnBox .eb,#warnBox .wb')].map((x) => x.innerText).find((x) => /噪声|noise/i.test(x)) || '';
      return { pid: opNoiseChatter(R.lKc, R.lTi, R.lTd, R).pp, kc: R.lKc, td: R.lTd, rec: getRecommendation().key, w }; });
    assert.ok(v.td > 0 && v.pid > 3 * v.kc, `derivative noise gain counted: ${v.pid.toFixed(1)} % vs |Kc|·band ${v.kc.toFixed(2)} %`);
    assert.ok(v.rec === 'simc' && /OP/.test(v.w), `the chattering PID loses the recommendation (${v.rec}; ${v.w.slice(0, 50)})`);
    await E(() => { document.getElementById('s_usepid').value = 'no'; document.getElementById('i_pvnoise').value = ''; calc(); });
    // averaging level card
    v = await E(() => { document.getElementById('s_obj').value = 'avg'; objChg(); document.getElementById('i_avgki').value = -0.005; document.getElementById('i_avgdpv').value = 20; document.getElementById('i_avgdop').value = 50; calc(); setStep('3');
      return { disp: getComputedStyle(document.getElementById('avgCard')).display, txt: document.getElementById('avgBox').innerText }; });
    assert.ok(v.disp !== 'none' && /0\.736/.test(v.txt) && /1\.47/.test(v.txt), `averaging-level check: ${v.txt.slice(0, 120)}`);
    // test design
    v = await E(() => { loadTpl(4); setStep('1'); tdFillFromModel(); return document.getElementById('tdBox').innerText; });
    assert.ok(/ΔOP = [\d.]+ %/.test(v) && /PRBS/.test(v), `test design: ${v.slice(0, 80)}`);
    // cross-validation on a two-step record
    v = await E(() => {
      const L = ['time,pv,op']; let x = 0, s = 7; const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff - 0.5; }; const hist = [];
      for (let t = 0; t <= 1300; t++) { const op = t < 100 ? 50 : (t < 700 ? 60 : 45), u = (op - 50) / 100; hist.push(x); L.push(t + ',' + (40 + (t >= 5 ? hist[t - 5] : 0) * 100 + 0.1 * rnd()).toFixed(4) + ',' + op); x = 0.8 * u + (x - 0.8 * u) * Math.exp(-1 / 40); }
      parseCSV(L.join('\n')); document.getElementById('i_fit_pre_start').value = 0; setTimeField('i_fit_resp_end', 650); runCSVFit(); xvAuto();
      return { txt: document.getElementById('xvResult').innerText, ok: !!document.querySelector('#xvResult .sb'), shown: !document.getElementById('xvCv').hidden };
    });
    assert.ok(v.ok && v.shown && /R²/.test(v.txt), `cross-validation passes on the second step: ${v.txt.slice(0, 80)}`);
    // before/after data from an .xlsx file
    await E(() => { setStep('4'); VAL_IMPORT_TO = 'before'; });
    await page.setInputFiles('#valFile', path.join(__dirname, '..', 'fixtures', 'step-test.xlsx'));
    await page.waitForFunction(() => document.getElementById('i_val_before').value.split('\n').length >= 5, null, { timeout: 5000 });
    v = await E(() => ({ rows: document.getElementById('i_val_before').value.split('\n').length, dt: document.getElementById('i_val_dt').value, note: document.getElementById('valImportNote').textContent }));
    assert.ok(v.rows >= 50 && Math.abs(parseFloat(v.dt) - 2) < 1e-9, `xlsx import into the before-tuning record: ${JSON.stringify(v)}`);
    // English: new cards free of Chinese
    const cjk = await E(() => {
      if (L !== 'en') toggleLang(); setStep('all');
      const ids = ['testDesignCard', 'identCard', 'recCard', 'resCard', 'compCard', 'bodeCard', 'inpCard'];
      const txt = ids.map((id) => document.getElementById(id).innerText).join('\n');
      document.getElementById('s_obj').value = 'avg'; objChg(); calc();
      const avg = document.getElementById('avgCard').innerText;
      toggleLang();
      return [...new Set((txt + avg).match(/[一-鿿]+/g) || [])];
    });
    assert.deepEqual(cjk, [], `English mode: no Chinese on the v1.5.0 cards (${cjk.join(' ')})`);
    noErrors(logs, 'v1.5.0 features');
  } finally { await browser.close(); }
};
