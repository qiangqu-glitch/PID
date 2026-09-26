// Phase 2 regression suite (S2-1..S2-5 of CODE_REVIEW_V1.1.9_FIRST_PRINCIPLES.md): IPDT IMC-PID,
// the data-driven DCS profile engine (forward + reverse conversion), as-found sign handling,
// recommendation fallback and the AMIGO-PI row. Pure functions are extracted from index.html and
// checked against independently computed values.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
function extractFunction(name) {
  const start = html.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `missing function ${name}`);
  let depth = 0, seen = false;
  for (let i = start; i < html.length; i++) {
    if (html[i] === '{') { depth++; seen = true; }
    else if (html[i] === '}') { depth--; if (seen && depth === 0) return html.slice(start, i + 1); }
  }
  throw new Error(`unterminated function ${name}`);
}
function extractVar(name) {
  const start = html.indexOf(`var ${name}=`);
  assert.notEqual(start, -1, `missing var ${name}`);
  const end = html.indexOf('];', start);
  return html.slice(start, end + 2);
}
const src = [extractVar('DCS_PROFILES'), ...['computeTuningCore', 'seriesPidFeasible', 'convertController', 'controllerToIsa',
  'dcsProfile', 'dcsFromIsa', 'dcsToIsa'].map(extractFunction)].join('\n');
const lib = new Function(`${src}; return {DCS_PROFILES, computeTuningCore, dcsProfile, dcsFromIsa, dcsToIsa, convertController, controllerToIsa};`)();
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);
let n = 0;

// S2-3: IPDT IMC-PID (Chien & Fruehauf 1990, Padé): Kc=(2λ+θ)/[K(λ+θ/2)²], Ti=2λ+θ, Td=(λθ+θ²/4)/(2λ+θ)
{
  const K = 0.01, th = 5, lam = 15;
  const r = lib.computeTuningCore({ obj: 'ipdt', Kp: K, tau: th, lam, sTc: th, usePID: true, dMode: 'pv' });
  near(r.lKc, (2 * lam + th) / (K * (lam + th / 2) ** 2), 1e-12, 'IPDT IMC-PID Kc');
  near(r.lTi, 2 * lam + th, 1e-12, 'IPDT IMC-PID Ti');
  near(r.lTd, (lam * th + th * th / 4) / (2 * lam + th), 1e-12, 'IPDT IMC-PID Td');
  const pi = lib.computeTuningCore({ obj: 'ipdt', Kp: K, tau: th, lam, sTc: th, usePID: false, dMode: 'pv' });
  near(pi.lKc, (2 * lam + th) / (K * (lam + th) ** 2), 1e-12, 'IPDT PI Kc unchanged');
  assert.equal(pi.lTd, 0);
  const off = lib.computeTuningCore({ obj: 'ipdt', Kp: K, tau: th, lam, sTc: th, usePID: true, dMode: 'off' });
  near(off.lKc, pi.lKc, 1e-12, 'dMode off falls back to PI');
  n++;
}
// S2-4: every profile round-trips ISA -> block units -> ISA exactly (feasible PID and PI)
{
  for (const p of lib.DCS_PROFILES) {
    for (const [kc, ti, td] of [[-2.5, 150, 20], [0.8, 45, 0]]) {
      const v = lib.dcsFromIsa(kc, ti, td, p);
      assert.ok(v.ok, `${p.id} must represent Ti=${ti}, Td=${td}`);
      const back = lib.dcsToIsa(v.P, v.I, v.D, p);
      assert.ok(back, `${p.id} reverse conversion failed`);
      near(back.kc, Math.abs(kc), 1e-9, `${p.id} Kc round trip`);
      near(back.ti, ti, 1e-9, `${p.id} Ti round trip`);
      near(back.td, td, 1e-9, `${p.id} Td round trip`);
    }
  }
  n++;
}
// S2-4: block-specific conventions (values computed independently here)
{
  const kc = -3, ti = 120, td = 10;
  const P = (id) => lib.dcsFromIsa(kc, ti, td, lib.dcsProfile(id));
  near(P('yokogawa').P, 100 / 3, 1e-12, 'Yokogawa P is proportional band 100/|Kc|');
  near(P('yokogawa').I, 120, 1e-12, 'Yokogawa I in seconds');
  near(P('hw_ni').I, 2, 1e-12, 'Honeywell T1 in minutes');
  near(P('hw_ni').D, 10 / 60, 1e-12, 'Honeywell T2 in minutes');
  const a = (1 + Math.sqrt(1 - 4 * td / ti)) / 2;
  near(P('hw_int').P, 3 * a, 1e-12, 'Honeywell interactive K = Kc·α');
  near(P('hw_int').I, ti * a / 60, 1e-12, 'Honeywell interactive T1 = Ti·α (min)');
  near(P('hw_int').D, td / a / 60, 1e-12, 'Honeywell interactive T2 = Td/α (min)');
  near(P('pide_ind').I, 3 / 120 * 60, 1e-12, 'PIDE independent IGain = Ki in 1/min');
  near(P('pide_ind').D, 3 * 10 / 60, 1e-12, 'PIDE independent DGain = Kd in min');
  near(P('pide_dep').I, 2, 1e-12, 'PIDE dependent IGain = Ti in min');
  near(P('rpm').I, 0.5, 1e-12, 'repeats/min = 60/Ti');
  near(P('fox_ni').P, 100 / 3, 1e-12, 'Foxboro PBAND');
  near(P('fox_ni').I, 2, 1e-12, 'Foxboro INT in minutes');
  assert.equal(lib.dcsFromIsa(2, 30, 10, lib.dcsProfile('hw_int')).ok, false, 'series form cannot represent Ti < 4Td');
  assert.equal(lib.dcsToIsa(0, 60, 0, lib.dcsProfile('isa')), null, 'zero gain rejected');
  assert.equal(lib.dcsToIsa(1, 0, 0, lib.dcsProfile('isa')), null, 'zero integral rejected');
  assert.equal(lib.dcsToIsa(1, 60, -1, lib.dcsProfile('isa')), null, 'negative derivative rejected');
  n++;
}
// S2-1: as-found gains are unsigned; the action comes from the model unless overridden
{
  const cmp = extractFunction('compareAsFound');
  assert.match(cmp, /dcsToIsa\(Math\.abs\(p\),i,d,prof\)/, 'as-found gain must be taken unsigned in block units');
  assert.match(cmp, /var sign=act==='reverse'\?1:\(act==='direct'\?-1:signNZ\(sel\.kc\)\);/, 'as-found action must default to the model direction');
  n++;
}
// S2-2: Lambda failing robustness while SIMC passes -> SIMC is recommended; objective decoupled from tabs
{
  const rec = extractFunction('getRecommendation');
  assert.match(rec, /if\(!lRob&&sRob&&!\(os_&&os_\.sat>15\)\)return Object\.assign\(base,\{method:t\('rec_simc'\),reason:t\('rec_fallback_simc'\),key:'simc'\}\);/);
  assert.doesNotMatch(rec, /TEST_MODE/, 'recommendation must not depend on the open simulation tab');
  assert.match(html, /r\.obj_l=objectiveMetrics\(r\.lKc,r\.lTi,r\.lTd,r\);r\.obj_s=objectiveMetrics\(r\.sKc,r\.sTi,r\.sTd,r\);/);
  n++;
}
// S2-5: AMIGO-PI (Åström & Hägglund 2004) coefficients
{
  const comp = extractFunction('showCompTable');
  assert.match(comp, /Kc:\(0\.15\+0\.35\*T\/tau-T\*T\/Math\.pow\(tau\+T,2\)\)\/Kp,/);
  assert.match(comp, /Ti:0\.35\*tau\+13\*tau\*T\*T\/\(T\*T\+12\*tau\*T\+7\*tau\*tau\),/);
  n++;
}
console.log(`# tuning/DCS regression suite passed (${n} groups)`);
