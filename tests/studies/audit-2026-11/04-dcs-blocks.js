const H = require('../../browser/helper.js');
(async () => {
  const { browser, E } = await H.openPage();
  const out = await E(() => {
    loadTpl(4); const res = [];
    const cases = [[2.5, 120, 0], [2.5, 120, 20], [0.8, 15, 3.75], [4, 600, 60], [1.3, 40, 12]];
    for (const [kc, ti, td] of cases) for (const p of DCS_PROFILES) {
      const v = dcsFromIsa(kc, ti, td, p); let back = null; if (v.ok) back = dcsToIsa(v.P, v.I, v.D, p);
      res.push({ id: p.id, form: p.form, gain: p.gain, iu: p.iu, du: p.du, kc, ti, td, v, back });
    }
    return res;
  });
  let bad = 0;
  for (const r of out) {
    const { kc, ti, td } = r; let P, I, D, ok = true;
    if (r.form === 'isa') { P = kc; I = ti; D = td; }
    else if (r.form === 'ser') { if (ti < 4 * td) ok = false; else { const s = Math.sqrt(1 - 4 * td / ti); I = ti / 2 * (1 + s); D = ti / 2 * (1 - s); P = kc * I / ti; } }
    else { P = kc; I = kc / ti; D = kc * td; }
    if (!ok) { if (r.v.ok) { bad++; console.log('expected not-ok', r.id, kc, ti, td, r.v); } continue; }
    // independent equivalence check by frequency response
    const w = 0.37 / Math.sqrt(ti * Math.max(td, 1)), isa = [kc, kc * (td * w - 1 / (ti * w))];
    let eq; if (r.form === 'ser') { const a = [1, -1 / (I * w)], b = [1, D * w]; eq = [P * (a[0] * b[0] - a[1] * b[1]), P * (a[0] * b[1] + a[1] * b[0])]; } else if (r.form === 'par') eq = [P, D * w - I / w]; else eq = isa;
    if (Math.hypot(eq[0] - isa[0], eq[1] - isa[1]) > 1e-9 * Math.hypot(isa[0], isa[1])) { bad++; console.log('oracle self-check failed', r.id); }
    let eP = r.gain === 'pb' ? 100 / P : P, eI, eD = r.du === 'min' ? D / 60 : D;
    if (r.form === 'par') eI = r.iu === 'min' ? I * 60 : I; else if (r.iu === 'rpm') eI = 60 / I; else eI = r.iu === 'min' ? I / 60 : I;
    const rel = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1e-12, Math.abs(b));
    if (!r.v.ok || !rel(r.v.P, eP) || !rel(r.v.I, eI) || !rel(r.v.D, eD)) { bad++; console.log('MISMATCH', r.id, { kc, ti, td }, r.v, { eP, eI, eD }); }
    if (!r.back || !rel(r.back.kc, kc) || !rel(r.back.ti, ti) || Math.abs(r.back.td - td) > 1e-7 * Math.max(1, td)) { bad++; console.log('ROUNDTRIP', r.id, { kc, ti, td }, r.back); }
  }
  console.log('profiles x cases', out.length, 'bad', bad);
  await browser.close();
})();
