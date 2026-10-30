// English mode must not leak Chinese: every TX.en string, the whole page (text, titles, placeholders,
// canvas labels, modals) over a sweep of templates, report, DCS blocks, wizards and exports, and the
// downloaded files. Allowed: the language button ("中文") and the filing number in the footer.
module.exports = async ({ openPage, noErrors, assert }) => {
  const { browser, page, logs, E } = await openPage();
  try {
    const res = await E(async () => {
      const re = /[　-〿㐀-鿿＀-￯]+/;
      const hits = {}; const errs = [];
      const note = (w, s) => { s = String(s); if (re.test(s)) hits[w + ' :: ' + (s.match(/.{0,30}[　-〿㐀-鿿＀-￯]+.{0,20}/) || [s])[0]] = 1; };
      const scan = (label) => {
        const w = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT); let n;
        while ((n = w.nextNode())) {
          if (n.nodeType === 3) { const p = n.parentElement; if (!p || /^(SCRIPT|STYLE|TEXTAREA)$/.test(p.tagName) || p.id === 'langBtn' || p.closest('#T_foot')) continue; note(label + ' #' + ((p.closest('[id]') || {}).id), n.nodeValue); }
          else for (const a of ['title', 'placeholder', 'aria-label', 'alt']) if (n.getAttribute && n.id !== 'langBtn') note(label + ' attr ' + a + ' #' + n.id, n.getAttribute(a) || '');
        }
        note(label + ' document.title', document.title);
      };
      const C = CanvasRenderingContext2D.prototype;
      for (const f of ['fillText', 'strokeText']) { const o = C[f]; C[f] = function (t) { note('canvas', t); return o.apply(this, arguments); }; }
      window.dl_file = (name, content) => { note('file name', name); note('file ' + name.replace(/_[^.]*\./, '_*.'), content); };
      window.uiAlert = (m) => note('alert', m); window.uiConfirm = (m) => note('confirm', m); window.uiShowText = (a, b) => { note('text', a); note('text', b); };
      const ok = (label, fn) => { try { fn(); } catch (e) { errs.push(label + ': ' + e.message); } };
      if (L !== 'en') toggleLang();
      for (const k of Object.keys(TX.en)) if (k !== 'lang' && k !== 'foot') note('TX.en.' + k, typeof TX.en[k] === 'string' ? TX.en[k] : JSON.stringify(TX.en[k]));
      for (const k of Object.keys(TX.zh)) if (!(k in TX.en)) errs.push('missing English key ' + k);
      for (let i = 0; i < TEMPLATES.length; i++) {
        ok('tpl' + i, () => loadTpl(i));
        if (i % 2 === 0) for (const m of ['load', 'noise', 'combo', 'sp']) ok('test', () => setTest(m));
        ok('steps', () => setStep('all')); scan('tpl' + i);
        if (i % 3 === 0) { ok('pid', () => { document.getElementById('s_usepid').value = 'yes'; calc(); scan('pid' + i); document.getElementById('s_usepid').value = 'no'; calc(); }); for (const p of DCS_PROFILES) ok('dcs', () => { document.getElementById('s_dcs_profile').value = p.id; dcsProfileChg(); scan('dcs ' + p.id); }); document.getElementById('s_dcs_profile').value = 'isa'; dcsProfileChg(); }
        ok('report', () => { buildReport(); scan('report' + i); });
        for (const f of [expCSV, expSummary, expSummaryMd, copySummary, expPar, exportReportDoc, exportProject]) ok(f.name, () => f());
      }
      ok('casc', () => { calcCasc(); scan('casc'); }); ok('ff', () => { calcFF(); scan('ff'); }); ok('smith', () => { calcSmith(); scan('smith'); });
      ok('ratio', () => { calcRatio(); scan('ratio'); }); ok('split', () => { calcSplitRange(); scan('split'); }); ok('override', () => { calcOverride(); scan('override'); });
      ok('relay', () => { runRelayTest(); scan('relay'); }); ok('valve', () => { runValveTest(); scan('valve'); });
      for (const ex of ['flow', 'level', 'deadtime', 'drift']) ok('csv ' + ex, () => { document.getElementById('s_example').value = ex; loadExampleCSV(); scan('csv ' + ex); });
      ok('robust', () => { setStep('5'); renderMultiModel(); runRobustDesign(); scan('robust'); });
      await new Promise((r) => setTimeout(r, 1500)); scan('end');
      return { hits: Object.keys(hits), errs };
    });
    assert.deepEqual(res.errs, [], 'sweep errors');
    assert.deepEqual(res.hits, [], 'Chinese text in English mode');
    noErrors(logs, 'english purity');
  } finally { await browser.close(); }
};
