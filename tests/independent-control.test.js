// Independent analytic and exact sampled-data oracles; not copies of the app's transfer functions.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
function extract(name){const start=html.indexOf('function '+name+'(');assert.ok(start>=0,name);let depth=0;for(let i=html.indexOf('{',start);i<html.length;i++){if(html[i]==='{')depth++;if(html[i]==='}'&&--depth===0)return html.slice(start,i+1)}throw Error(name)}
const names=['loopFreqModel','sampledPlantModel','sampledPlantResp','sampledControllerResp','loopResp','loopNyquist','processFreqResp','controllerFreqResp','applyFilterLag','computeMs_GM_PM','makeStictionValve','outputTravelMetrics','resampleSeries','simulate'];
const lib=new Function('var ROBUSTNESS_CACHE_FOR=null,MS_CACHED=null,GM_CACHED=null,PM_CACHED=null;'+names.map(extract).join('\n')+';return {computeMs_GM_PM,simulate}')();
function near(a,b,t,msg){assert.ok(Math.abs(a-b)<=t,`${msg}: ${a} vs ${b}, tolerance ${t}`)}
let worstMs=0;
for(const scale of [.02,1,1000])for(const ratio of [.25,1,2,4,10]){
 const theta=scale,T=6*scale,lambda=ratio*theta,K=.8,kc=T/(K*(lambda+theta));
 const r={obj:'fopdt',Kp:K,T,T_raw:T,T2_raw:0,tau:theta,tau_raw:theta,tauProc:theta,scanTs:0,pvTf:0,lam:lambda,dN:10};
 const got=lib.computeMs_GM_PM(kc,T,0,r);
 // Closed-loop cancellation leaves L=exp(-theta*s)/[(lambda+theta)*s].
 // Scan in dimensionless theta*w, independently of the app's log-frequency implementation.
 let ms=1;for(let i=1;i<=200000;i++){const v=i*20/200000,q=1/((ratio+1)*v);ms=Math.max(ms,1/Math.sqrt(1+q*q-2*q*Math.sin(v)))}
 worstMs=Math.max(worstMs,Math.abs(got.Ms/ms-1));near(got.Ms/ms,1,.005,'analytic sensitivity peak');
 near(got.GM,Math.PI*(ratio+1)/2,.008*(ratio+1),'analytic gain margin');near(got.PM,90-180/(Math.PI*(ratio+1)),.08,'analytic phase margin');
}
// Exact sampled plant and backward-rectangle PI, including an integer physical delay.
// Output arrays are checked at every scan against a separate linear recurrence.
for(const h of [.02,2]){
 const theta=2,T=2,K=1,lambda=2,kc=T/(K*(lambda+theta+h/2)),Ti=T,N=200,delay=Math.round(theta/h),a=Math.exp(-h/T),xs=[0];let integ=0;
 const r={obj:'fopdt',Kp:K,T,T_raw:T,tau:theta+h/2,tau_raw:theta+h/2,tauProc:theta,scanTs:h,pvTf:0,lam:lambda,dN:10,dMode:'pv',pvNoisePct:0,simCfg:{stepPct:2,opBias:50,opLo:0,opHi:100,beta:1}};
 const got=lib.simulate(kc,Ti,0,r,'sp',{grid:{dt:h,N,horizon:N*h}});
 for(let k=0;k<N;k++){const y=xs[k-delay]||0;integ+=kc*(.02-y)*h/Ti;const u=kc*(.02-y)+integ;near(got.pv[k],100*y,1e-9,'exact sampled PV');near(got.op[k],50+100*u,1e-9,'exact sampled OP');xs.push(a*xs[k]+K*(1-a)*u)}
}
// Compute a sampled-data PM from the independent ZOH pulse transfer function,
// G(z)=K(1-a)z^-m/(z-a), C(z)=Kc[1+(h/Ti)/(1-z^-1)].
function sampledPM(h){
 const a=Math.exp(-h/2),kc=2/(4+h/2),m=Math.round(2/h);
 function loop(q){const co=Math.cos(q),si=Math.sin(q),pd=(co-a)**2+si*si,gr=(1-a)*(co-a)/pd,gi=-(1-a)*si/pd;
 const dr=1-co,di=si,d=dr*dr+di*di,cr=kc*(1+h/2*dr/d),ci=-kc*h/2*di/d;
 const lr=gr*cr-gi*ci,li=gr*ci+gi*cr,c=Math.cos(-m*q),s=Math.sin(-m*q);return [lr*c-li*s,lr*s+li*c];}
 let lo=1e-8,hi=Math.PI;for(let i=0;i<70;i++){const q=(lo+hi)/2,L=loop(q);if(Math.hypot(...L)>1)lo=q;else hi=q}
 const L=loop((lo+hi)/2);return 180+Math.atan2(L[1],L[0])*180/Math.PI;
}
const approx=h=>90-180/(Math.PI*(2+2+h/2))*2;
const fastError=Math.abs(sampledPM(.02)-approx(.02)),coarseError=Math.abs(sampledPM(2)-approx(2));
assert.ok(fastError<.5,'fast sampling approximation must converge');assert.ok(coarseError>2,'coarse sampling requires a separate discrete check');
console.log(JSON.stringify({analyticCases:15,worstMsRelativeError:worstMs,sampledPointChecks:400,fastSamplingPMErrorDegrees:fastError,coarseSamplingPMErrorDegrees:coarseError}));
