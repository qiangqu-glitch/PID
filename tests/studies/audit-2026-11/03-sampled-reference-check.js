// Validate the sampled-data reference against the closed-form ZOH pulse transfer function of a FOPDT whose
// delay is a whole number of samples, and against a brute-force time simulation (gain at the stability limit).
const O = require('./01-formulas-margins.js'); const { C, add, mul, div, abs, expj } = O;
function closedFormMs(K, T, d, h, c) {
  const a = Math.exp(-h / T); let Ms = 0, n = 6000, wN = Math.PI / h, wlo = wN * 1e-5, GMinv = 0;
  for (let i = 0; i < n; i++) {
    const w = Math.exp(Math.log(wlo) + (Math.log(wN) - Math.log(wlo)) * i / (n - 1)), zi = expj(-w * h);
    let g = div(mul(C(K * (1 - a)), zi), add(C(1), mul(C(-a), zi))); g = mul(g, expj(-w * h * d));
    let cd = C(1); if (c.Ti > 0) cd = add(cd, div(C(h / c.Ti), add(C(1), mul(C(-1), zi))));
    if (c.Td > 0) { const Tf = c.Td / c.N; cd = add(cd, div(mul(C(c.Td), add(C(1), mul(C(-1), zi))), add(C(Tf + h), mul(C(-Tf), zi)))); }
    const L = mul(mul(C(c.Kc), cd), g), S = 1 / abs(add(C(1), L)); if (S > Ms) Ms = S;
  }
  return Ms;
}
// brute-force: discrete loop exactly as the tool executes it (I backward, D backward-Euler filter), find the gain multiplier at instability
function simStableGain(K, T, d, h, c) {
  const run = (g) => { const a = Math.exp(-h / T); let x = 0, integ = 0, dF = 0, prev = 0, buf = new Array(d + 1).fill(0), mx = 0; const Tf = c.Td / c.N;
    for (let k = 0; k < 40000; k++) { const y = buf[0]; const e = 1 - y; integ += g * c.Kc * e / c.Ti * h; let dT = 0; if (c.Td > 0) { dF = (Tf * dF + (-y - prev)) / (Tf + h); prev = -y; dT = g * c.Kc * c.Td * dF; }
      const u = g * c.Kc * e + integ + dT; x = K * u + (x - K * u) * a; buf.push(x); buf.shift(); if (k > 30000) mx = Math.max(mx, Math.abs(y - 1)); if (!isFinite(x) || Math.abs(x) > 1e6) return Infinity; }
    return mx; };
  let lo = 1, hi = 64; if (run(lo) > 0.5) return NaN; for (let i = 0; i < 40; i++) { const m = Math.sqrt(lo * hi); if (run(m) < 1e-3) lo = m; else hi = m; } return lo;
}
function gmSampled(K, T, d, h, c) { // gain margin from the closed-form pulse TF
  const a = Math.exp(-h / T); let prev = null, gm = Infinity; const n = 20000, wN = Math.PI / h;
  for (let i = 1; i <= n; i++) { const w = wN * i / n, zi = expj(-w * h);
    let g = div(mul(C(K * (1 - a)), zi), add(C(1), mul(C(-a), zi))); g = mul(g, expj(-w * h * d));
    let cd = C(1); if (c.Ti > 0) cd = add(cd, div(C(h / c.Ti), add(C(1), mul(C(-1), zi))));
    if (c.Td > 0) { const Tf = c.Td / c.N; cd = add(cd, div(mul(C(c.Td), add(C(1), mul(C(-1), zi))), add(C(Tf + h), mul(C(-Tf), zi)))); }
    const L = mul(mul(C(c.Kc), cd), g);
    if (prev && prev.im < 0 && L.im >= 0 && L.re < 0) { const f = -prev.im / (L.im - prev.im), re = prev.re + (L.re - prev.re) * f; gm = Math.min(gm, -1 / re); }
    if (prev && prev.im > 0 && L.im <= 0 && L.re < 0) { const f = prev.im / (prev.im - L.im), re = prev.re + (L.re - prev.re) * f; gm = Math.min(gm, -1 / re); }
    prev = L; }
  return gm;
}
for (const [T, h] of [[10, 1], [10, 2.5], [10, 5], [10, 10], [100, 1], [100, 5], [100, 10]]) {
  const tau = 10, K = 1, d = Math.round(tau / h), tb = tau + h / 2, lam = tb, N = 10;
  const c = { Kc: (2 * T + tb) / (K * (2 * lam + tb)), Ti: T + tb / 2, Td: T * tb / (2 * T + tb), N };
  const ms1 = O.sampledMs({ obj: 'fopdt', K, T1: T, T2: 0, tau, tf: 0 }, c, h), ms2 = closedFormMs(K, T, d, h, c);
  // tool-style continuous approximation
  const M = O.marginsFromL((w) => O.mul(O.ctrlCont(c, w), O.plant({ obj: 'fopdt', K, T1: T, tau: tb, tf: 0 }, C(0, w))), 1e-5, 1e3);
  console.log(`T=${T} Ts=${h} Kc=${c.Kc.toFixed(3)} Td=${c.Td.toFixed(2)} | Ms aliasSum=${ms1.toFixed(3)} closedForm=${ms2.toFixed(3)} contApprox=${M.Ms.toFixed(3)} | GM closedForm=${gmSampled(K, T, d, h, c).toFixed(3)} simLimit=${simStableGain(K, T, d, h, c).toFixed(3)} contGM=${M.GM.toFixed(3)}`);
}
