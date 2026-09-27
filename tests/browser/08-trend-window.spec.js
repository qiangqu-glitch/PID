// Identification window dragged on the trend chart (v1.2.1): the window around the second OP move
// identifies that move, a double click restores the whole record, Shift-drag excludes a sensor glitch,
// and the same works with time inputs in minutes. Truth: K 0.8, T 40 s, τ 5 s.
module.exports = async ({ openPage, noErrors, near, assert }) => {
  const { browser, page, logs, E } = await openPage({ viewport: { width: 1280, height: 900 } });
  try {
    await E(() => {
      let s = 5; const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff - 0.5; }, rows = ['time,pv,op'];
      for (let t = 0; t <= 800; t++) {
        let y = 0; const x1 = t - 55, x2 = t - 405;
        if (x1 > 0) y += 8 * (1 - Math.exp(-x1 / 40)); if (x2 > 0) y += -4 * (1 - Math.exp(-x2 / 40));
        let pv = 40 + y + 0.04 * rnd(); if (t >= 150 && t <= 175) pv += 6;
        rows.push(t + ',' + pv.toFixed(4) + ',' + (t < 50 ? 50 : (t < 400 ? 60 : 55)));
      }
      setStep('1'); document.getElementById('s_csv_test').value = 'open'; parseCSV(rows.join('\n'));
    });
    const fit = () => E(() => ({ K: FIT.Kp, T: FIT.T, tau: FIT.tau, stepT: FIT.stepT, dOP: FIT.dOP, r2: FIT.r2 }));
    const geo = async () => E(() => { const cv = document.getElementById('csvTrendCv'); cv.scrollIntoView({ block: 'center' }); const r = cv.getBoundingClientRect(); return { x: r.left, y: r.top, h: r.height, g: TREND.geom }; });
    let b = await geo();
    const xAt = (tv) => b.x + b.g.ml + (tv - b.g.tMin) / (b.g.tMax - b.g.tMin) * b.g.pw, y = () => b.y + b.h / 2;
    const drag = async (a, z, shift) => { if (shift) await page.keyboard.down('Shift'); await page.mouse.move(xAt(a), y()); await page.mouse.down(); await page.mouse.move(xAt(z), y(), { steps: 5 }); await page.mouse.up(); if (shift) await page.keyboard.up('Shift'); };
    await drag(330, 800);
    let f = await fit();
    assert.equal(f.stepT, 400, 'the window identifies the second move'); near(f.dOP, -5, 1e-9, 'ΔOP'); near(f.K, 0.8, 0.04, 'K'); near(f.T, 40, 4, 'T'); near(f.tau, 5, 1, 'tau');
    await page.mouse.dblclick(xAt(600), y());
    assert.equal((await fit()).stepT, 50, 'double click restores the whole record');
    await drag(0, 390);
    assert.ok((await fit()).r2 < 0.95, 'the glitch spoils the fit');
    await drag(145, 180, true);
    f = await fit();
    assert.ok(f.r2 > 0.999, 'Shift-drag excludes the glitch'); near(f.K, 0.8, 0.02, 'K'); near(f.tau, 5, 1, 'tau');
    await E(() => setTimeUnit('min'));
    b = await geo();
    await drag(330, 800);
    f = await fit();
    assert.equal(f.stepT, 400, 'minutes mode: same window, same move'); near(f.T, 40, 4, 'T (s internally)');
    await E(() => setTimeUnit('s'));
    noErrors(logs, 'trend window');
  } finally { await browser.close(); }
};
