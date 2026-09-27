// Phone width (390 px): no horizontal page scroll with the trend chart, the fit chart, the routine
// identification result and the robust-design plots on screen.
module.exports = async ({ openPage, noErrors, until, assert }) => {
  const { browser, page, logs, E } = await openPage({ viewport: { width: 390, height: 844 } });
  try {
    const overflow = () => E(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    await E(() => { setTimeUnit('min'); setStep('1'); document.getElementById('s_example').value = 'temp'; loadExampleCSV(); });
    assert.ok(await overflow() <= 0, 'step 1 with the trend and fit charts');
    assert.ok(await E(() => document.getElementById('csvTrendCv').getBoundingClientRect().width) <= 390, 'trend chart fits');
    await E(() => { document.getElementById('s_example').value = 'routine'; loadExampleCSV(); });
    await until(page, () => FIT && FIT.testMode === 'routine' && !RT_PENDING);
    assert.ok(await overflow() <= 0, 'routine result');
    await E(() => { useFit(); document.getElementById('i_name').value = 'TIC-7'; calc(); saveHist(); setStep('5'); document.getElementById('i_mm_kp').value = 1.2; setTimeField('i_mm_t1', 150); setTimeField('i_mm_tau', 25); document.getElementById('i_mm_label').value = 'high'; mmAddModel(); runRobustDesign(); });
    assert.ok(await overflow() <= 0, 'robust design with both plots');
    for (const st of ['2', '3', '4', 'tools']) { await E((st) => setStep(st), st); assert.ok(await overflow() <= 0, `step ${st}`); }
    noErrors(logs, 'mobile');
  } finally { await browser.close(); }
};
