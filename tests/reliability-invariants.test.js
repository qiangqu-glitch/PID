const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
function extract(n){const a=src.indexOf('function '+n+'(');let d=0;for(let i=src.indexOf('{',a);i<src.length;i++){if(src[i]==='{')d++;if(src[i]==='}'&&!--d)return src.slice(a,i+1);}throw Error(n);}
const names=['processFreqResp','controllerFreqResp','loopFreqModel','sampledPlantModel','sampledPlantResp','sampledControllerResp','loopResp','loopNyquist','applyFilterLag','computeMs_GM_PM','computeBodeData'];
const f=new Function('var ROBUSTNESS_CACHE_FOR=null,MS_CACHED=null,GM_CACHED=null,PM_CACHED=null;'+names.map(extract).join('\n')+';return {computeMs_GM_PM,computeBodeData}')();
const near=(a,b)=>assert.ok(a===b||Math.abs(a-b)<1e-6*Math.max(1,Math.abs(a),Math.abs(b)),`${a} vs ${b}`);
for(const scan of [0,2])for(const sign of [-1,1]){
 const r={obj:'fopdt',Kp:sign,T:100,T_raw:100,T2_raw:0,tau:10,tau_raw:10,tauProc:10,scanTs:scan,pvTf:3,anaTs:4,dN:10};
 const base=f.computeMs_GM_PM(sign*2,100,5,r);
 // Span change and matching controller conversion preserve the physical feedback loop.
 const gain=f.computeMs_GM_PM(sign*.5,100,5,{...r,Kp:sign*4});
 // A common change of time scale preserves dimensionless margins, including sample/filter/analyzer times.
 const scaled={...r};for(const k of ['T','T_raw','tau','tau_raw','tauProc','scanTs','pvTf','anaTs'])scaled[k]*=60;
 const time=f.computeMs_GM_PM(sign*2,6000,300,scaled);
 const graph=f.computeBodeData(sign*2,100,5,r);
 for(const k of ['Ms','Mt','GM','PM']){near(base[k],gain[k]);near(base[k],time[k]);}
 near(base.PM,graph.PM);near(base.GM,graph.GM);
}
console.log('Signed-gain, span/time scaling, sampling/filter/analyzer and Bode/KPI invariants passed');
