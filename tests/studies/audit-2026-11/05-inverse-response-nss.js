const H = require('../../browser/helper.js');
function sim(kind, n, dt, stepAt, amp, noise, seed) {
  let s = seed; const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff - 0.5; };
  const rows = [], sub = 50, h = dt / sub; let x = [0, 0], buf = [];
  for (let k = 0; k < n; k++) { const t = k * dt, u = t >= stepAt ? amp : 0; let y = 0;
    for (let j = 0; j < sub; j++) { buf.push(u); const ud = buf.length > kind.delay / h ? buf.shift() : 0;
      if (kind.type === 'inv') { const dx1 = (kind.K * ud - x[0]) / kind.T1; x[0] += h * dx1; const dx2 = (x[0] - x[1]) / kind.T2; x[1] += h * dx2; y = x[1] - kind.T0 * dx2; }
      else { x[0] += h * kind.Ki * ud; x[1] += h * (kind.Ks * ud - x[1]) / kind.Ts; y = x[0] - x[1]; } }
    rows.push([t, 50 + y + noise * rnd(), 50 + u]); }
  return rows;
}
(async () => {
  const { browser, E } = await H.openPage();
  const kinds = [{ name: 'inverse', type: 'inv', K: 1, T0: 20, T1: 60, T2: 15, delay: 5, n: 700 }, { name: 'drum', type: 'drum', Ki: 0.004, Ks: 0.4, Ts: 15, delay: 3, n: 500 }, { name: 'drum-long-prestep', type: 'drum', Ki: 0.004, Ks: 0.4, Ts: 15, delay: 3, n: 800, stepAt: 300 }];
  for (const kd of kinds) for (const seed of [11, 23, 37]) for (const nss of ['auto', 'off']) {
    const rows = sim(kd, kd.n, 1, kd.stepAt || 60, 5, 0.05, seed);
    const r = await E(({ rows, nss }) => { rows.cols = { op: true, sp: false, valve: false };
      const o = { cols: rows.cols, testMode: 'open', window: null, opRange: 100, pvRange: 100 }; if (nss !== 'auto') o.nss = nss;
      const f = identifyCore(rows, o).fit; if (!f) return null;
      return { m: f.modelKey, K: f.modelKey === 'ipdt' ? f.ipdtKi : f.Kp, tau: f.modelKey === 'ipdt' ? f.ipdtTau : (f.modelKey === 'sopdt' ? f.sopdtTau : f.tau), inv: f.inverseResponse, use: f.useAllowed, score: f.score, nss: f.nss ? JSON.stringify(f.nss).slice(0, 80) : null, notes: f.notes.map((n) => n[0]).join(' ') };
    }, { rows, nss });
    console.log(kd.name.padEnd(18), 'seed', seed, 'nss', nss.padEnd(4), JSON.stringify(r, (k, v) => typeof v === 'number' ? +v.toPrecision(4) : v));
  }
  await browser.close();
})();
