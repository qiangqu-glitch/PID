const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function near(actual, expected, tol = 1e-9) {
  assert.ok(Math.abs(actual - expected) <= tol, `${actual} != ${expected}`);
}

function fopdtLambda(Kp, T, tau, lambda) {
  return { Kc: T / (Kp * (lambda + tau)), Ti: T, Td: 0 };
}

function simcPI(Kp, T, tau, tc) {
  return { Kc: T / (Kp * (tc + tau)), Ti: Math.min(T, 4 * (tc + tau)), Td: 0 };
}

function ipdtLambda(Ki, tau, lambda) {
  return { Kc: 1 / (Ki * (lambda + tau)), Ti: 4 * (lambda + tau), Td: 0 };
}

function unwrapPair(prevWrap, prevUnwrap, wrapPh) {
  let dPh = wrapPh - prevWrap;
  if (dPh > Math.PI) dPh -= 2 * Math.PI;
  else if (dPh < -Math.PI) dPh += 2 * Math.PI;
  return prevUnwrap + dPh;
}

const l = fopdtLambda(2, 60, 5, 15);
near(l.Kc, 60 / (2 * 20));
near(l.Ti, 60);
near(l.Td, 0);

const s = simcPI(2, 60, 5, 15);
near(s.Kc, 60 / (2 * 20));
near(s.Ti, 60);

const ip = ipdtLambda(0.01, 5, 15);
near(ip.Kc, 1 / (0.01 * 20));
near(ip.Ti, 80);

const unwrapped = unwrapPair(3.05, 3.05, -3.05);
assert.ok(unwrapped > 3.05, 'phase should continue downward/upward through wrap without jumping to wrapped value');

assert.match(html, /PM=180\+gcUnwrap\*180\/Math\.PI;/, 'PM must use unwrapped crossover phase');
assert.match(html, /var stepPct=Math\.abs\(dPV\/pvRange\)\*100;/, 'CSV step gate must use PV span percent');
assert.match(html, /var stepOk=stepPct>=1;/, 'CSV minimum step must be 1 percent of PV span');
assert.match(html, /var modelKey=\(opts\.forceIPDT\|\|rawTau<0\)\?'ipdt':'fopdt';/, 'IPDT auto-classification must stay conservative');
assert.match(html, /summary_method_basis/, 'Markdown field summary must include method basis');
assert.match(html, /summary_rollback/, 'Markdown field summary must include rollback plan');

console.log('formula regression tests passed');
