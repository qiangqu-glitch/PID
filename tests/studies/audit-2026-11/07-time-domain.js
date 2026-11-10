// Independent time-domain check: my own sampled PID + exact plant, compared point-by-point with the tool's SP-step simulation.
const H = require('../../browser/helper.js');
function mySim(c, m, Ts, tEnd, beta, dpv) { // delay is a whole number of fine steps
  const sub = 40, h = Ts / sub, nd = Math.round(m.tau / h), a1 = Math.exp(-h / (m.T1 || 1)), a2 = Math.exp(-h / (m.T2 || 1));
  let x1 = 0, x2 = 0, integ = 0, dF = 0, prev = 0, u = 0; const line = new Array(nd + 1).fill(0), out = [], Tf = c.Td / c.N, sp = 0.1; let k = 0;
  for (let t = 0; t < tEnd - 1e-9; t += h, k++) {
    const y = line[0];
    if (k % sub === 0) { const e = sp - y; integ += c.Kc * e / c.Ti * Ts; let dT = 0; if (c.Td > 0) { const di = dpv ? -y : e; dF = (Tf * dF + (di - prev)) / (Tf + Ts); prev = di; dT = c.Kc * c.Td * dF; } u = c.Kc * (beta * sp - y) + integ + dT; const us = Math.max(-0.5, Math.min(0.5, u)); const Tt = c.Td > 0 ? Math.sqrt(c.Ti * c.Td) : c.Ti / 3; integ += (us - u) * Math.min(1, Ts / Tt); u = us; out.push([t, y * 100]); }
    if (m.obj === 'ipdt') x1 += h * m.K * u; else if (m.obj === 'sopdt') { x1 = m.K * u + (x1 - m.K * u) * a1; x2 = x1 + (x2 - x1) * a2; } else x1 = m.K * u + (x1 - m.K * u) * a1;
    line.push(m.obj === 'sopdt' ? x2 : x1); line.shift();
  }
  return out;
}
(async () => {
  const { browser, E } = await H.openPage();
  const cases = [{ obj: 'fopdt', K: 0.6, T1: 120, tau: 20, Ts: 1, pid: false, lm: '2tau' }, { obj: 'fopdt', K: 0.6, T1: 120, tau: 20, Ts: 2, pid: true, lm: '2tau' }, { obj: 'ipdt', K: 0.003, tau: 8, Ts: 1, pid: false, lm: '3tau' }, { obj: 'fopdt', K: 1.5, T1: 15, tau: 3, Ts: 1, pid: true, lm: '1tau' }];
  for (const c of cases) {
    const r = await E((c) => { const set = (id, v) => { document.getElementById(id).value = String(v); };
      loadTpl(0); set('s_obj', c.obj); objChg();
      if (c.obj === 'ipdt') { set('i_ki', c.K); set('i_iptau', c.tau); } else { set('i_dop', 10); set('i_opr', 100); set('i_dpv', 10 * c.K); set('i_pvr', 100); set('i_T', c.T1); set('i_tau', c.tau); }
      set('s_usepid', c.pid ? 'yes' : 'no'); set('s_dmode', 'pv'); set('i_dfilt', 10); set('i_scan', c.Ts); set('i_pvfilt', 0); set('s_lm', c.lm); lmChg(); calc();
      const d = SD.l; return { Kc: R.lKc, Ti: R.lTi, Td: R.lTd, dt: d.dt, N: d.N, pv: Array.from(d.pv), tm: d.testMode, os: R.lOS, iae: R.lIAE, st: R.lST, cfg: R.simCfg };
    }, c);
    const mine = mySim({ Kc: r.Kc, Ti: r.Ti, Td: r.Td, N: 10 }, { obj: c.obj, K: c.K, T1: c.T1, T2: 0, tau: c.tau }, c.Ts, r.N * r.dt, isFinite(r.cfg.beta) ? r.cfg.beta : 1, true);
    let mx = 0, iae = 0, peak = 0; for (const [t, y] of mine) { const i = Math.round(t / r.dt); if (i < r.N) mx = Math.max(mx, Math.abs(y - r.pv[i])); iae += Math.abs(10 - y) * c.Ts; peak = Math.max(peak, y); }
    console.log(`${c.obj} ${c.pid ? 'PID' : 'PI'} Ts=${c.Ts} test=${r.tm} beta=${r.cfg.beta}: max|PV diff|=${mx.toFixed(4)} %  IAE tool ${r.iae.toFixed(2)} mine ${iae.toFixed(2)}  overshoot tool ${r.os.toFixed(2)}% mine ${Math.max(0, (peak - 10) / 10 * 100).toFixed(2)}%`);
  }
  await browser.close();
})();
