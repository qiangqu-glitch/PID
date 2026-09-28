// Coverage study of the mixed MAN/AUTO routine identification (v1.6.0, CODE_REVIEW_V1.4.0.md D2).
// Six scenarios of tests/lib/mixed-sim.js × N seeds: model choice, error RMS and how often the 95 %
// interval covers the true K, T and τ. Not part of `npm test` (about a minute per batch):
//   npm run study:mixed              # seeds 1…16
//   SEEDOFF=100 npm run study:mixed  # a fresh batch, seeds 101…116
//   node tests/studies/mixed-routine-coverage.js 16 S1,S4   # seeds, scenarios
const fs = require('node:fs');
const path = require('node:path');
const { simMix, SCENARIOS } = require('../lib/mixed-sim.js');
const html = fs.readFileSync(path.join(__dirname, '..', '..', 'index.html'), 'utf8');
function extractFunction(name) {
  const start = html.indexOf(`function ${name}(`); if (start < 0) throw new Error(`missing function ${name}`);
  let depth = 0, seen = false;
  for (let i = start; i < html.length; i++) { if (html[i] === '{') { depth++; seen = true; } else if (html[i] === '}') { depth--; if (seen && depth === 0) return html.slice(start, i + 1); } }
  throw new Error(`unterminated function ${name}`);
}
const names = ['levinsonDurbin', 'median', 'aiccScore', 'idSimulate', 'idSolveLin', 'idNssCols', 'idLinLS', 'nmMinimize', 'idFitModel', 'fitCI95', 'fitCI95Core',
  'rtResample', 'rtChol', 'rtCholSolve', 'rtArFit', 'rtStage1', 'rtXcorr', 'rtVerdict', 'rtQuietRaw', 'rtModeRuns', 'identifyRoutine'];
const lib = new Function(`${names.map(extractFunction).join('\n')}; return {identifyRoutine};`)();
const nSeeds = +process.argv[2] || 16, keys = (process.argv[3] || Object.keys(SCENARIOS).join(',')).split(','), off = +process.env.SEEDOFF || 0;
const rms = (a) => a.length ? Math.sqrt(a.reduce((p, q) => p + q * q, 0) / a.length).toFixed(1) : '—';
for (const key of keys) {
  const sc = SCENARIOS[key], tr = sc.truth, ip = tr.model === 'ipdt', nm = ip ? ['K', 'tau'] : ['K', 'T', 'tau'];
  const cov = { K: 0, T: 0, tau: 0 }, err = { K: [], T: [], tau: [] }; let n = 0, wrong = 0, used = 0; const t0 = Date.now();
  for (let s = 1; s <= nSeeds; s++) {
    const rows = simMix(Object.assign({}, sc.o, { seed: 1000 + (s + off) * 7 }));
    const r = lib.identifyRoutine(rows, { cols: rows.cols, window: null, opRange: 100, pvRange: 100 });
    if (r.err) continue; n++;
    const f = r.fit; if (f.modelKey !== tr.model) { wrong++; continue; }
    const c = f.candidates.find((q) => q.model === tr.model), est = ip ? [c.K, c.tau] : [c.K, c.T1, c.tau], tv = ip ? [tr.Ki, tr.tau] : [tr.K, tr.T, tr.tau];
    nm.forEach((p, i) => { const e = (est[i] - tv[i]) / tv[i] * 100; err[p].push(e); if (f.ciPct && Math.abs(e) <= f.ciPct[i]) cov[p]++; });
    if (f.useAllowed) used++;
  }
  console.log(`${(key + ' ' + sc.label).padEnd(34)} seeds ${n}/${nSeeds} wrong model ${wrong} usable ${used} | error RMS % K ${rms(err.K)} T ${rms(err.T)} τ ${rms(err.tau)} | 95 % CI covers K ${cov.K} T ${ip ? '—' : cov.T} τ ${cov.tau} of ${n} | ${((Date.now() - t0) / Math.max(n, 1)) | 0} ms/run`);
}
