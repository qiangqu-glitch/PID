const O = require('./01-formulas-margins.js'); const { C, add, mul, div, abs, expj, plant, H } = O;
// approx: discrete controller exactly, plant with ZOH frequency response (no aliases), w <= pi/h
function approxMs(m, c, h) {
  let Ms = 0; const n = 4000, wN = Math.PI / h, wlo = wN * 1e-5;
  for (let i = 0; i < n; i++) {
    const w = Math.exp(Math.log(wlo) + (Math.log(wN) - Math.log(wlo)) * i / (n - 1)), s = C(0, w);
    const h0 = div(add(C(1), mul(C(-1), expj(-w * h))), mul(s, C(h))), zi = expj(-w * h);
    let cd = C(1);
    if (c.Ti > 0) cd = add(cd, div(C(h / c.Ti), add(C(1), mul(C(-1), zi))));
    if (c.Td > 0) { const Tf = c.Td / c.N; cd = add(cd, div(mul(C(c.Td), add(C(1), mul(C(-1), zi))), add(C(Tf + h), mul(C(-Tf), zi)))); }
    const L = mul(mul(mul(C(c.Kc), cd), plant(m, s)), h0), S = 1 / abs(add(C(1), L)); if (S > Ms) Ms = S;
  }
  return Ms;
}
(async () => {
  const { browser, E } = await H.openPage();
  const rows = [];
  for (const obj of ['fopdt', 'ipdt', 'sopdt']) for (const pid of [false, true]) for (const rT of (process.env.FULL ? [0.1, 0.3, 1] : [0.3])) for (const rS of [0.1, 0.25, 0.5, 1, 2]) for (const lm of ['1tau', '3tau']) {
    const tau = 10, T1 = tau / rT, T2 = T1 * 0.3, Ts = rS * tau, N = 10, K = obj === 'ipdt' ? 0.01 : 1;
    const r = await E((c) => {
      const set = (id, v) => { document.getElementById(id).value = String(v); };
      loadTpl(0); set('s_obj', c.obj); objChg();
      if (c.obj === 'ipdt') { set('i_ki', c.K); set('i_iptau', c.tau); } else { set('i_dop', 10); set('i_opr', 100); set('i_dpv', 10 * c.K); set('i_pvr', 100); set('i_T', c.T1); set('i_tau', c.tau); if (c.obj === 'sopdt') set('i_T2', c.T2); }
      set('s_usepid', c.pid ? 'yes' : 'no'); set('s_dmode', 'pv'); set('i_dfilt', c.N); set('i_scan', c.Ts); set('i_pvfilt', 0);
      set('s_lm', c.lm); set('s_stc_mode', 'auto'); lmChg(); calc();
      if (!R) return { err: document.getElementById('errMsg').textContent };
      return { lKc: R.lKc, lTi: R.lTi, lTd: R.lTd, lMs: R.lMs, sKc: R.sKc, sTi: R.sTi, sTd: R.sTd, sMs: R.sMs, lOS: R.lOS, sOS: R.sOS };
    }, { obj, pid, T1, T2, tau, Ts, N, lm, K });
    if (r.err) { rows.push({ obj, pid, rT, rS, lm, err: r.err }); continue; }
    const m = { obj, K, T1, T2, tau, tf: 0 };
    for (const key of ['l', 's']) {
      if (key === 's' && lm !== '1tau') continue;
      const c = { Kc: r[key + 'Kc'], Ti: r[key + 'Ti'], Td: r[key + 'Td'], N };
      const ex = O.sampledMs(m, c, Ts), ap = approxMs(m, c, Ts);
      rows.push({ obj, pid: pid && c.Td > 0, rT, rS, lm, key, tool: r[key + 'Ms'], exact: ex, approx: ap, eTool: (r[key + 'Ms'] - ex) / ex, eApprox: (ap - ex) / ex, os: r[key + 'OS'] });
    }
  }
  const f = (x) => (x * 100).toFixed(1).padStart(6);
  const grp = {};
  for (const r of rows) { if (r.err) { console.log('ERR', JSON.stringify(r)); continue; } const k = `${r.obj} ${r.pid ? 'PID' : 'PI '} Ts/tau=${r.rS}`; (grp[k] = grp[k] || []).push(r); }
  console.log('group                         n   toolErr% min..max      approxErr% min..max   maxExactMs');
  for (const k of Object.keys(grp)) { const g = grp[k], a = g.map((r) => r.eTool), b = g.map((r) => r.eApprox); console.log(k.padEnd(28), String(g.length).padStart(3), f(Math.min(...a)), f(Math.max(...a)), '   ', f(Math.min(...b)), f(Math.max(...b)), '   ', Math.max(...g.map((r) => r.exact)).toFixed(2)); }
  const w = rows.filter((r) => !r.err).sort((a, b) => a.eTool - b.eTool).slice(0, 8); console.log('most under-estimated:'); w.forEach((r) => console.log(JSON.stringify(r, (k, v) => typeof v === 'number' ? +v.toPrecision(4) : v)));
  await browser.close();
})();
