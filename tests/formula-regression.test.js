const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

function near(actual, expected, tol = 1e-9) {
  assert.ok(Math.abs(actual - expected) <= tol, `${actual} != ${expected}`);
}

function extractFunction(name) {
  const start = html.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `missing function ${name}`);
  let depth = 0;
  let seen = false;
  for (let i = start; i < html.length; i++) {
    if (html[i] === '{') {
      depth++;
      seen = true;
    } else if (html[i] === '}') {
      depth--;
      if (seen && depth === 0) return html.slice(start, i + 1);
    }
  }
  throw new Error(`unterminated function ${name}`);
}

const helperSource = [
  extractFunction('formatTime'),
  extractFunction('roundTripLossSec'),
  extractFunction('cleanCSVData'),
  extractFunction('detectCSVDelimiter'),
  extractFunction('parseCSVLine'),
  extractFunction('parseCSVNumber'),
  extractFunction('parseCSVRows'),
  extractFunction('badActorScoreEntry'),
  extractFunction('seriesPidFeasible'),
  extractFunction('convertController'),
  extractFunction('lambdaTuningAt')
].join('\n');

const helpers = new Function(`${helperSource}; return {formatTime,roundTripLossSec,cleanCSVData,detectCSVDelimiter,parseCSVLine,parseCSVNumber,parseCSVRows,badActorScoreEntry,seriesPidFeasible,convertController,lambdaTuningAt};`)();

function fopdtLambda(Kp, T, tau, lambda) {
  return { Kc: T / (Kp * (lambda + tau)), Ti: T, Td: 0 };
}

function riveraFopdtPid(Kp, T, tau, lambda) {
  return {
    Kc: (2 * T + tau) / (Kp * (2 * lambda + tau)),
    Ti: T + tau / 2,
    Td: (T * tau) / (2 * T + tau)
  };
}

function simcPI(Kp, T, tau, tc) {
  return { Kc: T / (Kp * (tc + tau)), Ti: Math.min(T, 4 * (tc + tau)), Td: 0 };
}

function ipdtLambda(Ki, tau, lambda) {
  return {
    Kc: (2 * lambda + tau) / (Ki * Math.pow(lambda + tau, 2)),
    Ti: 2 * lambda + tau,
    Td: 0
  };
}

function sopdtSeriesToIsa(Kp, T1, T2, tau, tc) {
  const kcSeries = T1 / (Kp * (tc + tau));
  const tiSeries = Math.min(T1, 4 * (tc + tau));
  const tdSeries = T2;
  return {
    Kc: kcSeries * (1 + tdSeries / tiSeries),
    Ti: tiSeries + tdSeries,
    Td: (tiSeries * tdSeries) / (tiSeries + tdSeries)
  };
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

const pid = riveraFopdtPid(2, 60, 5, 20);
near(pid.Kc, 125 / (2 * 45));
near(pid.Ti, 62.5);
near(pid.Td, 300 / 125);

const s = simcPI(2, 60, 5, 15);
near(s.Kc, 60 / (2 * 20));
near(s.Ti, 60);

const ip = ipdtLambda(0.01, 5, 15);
near(ip.Kc, 35 / (0.01 * 400));
near(ip.Ti, 35);

const sop = sopdtSeriesToIsa(2, 80, 20, 5, 15);
near(sop.Kc, 80 / (2 * 20) * (1 + 20 / 80));
near(sop.Ti, 100);
near(sop.Td, 16);

const unwrapped = unwrapPair(3.05, 3.05, -3.05);
assert.ok(unwrapped > 3.05, 'phase should continue through wrap without using wrapped value');

const quoted = helpers.parseCSVRows('"time, sec",PV,OP\n"0, start",10,40\n"1, step",11,45');
assert.equal(quoted.delimiter, ',');
assert.deepEqual(quoted.rawRows[0], ['time, sec', 'PV', 'OP']);
assert.deepEqual(quoted.rawRows[1], ['0, start', '10', '40']);

const semiDecimal = helpers.parseCSVRows('\uFEFFtime;PV;OP\r\n0,0;10,5;40,0\r\n1,0;11,5;45,0');
assert.equal(semiDecimal.delimiter, ';');
near(helpers.parseCSVNumber(semiDecimal.rawRows[1][0], semiDecimal.delimiter), 0.0);
near(helpers.parseCSVNumber(semiDecimal.rawRows[1][1], semiDecimal.delimiter), 10.5);
near(helpers.parseCSVNumber(semiDecimal.rawRows[2][2], semiDecimal.delimiter), 45.0);

assert.equal(helpers.formatTime(0.0005), '500 μs');
assert.equal(helpers.formatTime(0.2), '200.0 ms');
assert.equal(helpers.formatTime(0), '0 s');
assert.equal(helpers.formatTime(90), '1.5 min');
assert.equal(helpers.formatTime(7200), '2.0 h');

assert.ok(helpers.roundTripLossSec(0.35, (0.35 / 60).toFixed(4)) > 0.001);
assert.ok(helpers.roundTripLossSec(60, (60 / 60).toFixed(4)) < 0.001);

const bad = helpers.badActorScoreEntry({
  fitScore: 55,
  risk: [
    { label: 'OP saturation', value: '18.0%', cls: 'eb' },
    { label: 'Robustness', value: 'Ms 2.50 / GM 1.50 / PM 20.0°', cls: 'eb' }
  ],
  diag: { key: 'diag_stiction_op', satPct: 20, harrisEta: 0.25 }
});
assert.ok(bad.score >= 100, `bad actor score too low: ${bad.score}`);
assert.ok(bad.reasons.some((r) => /stiction|saturation|Harris/i.test(r)));

assert.match(html, /PM=180\+gcUnwrap\*180\/Math\.PI;/, 'PM must use unwrapped crossover phase');
assert.match(html, /var stepPct=Math\.abs\(dPV\/pvRange\)\*100;/, 'CSV step gate must use PV span percent');
assert.match(html, /var modelKey=\(opts\.forceIPDT\|\|rawTau<0\)\?'ipdt':'fopdt';/, 'IPDT auto-classification must stay conservative');
assert.match(html, /parseCSVLine/, 'CSV parser must use tokenizer helpers');
assert.match(html, /badActorScoreEntry/, 'Bad Actor scoring helper must exist');
assert.match(html, /roundTripLossSec/, 'DCS precision guard helper must exist');
assert.match(html, /valrollback/, 'Field validation rollback record must exist');

// --- v0.9.2: download-chain method consistency ---
// Parallel/independent conversion (used for the Rockwell PIDE DCS row): Kp=Kc, Ki=Kc/Ti, Kd=Kc·Td
const par = helpers.convertController(2, 40, 5, 'par');
near(par.p, 2);
near(par.i, 2 / 40);
near(par.d, 2 * 5);
// Series feasibility boundary Td/Ti <= 0.25
assert.equal(helpers.seriesPidFeasible(40, 9), true); // 4*9=36 < 40
assert.equal(helpers.seriesPidFeasible(40, 11), false); // 4*11=44 > 40

// lambdaTuningAt must match the calc() Lambda formulas the solver relies on
const ltFopdtPI = helpers.lambdaTuningAt({ obj: 'fopdt', Kp: 2, T: 60, tau: 5, usePID: false, dMode: 'off' }, 15);
near(ltFopdtPI.Kc, 60 / (2 * 20));
near(ltFopdtPI.Ti, 60);
near(ltFopdtPI.Td, 0);
const ltIpdt = helpers.lambdaTuningAt({ obj: 'ipdt', Kp: 0.01, T: 0, tau: 5, usePID: false, dMode: 'off' }, 15);
near(ltIpdt.Kc, 35 / (0.01 * 400));
near(ltIpdt.Ti, 35);
const ltFopdtPID = helpers.lambdaTuningAt({ obj: 'fopdt', Kp: 2, T: 60, tau: 5, usePID: true, dMode: 'pv' }, 20);
near(ltFopdtPID.Kc, 125 / (2 * 45));
near(ltFopdtPID.Ti, 62.5);
near(ltFopdtPID.Td, 300 / 125);
// Ms is monotonically decreasing in λ — the solver's bisection direction depends on this.
// Larger λ ⇒ smaller Kc ⇒ lower loop gain, so it must not increase controller aggressiveness.
assert.ok(
  helpers.lambdaTuningAt({ obj: 'fopdt', Kp: 2, T: 60, tau: 5, usePID: false, dMode: 'off' }, 30).Kc <
    ltFopdtPI.Kc,
  'larger λ must reduce Kc'
);

// Source sentinels for the P0 fixes so they cannot silently regress
assert.match(html, /var _ap=activeParams\(\);var baseKc=_ap\.Kc/, 'structure table must use active method');
assert.match(html, /var Kc=_ap\.Kc,Ti=_ap\.Ti,Td=_ap\.Td;/, 'DCS table must use active method');
assert.match(html, /nUnsettled\+\+/, 'Monte Carlo must count unsettled cases');
assert.match(html, /relayObj!=='ipdt'&&tau_<=0&&h<=0/, 'relay must reject tau=0 without hysteresis');
assert.match(html, /function solveLambdaForMs/, 'target-Ms lambda solver must exist');
assert.match(html, /t\('dcs_form'\)/, 'DCS table must expose the PID equation-form column');

console.log('formula regression tests passed');
