// Analytic held-out trajectories generated independently of the application's plant simulator.
module.exports=async({openPage,assert,noErrors})=>{
 const {browser,E,logs}=await openPage();try{
 const results=await E(()=>{
 L='en';applyL();document.getElementById('s_mc_enable').value='off';loadTpl(0);document.getElementById('i_scan').value=0;document.getElementById('i_pvfilt').value=0;document.getElementById('i_ana').value=0;
 const results=[];
 for(const truth of [{model:'fopdt',K:.8,T:40,tau:6},{model:'fopdt',K:-.6,T:60,tau:12},{model:'ipdt',K:-.005,T:0,tau:8}]){
  const rows=['time,pv,op'];
  const response=x=>truth.model==='ipdt'?Math.max(0,x):x>0?1-Math.exp(-x/truth.T):0;
  for(let t=0;t<=1400;t++){
   const op=t<100?50:t<700?60:truth.model==='ipdt'?50:45;
   const pv=50+truth.K*(10*response(t-100-truth.tau)-(truth.model==='ipdt'?10:15)*response(t-700-truth.tau))+.005*Math.sin(t*.13);
   rows.push(t+','+pv+','+op);
  }
  parseCSV(rows.join('\n'));if(!document.getElementById('uiModal').hidden)uiModalClose();
  for(const [id,value] of [['i_fit_pre_start',0],['i_fit_pre_end',100],['i_fit_resp_end',650],['i_fit_final_start',500],['i_fit_final_end',650]])setTimeField(id,value);
  CSV_WINDOW_READY=true;CSV_MAPPING_KEY=csvMappingKey();document.getElementById('s_csv_sourcekind').value='raw';document.getElementById('i_csv_source_notes').value='Independent analytic synthetic reference';runCSVFit();
  if(!FIT)throw Error('No fit for '+truth.model);
  setTimeField('i_xv_from',700);setTimeField('i_xv_to',1350);runCrossValidation();
  const estimate=FIT.candidates.find(c=>c.model===FIT.modelKey),eligible=FIT.useAllowed;
  if(eligible)useFit();buildReport();let payload;window.dl_file=(n,text)=>{payload=JSON.parse(text);};document.getElementById('c_proj_data').checked=true;exportProject();
  results.push({truth,model:FIT.modelKey,K:estimate.K,T:estimate.T1,tau:estimate.tau,eligible,holdout:XV_LAST&&XV_LAST.independent&&XV_LAST.verdict,action:R&&selectedTuning().kc*R.Kp>0,archived:payload.identification&&payload.identification.validation&&payload.identification.validation.independent,scope:document.getElementById('reportView').textContent.includes('not field validation')});
 }
 return results;
 });
 for(const r of results){assert.equal(r.model,r.truth.model);assert.equal(r.eligible,true,JSON.stringify(r));assert.ok(Math.abs(r.K/r.truth.K-1)<.08,JSON.stringify(r));assert.ok(Math.abs(r.tau-r.truth.tau)<3,JSON.stringify(r));if(r.truth.T)assert.ok(Math.abs(r.T/r.truth.T-1)<.15);assert.equal(r.holdout,'good',JSON.stringify(r));assert.equal(r.action,true);assert.equal(r.archived,true);assert.equal(r.scope,true);}
 noErrors(logs,'reference workflows');
 }finally{await browser.close();}
};
