// v1.7.2 in the real page (CODE_REVIEW_V1.7.1.md ROI items 3-5, 7-13, 15). Truth values come from
// independent hand calculations or an independent frequency sweep, not from the tool's own functions.
module.exports = async ({ openPage, noErrors, assert, CJK }) => {
  const { browser, page, logs, E } = await openPage({ viewport: { width: 1280, height: 900 } });
  try {
    // ---- item 4: lambda presets of SOPDT + PID count from the raw dead time -------------------------
    let v = await E(() => {
      const set = (id, x) => { document.getElementById(id).value = String(x); };
      loadTpl(0); set('s_obj', 'sopdt'); objChg();
      set('i_dop', 10); set('i_opr', 100); set('i_dpv', 6); set('i_pvr', 100); set('i_T', 120); set('i_T2', 20); set('i_tau', 10);
      set('i_scan', 1); set('i_pvfilt', 0); set('s_usepid', 'yes'); set('s_dmode', 'pv'); set('s_lm', '3tau'); lmChg(); calc();
      const pid = { lam: R.lam, tauRaw: R.tau_raw };
      set('s_usepid', 'no'); calc();
      return { pid, pi: { lam: R.lam, tau: R.tau } };
    });
    assert.ok(Math.abs(v.pid.lam - 3 * v.pid.tauRaw) < 1e-9, `SOPDT PID: lambda = 3 x raw dead time (${v.pid.lam} vs ${3 * v.pid.tauRaw})`);
    assert.ok(Math.abs(v.pi.lam - 3 * v.pi.tau) < 1e-9, 'SOPDT PI keeps the half-rule basis');

    // ---- item 3: as-found margins, integrating damping, robustness-map curve ---------------------------
    v = await E(() => {
      const set = (id, x) => { document.getElementById(id).value = String(x); };
      loadTpl(7); calc();                                     // tank level (integrating)
      set('s_dcs_profile', 'isa'); set('i_asfound_kc', 1); set('i_asfound_ti', 400); set('i_asfound_td', 0);
      set('s_asfound_act', 'auto'); compareAsFound();
      const txt = document.getElementById('asFoundResult').innerText;
      const sel = selectedTuning();
      const zeta = 0.5 * Math.sqrt(Math.abs(1 * R.Kp) * 400);
      const rowsOk = /Ms/.test(txt) && /GM/.test(txt) && /PM/.test(txt);
      // a very short integral time on the integrator gives a clearly oscillatory as-found loop
      set('i_asfound_kc', 2); set('i_asfound_ti', 30); compareAsFound();
      const slow = /0\.\d+（< 0\.7）|< 0\.7/.test(document.getElementById('asFoundResult').innerText) || /\(< 0\.7\)/.test(document.getElementById('asFoundResult').innerText);
      setBodeView('rob');               // the as-found boundary is drawn on the robustness map
      const mapOk = !!document.getElementById('bodeCv') && /稳定边界/.test(document.getElementById('bodeLeg').innerText);
      return { rowsOk, zeta, Kp: R.Kp, slow, mapOk, txt: txt.slice(0, 400), selKc: sel.kc };
    });
    assert.ok(v.rowsOk, `as-found table shows Ms/GM/PM: ${v.txt}`);
    assert.ok(v.slow, 'integrating process with Ti = 30 s: slow-oscillation warning');
    assert.ok(v.mapOk, 'robustness map lists the as-found stability boundary');


    // ---- item 7: cascade with an integrating outer process (level-to-flow) ----------------------------
    v = await E(() => {
      const set = (id, x) => { document.getElementById(id).value = String(x); };
      set('ci_Kp', 0.5); set('ci_T', 20); set('ci_tau', 2); set('ci_meth', 'lambda');
      set('co_obj', 'ipdt'); set('co_Kp', 0.002); set('co_tau', 5); set('co_meth', 'lambda');
      calcCasc();
      const rows = [...document.querySelectorAll('#cascResult table tbody tr')].map((r) => [...r.cells].map((c) => c.innerText));
      return { rows, sim: CASC_SIM_CACHE ? { os: CASC_SIM_CACHE.os, st: CASC_SIM_CACHE.st, unstable: CASC_SIM_CACHE.unstable, complete: CASC_SIM_CACHE.complete } : null, txt: document.getElementById('cascResult').innerText };
    });
    // hand calculation: inner lambda = 3 x 2 = 6 -> Kc 5, Ti 20; outer tau_eff = 5 + (6 + 2) = 13, lambda = 39,
    // IPDT Lambda PI: Kc = (2*39+13)/(0.002*(39+13)^2) = 16.83, Ti = 2*39+13 = 91
    assert.ok(Math.abs(parseFloat(v.rows[0][1]) - 5) < 1e-3 && Math.abs(parseFloat(v.rows[1][1]) - 16.83) < 0.01 && Math.abs(parseFloat(v.rows[1][2]) - 91) < 0.01, `cascade IPDT outer rows ${JSON.stringify(v.rows)}`);
    assert.ok(v.sim && !v.sim.unstable && v.sim.complete && v.sim.os < 40 && v.sim.st > 0, `cascade IPDT outer simulation settles: ${JSON.stringify(v.sim)}`);
    assert.ok(/4\.8\d/.test(v.txt), 'separation ratio 39/8 = 4.88 shown');


    // ---- item 13: analyzer / discrete-measurement update period --------------------------------------
    v = await E(() => {
      const set = (id, x) => { document.getElementById(id).value = String(x); };
      loadTpl(4); set('i_scan', 1); set('i_ana', 10); calc();
      const tauRaw = R.tau_raw, fm = loopFreqModel(R).tau;
      const pv = SD.l.pv, dt = SD.l.dt; let k = 0; while (k < pv.length && Math.abs(pv[k]) < 0.01) k++;
      const warn = /分析仪|Analyzer/.test(document.getElementById('warnBox').innerText);
      const s = stateObject(); set('i_ana', 0); applyStateObject(s); const kept = +document.getElementById('i_ana').value;
      loadTpl(4); const reset = +document.getElementById('i_ana').value;
      return { tauRaw, fm, start: k * dt, dt, warn, kept, reset };
    });
    assert.ok(Math.abs(v.tauRaw - 25.5) < 1e-9 && Math.abs(v.fm - 25.5) < 1e-9, `dead-time budget 20 + Ts/2 + Ta/2 = 25.5: ${v.tauRaw} / ${v.fm}`);
    assert.ok(Math.abs(v.start - 25) <= v.dt + 0.6, `simulated PV starts moving after tau + Ta/2 = 25 s (got ${v.start})`);
    assert.ok(v.warn && v.kept === 10 && v.reset === 0, `analyzer note shown, saved with the project, reset by a template: ${JSON.stringify(v)}`);

    // ---- item 9: feedforward realisable compensator and disturbance-response chart -------------------
    v = await E(() => {
      const set = (id, x) => { document.getElementById(id).value = String(x); };
      [['ff_Kp', 1.2], ['ff_Tp', 60], ['ff_taup', 10], ['ff_Kd', 0.6], ['ff_Td', 30], ['ff_taud', 20]].forEach(([i, x]) => set(i, x)); calcFF();
      const causal = document.getElementById('ffResult').innerText;
      set('ff_taud', 5); calcFF();
      return { causal, partial: document.getElementById('ffResult').innerText, canvas: !!document.getElementById('ffCv'), cache: { causal: FF_SIM_CACHE.causal, red: 1 - FF_SIM_CACHE.iaeFF / FF_SIM_CACHE.iaeNo } };
    });
    assert.ok(/可因果实现/.test(v.causal) && /G_ff ≈/.test(v.partial) && v.canvas && !v.cache.causal && v.cache.red > 0.1 && v.cache.red < 1, `feedforward panel: ${JSON.stringify(v.cache)}`);


    // ---- items 10, 11, 15: characterizer, spectrum / cross-correlation, relative gain array ----------
    v = await E(() => {
      setStep('tools');
      runRGA(); const rga = document.getElementById('rgaRes').innerText;
      runCharacterizer(); const ch = document.getElementById('charRes').innerText;
      specDemo(); runSpectrum(); const sp = document.getElementById('specRes').innerText;
      return { rga, ch, sp, shown: ['rgaCard', 'charCard', 'spectrumCard'].every((i) => document.getElementById(i).offsetParent !== null), cv: !document.getElementById('specCv').hidden };
    });
    assert.ok(v.shown && v.cv, 'the three new toolbox cards are visible in the toolbox step');
    assert.ok(/2\.286/.test(v.rga) && /相互作用强/.test(v.rga), `RGA of the example matrix: ${v.rga.slice(0, 120)}`);
    assert.ok(/最大\/最小/.test(v.ch) && /50|100/.test(v.ch), 'characterizer table shown');
    assert.ok(/40\.0|39\.\d/.test(v.sp) || /4\d\.\d/.test(v.sp), `demo spectrum peak near 40 s: ${v.sp.slice(0, 160)}`);
    assert.ok(/滞后 6|滞后 7|6\.\d|7\.\d/.test(v.sp), 'cross-correlation lag near 6 s shown');

    // ---- English: no Chinese in the as-found area ---------------------------------------------------
    const cjk = await E(() => { if (L !== 'en') toggleLang(); calcFF(); calcCasc(); compareAsFound(); runRGA(); runCharacterizer(); runSpectrum(); const t = ['asFoundResult', 'ffResult', 'cascResult', 'warnBox', 'rgaRes', 'charRes', 'specRes', 'rgaCard', 'charCard', 'spectrumCard'].map((i) => document.getElementById(i).innerText).join('\n'); toggleLang(); return [...new Set(t.match(/[一-鿿]+/g) || [])]; });
    assert.deepEqual(cjk, [], `English mode: no Chinese in the as-found result (${cjk.join(' ')})`);
    noErrors(logs, 'v1.7.2 features');
  } finally { await browser.close(); }
};
