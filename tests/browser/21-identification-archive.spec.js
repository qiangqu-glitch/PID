module.exports=async({openPage,assert,noErrors,until})=>{
 const first=await openPage();let saved;
 try{
  saved=await first.E(()=>{
   L='en';applyL();document.getElementById('s_mc_enable').value='off';
   document.getElementById('s_example').value='flow';loadExampleCSV();
   setTimeUnit('min',true);
   // A forced candidate and non-default response window must survive a fresh browser.
   setTimeField('i_fit_resp_end',pf('i_fit_resp_end')*0.95);
   runCSVFit({forceModel:'fopdt',exhaustive:true});
   if(!FIT)throw Error('fixture failed');
   const result={Kp:FIT.Kp,T:FIT.T,tau:FIT.tau,model:FIT.modelKey,win:FIT.win};
   const settings=identificationArchive().settings;
   let content;window.dl_file=(name,text)=>{content=JSON.parse(text);};
   document.getElementById('c_proj_data').checked=false;exportProject();
   const optional=!('identification' in content);
   document.getElementById('c_proj_data').checked=true;exportProject();
   return {project:content,result,settings,optional};
  });assert.equal(saved.optional,true);noErrors(first.logs,'archive export');
 }finally{await first.browser.close();}
 const fresh=await openPage();try{
  const out=await fresh.E(saved=>{
   L='en';applyL();document.getElementById('s_mc_enable').value='off';
   const a=saved.project.identification;
   if(!restoreIdentificationArchive(a))throw Error('restore rejected');
   const result={Kp:FIT.Kp,T:FIT.T,tau:FIT.tau,model:FIT.modelKey,win:FIT.win};
   const settings=identificationArchive().settings;
   const bound=!!currentFit();
   const invalid=JSON.parse(JSON.stringify(a));invalid.settings.i_opr='999';
   const rejected=!validIdentificationArchive(invalid);
   const badModel=JSON.parse(JSON.stringify(a));badModel.recipe.forceModel='bogus';
   const modelRejected=!validIdentificationArchive(badModel);
   // Exercise the actual FileReader import path, not only the restore helper.
   window.uiConfirm=(msg,cb)=>cb();window.uiAlert=()=>{};
   importProjectFile(new File([JSON.stringify(saved.project)],'archive.json',{type:'application/json'}));
   return {result,settings,bound,rejected,modelRejected};
  },saved);
  assert.deepEqual(out.result,saved.result);assert.deepEqual(out.settings,saved.settings);
  assert.equal(out.bound,false,'recomputed fit is not silently applied');assert.equal(out.rejected,true);assert.equal(out.modelRejected,true);
  await until(fresh.page,()=>!!FIT);noErrors(fresh.logs,'archive import');
  // Older projects without an archive remain accepted.
  await fresh.E(()=>{const old={format:'pid-tuning-project',version:1,history:[]};importProjectFile(new File([JSON.stringify(old)],'old.json'));});
 }finally{await fresh.browser.close();}
};
