// Five-step workflow and deliverables: which cards each step shows, the "go to card" jump, the
// one-page report (sections, ≤ 2 printed A4 pages), the loop library in IndexedDB (no 10-entry cap,
// filter, survives a reload), project JSON export → import in a fresh browser, and English mode free
// of Chinese text across the whole page and the report.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
module.exports = async ({ openPage, noErrors, assert, CJK }) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pid-wf-'));
  const projPath = path.join(tmp, 'project.json');
  let { browser, page, logs, E } = await openPage();
  try {
    const vis = () => E(() => [...document.querySelectorAll('.wrap > .card')].filter((c) => c.offsetParent !== null).map((c) => c.id));
    const s1 = await vis();
    assert.ok(s1.includes('identCard') && !s1.includes('dcsCard'), 'step 1 shows the data cards only');
    assert.ok(await E(() => { setStep('2'); return !document.getElementById('stepHint').hidden; }), 'step 2 without a result shows the hint');
    await E(() => { setStep('1'); loadTpl(4); });
    assert.ok(/TIC|FIC|LIC|PIC|\S/.test(await E(() => document.getElementById('sumBar').innerText)), 'summary bar after a result');
    for (const k of ['3', '4', '5', 'tools']) { await E((k) => setStep(k), k); assert.ok((await vis()).length > 0, `step ${k} shows cards`); }
    assert.equal(await E(() => { setStep('tools'); gotoCard('dcsCard'); return CUR_STEP; }), '4', 'gotoCard switches to the owning step');
    // v1.5.0: robust-design charts hidden until a run (the global canvas{display:block} used to beat
    // the hidden attribute), the model set follows the current loop, step 4 opens with the block choice
    const mm = await E(() => { setStep('2'); return { hid: ['mmCv', 'mmSpCv'].map((id) => getComputedStyle(document.getElementById(id)).display), txt: document.getElementById('multiModelBox').innerText }; });
    assert.deepEqual(mm.hid, ['none', 'none'], 'robust-design charts are not shown before a run');
    assert.ok(/FOPDT/.test(mm.txt), 'the model set lists the current loop right after the calculation');
    assert.equal(await E(() => { setStep('4'); return [...document.querySelectorAll('.wrap > .card')].filter((c) => c.offsetParent !== null)[0].id; }), 'dcsCard', 'step 4 starts with the control-block selection');
    await E(() => { setStep('5'); document.getElementById('i_rep_plant').value = 'Unit 200'; document.getElementById('i_rep_tag').value = 'TIC-201'; document.getElementById('i_rep_eng').value = 'Q. Engineer'; buildReport(); });
    const secs = await E(() => [...document.querySelectorAll('#reportView h4')].length);
    assert.ok(secs >= 4, `report sections: ${secs}`);
    const nums = await E(() => [...document.querySelectorAll('#reportView h4')].map((h) => parseInt(h.textContent, 10)));
    assert.deepEqual(nums, nums.map((_, i) => i + 1), `report sections numbered 1..n without gaps: ${nums}`);
    await page.emulateMedia({ media: 'print' });
    const pdf = await page.pdf({ format: 'A4', margin: { top: '12mm', bottom: '12mm', left: '12mm', right: '12mm' } });
    const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
    assert.ok(pages >= 1 && pages <= 2, `report prints on ${pages} A4 page(s)`);
    await page.emulateMedia({ media: 'screen' });
    await E(() => { for (let i = 0; i < 12; i++) { document.getElementById('i_name').value = 'Loop ' + i; calc(); saveHist(); } });
    await page.waitForTimeout(300);
    const hist = await E(() => ({ n: readHist().length, backend: HIST_BACKEND }));
    assert.ok(hist.n >= 12 && hist.backend === 'idb', `loop library: ${JSON.stringify(hist)}`);
    await page.fill('#i_hist_filter', 'Loop 1');
    assert.ok(await E(() => document.querySelectorAll('#histBox .hist-item').length) >= 3, 'filter (Loop 1, 10, 11)');
    const [dl] = await Promise.all([page.waitForEvent('download'), E(() => exportProject())]);
    fs.copyFileSync(await dl.path(), projPath);
    const proj = JSON.parse(fs.readFileSync(projPath, 'utf8'));
    assert.ok(proj.history.length >= 12 && proj.current && proj.report.tag === 'TIC-201', 'project file contents');
    noErrors(logs, 'workflow');
  } finally { await browser.close(); }
  ({ browser, page, logs, E } = await openPage());
  try {
    await page.setInputFiles('#projFile', projPath);
    await page.waitForTimeout(400);
    await E(() => { const ok = document.getElementById('uiModalOk'); if (ok) ok.click(); });
    await page.waitForTimeout(400);
    const after = await E(() => ({ n: readHist().length, tag: document.getElementById('i_rep_tag').value }));
    assert.ok(after.n >= 12 && after.tag === 'TIC-201', `after import: ${JSON.stringify(after)}`);
    await page.reload(); await page.waitForTimeout(500);
    assert.ok(await E(() => readHist().length) >= 12, 'library survives a reload');
    // allowed: the language button and the ICP filing number in the footer (a registration ID)
    const cjk = await E(() => { loadTpl(4); if (L !== 'en') toggleLang(); setStep('all'); buildReport(); const f = document.getElementById('T_foot'); f.hidden = true; const m = [...new Set(document.body.innerText.match(/[\u4e00-\u9fff]+/g) || [])]; f.hidden = false; return m; });
    assert.deepEqual(cjk.filter((w) => w !== '中文'), [], 'English mode shows no Chinese (a template loop name follows the language)');
    assert.ok(await E(() => /沪ICP备\d+号/.test(document.getElementById('T_foot').innerText)), 'ICP filing number shown');
    noErrors(logs, 'import');
  } finally { await browser.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
};
