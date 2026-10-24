// v1.7.0 in the real page: quick-tuning card loads a template and shows the recommended block
// values; the range/unit check flags an EU-vs-% gain and stays quiet on a normal loop; the valve
// test reports dead band; the report carries the MOC record and exports a Word file; English mode
// shows no Chinese in the new cards.
module.exports = async ({ openPage, noErrors, assert }) => {
  const { browser, page, logs, E } = await openPage({ viewport: { width: 1280, height: 900 } });
  try {
    let v = await E(() => { setStep('1'); const s = document.getElementById('s_quick_tpl'); s.value = '4'; quickLoad();
      return { opts: s.options.length, res: document.getElementById('quickRes').innerText, step: CUR_STEP,
        san: document.getElementById('sanityBox').innerText, vis: document.getElementById('quickCard').classList.contains('step-hidden') }; });
    assert.equal(v.opts, 14, 'template options + placeholder');
    assert.ok(/Kc|增益|Gain/.test(v.res) && /Ms/.test(v.res), `quick result shows settings: ${v.res}`);
    assert.ok(v.step === '2' && !v.vis, 'quick card visible in step 2 after calculation');
    assert.ok(/未发现量程或单位异常/.test(v.san), `normal loop passes the check: ${v.san}`);
    v = await E(() => { const s = (id) => document.getElementById(id); s('i_dop').value = 5; s('i_dpv').value = 60; calc();
      return document.getElementById('sanityBox').innerText; });
    assert.ok(/归一化过程增益 Kp = 12/.test(v), `EU vs % flagged: ${v}`);
    v = await E(() => { setStep('tools'); runValveTest(); return document.getElementById('vtRes').innerText; });
    assert.ok(/0\.70* %/.test(v) && /0\.5–1 %/.test(v), `valve test result: ${JSON.stringify(v.slice(-400))}`);
    v = await E(() => { setStep('5'); document.getElementById('i_rep_moc').value = 'MOC-2026-017'; document.getElementById('i_rep_reason').value = '<b>液位振荡</b>';
      buildReport(); let got = null; const orig = window.dl_file; window.dl_file = (n, c, t) => { got = { n, t, len: c.length, moc: c.includes('MOC-2026-017'), esc: c.includes('&lt;b&gt;') }; };
      exportReportDoc(); window.dl_file = orig; return { rep: document.getElementById('reportView').innerText, got }; });
    assert.ok(/变更记录与回退/.test(v.rep) && /MOC-2026-017/.test(v.rep) && /未录入原参数/.test(v.rep), 'MOC section in report');
    assert.ok(v.got && /\.doc$/.test(v.got.n) && v.got.t === 'application/msword' && v.got.moc && v.got.esc, `Word export: ${JSON.stringify(v.got)}`);
    const cjk = await E(() => { toggleLang(); const txt = ['quickCard', 'sanityCard', 'valveCard', 'reportCard'].map((id) => document.getElementById(id).innerText).join(' '); toggleLang();
      return [...new Set(txt.match(/[一-鿿]+/g) || [])].filter((w) => !['液位振荡', '换热器出口温度'].includes(w)); }); // user-entered text excluded
    assert.deepEqual(cjk, [], `English mode: no Chinese in new cards (${cjk.join(' ')})`);
    noErrors(logs, 'v1.7.0 features');
  } finally { await browser.close(); }
};
