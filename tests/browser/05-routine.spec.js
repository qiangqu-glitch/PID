// Identification from routine operating data (v1.3.0) — now in a Web Worker (v1.4.0): busy state,
// result identical to the synchronous fallback, only the latest of several quick runs applied, a run
// cancelled by switching to an open-loop fit, the exhaustive refit note; no SP excitation refused;
// a 12 h record identified from SP-event segments; the NSS drift example.
module.exports = async ({ openPage, noErrors, near, until, assert }) => {
  const { browser, page, logs, E } = await openPage({ viewport: { width: 1280, height: 900 } });
  const K = () => E(() => FIT.candidates.find((c) => c.model === FIT.modelKey).K);
  try {
    const b = await E(() => { setStep('1'); FIT = null; document.getElementById('s_example').value = 'routine'; loadExampleCSV(); return { busy: !document.getElementById('csvBusy').hidden, fit: FIT }; });
    assert.ok(b.busy && b.fit === null, 'the routine fit runs in the background');
    await until(page, () => FIT && FIT.testMode === 'routine' && !RT_PENDING);
    near(await K(), 0.614, 0.002, 'routine example Kp');
    assert.ok(await E(() => !!RT_WORKER && !RT_WORKER_FAILED && document.getElementById('csvBusy').hidden), 'worker used, busy cleared');
    assert.ok(await E(() => FIT.useAllowed && FIT.routine.xcPos === 'ok' && FIT.routine.selfReg === true), 'usable, validated');
    const r = await E(async () => {
      let renders = 0; const orig = renderFitResult; window.renderFitResult = function () { renders++; return orig.apply(this, arguments); };
      for (const e of [2400, 3000, 3600]) { setTimeField('i_fit_pre_start', 0); setTimeField('i_fit_resp_end', e); CSV_WINDOW_READY = true; runCSVFit(); }
      await new Promise((ok) => { const iv = setInterval(() => { if (!RT_PENDING) { clearInterval(iv); ok(); } }, 50); });
      window.renderFitResult = orig; return { renders, end: FIT.win.respEnd };
    });
    assert.deepEqual(r, { renders: 1, end: 3600 }, 'only the last of three quick runs is applied');
    await E(() => { FIT.lsNote = null; lsFitFOPDT(); });
    await until(page, () => FIT && FIT.lsNote);
    const sw = await E(async () => { runCSVFit(); const pend = !!RT_PENDING; document.getElementById('s_csv_test').value = 'open'; csvTestModeChanged(); runCSVFit(); await new Promise((ok) => setTimeout(ok, 3000)); return { pend, mode: FIT.testMode, pending: !!RT_PENDING }; });
    assert.deepEqual(sw, { pend: true, mode: 'open', pending: false }, 'a pending routine run is cancelled by an open-loop fit');
    const syncK = await E(async () => { document.getElementById('s_csv_test').value = 'routine'; csvTestModeChanged(); CSV_WINDOW_READY = false; RT_WORKER = null; RT_WORKER_FAILED = true; FIT = null; runCSVFit();
      await new Promise((ok) => { const iv = setInterval(() => { if (FIT && FIT.testMode === 'routine') { clearInterval(iv); ok(); } }, 50); }); RT_WORKER_FAILED = false; return FIT.candidates.find((c) => c.model === FIT.modelKey).K; });
    near(syncK, 0.614, 0.002, 'synchronous fallback gives the same Kp');
    // a window without SP moves → no external excitation → refused with a message
    await E(() => { setTimeField('i_fit_pre_start', 0); setTimeField('i_fit_resp_end', 1700); CSV_WINDOW_READY = true; runCSVFit(); });
    await until(page, () => !RT_PENDING);
    assert.ok(await E(() => !document.getElementById('uiModal').hidden), 'no SP excitation → refused');
    await E(() => { uiModalClose(); resetFitWindow(); });
    // 12 h of 1 s data with three SP moves: segmented at a fine step
    await E(() => {
      let s = 103; const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff - 0.5; }, g = () => { let q = 0; for (let i = 0; i < 12; i++) q += rnd(); return q; };
      const buf = new Array(10).fill(0), a = Math.exp(-1 / 60), inn = Math.sqrt(1 - 0.995 * 0.995), L = ['time,pv,op,sp'];
      let x = 0, u = 50, sp = 50, eP = NaN, d = 0;
      for (let k = 0; k <= 43200; k++) {
        if (k === 9000) sp += 5; if (k === 21000) sp -= 4; if (k === 33000) sp += 3;
        d = 0.995 * d + inn * g(); const pv = 50 + x + 0.05 * g(), e = sp - pv; if (!isFinite(eP)) eP = e;
        u += 2 * (e - eP) + 2 / 60 * e; eP = e; L.push(k + ',' + pv.toFixed(4) + ',' + u.toFixed(3) + ',' + sp);
        buf.push(u - 50 + d); x = a * x + (1 - a) * 0.8 * buf.shift();
      }
      document.getElementById('s_csv_test').value = 'routine'; FIT = null; parseCSV(L.join('\n'));
    });
    await until(page, () => FIT && FIT.testMode === 'routine' && !RT_PENDING);
    const sg = await E(() => ({ seg: FIT.routine.seg && FIT.routine.seg.n, h: FIT.routine.h, K: FIT.candidates.find((c) => c.model === FIT.modelKey).K, tau: FIT.tau, use: FIT.useAllowed, note: /拼接/.test(document.getElementById('fitMsg').innerText) }));
    assert.ok(sg.seg === 3 && sg.h <= 4 && sg.use && sg.note, `segmented: ${JSON.stringify(sg)}`); near(sg.K, 0.8, 0.04, 'Kp (12 h record)'); near(sg.tau, 10, 1.5, 'tau');
    // NSS: the drifting example, with and without the baseline model
    await E(() => { document.getElementById('s_example').value = 'drift'; loadExampleCSV(); });
    const on = await E(() => ({ K: FIT.Kp, T: FIT.T, tau: FIT.tau, nss: !!FIT.nss }));
    await page.selectOption('#s_csv_nss', 'off');
    const off = await E(() => ({ K: FIT.Kp, nss: !!FIT.nss }));
    await page.selectOption('#s_csv_nss', 'auto');
    assert.ok(on.nss && !off.nss, 'NSS chosen automatically'); near(on.K, 0.6, 0.02, 'NSS Kp'); near(on.T, 120, 6, 'NSS T'); near(on.tau, 20, 2, 'NSS tau');
    assert.ok(Math.abs(off.K - 0.6) > 0.2, 'without NSS the drift biases Kp');
    noErrors(logs, 'routine');
  } finally { await browser.close(); }
};
