const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
function extract(n){const s=src.indexOf('function '+n+'(');let d=0;for(let i=src.indexOf('{',s);i<src.length;i++){if(src[i]==='{')d++;if(src[i]==='}'&&!--d)return src.slice(s,i+1);}throw Error(n);}
const design=new Function(extract('testDesign')+';return testDesign')();
const p={obj:'fopdt',K:2,T:20,tau:3,noise:.1,dpvMax:10,dopMax:10,work:true,op0:99,opLo:0,opHi:100,pv0:80,pvLo:0,pvHi:90,direction:1,rate:.1};
let a=design(p);assert.ok(a.dop<=1&&a.dpv<=10);assert.equal(a.ramp,a.dop/.1);assert.equal(a.signedDop,a.dop);
a=design({...p,K:-2,pv0:1,pvLo:0,pvHi:100});assert.ok(a.dop<=.5&&a.signedDpv>=-1);
a=design({...p,direction:-1});assert.ok(a.signedDop<0&&a.signedDpv<0);
assert.equal(design({...p,op0:100}),null);assert.equal(design({...p,pv0:90}),null);assert.equal(design({...p,rate:-1}),null);
// Integrating pulse: symmetric up/down ramp areas sum to amplitude*tp, within inventory headroom.
a=design({...p,obj:'ipdt',K:.05,op0:50,pv0:89,rate:.0001});
assert.ok(a.pulse.tp>=a.ramp-1e-9);assert.ok(.05*a.dop*a.pulse.tp<=1+1e-9);
const slower=design({...p,T:120,tau:18,rate:.1/6});assert.ok(slower.stepTotal>=design({...p,rate:.1}).stepTotal);
console.log('Directional actuator/PV headroom, signed gain and rate-limited inventory pulse checks passed');
const goals=new Function(extract('evaluateEngineeringGoals')+';return evaluateEngineeringGoals')();
const metrics={peak:3,recovery:20,rate:2,sat:0};
assert.equal(goals(metrics,{enabled:true,peak:4,recovery:30,rate:3,sat:0}).ok,true);
assert.equal(goals(metrics,{enabled:true,peak:2}).ok,false);
assert.equal(goals({...metrics,recovery:-1},{enabled:true,recovery:1000}).ok,false);
assert.equal(goals(metrics,{enabled:true,sat:101}).invalid,true);
assert.equal(goals(metrics,{enabled:true}).invalid,true);
assert.equal(goals(metrics,{enabled:false}).ok,true);
const assess=new Function(extract('assessIdentificationEvidence')+';return assessIdentificationEvidence')();
assert.equal(assess({useAllowed:true}).heldOutPassed,false);
assert.equal(assess({useAllowed:false,experiment:{validation:{independent:true,verdict:'poor'}}}).designEligible,false);
assert.equal(assess({useAllowed:true,experiment:{settings:{s_csv_sourcekind:'raw'},validation:{independent:true,verdict:'good'}}}).heldOutPassed,true);
assert.equal(assess({useAllowed:true,experiment:{validation:{independent:false,verdict:'good'}}}).heldOutPassed,false);
