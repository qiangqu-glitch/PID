const O = require('./01-formulas-margins.js'); const { C, add, mul, div } = O;
const trueL = (w) => { const s = C(0, w); return mul(add(div(C(0.004), s), mul(C(-1), div(C(0.4), add(C(1), mul(C(15), s))))), O.expj(-w * 3)); };
const pi = (Ki, tau, k) => { const lam = k * tau; return { Kc: (2 * lam + tau) / (Ki * (lam + tau) ** 2), Ti: 2 * lam + tau, Td: 0, N: 10 }; };
const modelMs = (Ki, tau, c) => O.marginsFromL((w) => mul(O.ctrlCont(c, w), O.plant({ obj: 'ipdt', K: Ki, tau, tf: 0 }, C(0, w))), 1e-6, 10, 60000);
for (const [lab, Ki, tau] of [['NSS auto (tool default)', 0.006739, 45.77], ['NSS off', 0.003997, 78.54], ['asymptote (Ki true, tau=100)', 0.004, 100]]) for (const k of [2, 3, 4]) {
  const c = pi(Ki, tau, k), m = modelMs(Ki, tau, c), t = O.marginsFromL((w) => mul(O.ctrlCont(c, w), trueL(w)), 1e-6, 10, 60000);
  console.log(lab.padEnd(30), 'lambda=' + k + 'tau', 'Kc', c.Kc.toFixed(3), 'Ti', c.Ti.toFixed(0), '| shown (model) Ms', m.Ms.toFixed(2), '| TRUE Ms', t.Ms.toFixed(2), 'GM', t.GM.toFixed(2), 'PM', t.PM.toFixed(1));
}
