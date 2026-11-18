module.exports=async({openPage,assert,near,noErrors})=>{
 const {browser,E,logs}=await openPage();
 try{
 const v=await E(()=>{
  const el=id=>document.getElementById(id);
  const model={obj:'fopdt',Kp:1,T:5,lam:4,tau:1,tau_raw:1,tauProc:1,scanTs:.1,pvTf:0};
  const load=simulate(2,4,0,model,'load',{simCfg:{opBias:2,opLo:0,opHi:100}});
  const sp=simulate(2,4,0,model,'sp',{simCfg:{opBias:50,opLo:0,opHi:100}});
  const record='time (ms),pv,sp\n0,10,50\n1000,11,51\n2000,12,52\n3000,13,53\n4000,14,54';
  const parsed=parseEvidenceSeries(record);
  el('s_mc_enable').value='off';loadTpl(0);
  el('i_val_before').value=record;el('i_val_after').value=record;
  compareValidationEvidence();el('c_proj_data').checked=false;
  let project;const save=dl_file;
  try{dl_file=(n,s)=>{project=s;};exportProject();}finally{dl_file=save;}
  el('c_goal_enable').checked=true;el('i_goal_rate').value=0;engineeringGoalsChanged();
  const blocked=getRecommendation().manual&&getRedlineRows().length>0;
  el('i_ratio_wild_lrv').value=20;el('i_ratio_ctrl').value=50;calcRatio();
  return {lastPv:load.pv[load.N-1],recovery:computeTimeMetrics(load).settling,
    rate:sp.opMaxRate,dt:parsed.dt,op:parsed.op.length,
    invalidDate:Number.isNaN(parseTimeValue('2026-02-30',',')),
    rawIncluded:project.includes('4000,14,54'),blocked,
    ratio:el('ratioResult').textContent};
 });
 assert.ok(v.lastPv>2);
 assert.equal(v.recovery,-1);
 near(v.rate,205,1e-8,'initial OP movement per control scan');
 assert.equal(v.dt,1);
 assert.equal(v.op,0);
 assert.equal(v.invalidDate,true);
 assert.equal(v.rawIncluded,false);
 assert.equal(v.blocked,true);
 assert.match(v.ratio,/80(?:\.00)?%/);
 noErrors(logs,'audit counterexamples');
 }finally{await browser.close();}
};
