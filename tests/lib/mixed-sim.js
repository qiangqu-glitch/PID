// Independent closed-loop simulator for mixed MAN/AUTO historian records (written for the tests; it
// does not use the tool's code). FOPDT or IPDT plant with an exact zero-order hold on a 1 s scan and
// an integer dead time; load disturbance at the plant input = AR(φ) with standard deviation dStd
// (% OP) plus a slow ramp; white measurement noise. AUTO: velocity-form PI with P on error and
// bumpless transfer (the previous error is re-initialised at the switch). MAN: the operator holds or
// moves the OP (scheduled moves, no reaction to the PV). Optional PV tracking in MAN (SP = PV).
// Rows: [t, pv, op, sp, NaN, mode] with mode 1 = AUTO, 0 = MAN.
function lcg(s) { return () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff - 0.5; }; }
function gauss(r) { let s = 0; for (let i = 0; i < 12; i++) s += r(); return s; }
function simMix(o) {
  const K = o.K ?? 0.8, T = o.T ?? 40, tau = o.tau ?? 5, N = o.N ?? 4800, Kc = o.Kc ?? 2.5, Ti = o.Ti ?? 40, rnd = lcg(o.seed ?? 11);
  const a = Math.exp(-1 / T), buf = new Array(tau).fill(0), phi = o.dPhi ?? 0.995, inn = (o.dStd ?? 2) * Math.sqrt(1 - phi * phi);
  let x = 0, u = 50, ePrev = NaN, d = 0, sp = 50, mode = null;
  const spMoves = o.spMoves || [], opMoves = o.opMoves || [], rows = [];
  for (let k = 0; k <= N; k++) {
    let m = mode; for (const [ts, mm] of o.modes) if (k >= ts) m = mm;
    d = phi * d + inn * gauss(rnd); const ramp = (o.ramp ?? 3) * k / N;
    const pv = 50 + x + (o.noise ?? 0.05) * gauss(rnd);
    if (m === 'auto') {
      for (const [tm, dv] of spMoves) if (k === tm) sp += dv;
      const e = sp - pv; if (mode !== 'auto') ePrev = e;
      u += Kc * (e - ePrev) + Kc / Ti * e; ePrev = e;
    } else {
      for (const [tm, dv] of opMoves) if (k === tm) u += dv;
      if (o.track) sp = pv; else for (const [tm, dv] of spMoves) if (k === tm) sp += dv;
    }
    mode = m; u = Math.max(0, Math.min(100, u));
    rows.push([k, pv, u, sp, NaN, m === 'auto' ? 1 : (m === 'man' ? 0 : -1)]);
    buf.push(u - 50 + d + ramp); const ud = buf.shift();
    if (o.Ki) x += o.Ki * ud; else x = a * x + (1 - a) * K * ud;
  }
  rows.cols = { op: true, sp: true, valve: false, mode: true };
  return rows;
}
// Scenarios of the coverage study (CODE_REVIEW_V1.4.0.md phase D2): strong slow load (AR 0.995,
// 2 % OP) that is compensated in AUTO and not in MAN.
const SCENARIOS = {
  S1: { label: 'AUTO→MAN→AUTO', o: { modes: [[0, 'auto'], [1600, 'man'], [3200, 'auto']], spMoves: [[400, 5], [1000, -3], [3700, 4]], opMoves: [[1700, 5], [2400, -6]] }, truth: { model: 'fopdt', K: 0.8, T: 40, tau: 5 } },
  S2: { label: 'MAN (switch unsettled)→AUTO', o: { modes: [[0, 'man'], [1500, 'auto']], spMoves: [[2200, 5], [3200, -4], [4000, 3]], opMoves: [[300, 6], [1400, -4]] }, truth: { model: 'fopdt', K: 0.8, T: 40, tau: 5 } },
  S3: { label: 'IPDT AUTO→MAN→AUTO', o: { Ki: 0.01, tau: 8, Kc: 3, Ti: 200, dStd: 1, ramp: 0, modes: [[0, 'auto'], [1800, 'man'], [3000, 'auto']], spMoves: [[400, 5], [1100, -4], [3600, 4]], opMoves: [[1900, 5], [2100, -5], [2600, -4], [2800, 4]] }, truth: { model: 'ipdt', Ki: 0.01, tau: 8 } },
  S4: { label: '1 SP change + MAN steps', o: { modes: [[0, 'auto'], [1500, 'man'], [3500, 'auto']], spMoves: [[500, 5]], opMoves: [[1600, 5], [2600, -5]] }, truth: { model: 'fopdt', K: 0.8, T: 40, tau: 5 } },
  S5: { label: 'AUTO→MAN→AUTO, PV tracking', o: { track: true, modes: [[0, 'auto'], [1600, 'man'], [3200, 'auto']], spMoves: [[400, 5], [1000, -3], [3700, 4]], opMoves: [[1700, 5], [2400, -6]] }, truth: { model: 'fopdt', K: 0.8, T: 40, tau: 5 } },
  S6: { label: 'MAN only', o: { modes: [[0, 'man']], opMoves: [[600, 5], [1800, -6], [3000, 4]] }, truth: { model: 'fopdt', K: 0.8, T: 40, tau: 5 } },
};
module.exports = { simMix, lcg, gauss, SCENARIOS };
