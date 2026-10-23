const assert=require('node:assert/strict'),fs=require('node:fs');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
function extract(name){const start=html.indexOf('function '+name+'(');assert.ok(start>=0);let depth=0,seen=false;for(let i=start;i<html.length;i++){if(html[i]==='{'){depth++;seen=true}else if(html[i]==='}'&&!--depth&&seen)return html.slice(start,i+1)}}
const lib=new Function(extract('simulateCascade')+'\n'+extract('simulateSmithPredictor')+';return {simulateCascade,simulateSmithPredictor}')();
// Resource limits must never turn a 6000-second prefix into a 1.2e6-second validation.
const c=lib.simulateCascade(1,1,0,1,1,1,100000,0,1,100000);
assert.equal(c.complete,false);assert.equal(c.horizon,c.N*c.dt);assert.ok(c.horizon<c.requestedHorizon/100);
const sm=lib.simulateSmithPredictor(1,100000,0.001,1,100000,0.001,1,100000,false);
assert.equal(sm.complete,false);assert.ok(sm.horizon<sm.requestedHorizon);
const normal=lib.simulateSmithPredictor(1,20,5,1,20,5,0.5,20,false);
assert.equal(normal.complete,true);assert.ok(normal.st>0&&normal.st<normal.horizon);
// Nominal Smith feedback cancels the delay: with Kc=T/lambda, Ti=T, the output is
// 0.1*(1-exp(-(t-theta)/lambda)) after theta (continuous analytic reference).
for(const t of [15,30,60]){const i=Math.round(t/normal.dt);const expected=10*(1-Math.exp(-(t-5)/40));assert.ok(Math.abs(normal.pv[i]-expected)<0.15,`${t}: ${normal.pv[i]} vs ${expected}`)}
console.log('Numerical completion and analytic Smith reference passed');
