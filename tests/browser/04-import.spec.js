// Data import: an .xlsx workbook through the file input (sheet choice, date-time cells), an Excel block
// pasted with Ctrl+V (displayed date-times, thousands separators), the paste dialog, time stamps
// without seconds reported, a paste into an input field left alone, and card deep links (#cardId).
const path = require('node:path');
module.exports = async ({ openPage, noErrors, near, until, assert }) => {
  const { browser, page, logs, E } = await openPage({ viewport: { width: 1280, height: 900 } });
  try {
    await E(() => setStep('1'));
    await page.setInputFiles('#csvFile', path.join(__dirname, '..', 'fixtures', 'step-test.xlsx'));
    await until(page, () => FIT && FIT.Kp);
    const x = await E(() => ({ K: FIT.Kp, T: FIT.T, tau: FIT.tau, model: FIT.modelKey, boxHidden: document.getElementById('xlsxSheetBox').hidden, n: document.getElementById('s_xlsx_sheet').options.length, sel: document.getElementById('s_xlsx_sheet').value, dt: document.getElementById('csvSampleInterval').textContent }));
    assert.equal(x.model, 'fopdt'); near(x.K, 0.8, 0.01, 'Kp from .xlsx'); near(x.T, 40, 1.5, 'T'); near(x.tau, 6, 0.6, 'tau');
    assert.ok(!x.boxHidden && x.n === 2 && x.sel === '1', 'sheet selector: the notes sheet is skipped');
    assert.ok(/2\.0/.test(x.dt), 'sample interval from the date-time cells');
    await page.selectOption('#s_xlsx_sheet', '0');
    assert.ok(await E(() => !document.getElementById('uiModal').hidden), 'too few rows on the notes sheet → message');
    await E(() => uiModalClose());
    // Ctrl+V of an Excel block: "2026/9/27 10:00:00" date-times, "1,020.0" thousands separators
    const tsv = await E(() => {
      const L = ['时间\tPV\tOP\tSP'], pad = (v) => String(v).padStart(2, '0');
      for (let i = 0; i <= 300; i++) {
        const t = 2 * i, te = t - 100 - 8, pv = 30 + (te > 0 ? 12 * (1 - Math.exp(-te / 60)) : 0), s = 36000 + t;
        L.push(`2026/9/27 ${Math.floor(s / 3600)}:${pad(Math.floor(s % 3600 / 60))}:${pad(s % 60)}\t${pv.toFixed(3)}\t${t >= 100 ? '1,020.0' : '1,000.0'}\t50`);
      }
      return L.join('\r\n');
    });
    await E((txt) => { FIT = null; const dt = new DataTransfer(); dt.setData('text/plain', txt); document.getElementById('dropZone').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })); }, tsv);
    await until(page, () => FIT && FIT.Kp);
    const p = await E(() => ({ dOP: FIT.dOP, T: FIT.T, tau: FIT.tau, boxHidden: document.getElementById('xlsxSheetBox').hidden }));
    assert.ok(p.dOP === 20 && p.boxHidden, `pasted block: ${JSON.stringify(p)}`); near(p.T, 60, 1, 'T from the pasted block'); near(p.tau, 8, 0.5, 'tau');
    // the paste dialog, with minute-resolution time stamps: duplicates are dropped and reported
    const coarse = tsv.split('\r\n').map((l, i) => (i === 0 ? l : l.replace(/^(\S+ \d+:\d+):\d+/, '$1'))).join('\n');
    await page.click('#T_pastebtn'); await page.waitForSelector('#uiModalText');
    await page.fill('#uiModalText', coarse); await page.click('#uiModalOk'); await page.waitForTimeout(300);
    assert.ok(/290/.test(await E(() => document.getElementById('csvSampleInterval').textContent)), 'duplicate time stamps reported');
    await E(() => uiModalClose());
    const fp = await E(() => { const n = CSV_RAW.rows.length, dt = new DataTransfer(); dt.setData('text/plain', 'a\nb\nc\nd\ne\nf\ng\nh\ni\nj\nk\nl'); const ev = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }); document.getElementById('i_csv_opr').dispatchEvent(ev); return { prevented: ev.defaultPrevented, same: CSV_RAW.rows.length === n }; });
    assert.ok(!fp.prevented && fp.same, 'a paste into a field is an ordinary paste');
    noErrors(logs, 'import');
    const p2 = await browser.newPage();
    await p2.goto(page.url().split('#')[0] + '#cascCard'); await p2.waitForTimeout(600);
    const d = await p2.evaluate(() => ({ step: CUR_STEP, visible: document.getElementById('cascCard').offsetParent !== null }));
    assert.ok(d.step === 'tools' && d.visible, `deep link #cascCard: ${JSON.stringify(d)}`);
  } finally { await browser.close(); }
};
