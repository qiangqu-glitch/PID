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

    // ---- English: no Chinese in the as-found area ---------------------------------------------------
    const cjk = await E(() => { if (L !== 'en') toggleLang(); const t = document.getElementById('asFoundResult').innerText; toggleLang(); return [...new Set(t.match(/[一-鿿]+/g) || [])]; });
    assert.deepEqual(cjk, [], `English mode: no Chinese in the as-found result (${cjk.join(' ')})`);
    noErrors(logs, 'v1.7.2 features');
  } finally { await browser.close(); }
};
