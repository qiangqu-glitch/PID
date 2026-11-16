// Coverage study of the mixed MAN/AUTO routine identification (v1.6.0, CODE_REVIEW_V1.4.0.md D2).
// Six scenarios of tests/lib/mixed-sim.js × N seeds: model choice, error RMS and how often the 95 %
// interval covers the true K, T and τ. Not part of `npm test` (about a minute per batch):
//   npm run study:mixed              # seeds 1…16
//   SEEDOFF=100 npm run study:mixed  # a fresh batch, seeds 101…116
//   node tests/studies/mixed-routine-coverage.js 16 S1,S4   # seeds, scenarios
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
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
if(!Number.isInteger(nSeeds)||nSeeds<1||nSeeds>1000||!Number.isInteger(off)||keys.some(k=>!SCENARIOS[k]))throw Error('Invalid seed count, offset or scenario');
const output=process.argv.find(a=>a.startsWith('--json='));
const digest=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const report={started:new Date().toISOString(),scope:'Synthetic simulator scenarios; nominal interval coverage is not field validation',seedsPerScenario:nSeeds,seedOffset:off,sourceSha256:{app:digest(path.join(__dirname,'../../index.html')),simulator:digest(path.join(__dirname,'../lib/mixed-sim.js')),study:digest(__filename)},scenarios:[]};
const rms = (a) => a.length ? Math.sqrt(a.reduce((p, q) => p + q * q, 0) / a.length).toFixed(1) : '—';
for (const key of keys) {
  const sc = SCENARIOS[key], tr = sc.truth, ip = tr.model === 'ipdt', nm = ip ? ['K', 'tau'] : ['K', 'T', 'tau'];
  const cov = { K: 0, T: 0, tau: 0 }, err = { K: [], T: [], tau: [] }; let n = 0, wrong = 0, used = 0, eligible=0,wrongEligible=0;const rejected={}; const t0 = Date.now();
  for (let s = 1; s <= nSeeds; s++) {
    const rows = simMix(Object.assign({}, sc.o, { seed: 1000 + (s + off) * 7 }));
    const r = lib.identifyRoutine(rows, { cols: rows.cols, window: null, opRange: 100, pvRange: 100 });
    if(r.err){rejected[r.err]=(rejected[r.err]||0)+1;continue;}n++;
    const f = r.fit;if(f.useAllowed)eligible++;if(f.modelKey!==tr.model){wrong++;if(f.useAllowed)wrongEligible++;continue;}
    const c = f.candidates.find((q) => q.model === tr.model), est = ip ? [c.K, c.tau] : [c.K, c.T1, c.tau], tv = ip ? [tr.Ki, tr.tau] : [tr.K, tr.T, tr.tau];
    nm.forEach((p, i) => { const e = (est[i] - tv[i]) / tv[i] * 100; err[p].push(e); if (f.ciPct && Math.abs(e) <= f.ciPct[i]) cov[p]++; });
    if (f.useAllowed) used++;
  }
  const matched=n-wrong;
  report.scenarios.push({id:key,label:sc.label,truth:tr,attempted:nSeeds,fitted:n,rejected,matchingClass:matched,classMismatch:wrong,eligible,eligibleClassMismatch:wrongEligible,eligibleMatchingClass:used,rmsErrorPercent:Object.fromEntries(nm.map(k=>[k,err[k].length?Number(rms(err[k])):null])),coverage:Object.fromEntries(nm.map(k=>[k,{hits:cov[k],matchingClassTrials:matched,allTrials:nSeeds,conditionalRate:matched?cov[k]/matched:null,unconditionalRate:cov[k]/nSeeds}]))});
  if(n+Object.values(rejected).reduce((a,b)=>a+b,0)!==nSeeds)throw Error('Trial accounting mismatch');
  console.log(`${(key + ' ' + sc.label).padEnd(34)} seeds ${n}/${nSeeds} wrong model ${wrong} usable ${used} | error RMS % K ${rms(err.K)} T ${rms(err.T)} τ ${rms(err.tau)} | 95 % CI covers K ${cov.K} T ${ip ? '—' : cov.T} τ ${cov.tau} of ${n} | ${((Date.now() - t0) / Math.max(n, 1)) | 0} ms/run`);
}

report.finished=new Date().toISOString();if(output)fs.writeFileSync(output.slice(7),JSON.stringify(report,null,2)+'\n');
