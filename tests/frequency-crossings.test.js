const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
function extract(name){const s=html.indexOf('function '+name+'(');let d=0;for(let i=html.indexOf('{',s);i<html.length;i++){if(html[i]==='{')d++;if(html[i]==='}'&&!--d)return html.slice(s,i+1);}throw Error(name);}
// Analytic complex-response fixtures isolate the crossing/peak search from plant modelling.
function kernel(response){return new Function('response',`var ROBUSTNESS_CACHE_FOR=null,MS_CACHED=null,GM_CACHED=null,PM_CACHED=null;
function loopFreqModel(){return {tau:1,tf:0,h:0};}function loopNyquist(){return Infinity;}
function loopResp(k,ti,td,r,w){return response(w,k);}
${extract('computeMs_GM_PM')};return computeMs_GM_PM;`)(response);}
const r={obj:'fopdt',Kp:1,T:1,tau:1};
const mag=w=>.3+2*Math.exp(-(Math.log(w)**2)/.5)+4*Math.exp(-((Math.log(w)-3)**2)/.1);
const fn=kernel(w=>[mag(w)*Math.cos(w),-mag(w)*Math.sin(w)]);
const got=fn(1,1,0,r);
// Exact phase crossings are (2k+1)pi. Compare every one in the search range.
let gm=Infinity;for(let k=0;(2*k+1)*Math.PI<1e4;k++)gm=Math.min(gm,1/mag((2*k+1)*Math.PI));
assert.ok(Math.abs(got.GM-gm)<1e-8,`GM ${got.GM} vs ${gm}`);
// Enumerate every gain crossing independently on a dense linear grid, then bisect it.
let pm=Infinity,lo=.0001,prev=mag(lo)-1;
for(let w=.001;w<50;w+=.001){const z=mag(w)-1;if(z*prev<0){let a=lo,b=w;for(let n=0;n<50;n++){const m=(a+b)/2;if((mag(m)-1)*prev>0)a=m;else b=m;}pm=Math.min(pm,180-(a+b)/2*180/Math.PI);}lo=w;prev=z;}
assert.ok(pm<0,'later gain crossover must expose the negative margin');
assert.ok(Math.abs(got.PM-pm)<1e-7,`PM ${got.PM} vs ${pm}`);
// An analytically located peak far narrower than the initial logarithmic grid.
const peak=kernel(w=>[-1-500*(Math.log(w)-Math.log(1.234567)),.002])(1,1,0,r);
assert.ok(Math.abs(peak.Ms/500-1)<1e-6,`narrow Ms peak ${peak.Ms}`);
// Cache keys must distinguish very small controller gains.
const cached=kernel((w,k)=>[-k/1e-9,1]);
assert.notEqual(cached(1e-9,1,0,r).Ms,cached(2e-9,1,0,r).Ms);
console.log('All crossovers, analytic narrow peak and small-gain cache separation passed');
assert.equal(got.scanLimited,true,'bounded phase refinement must disclose the cap');
assert.equal(fn(1,1,0,r).scanLimited,true,'cached results retain the scan limitation');
