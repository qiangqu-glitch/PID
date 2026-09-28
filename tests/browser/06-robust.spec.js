// Multi-operating-point robust PI with the set-point weight b (and, v1.6.0, the robust PID): three operating points saved to the
// loop library, one PI with Ms, Mt ≤ 1.4 at every point, b with Msp ≤ 1.01, SP-step overshoot with b
// below that with b = 1 at every point, both plots drawn, b applied to the simulation, b in the
// report, as-found loading, English/minutes without Chinese except the loop's own point labels.
module.exports = async ({ openPage, noErrors, assert }) => {
  const { browser, page, logs, E } = await openPage({ viewport: { width: 1280, height: 900 } });
  try {
    for (const [lab, dpv, T, tau] of [['low', 6, 120, 20], ['mid', 9, 140, 22], ['high', 12, 180, 25]]) {
      await E(([lab, dpv, T, tau]) => { setStep('1'); loadTpl(1); document.getElementById('i_name').value = 'TIC-101'; document.getElementById('i_op_label').value = lab; document.getElementById('i_dpv').value = dpv; setTimeField('i_T', T); setTimeField('i_tau', tau); calc(); saveHist(); }, [lab, dpv, T, tau]);
      await page.waitForTimeout(100);
    }
    const r = await E(() => { setStep('5'); renderMultiModel(); runRobustDesign(); return { n: MM_LAST.rows.length, ms: MM_LAST.rows.map((q) => q.rob.Ms), bw: MM_LAST.bw, sp: MM_LAST.spSeries.map((s) => [s.osB, s.os1]),
      cv: ['mmCv', 'mmSpCv'].map((id) => !document.getElementById(id).hidden && document.getElementById(id).width > 0), txt: document.getElementById('mmResult').innerText }; });
    assert.equal(r.n, 3, 'three operating points');
    assert.ok(Math.max(...r.ms) <= 1.4 + 0.005, `Ms ≤ 1.4 at every point (${r.ms.map((v) => v.toFixed(3))})`);
    assert.ok(r.bw.b > 0 && r.bw.b < 1 && r.bw.msp <= 1.01 + 1e-9 && r.bw.msp1 > 1.1, `set-point weight ${JSON.stringify(r.bw)}`);
    r.sp.forEach(([ob, o1], i) => assert.ok(ob < o1, `point ${i}: overshoot with b ${ob.toFixed(1)} % < with b = 1 ${o1.toFixed(1)} %`));
    assert.deepEqual(r.cv, [true, true], 'load and set-point plots drawn');
    assert.ok(/b = 0\.\d\d/.test(r.txt) && /超前/.test(r.txt), 'b and the lead-lag configuration advice shown');
    const beta = await E(() => { [...document.querySelectorAll('#mmResult button')].find((x) => /β/.test(x.textContent)).click(); return [+document.getElementById('i_spbeta').value, R.simCfg.beta, MM_LAST.bw.b]; });
    assert.ok(beta[0] === beta[2] && beta[1] === beta[2], 'b applied as the simulation SP weight');
    assert.ok(await E(() => { buildReport(); return /b 0\.\d\d \(Msp/.test(document.getElementById('reportView').innerText); }), 'b in the report');
    const af = await E(() => { mmLoadAsFound(); return { step: CUR_STEP, kc: +document.getElementById('i_asfound_kc').value }; });
    assert.ok(af.step === '4' && af.kc > 0, 'robust PI loaded into the as-found comparison');
    // robust PID (v1.6.0): same constraint at every point, more integral gain than the PI, Td shown,
    // in the report and in the as-found comparison
    const pid = await E(() => { setStep('5'); document.getElementById('s_mm_ctrl').value = 'pid'; runRobustDesign();
      return { pid: MM_LAST.pid, td: MM_LAST.rob.td, ki: MM_LAST.rob.ki, kiPI: MM_LAST.robPI.ki, ms: MM_LAST.rows.map((q) => q.rob.Ms), txt: document.getElementById('mmResult').innerText }; });
    assert.ok(pid.pid && pid.td > 0 && pid.ki > 1.3 * pid.kiPI, `robust PID: Td ${pid.td}, ki ${pid.ki} vs PI ${pid.kiPI}`);
    assert.ok(Math.max(...pid.ms) <= 1.4 + 0.005, `PID Ms ≤ 1.4 at every point (${pid.ms.map((v) => v.toFixed(3))})`);
    assert.ok(/鲁棒 PID/.test(pid.txt) && /Td = /.test(pid.txt) && /积分增益 ×/.test(pid.txt), 'PID result and the comparison with the PI shown');
    assert.ok(await E(() => { buildReport(); return /多工况鲁棒 PID/.test(document.getElementById('reportView').innerText); }), 'robust PID in the report');
    assert.ok(await E(() => { mmLoadAsFound(); return +document.getElementById('i_asfound_td').value > 0; }), 'robust PID Td loaded into the as-found comparison');
    const en = await E(() => { setStep('5'); setTimeUnit('min'); if (L !== 'en') toggleLang(); const txt = document.getElementById('multiModelCard').innerText; return [...new Set(txt.match(/[一-鿿]+/g) || [])]; });
    assert.deepEqual(en, [], 'English mode (minutes): no Chinese in the robust-design card');
    const before = await E(() => { setStep('1'); document.getElementById('s_example').value = 'temp'; loadExampleCSV(); return document.getElementById('fitCv').toDataURL().length; });
    const after = await E(() => { toggleLang(); return document.getElementById('fitCv').toDataURL().length; });
    assert.notEqual(before, after, 'the fit chart is redrawn in the new language');
    await E(() => { setTimeUnit('s'); });
    noErrors(logs, 'robust');
  } finally { await browser.close(); }
};
