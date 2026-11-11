// Independent oracle: tuning formulas, continuous Ms/GM/PM, exact sampled-data Ms, independent time simulation.
const H = require('../../browser/helper.js');
// ---------- complex helpers ----------
const C = (re, im = 0) => ({ re, im });
const add = (a, b) => C(a.re + b.re, a.im + b.im), mul = (a, b) => C(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
const div = (a, b) => { const d = b.re * b.re + b.im * b.im; return C((a.re * b.re + a.im * b.im) / d, (a.im * b.re - a.re * b.im) / d); };
const abs = (a) => Math.hypot(a.re, a.im), expj = (x) => C(Math.cos(x), Math.sin(x));
// plant P(s) (no ZOH), s = jw (complex allowed via C)
function plant(m, s) {
  let g;
  if (m.obj === 'ipdt') g = div(C(m.K), s);
  else { g = div(C(m.K), add(mul(C(m.T1), s), C(1))); if (m.obj === 'sopdt') g = div(g, add(mul(C(m.T2), s), C(1))); }
  // e^{-s tau}, s complex
  const e = Math.exp(-s.re * m.tau), d = C(e * Math.cos(-s.im * m.tau), e * Math.sin(-s.im * m.tau));
  g = mul(g, d);
  if (m.tf > 0) g = div(g, add(mul(C(m.tf), s), C(1)));
  return g;
}
function ctrlCont(c, w) { // ISA with filtered derivative
  const s = C(0, w); let r = C(1);
  if (c.Ti > 0) r = add(r, div(C(1), mul(C(c.Ti), s)));
  if (c.Td > 0) r = add(r, div(mul(C(c.Td), s), add(mul(C(c.Td / c.N), s), C(1))));
  return mul(C(c.Kc), r);
}
function marginsFromL(Lf, wlo, whi, n = 40000) {
  let Ms = 0, GM = Infinity, PM = Infinity, pw = null, pm = null, pph = null, un = null, gc = false, pc = false;
  for (let i = 0; i < n; i++) {
    const w = Math.exp(Math.log(wlo) + (Math.log(whi) - Math.log(wlo)) * i / (n - 1)), L = Lf(w);
    const S = 1 / abs(add(C(1), L)); if (S > Ms) Ms = S;
    const m = abs(L), ph = Math.atan2(L.im, L.re); let u = ph;
    if (pph !== null) { let d = ph - pph; if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI; u = un + d; }
    if (pm !== null) {
      if (!gc && pm >= 1 && m < 1) { const f = (Math.log(pm)) / (Math.log(pm) - Math.log(m)); PM = 180 + (un + (u - un) * f) * 180 / Math.PI; gc = true; }
      if (!pc && un > -Math.PI && u <= -Math.PI) { const f = (-Math.PI - un) / (u - un); GM = 1 / Math.exp(Math.log(pm) + (Math.log(m) - Math.log(pm)) * f); pc = true; }
    }
    pw = w; pm = m; pph = ph; un = u;
  }
  return { Ms, GM, PM };
}
// exact sampled-data loop: Gd(e^{jwh}) = (1/h) sum_k P(jw_k) H0(jw_k), H0=(1-e^{-sh})/s ; discrete PID as executed
function sampledMs(m, c, h) {
  const Lf = (w) => {
    let g = C(0);
    for (let k = -(+process.env.ALIAS || 3000); k <= (+process.env.ALIAS || 3000); k++) {
      const wk = w + 2 * Math.PI * k / h; if (Math.abs(wk) < 1e-14) continue;
      const s = C(0, wk), h0 = div(add(C(1), mul(C(-1), expj(-wk * h))), s);
      g = add(g, mul(plant(m, s), h0));
    }
    g = mul(g, C(1 / h));
    const zi = expj(-w * h); // z^-1
    let cd = C(1);
    if (c.Ti > 0) cd = add(cd, div(C(h / c.Ti), add(C(1), mul(C(-1), zi))));
    if (c.Td > 0) { const Tf = c.Td / c.N; cd = add(cd, div(mul(C(c.Td), add(C(1), mul(C(-1), zi))), add(C(Tf + h), mul(C(-Tf), zi)))); }
    return mul(mul(C(c.Kc), cd), g);
  };
  let Ms = 0; const n = +process.env.NF || 3000, wN = Math.PI / h, wlo = wN * 1e-5;
  for (let i = 0; i < n; i++) { const w = Math.exp(Math.log(wlo) + (Math.log(wN) - Math.log(wlo)) * i / (n - 1)); const S = 1 / abs(add(C(1), Lf(w))); if (S > Ms) Ms = S; }
  return Ms;
}
function formulas(p) { // literature formulas written independently
  const tb = p.tau + p.Ts / 2 + p.tf; const o = {};
  if (p.obj === 'fopdt') {
    const lam = p.lamF(tb, p.T1), tc = tb;
    o.l = p.pid ? { Kc: (2 * p.T1 + tb) / (p.K * (2 * lam + tb)), Ti: p.T1 + tb / 2, Td: p.T1 * tb / (2 * p.T1 + tb) } : { Kc: p.T1 / (p.K * (lam + tb)), Ti: p.T1, Td: 0 };
    o.s = { Kc: p.T1 / (p.K * (tc + tb)), Ti: Math.min(p.T1, 4 * (tc + tb)), Td: 0 }; o.lam = lam;
  } else if (p.obj === 'sopdt') {
    const T1 = Math.max(p.T1, p.T2), T2 = Math.min(p.T1, p.T2);
    if (p.pid) {
      const lam = p.lamF(tb, T1), tc = tb, ser = (k, ti, td) => ({ Kc: k * (1 + td / ti), Ti: ti + td, Td: ti * td / (ti + td) });
      o.l = ser(T1 / (p.K * (lam + tb)), T1, T2); o.s = ser(T1 / (p.K * (tc + tb)), Math.min(T1, 4 * (tc + tb)), T2); o.lam = lam;
    } else {
      const Te = T1 + T2 / 2, te = tb + T2 / 2, lam = p.lamF(te, Te), tc = te;
      o.l = { Kc: Te / (p.K * (lam + te)), Ti: Te, Td: 0 }; o.s = { Kc: Te / (p.K * (tc + te)), Ti: Math.min(Te, 4 * (tc + te)), Td: 0 }; o.lam = lam;
    }
  } else {
    const lam = p.lamF(tb, 0), tc = tb;
    o.l = p.pid ? { Kc: (2 * lam + tb) / (p.K * (lam + tb / 2) ** 2), Ti: 2 * lam + tb, Td: (lam * tb + tb * tb / 4) / (2 * lam + tb) } : { Kc: (2 * lam + tb) / (p.K * (lam + tb) ** 2), Ti: 2 * lam + tb, Td: 0 };
    o.s = { Kc: 1 / (p.K * (tc + tb)), Ti: 4 * (tc + tb), Td: 0 }; o.lam = lam;
  }
  return o;
}
module.exports = { C, add, mul, div, abs, expj, plant, ctrlCont, marginsFromL, sampledMs, formulas, H };
if (require.main === module) (async () => {
  const { browser, E, logs } = await H.openPage();
  let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const lg = (a, b) => Math.exp(Math.log(a) + rnd() * (Math.log(b) - Math.log(a)));
  const cases = [];
  for (let i = 0; i < 240; i++) {
    const obj = ['fopdt', 'sopdt', 'ipdt'][i % 3], pid = rnd() < 0.5, T1 = lg(2, 2000), tau = T1 * lg(0.02, 2.5), T2 = T1 * lg(0.05, 1.5);
    const Ts = [0, 0.1, 0.5, 1, 2, 5][Math.floor(rnd() * 6)], tf = rnd() < 0.5 ? 0 : lg(0.2, 5), N = [5, 8, 10, 20][Math.floor(rnd() * 4)];
    const lm = ['1tau', '2tau', '3tau', '4tau'][Math.floor(rnd() * 4)], K = (rnd() < 0.2 ? -1 : 1) * (obj === 'ipdt' ? lg(1e-4, 0.05) : lg(0.1, 5));
    cases.push({ obj, pid, T1, T2, tau, Ts, tf, N, lm, K });
  }
  const bad = []; let worstMs = 0, worstSamp = [];
  for (const c of cases) {
    const r = await E((c) => {
      const set = (id, v) => { document.getElementById(id).value = String(v); };
      loadTpl(0); set('s_obj', c.obj); objChg();
      if (c.obj === 'ipdt') { set('i_ki', c.K); set('i_iptau', c.tau); }
      else { set('i_dop', 10); set('i_opr', 100); set('i_dpv', 10 * c.K * 2); set('i_pvr', 200); set('i_T', c.T1); set('i_tau', c.tau); if (c.obj === 'sopdt') set('i_T2', c.T2); }
      set('s_usepid', c.pid ? 'yes' : 'no'); set('s_dmode', 'pv'); set('i_dfilt', c.N); set('i_scan', c.Ts); set('i_pvfilt', c.tf);
      set('s_lm', c.lm); set('s_stc_mode', 'auto'); set('s_action_confirm', 'auto'); lmChg(); calc();
      if (!R) return { err: document.getElementById('errMsg').textContent };
      const k = ['Kp', 'T', 'tau', 'lam', 'sTc', 'lKc', 'lTi', 'lTd', 'sKc', 'sTi', 'sTd', 'lMs', 'lGM', 'lPM', 'sMs', 'sGM', 'sPM', 'lIAE', 'lOS', 'lST', 'sIAE', 'sOS', 'sST', 'tauProc', 'scanTs', 'pvTf', 'T_raw', 'T2_raw', 'tau_raw'];
      const o = {}; k.forEach((x) => o[x] = R[x]); o.dt = SD.l.dt; o.simTs = SD.l.scanTs; return o;
    }, c);
    if (r.err) { bad.push(['ERR', c, r.err]); continue; }
    const mult = { '1tau': c.obj === 'ipdt' ? 2 : 1, '2tau': 2, '3tau': 3, '4tau': 4 }[c.lm];
    const f = formulas({ obj: c.obj, K: c.K, T1: c.T1, T2: c.T2, tau: c.tau, Ts: c.Ts, tf: c.tf, pid: c.pid, lamF: () => r.lam });
    const rel = (a, b) => Math.abs(a - b) / Math.max(1e-12, Math.abs(b));
    const chk = (nm, a, b, tol) => { if (!(rel(a, b) <= tol) && !(Math.abs(a) < 1e-12 && Math.abs(b) < 1e-12)) bad.push([nm, c, a, b]); };
    chk('lKc', r.lKc, f.l.Kc, 1e-6); chk('lTi', r.lTi, f.l.Ti, 1e-6); chk('lTd', r.lTd, f.l.Td, 1e-6);
    chk('sKc', r.sKc, f.s.Kc, 1e-6); chk('sTi', r.sTi, f.s.Ti, 1e-6); chk('sTd', r.sTd, f.s.Td, 1e-6);
    // continuous margins, true plant, dead time tau+Ts/2, PV filter
    const T1 = c.obj === 'sopdt' ? Math.max(c.T1, c.T2) : c.T1, T2 = Math.min(c.T1, c.T2);
    const m = { obj: c.obj, K: c.K, T1, T2, tau: c.tau + c.Ts / 2, tf: c.tf };
    for (const key of ['l', 's']) {
      const cc = { Kc: f[key].Kc, Ti: f[key].Ti, Td: f[key].Td, N: c.N };
      const tmin = Math.min(...[T1, c.tau || T1, cc.Ti, cc.Td || cc.Ti, c.tf || cc.Ti].filter((x) => x > 0)), tmax = Math.max(T1 || 1, cc.Ti, c.tau);
      const M = marginsFromL((w) => mul(ctrlCont(cc, w), plant(m, C(0, w))), 1e-4 / tmax, 1e4 / tmin);
      // since v1.7.2 the app uses the exact sampled-data loop whenever Ts > 0, so the continuous reference below only applies to Ts = 0
      if (c.Ts === 0) { chk(key + 'Ms', r[key + 'Ms'], M.Ms, 0.01); if (isFinite(M.GM) || isFinite(r[key + 'GM'])) chk(key + 'GM', r[key + 'GM'], M.GM, 0.02); if (isFinite(M.PM)) chk(key + 'PM', r[key + 'PM'], M.PM, 0.02); }
      if (process.env.AUDIT_SAMPLED && c.Ts > 0) { const ms = sampledMs({ obj: c.obj, K: c.K, T1, T2, tau: c.tau, tf: c.tf }, cc, c.Ts); const e = (ms - r[key + 'Ms']) / r[key + 'Ms']; if (Math.abs(e) > 0.01) bad.push([key + 'Ms-sampled', c, r[key + 'Ms'], ms]); worstSamp.push({ e, ms, tool: r[key + 'Ms'], Ts: c.Ts, tau: c.tau, T1, obj: c.obj, pid: c.pid && cc.Td > 0, key, tf: c.tf, N: c.N }); }
    }
  }
  console.log('cases', cases.length, 'mismatches', bad.length); bad.slice(0, 25).forEach((b) => console.log(JSON.stringify(b)));
  worstSamp.sort((a, b) => Math.abs(b.e) - Math.abs(a.e));
  console.log('sampled-vs-tool Ms: n', worstSamp.length, 'worst 12:'); worstSamp.slice(0, 12).forEach((x) => console.log(JSON.stringify(x, (k, v) => typeof v === 'number' ? +v.toPrecision(4) : v)));
  console.log('page errors', logs.filter((l) => /pageerror|console.error/.test(l)));
  await browser.close();
})();
