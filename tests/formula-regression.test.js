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
  extractFunction('outputTravelMetrics'),
  extractFunction('controllerToIsa'),
  extractFunction('computeTuningCore'),
  extractFunction('tuningByKey'),
  extractFunction('cleanCSVData'),
  extractFunction('detectCSVDelimiter'),
  extractFunction('parseCSVLine'),
  extractFunction('parseCSVNumber'),
  extractFunction('parseTimeValue'),
  extractFunction('normalizeTimeValues'),
  extractFunction('median'),
  extractFunction('detectSustainedStep'),
  extractFunction('detectInverseResponse'),
  extractFunction('aiccScore'),
  extractFunction('parseCSVRows'),
  extractFunction('idSimulate'),
  extractFunction('idPredict'),
  extractFunction('idSolveLin'),
  extractFunction('idNssCols'),
  extractFunction('idLinLS'),
  extractFunction('idFitModel'),
  extractFunction('simulateMeasuredInputFOPDT'),
  extractFunction('fitMeasuredInputFOPDT'),
  extractFunction('nmMinimize'),
  extractFunction('detrendSeries'),
  extractFunction('badActorScoreEntry')
].join('\n');

const helpers = new Function(`${helperSource}; return {formatTime,roundTripLossSec,outputTravelMetrics,controllerToIsa,computeTuningCore,tuningByKey,cleanCSVData,detectCSVDelimiter,parseCSVLine,parseCSVNumber,parseTimeValue,normalizeTimeValues,median,detectSustainedStep,detectInverseResponse,aiccScore,parseCSVRows,simulateMeasuredInputFOPDT,fitMeasuredInputFOPDT,detrendSeries,badActorScoreEntry};`)();

function unwrapPair(prevWrap, prevUnwrap, wrapPh) {
  let dPh = wrapPh - prevWrap;
  if (dPh > Math.PI) dPh -= 2 * Math.PI;
  else if (dPh < -Math.PI) dPh += 2 * Math.PI;
  return prevUnwrap + dPh;
}

const base = helpers.computeTuningCore({obj:'fopdt',Kp:2,T:60,tau:5,lam:15,sTc:15,T_raw:60,T2_raw:0,tau_raw:5,usePID:false,dMode:'pv'});
near(base.lKc, 60 / (2 * 20));
near(base.lTi, 60);
near(base.sKc, 60 / (2 * 20));

const pid = helpers.computeTuningCore({obj:'fopdt',Kp:2,T:60,tau:5,lam:20,sTc:20,T_raw:60,T2_raw:0,tau_raw:5,usePID:true,dMode:'pv'});
near(pid.lKc, 125 / (2 * 45));
near(pid.lTi, 62.5);
near(pid.lTd, 300 / 125);

const ip = helpers.computeTuningCore({obj:'ipdt',Kp:0.01,tau:5,lam:15,sTc:15,usePID:false,dMode:'pv'});
near(ip.lKc, 35 / (0.01 * 400));
near(ip.lTi, 35);

const sop = helpers.computeTuningCore({obj:'sopdt',Kp:2,T:90,tau:15,lam:15,sTc:15,T_raw:80,T2_raw:20,tau_raw:5,usePID:true,dMode:'pv'});
near(sop.sKc, 80 / (2 * 20) * (1 + 20 / 80));
near(sop.sTi, 100);
near(sop.sTd, 16);

const picked = helpers.tuningByKey({lKc:1,lTi:2,lTd:3,sKc:4,sTi:5,sTd:6},'simc');
assert.deepEqual(picked,{key:'simc',kc:4,ti:5,td:6});
const seriesIsa = helpers.controllerToIsa(2,80,20,'ser');
near(seriesIsa.kc,2.5);near(seriesIsa.ti,100);near(seriesIsa.td,16);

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

near(helpers.parseTimeValue('01:02:03.5', ','), 3723.5);
assert.deepEqual(helpers.normalizeTimeValues(['2026-07-13T10:00:00Z','2026-07-13T10:00:02Z'],','),[0,2]);

const stepSignal = [50,50,50,50,90,50,50,60,60,60,60,60];
const sustained = helpers.detectSustainedStep(stepSignal,3);
assert.ok(sustained.index >= 6 && sustained.index <= 8, `wrong sustained step index ${sustained.index}`);
assert.ok(sustained.delta > 8);
assert.equal(helpers.detectInverseResponse([10,10,10,9,9.5,11,13,15],3,10,5,0.1),true);
assert.equal(helpers.detectInverseResponse([10,10,10,10,11,13,15],3,10,5,0.1),false);
assert.ok(helpers.aiccScore(100,10,3)<helpers.aiccScore(100,10,4));

const travel = helpers.outputTravelMetrics([50,55,53,60],1);
near(travel.travel,14);assert.equal(travel.reversals,2);near(travel.maxRate,7);
const detrended = helpers.detrendSeries([1,2,3,4,5]);
assert.ok(Math.max(...detrended.map(Math.abs))<1e-9);

const closedData=[];
for(let t=0;t<=180;t++){
  const op=t<20?50:60;
  const x=t-25;
  const pv=x<=0?20:20+0.5*10*(1-Math.exp(-x/30));
  closedData.push([t,pv,op,30]);
}
const closedFit=helpers.fitMeasuredInputFOPDT(closedData,{Kp:0.4,T:25,tau:4},20,50,100,100);
near(closedFit.Kp,0.5,0.03);near(closedFit.T,30,3);near(closedFit.tau,5,2);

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
assert.match(html, /pcFrac=\(-Math\.PI-prevUnwrap\)\//, 'GM phase crossover must use unwrapped interpolation');
// v1.3.0: dPVe = the step-driven ΔPV (equal to the raw ΔPV unless an NSS drift/transient baseline was
// fitted, in which case that baseline is removed first).
// v1.5.0: excE = dPVe for a step; for a designed non-step input (doublet, PRBS) the largest excursion of
// the model's input-driven response.
assert.match(html, /var stepPct=Math\.abs\(excE\/pvRange\)\*100;/, 'CSV step gate must use PV span percent');
assert.match(html, /var excE=isFinite\(excAmp\)\?excAmp:Math\.abs\(dPVe\);/, 'step gate: dPVe unless a designed non-step input');
assert.match(html, /var snrOk=snrRatio>=4;/, 'CSV step gate must enforce signal-to-noise');
// v1.2.0: IPDT is chosen by model competition, but conservatively — only with integrating evidence
// (record still ramping at its end) AND a better AICc or a never-settling FOPDT lag. The old
// `rawTau<0` rule never fired for a real ramp (see P0-2, 2026-09-25 review); behaviour is pinned in
// tests/review-2026-09-25-identification.test.js.
// v1.3.0: ipRamping = stillRamping, re-evaluated on the step-driven part when an NSS ramp is fitted.
assert.match(html, /var ipRamping=stillRamping;/, 'IPDT ramp evidence starts from the raw end-of-record ramp test');
assert.match(html, /if\(ip&&ipRamping&&\(aI<=aF-2\|\|\(fo&&fo\.T1>3\*obsWin\)\)\)modelKey='ipdt';/, 'IPDT auto-classification must stay conservative');
assert.match(html, /parseCSVLine/, 'CSV parser must use tokenizer helpers');
assert.match(html, /badActorScoreEntry/, 'Bad Actor scoring helper must exist');
assert.match(html, /roundTripLossSec/, 'DCS precision guard helper must exist');
assert.match(html, /valrollback/, 'Field validation rollback record must exist');
assert.match(html, /var selected=selectedTuning\(\);\s*var Kc=selected\.kc/, 'DCS conversion must use selected tuning');
assert.doesNotMatch(html, /var Kc=R\.lKc,Ti=R\.lTi,Td=R\.lTd/, 'DCS conversion must not be fixed to Lambda');
assert.doesNotMatch(html, /changelog card as the release-version source of truth/i, 'About must not reference hidden changelog');
assert.match(html, /var APP_VER='v1\.7\.0',APP_DATE='2026-10-24'/, 'release version must stay synchronized');
assert.doesNotMatch(html, /id="T_chlog_title"|id="chlogBox"/, 'page changelog must remain hidden');

console.log('formula regression tests passed');
